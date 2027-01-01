import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Alert, AppState, DeviceEventEmitter, PermissionsAndroid, Platform, NativeModules, Vibration } from 'react-native';
import notifee, { EventType } from '@notifee/react-native';
const { AudioRouter } = NativeModules;
import { useSocketContext } from './SocketContext';
import { useAuth } from './Authprovider';
import useConversation from '../zustand/useConversation';
import { navigationRef } from '../navigation/AppNavigator';
import Toast from 'react-native-toast-message';
import {
  displayIncomingCallNotification,
  cancelCallNotification,
  consumePendingCallAction,
} from '../utils/pushNotifications';
import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
  RTCView,
} from 'react-native-webrtc';

const CallContext = createContext();

export const MAX_CALL_PARTICIPANTS = 6;
const UNANSWERED_CALL_TIMEOUT_MS = 60 * 1000;
export const useCall = () => useContext(CallContext);

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

const getSyncInitialCallData = () => {
  try {
    if (Platform.OS !== 'android') return null;
    const raw = AudioRouter?.getInitialIncomingCallData?.();
    if (!raw) return null;
    const callerId = raw.callerId || raw.roomId;
    if (!callerId) return null;
    return {
      isReceivingCall: true,
      from: callerId,
      callerId,
      name: raw.callerName || 'Unknown',
      callType: raw.callType || 'audio',
      roomId: raw.roomId || undefined,
      isGroup: raw.type === 'group-call',
    };
  } catch (_) {
    return null;
  }
};

export const CallProvider = ({ children }) => {
  const { socket, onlineUsers } = useSocketContext();
  const [authUser] = useAuth();
  const { addCallHistory } = useConversation();

  const initialCallRef = useRef(getSyncInitialCallData());

  // Call states (initialized synchronously from native intent extras when launched for a call
  // so the full incoming call UI renders on frame 1 with zero blank screen flash)
  const [call, setCall] = useState(() => initialCallRef.current || {});
  const [isCalling, setIsCalling] = useState(false);
  const [callStatus, setCallStatus] = useState(null); // 'calling' | 'ringing' | null
  const [callAccepted, setCallAccepted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [callType, setCallType] = useState(() => initialCallRef.current?.callType || 'audio'); // 'audio' | 'video'
  const [targetUser, setTargetUser] = useState(null);

  // Streams
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [localStreamURL, setLocalStreamURL] = useState(null);
  const [remoteStreamURL, setRemoteStreamURL] = useState(null);
  const [localVideoVersion, setLocalVideoVersion] = useState(0);
  const [remoteVideoVersion, setRemoteVideoVersion] = useState(0);

  // In-call toggles
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [audioRoute, setAudioRoute] = useState('earpiece'); // 'earpiece' | 'speaker' | 'bluetooth' | 'wired'
  const [availableAudioRoutes, setAvailableAudioRoutes] = useState([
    { id: 'earpiece', label: 'Phone', type: 'earpiece' },
    { id: 'speaker', label: 'Speaker', type: 'speaker' },
  ]);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenSharing, setRemoteScreenSharing] = useState(false);
  const [remoteSharingName, setRemoteSharingName] = useState(null);
  const [showScreenSharePicker, setShowScreenSharePicker] = useState(false);
  const [incomingVideoSwitch, setIncomingVideoSwitch] = useState(null); // { from, fromName }
  const [noAnswerInfo, setNoAnswerInfo] = useState(null); // { name, user, callType }
  const [callDuration, setCallDuration] = useState(0);

  // Group call
  const [isGroupCall, setIsGroupCall] = useState(false);
  const [groupCallRoom, setGroupCallRoom] = useState(null);
  const [groupParticipants, setGroupParticipants] = useState([]);
  const [peers, setPeers] = useState([]); // [{ peerId, userId, name, stream, streamURL, videoVersion }]
  const [remoteSharingUsers, setRemoteSharingUsers] = useState({}); // { [userId]: boolean }

  const peerConnection = useRef(null);
  const groupPeerConnectionsRef = useRef({}); // { [socketId]: RTCPeerConnection }
  const peerUserIdsRef = useRef({}); // { [userId]: socketId | tempKey }
  const pendingPeerSignalsRef = useRef({}); // { [socketId]: Array<{ signal, callerId, callerName }> }
  const groupCallRoomRef = useRef(null);
  const authUserRef = useRef(authUser);
  const callTypeRef = useRef(callType);
  const timerRef = useRef(null);
  const startTimeRef = useRef(null);
  const targetUserRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const isScreenSharingRef = useRef(false);
  const pendingAnswerRef = useRef(false);
  const pendingCallerIdRef = useRef(initialCallRef.current?.callerId || null);
  const signalWaitTimerRef = useRef(null);
  const answerWithOfferRef = useRef(null);
  const callTimeoutRef = useRef(null);
  const socketRef = useRef(socket);
  const callNameRef = useRef(call?.name || 'Unknown');
  const timeoutAlertShownRef = useRef(false);
  const isGroupCallRef = useRef(false);
  const groupParticipantsRef = useRef([]);
  const callSessionIdRef = useRef(0);
  const isAnsweringRef = useRef(false);
  const callAcceptedRef = useRef(false);
  const activeCallRemoteIdRef = useRef(null);
  const isNativeIncomingCallLaunch = () => {
    try {
      return Platform.OS === 'android' && !!AudioRouter?.wasLaunchedForIncomingCall?.();
    } catch (_) {
      return false;
    }
  };

  const launchedForIncomingCallRef = useRef(
    !!initialCallRef.current || isNativeIncomingCallLaunch()
  );
  const handledPendingCallRef = useRef(!!initialCallRef.current);
  const [hideAppDuringCall, setHideAppDuringCall] = useState(launchedForIncomingCallRef.current);
  const [isCallMinimized, setIsCallMinimized] = useState(false);
  const [isInPipMode, setIsInPipMode] = useState(false);

  // Listen to native Android Picture-in-Picture mode changes
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = DeviceEventEmitter.addListener(
      'onPictureInPictureModeChanged',
      (event) => {
        setIsInPipMode(!!event?.isInPictureInPictureMode);
      }
    );
    return () => sub.remove();
  }, []);

  // Listen to native Android audio route changes (Bluetooth / wired / speaker / earpiece)
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = DeviceEventEmitter.addListener(
      'onAudioRouteChanged',
      (event) => {
        if (event?.route) {
          setAudioRoute(event.route);
          setIsSpeakerOn(event.route === 'speaker');
        }
        if (Array.isArray(event?.availableRoutes) && event.availableRoutes.length > 0) {
          setAvailableAudioRoutes(event.availableRoutes);
        }
      }
    );
    return () => sub.remove();
  }, []);

  // Auto-adopt connected Bluetooth buds / wired earphones when call is accepted
  useEffect(() => {
    if (Platform.OS !== 'android' || !callAccepted) return;
    if (AudioRouter?.autoSelectBestAudioRoute) {
      AudioRouter.autoSelectBestAudioRoute(callType === 'video')
        .then((route) => {
          if (route) {
            setAudioRoute(route);
            setIsSpeakerOn(route === 'speaker');
          }
        })
        .catch(() => {});
    }
    if (AudioRouter?.getAvailableAudioRoutes) {
      AudioRouter.getAvailableAudioRoutes()
        .then((res) => {
          if (res?.currentRoute) {
            setAudioRoute(res.currentRoute);
            setIsSpeakerOn(res.currentRoute === 'speaker');
          }
          if (Array.isArray(res?.routes) && res.routes.length > 0) {
            setAvailableAudioRoutes(res.routes);
          }
        })
        .catch(() => {});
    }
  }, [callAccepted, callType]);

  // Keep native Android PiP state in sync with active call state
  useEffect(() => {
    if (Platform.OS !== 'android' || !AudioRouter?.setCallPipState) return;
    const pipVideo = callType === 'video' || isScreenSharing || remoteScreenSharing;
    AudioRouter.setCallPipState(!!callAccepted, !!pipVideo).catch(() => {});
  }, [callAccepted, callType, isScreenSharing, remoteScreenSharing]);

  const minimizeCall = () => {
    // Reveal the main app if this call launched directly from an incoming notification
    launchedForIncomingCallRef.current = false;
    setHideAppDuringCall(false);
    setIsCallMinimized(true);

    // Navigate to main Chatapp Chats screen (WhatsApp-like behavior)
    setTimeout(() => {
      if (navigationRef.isReady()) {
        try {
          navigationRef.navigate('Home', { screen: 'Chats' });
        } catch (_) {
          try {
            navigationRef.navigate('Home');
          } catch (__) {}
        }
      }
    }, 50);
  };

  const maximizeCall = () => {
    setIsCallMinimized(false);
  };

  // Switch outgoing status from 'calling' -> 'ringing' automatically when callee comes online
  useEffect(() => {
    if (!isCalling || callAccepted || !targetUser?._id) return;
    const isTargetOnline = (onlineUsers || []).includes(targetUser._id);
    setCallStatus(isTargetOnline ? 'ringing' : 'calling');
  }, [isCalling, callAccepted, targetUser?._id, onlineUsers]);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  useEffect(() => {
    callNameRef.current = call?.name || 'Unknown';
  }, [call?.name]);

  useEffect(() => {
    isGroupCallRef.current = isGroupCall;
  }, [isGroupCall]);

  useEffect(() => {
    groupParticipantsRef.current = groupParticipants;
  }, [groupParticipants]);

  useEffect(() => {
    groupCallRoomRef.current = groupCallRoom;
  }, [groupCallRoom]);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  useEffect(() => {
    callTypeRef.current = callType;
  }, [callType]);

  useEffect(() => {
    callAcceptedRef.current = callAccepted;
  }, [callAccepted]);

  // Auto-cut unanswered calls after 60 seconds on both calling and receiving sides
  useEffect(() => {
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }

    const isOutgoingWaiting = isCalling && !callAccepted;
    const isIncomingWaiting = !!call.isReceivingCall && !callAccepted;

    if (isOutgoingWaiting || isIncomingWaiting) {
      timeoutAlertShownRef.current = false;
      callTimeoutRef.current = setTimeout(() => {
        if (timeoutAlertShownRef.current) return;
        timeoutAlertShownRef.current = true;
        if (isOutgoingWaiting) {
          const missedTarget = targetUserRef.current;
          const targetName = missedTarget?.name || missedTarget?.groupName || 'User';
          const targetId = missedTarget?._id;
          const lastType = callTypeRef.current || 'audio';
          if (socketRef.current && targetId) {
            socketRef.current.emit('endCall', { to: targetId });
          }
          resetCallState();
          setNoAnswerInfo({ name: targetName, user: missedTarget, callType: lastType });
        } else {
          Toast.show({
            type: 'info',
            text1: 'Missed Call',
            text2: `Missed call from ${callNameRef.current || 'Unknown'}`,
          });
          resetCallState();
        }
      }, UNANSWERED_CALL_TIMEOUT_MS);
    }

    return () => {
      if (callTimeoutRef.current) {
        clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
      }
    };
  }, [isCalling, call.isReceivingCall, callAccepted]);

  useEffect(() => {
    targetUserRef.current = targetUser;
  }, [targetUser]);

  const stopRingtoneAndVibration = () => {
    try {
      Vibration.cancel();
    } catch (_) {}
    if (AudioRouter?.stopRingtone) {
      AudioRouter.stopRingtone().catch(() => {});
    }
  };

  // Play phone ringtone & vibrate while receiving an incoming call
  useEffect(() => {
    if (call.isReceivingCall && !callAccepted) {
      // Dismiss any fallback incoming-call notification once the full-screen UI is active
      if (AppState.currentState === 'active') {
        cancelCallNotification(call.callerId || call.from || call.roomId, {
          stopRingtone: false,
        });
      }
      if (AudioRouter?.playRingtone) {
        AudioRouter.playRingtone().catch((err) => {
          console.log('Ringtone play failed:', err);
        });
      }
      try {
        Vibration.vibrate([0, 800, 500], true);
      } catch (_) {}
    } else {
      stopRingtoneAndVibration();
    }

    return () => {
      stopRingtoneAndVibration();
    };
  }, [call.isReceivingCall, callAccepted, call.callerId, call.from, call.roomId]);

  // Clean peer connection and streams
  const cleanupStreams = () => {
    if (localStreamRef.current) {
      try {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch (_) {}
      localStreamRef.current = null;
    }
    if (remoteStreamRef.current) {
      try {
        remoteStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch (_) {}
      remoteStreamRef.current = null;
    }
    if (peerConnection.current) {
      try {
        peerConnection.current.ontrack = null;
        peerConnection.current.onicecandidate = null;
        peerConnection.current.oniceconnectionstatechange = null;
        peerConnection.current.onconnectionstatechange = null;
        peerConnection.current.close();
      } catch (_) {}
      peerConnection.current = null;
    }
    Object.values(groupPeerConnectionsRef.current).forEach((pc) => {
      if (!pc) return;
      try {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.oniceconnectionstatechange = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch (_) {}
    });
    groupPeerConnectionsRef.current = {};
    peerUserIdsRef.current = {};
    pendingPeerSignalsRef.current = {};
    setPeers([]);
    setRemoteSharingUsers({});
    setLocalStream(null);
    setRemoteStream(null);
    setLocalStreamURL(null);
    setRemoteStreamURL(null);
    setLocalVideoVersion(0);
    setRemoteVideoVersion(0);
  };

  // Get local media stream (camera / mic)
  const getLocalMediaStream = async (isVideo = true) => {
    try {
      if (Platform.OS === 'android') {
        const permissions = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
        if (isVideo) {
          permissions.push(PermissionsAndroid.PERMISSIONS.CAMERA);
        }
        if (
          Platform.Version >= 31 &&
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
        ) {
          permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
        }
        const granted = await PermissionsAndroid.requestMultiple(permissions);
        const audioGranted =
          granted[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
          PermissionsAndroid.RESULTS.GRANTED;
        const cameraGranted =
          !isVideo ||
          granted[PermissionsAndroid.PERMISSIONS.CAMERA] ===
            PermissionsAndroid.RESULTS.GRANTED;

        if (!audioGranted || !cameraGranted) {
          Toast.show({
            type: 'error',
            text1: 'Permission Denied',
            text2: 'Camera & Microphone permissions are required for calling.',
          });
          return null;
        }
      }

      const constraints = {
        audio: true,
        video: isVideo
          ? {
              facingMode: 'user',
              width: { min: 320, ideal: 640, max: 1280 },
              height: { min: 240, ideal: 480, max: 720 },
              frameRate: { min: 15, ideal: 30 },
            }
          : false,
      };

      const stream = await mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      setLocalStream(stream);
      setLocalStreamURL(stream.toURL());
      return stream;
    } catch (err) {
      console.error('Error getting local stream:', err);
      return null;
    }
  };

  // Socket listener setup
  useEffect(() => {
    if (!socket) return;

    // Incoming 1-on-1 call
    const onCallUser = ({ from, callerId, name: callerName, signal, callType: incomingType, profilepic }) => {
      console.log('Incoming call received from:', callerName, from, incomingType);

      const resolvedCallerId = callerId || from;

      // Ignore duplicate replayed callUser events if we are already answering or in an active
      // call with this same caller (prevents resetting WebRTC state mid-handshake).
      if (
        (callAcceptedRef.current || isAnsweringRef.current) &&
        activeCallRemoteIdRef.current &&
        activeCallRemoteIdRef.current === resolvedCallerId
      ) {
        console.log('Ignoring duplicate callUser replay for active call with:', resolvedCallerId);
        return;
      }

      const newCall = {
        isReceivingCall: true,
        from, // Caller ID / Socket ID for return signal
        callerId: resolvedCallerId,
        name: callerName,
        signal,
        callType: incomingType || 'audio',
        profilepic,
      };

      setCall(newCall);
      setCallType(incomingType || 'audio');
      setIsCalling(false);
      setCallEnded(false);

      // If the user already tapped Answer while the app was launching from killed state
      // and we were waiting for the caller's SDP offer, complete the answer now.
      if (pendingAnswerRef.current && signal?.sdp && answerWithOfferRef.current) {
        console.log('Received pending caller signal, completing auto-answer...');
        pendingAnswerRef.current = false;
        pendingCallerIdRef.current = null;
        if (signalWaitTimerRef.current) {
          clearTimeout(signalWaitTimerRef.current);
          signalWaitTimerRef.current = null;
        }
        answerWithOfferRef.current(newCall);
        return;
      }

      setCallAccepted(false);

      // Show heads-up/full-screen banner when app is minimized so user sees Answer/Decline UI
      if (AppState.currentState !== 'active') {
        launchedForIncomingCallRef.current = true;
        setHideAppDuringCall(true);
        displayIncomingCallNotification({
          type: 'call',
          callerId: resolvedCallerId,
          callerName: callerName || 'Unknown',
          callType: incomingType || 'audio',
          title: `Incoming ${incomingType === 'video' ? 'video' : 'voice'} call`,
          body: `${callerName || 'Someone'} is calling you...`,
        });
      }

      addCallHistory(
        {
          id: Date.now().toString(),
          contactId: callerId || from,
          name: callerName,
          profilepic: profilepic,
          type: incomingType || 'audio',
          direction: 'incoming',
          timestamp: new Date().toISOString(),
        },
        authUser?.user?._id
      );
    };

    // Call accepted by remote party
    const onCallAccepted = async (signal) => {
      console.log('Call accepted by remote user');
      if (callTimeoutRef.current) {
        clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
      }
      setCallAccepted(true);
      callAcceptedRef.current = true;
      setIsCalling(false);
      startDurationTimer();

      const pc = peerConnection.current;
      if (pc && signal?.sdp) {
        if (pc.signalingState !== 'have-local-offer') {
          console.log('Skipping setRemoteDescription, unexpected signalingState:', pc.signalingState);
          return;
        }
        try {
          const remoteDesc = new RTCSessionDescription({
            type: signal.type || 'answer',
            sdp: signal.sdp,
          });
          await pc.setRemoteDescription(remoteDesc);
          console.log('Remote description (answer) set successfully');
        } catch (e) {
          console.error('Error setting remote description on callAccepted:', e);
        }
      }
    };

    // Call rejected by remote party
    const onCallRejected = () => {
      if (isGroupCallRef.current || callAcceptedRef.current) {
        console.log('Ignoring callRejected during active/group call');
        return;
      }
      console.log('Call was rejected');
      Toast.show({
        type: 'info',
        text1: 'Call Declined',
        text2: `${targetUserRef.current?.name || 'User'} declined the call`,
      });
      resetCallState();
    };

    const onGroupCallDeclined = ({ userId: declinedUserId, name: declinedName }) => {
      console.log('Invited user declined group call:', declinedName, declinedUserId);
      if (declinedUserId) {
        setGroupParticipants((prev) => prev.filter((p) => p.userId !== declinedUserId));
      }
      Toast.show({
        type: 'info',
        text1: 'Call Declined',
        text2: `${declinedName || 'User'} declined the call`,
      });
    };

    // Call ended by remote party
    const onCallEnded = () => {
      // In a multi-user group call (3+ participants), one user cutting should only remove
      // that user and let the remaining participants continue the call.
      if (isGroupCallRef.current && groupParticipantsRef.current.length > 2) {
        console.log('Ignoring endCall during active multi-user group call');
        Toast.show({ type: 'info', text1: 'A participant left the call' });
        return;
      }
      console.log('Call ended by remote user');
      Toast.show({ type: 'info', text1: 'Call Ended' });
      resetCallState();
    };

    // Unanswered call timed out after 60s on server
    const onCallTimeout = ({ reason } = {}) => {
      console.log('Call timed out:', reason);
      if (callTimeoutRef.current) {
        clearTimeout(callTimeoutRef.current);
        callTimeoutRef.current = null;
      }
      if (timeoutAlertShownRef.current) return;
      timeoutAlertShownRef.current = true;
      if (reason === 'missed') {
        Toast.show({
          type: 'info',
          text1: 'Missed Call',
          text2: 'You missed an incoming call',
        });
        resetCallState();
      } else {
        const missedTarget = targetUserRef.current;
        const targetName = missedTarget?.name || missedTarget?.groupName || 'User';
        const lastType = callTypeRef.current || 'audio';
        resetCallState();
        setNoAnswerInfo({ name: targetName, user: missedTarget, callType: lastType });
      }
    };

    // Missed call received (real-time or queued while offline)
    const onMissedCall = (missedEntry) => {
      if (!missedEntry) return;
      addCallHistory(
        {
          id: missedEntry.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          contactId: missedEntry.contactId,
          name: missedEntry.name || 'Unknown',
          profilepic: missedEntry.profilepic,
          type: missedEntry.type || 'audio',
          direction: 'missed',
          timestamp: missedEntry.timestamp || new Date().toISOString(),
        },
        authUser?.user?._id
      );
    };

    // Group call invitation
    const onGroupCallInvitation = ({ roomId, callType: gType, callerName, callerId, participants }) => {
      console.log('Incoming group call:', roomId, callerName);
      setCall({
        isReceivingCall: true,
        from: callerId,
        name: callerName,
        callType: gType || 'audio',
        roomId,
        isGroup: true,
      });
      setIsGroupCall(true);
      setGroupCallRoom(roomId);
      setGroupParticipants(participants || []);

      if (AppState.currentState !== 'active') {
        launchedForIncomingCallRef.current = true;
        setHideAppDuringCall(true);
        displayIncomingCallNotification({
          type: 'group-call',
          roomId,
          callerId,
          callerName: callerName || 'Unknown',
          callType: gType || 'audio',
          title: `Incoming group ${gType === 'video' ? 'video' : 'voice'} call`,
          body: `${callerName || 'Someone'} started a group ${gType === 'video' ? 'video' : 'voice'} call`,
        });
      }
    };

    const onGroupCallFull = ({ maxParticipants }) => {
      Toast.show({
        type: 'error',
        text1: 'Call Full',
        text2: `Maximum ${maxParticipants || MAX_CALL_PARTICIPANTS} users allowed in a call`,
      });
    };

    const onCallUpgradedToGroup = ({ roomId, callType: upgradedType, fromUserId, fromSocketId, fromName }) => {
      if (!roomId) return;
      console.log(`1-on-1 call upgraded to group room ${roomId} by ${fromName} (${fromUserId})`);
      promoteOneToOneToGroup(roomId, fromUserId, fromName, fromSocketId);
      if (upgradedType && !callTypeRef.current) {
        setCallType(upgradedType);
      }
      socket.emit('join-group-call', {
        roomId,
        userId: authUserRef.current?.user?._id,
        name: authUserRef.current?.user?.name || 'User',
      });
    };

    const onExistingParticipants = ({ participants }) => {
      console.log('Received existing group call participants:', participants?.length || 0);
      if (Array.isArray(participants)) {
        setGroupParticipants((prev) => {
          const next = [...prev];
          participants.forEach((p) => {
            if (p?.userId && !next.some((item) => item.userId === p.userId)) {
              next.push(p);
            }
          });
          return next;
        });
        participants.forEach((p) => {
          if (!p?.socketId) return;
          if (registerOrRekeyPeerForUser(p.userId, p.socketId, p.name)) {
            return;
          }
          createGroupPeerConnection(p.socketId, p.userId, p.name, true);
        });
      }
    };

    const onUserJoinedCall = ({ socketId, userId, name }) => {
      console.log(`User ${name} (${userId}) joined group call`);
      setGroupParticipants((prev) => {
        if (prev.some((p) => p.userId === userId)) {
          return prev.map((p) => (p.userId === userId ? { ...p, socketId, name: name || p.name } : p));
        }
        return [...prev, { socketId, userId, name }];
      });
      if (registerOrRekeyPeerForUser(userId, socketId, name)) {
        return;
      }
      createGroupPeerConnection(socketId, userId, name, false);
    };

    const onPeerSignal = ({ signal, callerId, callerName, socketId }) => {
      if (!socketId || !signal) return;
      handlePeerSignal(socketId, signal, callerId, callerName);
    };

    const onUserLeftCall = ({ socketId, userId }) => {
      console.log(`User left group call: ${userId || socketId}`);
      const pc = groupPeerConnectionsRef.current[socketId];
      if (pc) {
        try {
          pc.ontrack = null;
          pc.onicecandidate = null;
          pc.close();
        } catch (_) {}
        delete groupPeerConnectionsRef.current[socketId];
      }
      if (userId && peerUserIdsRef.current[userId] === socketId) {
        delete peerUserIdsRef.current[userId];
      }
      delete pendingPeerSignalsRef.current[socketId];
      setPeers((prev) =>
        prev.filter((p) => p.peerId !== socketId && (!userId || p.userId !== userId))
      );
      setGroupParticipants((prev) =>
        prev.filter((p) => p.socketId !== socketId && (!userId || p.userId !== userId))
      );
      if (userId) {
        setRemoteSharingUsers((prev) => {
          if (!prev[userId]) return prev;
          const next = { ...prev };
          delete next[userId];
          return next;
        });
      }
    };

    const onScreenShareStatus = ({ userId: sharingUserId, isSharing }) => {
      if (isGroupCallRef.current && sharingUserId) {
        setRemoteSharingUsers((prev) => ({
          ...prev,
          [sharingUserId]: !!isSharing,
        }));
      }
      setRemoteScreenSharing(!!isSharing);
      if (isSharing && sharingUserId) {
        const participant = groupParticipantsRef.current.find((p) => p.userId === sharingUserId);
        setRemoteSharingName(participant?.name || null);
      } else {
        setRemoteSharingName(null);
      }
    };

    const onRenegotiateOffer = async ({ from, fromSocketId, offer }) => {
      const pc =
        (isGroupCallRef.current && fromSocketId && groupPeerConnectionsRef.current[fromSocketId]) ||
        peerConnection.current;
      if (!pc || !offer?.sdp) return;
      try {
        await pc.setRemoteDescription(
          new RTCSessionDescription({ type: offer.type || 'offer', sdp: offer.sdp })
        );
        // Ensure any video transceiver with a local track sends & receives video
        if (typeof pc.getTransceivers === 'function') {
          pc.getTransceivers().forEach((t) => {
            if (
              t?.sender?.track?.kind === 'video' &&
              t.direction !== 'sendrecv'
            ) {
              try {
                t.direction = 'sendrecv';
              } catch (_) {}
            }
          });
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const completeAnswer = await waitForCompleteSdp(pc, 4000);
        if (completeAnswer?.sdp && (from || fromSocketId)) {
          socket.emit('renegotiate-answer', {
            to: from,
            targetSocketId: isGroupCallRef.current ? fromSocketId : undefined,
            answer: completeAnswer,
          });
        }
      } catch (err) {
        console.error('Error handling renegotiate-offer:', err);
      }
    };

    const onRenegotiateAnswer = async ({ fromSocketId, answer }) => {
      const pc =
        (isGroupCallRef.current && fromSocketId && groupPeerConnectionsRef.current[fromSocketId]) ||
        peerConnection.current;
      if (!pc || !answer?.sdp) return;
      try {
        if (pc.signalingState === 'have-local-offer') {
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: answer.type || 'answer', sdp: answer.sdp })
          );
        }
      } catch (err) {
        console.error('Error handling renegotiate-answer:', err);
      }
    };

    const onVideoSwitchRequest = ({ from, fromName }) => {
      if (!from) return;
      setIncomingVideoSwitch({ from, fromName: fromName || 'User' });
    };

    const onVideoSwitchResponse = async ({ from, accepted }) => {
      if (!accepted) {
        Toast.show({
          type: 'info',
          text1: 'Video Call Declined',
          text2: 'The other user stayed on audio call',
        });
        return;
      }
      // Requester adds camera track and sends renegotiate-offer (acceptor already added theirs)
      await upgradeCallToVideo(from, true);
    };

    socket.on('callUser', onCallUser);
    socket.on('callAccepted', onCallAccepted);
    socket.on('callRejected', onCallRejected);
    socket.on('group-call-declined', onGroupCallDeclined);
    socket.on('callEnded', onCallEnded);
    socket.on('callTimeout', onCallTimeout);
    socket.on('missedCall', onMissedCall);
    socket.on('group-call-invitation', onGroupCallInvitation);
    socket.on('call-upgraded-to-group', onCallUpgradedToGroup);
    socket.on('existing-participants', onExistingParticipants);
    socket.on('peer-signal', onPeerSignal);
    socket.on('group-call-full', onGroupCallFull);
    socket.on('user-joined-call', onUserJoinedCall);
    socket.on('user-left-call', onUserLeftCall);
    socket.on('screen-share-status', onScreenShareStatus);
    socket.on('renegotiate-offer', onRenegotiateOffer);
    socket.on('renegotiate-answer', onRenegotiateAnswer);
    socket.on('video-switch-request', onVideoSwitchRequest);
    socket.on('video-switch-response', onVideoSwitchResponse);

    return () => {
      socket.off('callUser', onCallUser);
      socket.off('callAccepted', onCallAccepted);
      socket.off('callRejected', onCallRejected);
      socket.off('group-call-declined', onGroupCallDeclined);
      socket.off('callEnded', onCallEnded);
      socket.off('callTimeout', onCallTimeout);
      socket.off('missedCall', onMissedCall);
      socket.off('group-call-invitation', onGroupCallInvitation);
      socket.off('call-upgraded-to-group', onCallUpgradedToGroup);
      socket.off('existing-participants', onExistingParticipants);
      socket.off('peer-signal', onPeerSignal);
      socket.off('group-call-full', onGroupCallFull);
      socket.off('user-joined-call', onUserJoinedCall);
      socket.off('user-left-call', onUserLeftCall);
      socket.off('screen-share-status', onScreenShareStatus);
      socket.off('renegotiate-offer', onRenegotiateOffer);
      socket.off('renegotiate-answer', onRenegotiateAnswer);
      socket.off('video-switch-request', onVideoSwitchRequest);
      socket.off('video-switch-response', onVideoSwitchResponse);
    };
  }, [socket, authUser?.user?._id]);

  // Duration Timer
  const startDurationTimer = () => {
    clearInterval(timerRef.current);
    startTimeRef.current = Date.now();
    setCallDuration(0);
    timerRef.current = setInterval(() => {
      setCallDuration(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 1000);
  };

  const stopDurationTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const clearSignalWait = () => {
    pendingAnswerRef.current = false;
    pendingCallerIdRef.current = null;
    if (signalWaitTimerRef.current) {
      clearTimeout(signalWaitTimerRef.current);
      signalWaitTimerRef.current = null;
    }
  };

  const cleanupScreenShareMedia = () => {
    if (screenStreamRef.current) {
      try {
        screenStreamRef.current.getTracks().forEach((track) => {
          try {
            track.onended = null;
            track.stop();
          } catch (_) {}
        });
      } catch (_) {}
      screenStreamRef.current = null;
    }
  };

  const resetCallState = () => {
    const shouldCloseApp = launchedForIncomingCallRef.current;
    callSessionIdRef.current += 1;
    isAnsweringRef.current = false;
    callAcceptedRef.current = false;
    activeCallRemoteIdRef.current = null;
    isScreenSharingRef.current = false;
    cleanupScreenShareMedia();
    launchedForIncomingCallRef.current = false;
    handledPendingCallRef.current = false;
    clearSignalWait();
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
    stopRingtoneAndVibration();
    cancelCallNotification();
    stopDurationTimer();
    cleanupStreams();
    if (AudioRouter) {
      AudioRouter.resetAudioMode().catch(() => {});
      if (!shouldCloseApp && AudioRouter.clearPendingCallData) {
        AudioRouter.clearPendingCallData().catch(() => {});
      }
    }
    setCall({});
    setIsCalling(false);
    setCallStatus(null);
    setCallAccepted(false);
    setCallEnded(false);
    setTargetUser(null);
    setIsGroupCall(false);
    setGroupCallRoom(null);
    setGroupParticipants([]);
    setIsMuted(false);
    setIsCameraOff(false);
    setIsSpeakerOn(false);
    setAudioRoute('earpiece');
    setAvailableAudioRoutes([
      { id: 'earpiece', label: 'Phone', type: 'earpiece' },
      { id: 'speaker', label: 'Speaker', type: 'speaker' },
    ]);
    setIsScreenSharing(false);
    setRemoteScreenSharing(false);
    setRemoteSharingName(null);
    setShowScreenSharePicker(false);
    setIncomingVideoSwitch(null);
    setCallDuration(0);
    setIsCallMinimized(false);
    setIsInPipMode(false);
    if (Platform.OS === 'android' && AudioRouter?.setCallPipState) {
      AudioRouter.setCallPipState(false, false).catch(() => {});
    }

    if (shouldCloseApp && Platform.OS === 'android' && AudioRouter?.closeAppAfterCall) {
      AudioRouter.closeAppAfterCall().catch(() => {});
    } else {
      setHideAppDuringCall(false);
    }
  };

  // Wait for ICE gathering to finish using onicecandidate (more reliable in react-native-webrtc)
  const waitForCompleteSdp = (pc, timeoutMs = 4000) => {
    return new Promise((resolve) => {
      const toPlain = () => {
        const desc = pc.localDescription;
        if (!desc) return null;
        return { type: desc.type, sdp: desc.sdp };
      };

      if (pc.iceGatheringState === 'complete') {
        resolve(toPlain());
        return;
      }

      let finished = false;
      let idleTimer = null;
      let hasCandidate = false;
      let hasSrflxOrRelay = false;

      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(maxTimer);
        if (idleTimer) clearTimeout(idleTimer);
        pc.onicecandidate = null;
        resolve(toPlain());
      };

      const maxTimer = setTimeout(finish, timeoutMs);

      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          finish();
        } else {
          hasCandidate = true;
          const candStr = event.candidate.candidate || '';
          if (candStr.includes('typ srflx') || candStr.includes('typ relay')) {
            hasSrflxOrRelay = true;
          }
          if (idleTimer) clearTimeout(idleTimer);
          // Wait longer if we have only seen local host candidates so STUN srflx candidates arrive
          const waitMs = hasSrflxOrRelay ? 800 : 1800;
          idleTimer = setTimeout(() => {
            if (hasCandidate) finish();
          }, waitMs);
        }
      };
    });
  };

  // Create PeerConnection instance
  const createPeerConnectionInstance = (stream) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);

    if (stream) {
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });
    }

    pc.ontrack = (event) => {
      console.log('ontrack remote stream received:', event.track?.kind);
      if (event.streams && event.streams[0]) {
        const remStream = event.streams[0];
        remoteStreamRef.current = remStream;
        setRemoteStream(remStream);
        setRemoteStreamURL(remStream.toURL());
        if (event.track?.kind === 'video') {
          // Force RTCView to re-bind when a video track is added to an existing audio stream
          setRemoteVideoVersion((v) => v + 1);
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log('WebRTC ICE connection state:', pc.iceConnectionState);
    };

    pc.onconnectionstatechange = () => {
      console.log('WebRTC connection state:', pc.connectionState);
    };

    peerConnection.current = pc;
    return pc;
  };

  // Re-key an existing peer connection when a promoted 1-on-1 user joins the room with their socketId
  const registerOrRekeyPeerForUser = (userId, newSocketId, name) => {
    if (!userId || !newSocketId) return false;
    const existingKey = peerUserIdsRef.current[userId];
    if (!existingKey) return false;
    const existingPc = groupPeerConnectionsRef.current[existingKey];
    if (!existingPc) {
      delete peerUserIdsRef.current[userId];
      return false;
    }
    if (existingKey !== newSocketId) {
      groupPeerConnectionsRef.current[newSocketId] = existingPc;
      delete groupPeerConnectionsRef.current[existingKey];
      peerUserIdsRef.current[userId] = newSocketId;
      setPeers((prev) =>
        prev.map((p) =>
          p.userId === userId || p.peerId === existingKey
            ? { ...p, peerId: newSocketId, name: name || p.name }
            : p
        )
      );
    }
    const queued = pendingPeerSignalsRef.current[newSocketId];
    if (queued?.length) {
      delete pendingPeerSignalsRef.current[newSocketId];
      queued.forEach((item) => {
        handlePeerSignal(newSocketId, item.signal, item.callerId || userId, item.callerName || name);
      });
    }
    return true;
  };

  // Promote an active 1-on-1 RTCPeerConnection into the group mesh without dropping media
  const promoteOneToOneToGroup = (roomId, otherUserId, otherName, otherSocketId = null) => {
    if (roomId) {
      setGroupCallRoom(roomId);
      groupCallRoomRef.current = roomId;
    }
    if (!isGroupCallRef.current) {
      setIsGroupCall(true);
      isGroupCallRef.current = true;
    }

    if (otherUserId && peerConnection.current) {
      const peerKey = otherSocketId || `user-${otherUserId}`;
      const existingPc = peerConnection.current;
      const existingStream = remoteStreamRef.current;
      peerConnection.current = null;

      groupPeerConnectionsRef.current[peerKey] = existingPc;
      peerUserIdsRef.current[otherUserId] = peerKey;

      existingPc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          const remStream = event.streams[0];
          const url = remStream.toURL();
          setPeers((prev) => {
            const exists = prev.some((p) => p.userId === otherUserId);
            if (exists) {
              return prev.map((p) =>
                p.userId === otherUserId
                  ? {
                      ...p,
                      stream: remStream,
                      streamURL: url,
                      videoVersion: event.track?.kind === 'video' ? (p.videoVersion || 0) + 1 : p.videoVersion || 0,
                    }
                  : p
              );
            }
            return [
              ...prev,
              {
                peerId: peerKey,
                userId: otherUserId,
                name: otherName || 'User',
                stream: remStream,
                streamURL: url,
                videoVersion: 0,
              },
            ];
          });
        }
      };

      setPeers((prev) => {
        const exists = prev.some((p) => p.userId === otherUserId);
        if (exists) {
          return prev.map((p) =>
            p.userId === otherUserId
              ? {
                  ...p,
                  peerId: peerKey,
                  name: otherName || p.name,
                  stream: existingStream || p.stream,
                  streamURL: existingStream ? existingStream.toURL() : p.streamURL,
                }
              : p
          );
        }
        return [
          ...prev,
          {
            peerId: peerKey,
            userId: otherUserId,
            name: otherName || targetUserRef.current?.name || callNameRef.current || 'User',
            stream: existingStream || null,
            streamURL: existingStream ? existingStream.toURL() : null,
            videoVersion: 0,
          },
        ];
      });
    }
  };

  // Handle incoming WebRTC signal for a group call peer
  const handlePeerSignal = async (socketId, signal, callerId, callerName) => {
    let pc = groupPeerConnectionsRef.current[socketId];
    if (!pc) {
      if (!pendingPeerSignalsRef.current[socketId]) {
        pendingPeerSignalsRef.current[socketId] = [];
      }
      pendingPeerSignalsRef.current[socketId].push({ signal, callerId, callerName });
      if (localStreamRef.current) {
        await createGroupPeerConnection(socketId, callerId, callerName, false);
      }
      return;
    }

    try {
      if (signal.sdp) {
        const type = signal.type || (pc.signalingState === 'have-local-offer' ? 'answer' : 'offer');
        if (type === 'answer' && pc.signalingState !== 'have-local-offer') {
          console.log(`Skipping peer answer for ${callerName}, state:`, pc.signalingState);
          return;
        }
        await pc.setRemoteDescription(new RTCSessionDescription({ type, sdp: signal.sdp }));
        if (type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          const completeAnswer = await waitForCompleteSdp(pc, 4000);
          if (completeAnswer?.sdp && socketRef.current) {
            socketRef.current.emit('signal-to-peer', {
              targetSocketId: socketId,
              signal: completeAnswer,
              callerId: authUserRef.current?.user?._id,
              callerName: authUserRef.current?.user?.name || 'User',
            });
          }
        }
      } else if (signal.candidate) {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    } catch (err) {
      console.error(`Error handling peer-signal from ${callerName || socketId}:`, err);
    }
  };

  // Create a mesh RTCPeerConnection for one remote participant in a group call
  const createGroupPeerConnection = async (socketId, userId, name, initiator) => {
    if (!localStreamRef.current) {
      console.warn('No local stream available for group peer connection to', name);
      return null;
    }
    if (userId && registerOrRekeyPeerForUser(userId, socketId, name)) {
      return groupPeerConnectionsRef.current[socketId] || null;
    }
    if (groupPeerConnectionsRef.current[socketId]) {
      return groupPeerConnectionsRef.current[socketId];
    }

    console.log(`Creating group RTCPeerConnection to ${name} (${socketId}), initiator: ${initiator}`);
    const pc = new RTCPeerConnection(ICE_SERVERS);

    const activeStream = localStreamRef.current;
    activeStream.getTracks().forEach((track) => {
      pc.addTrack(track, activeStream);
    });

    pc.ontrack = (event) => {
      console.log(`Group ontrack from ${name}:`, event.track?.kind);
      if (event.streams && event.streams[0]) {
        const remStream = event.streams[0];
        const url = remStream.toURL();
        setPeers((prev) => {
          const exists = prev.some((p) => p.peerId === socketId || (userId && p.userId === userId));
          if (exists) {
            return prev.map((p) =>
              p.peerId === socketId || (userId && p.userId === userId)
                ? {
                    ...p,
                    peerId: socketId,
                    name: name || p.name,
                    stream: remStream,
                    streamURL: url,
                    videoVersion: event.track?.kind === 'video' ? (p.videoVersion || 0) + 1 : p.videoVersion || 0,
                  }
                : p
            );
          }
          return [
            ...prev,
            { peerId: socketId, userId, name: name || 'User', stream: remStream, streamURL: url, videoVersion: 0 },
          ];
        });

        // Keep single remoteStreamURL populated for PiP / fallback UI
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = remStream;
          setRemoteStream(remStream);
          setRemoteStreamURL(url);
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      console.log(`Group ICE state (${name}):`, pc.iceConnectionState);
    };

    groupPeerConnectionsRef.current[socketId] = pc;
    if (userId) {
      peerUserIdsRef.current[userId] = socketId;
    }

    if (initiator) {
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        const completeOffer = await waitForCompleteSdp(pc, 4000);
        if (completeOffer?.sdp && socketRef.current) {
          socketRef.current.emit('signal-to-peer', {
            targetSocketId: socketId,
            signal: completeOffer,
            callerId: authUserRef.current?.user?._id,
            callerName: authUserRef.current?.user?.name || 'User',
          });
        }
      } catch (err) {
        console.error(`Error creating group offer for ${name}:`, err);
      }
    } else {
      const queued = pendingPeerSignalsRef.current[socketId];
      if (queued?.length) {
        delete pendingPeerSignalsRef.current[socketId];
        for (const item of queued) {
          await handlePeerSignal(socketId, item.signal, item.callerId || userId, item.callerName || name);
        }
      }
    }

    return pc;
  };

  // Start a Group Call (from a group chat)
  const startGroupCall = async (group, type = 'audio') => {
    if (!socket) {
      Toast.show({ type: 'error', text1: 'Not Connected', text2: 'Socket not ready' });
      return;
    }
    const roomId = group._id;
    const isVideo = type === 'video';
    cleanupStreams();
    setTargetUser(group);
    setCallType(type);
    setIsGroupCall(true);
    isGroupCallRef.current = true;
    setGroupCallRoom(roomId);
    groupCallRoomRef.current = roomId;
    setIsCalling(true);
    setCallAccepted(true);
    callAcceptedRef.current = true;
    setCallEnded(false);
    setIsSpeakerOn(isVideo);
    if (AudioRouter) {
      AudioRouter.setSpeakerphoneOn(isVideo).catch(() => {});
    }

    addCallHistory(
      {
        id: Date.now().toString(),
        contactId: roomId,
        name: group.groupName || group.name,
        profilepic: group.groupProfilePic || group.profilepic,
        type,
        direction: 'outgoing',
        timestamp: new Date().toISOString(),
        isGroup: true,
      },
      authUserRef.current?.user?._id
    );

    const stream = await getLocalMediaStream(isVideo);
    if (!stream) {
      resetCallState();
      return;
    }
    startDurationTimer();

    const members = (group.members || []).map((m) => (typeof m === 'string' ? m : m._id)).filter(Boolean);
    socket.emit('start-group-call', {
      roomId,
      userId: authUserRef.current?.user?._id,
      name: authUserRef.current?.user?.name || 'User',
      callType: type,
      members,
    });
  };

  // Join an incoming Group Call
  const joinGroupCall = async (roomId, gType = 'audio') => {
    if (!socket || !roomId) return;
    stopRingtoneAndVibration();
    cancelCallNotification(roomId);
    cleanupStreams();

    const isVideo = gType === 'video';
    setCallType(gType);
    setIsGroupCall(true);
    isGroupCallRef.current = true;
    setGroupCallRoom(roomId);
    groupCallRoomRef.current = roomId;
    setIsCalling(false);
    setCallAccepted(true);
    callAcceptedRef.current = true;
    setCall((prev) => ({ ...prev, isReceivingCall: false }));
    setIsSpeakerOn(isVideo);
    if (AudioRouter) {
      AudioRouter.setSpeakerphoneOn(isVideo).catch(() => {});
    }

    const stream = await getLocalMediaStream(isVideo);
    if (!stream) {
      resetCallState();
      return;
    }
    startDurationTimer();

    socket.emit('join-group-call', {
      roomId,
      userId: authUserRef.current?.user?._id,
      name: authUserRef.current?.user?.name || 'User',
    });
  };

  // Initiate Outgoing Call
  const initiateCall = async (user, type = 'audio') => {
    if (!socket) {
      Toast.show({ type: 'error', text1: 'Not Connected', text2: 'Socket not ready' });
      return;
    }

    if (user?.isGroup || (Array.isArray(user?.members) && user.members.length > 0)) {
      await startGroupCall(user, type);
      return;
    }

    const sessionId = ++callSessionIdRef.current;
    isAnsweringRef.current = false;
    callAcceptedRef.current = false;
    activeCallRemoteIdRef.current = user._id;
    launchedForIncomingCallRef.current = false;
    handledPendingCallRef.current = false;
    setHideAppDuringCall(false);
    cleanupStreams();
    setTargetUser(user);
    setCallType(type);
    setIsCalling(true);
    setCallStatus((onlineUsers || []).includes(user._id) ? 'ringing' : 'calling');
    setCallAccepted(false);
    setCallEnded(false);

    addCallHistory(
      {
        id: Date.now().toString(),
        contactId: user._id,
        name: user.name || user.groupName,
        profilepic: user.profilepic,
        type: type,
        direction: 'outgoing',
        timestamp: new Date().toISOString(),
      },
      authUser?.user?._id
    );

    const isVideo = type === 'video';
    setIsSpeakerOn(isVideo);
    if (AudioRouter) {
      AudioRouter.setSpeakerphoneOn(isVideo).catch(() => {});
    }
    const stream = await getLocalMediaStream(isVideo);
    if (!stream) {
      if (callSessionIdRef.current === sessionId) {
        resetCallState();
      }
      return;
    }
    if (callSessionIdRef.current !== sessionId) {
      try {
        stream.getTracks().forEach((track) => track.stop());
      } catch (_) {}
      return;
    }
    const pc = createPeerConnectionInstance(stream);

    try {
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: isVideo,
      });
      if (callSessionIdRef.current !== sessionId || peerConnection.current !== pc) return;
      await pc.setLocalDescription(offer);

      const completeOffer = await waitForCompleteSdp(pc, 4000);
      if (callSessionIdRef.current !== sessionId || peerConnection.current !== pc) return;
      if (!completeOffer?.sdp) {
        throw new Error('Failed to generate SDP offer');
      }

      console.log(`Initiating ${type} call to:`, user._id);
      socket.emit('callUser', {
        userToCall: user._id,
        signalData: completeOffer,
        from: authUser?.user?._id,
        name: authUser?.user?.name || 'User',
        callType: type,
        profilepic: authUser?.user?.profilepic,
      });
    } catch (err) {
      console.error('Error creating offer:', err);
      if (callSessionIdRef.current === sessionId) {
        resetCallState();
      }
    }
  };

  // Handle pending call actions when app opens from killed/background state via notification
  useEffect(() => {
    let mounted = true;
    const handlePending = async () => {
      // Query AsyncStorage and Notifee initial notification in parallel for fastest cold-start
      const [storedPending, initialNotif] = await Promise.all([
        consumePendingCallAction().catch(() => null),
        notifee.getInitialNotification().catch(() => null),
      ]);

      let pending = storedPending;
      if (!pending?.data) {
        const initData = initialNotif?.notification?.data;
        const isCall = initData?.type === 'call' || initData?.type === 'group-call';
        if (isCall) {
          const pressId = initialNotif?.pressAction?.id;
          pending = {
            action: pressId === 'decline' ? 'decline' : pressId === 'answer' ? 'answer' : 'open',
            data: initData,
          };
        }
      }

      if (!mounted || !pending?.data) {
        // If native launched us for an incoming call but no pending action exists (expired/stale)
        // and we didn't already accept/handle a pending call action on this launch,
        // avoid leaving the screen stuck on the blank call backdrop.
        if (mounted && launchedForIncomingCallRef.current && !handledPendingCallRef.current) {
          launchedForIncomingCallRef.current = false;
          setHideAppDuringCall(false);
          if (Platform.OS === 'android' && AudioRouter?.closeAppAfterCall) {
            AudioRouter.closeAppAfterCall().catch(() => {});
          }
        }
        return;
      }

      // App was opened/woken up from closed or background state for this incoming call,
      // so hide Chat/Home UI immediately and close the app once the call is rejected, ended, or timed out.
      handledPendingCallRef.current = true;
      launchedForIncomingCallRef.current = true;
      setHideAppDuringCall(true);

      const { action, data } = pending;
      const callerId = data.callerId || data.roomId;
      // Clear duplicate banner in background without blocking the full-screen UI render
      cancelCallNotification(callerId, { stopRingtone: action !== 'open' });

      if (action === 'decline') {
        if (socket && callerId) {
          socket.emit('rejectCall', {
            to: callerId,
            roomId: data.roomId,
            isGroup: data.type === 'group-call' || !!data.roomId,
            name: authUserRef.current?.user?.name || 'User',
          });
        }
        resetCallState();
        return;
      }

      // 'answer' or 'open': surface incoming call UI immediately if not already active
      pendingCallerIdRef.current = callerId;
      if (action === 'answer') {
        pendingAnswerRef.current = true;
        if (signalWaitTimerRef.current) {
          clearTimeout(signalWaitTimerRef.current);
        }
        signalWaitTimerRef.current = setTimeout(() => {
          if (pendingAnswerRef.current) {
            pendingAnswerRef.current = false;
            pendingCallerIdRef.current = null;
            Toast.show({
              type: 'error',
              text1: 'Call Not Ready',
              text2: 'Caller signal missing. Please try calling again.',
            });
            resetCallState();
          }
        }, 10000);
      }

      setCall((prev) => {
        if (prev?.isReceivingCall && prev?.signal?.sdp) return prev;
        return {
          isReceivingCall: true,
          from: callerId,
          callerId,
          name: data.callerName || 'Unknown',
          callType: data.callType || 'audio',
          roomId: data.roomId || undefined,
          isGroup: data.type === 'group-call',
        };
      });
      setCallType(data.callType || 'audio');

      // Ask backend to replay the cached SDP offer for this call (critical when app was killed)
      if (socket && callerId && data.type !== 'group-call') {
        socket.emit('requestCallSignal', { callerId });
      }
    };

    handlePending();
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const syncCall = getSyncInitialCallData();
        if (syncCall) {
          launchedForIncomingCallRef.current = true;
          handledPendingCallRef.current = true;
          pendingCallerIdRef.current = syncCall.callerId;
          setHideAppDuringCall(true);
          setCall((prev) => (prev?.isReceivingCall && prev?.signal?.sdp ? prev : syncCall));
          setCallType(syncCall.callType);
        } else if (isNativeIncomingCallLaunch()) {
          launchedForIncomingCallRef.current = true;
          setHideAppDuringCall(true);
        }
        handlePending();
      }
    });
    return () => {
      mounted = false;
      appStateSub.remove();
    };
  }, [socket]);

  // Request the caller's SDP offer whenever the socket connects while a call action is pending.
  useEffect(() => {
    if (!socket) return;
    const requestPending = () => {
      if (pendingCallerIdRef.current) {
        socket.emit('requestCallSignal', { callerId: pendingCallerIdRef.current });
      }
    };
    if (socket.connected) {
      requestPending();
    }
    socket.on('connect', requestPending);
    return () => {
      socket.off('connect', requestPending);
    };
  }, [socket]);

  // Handle Notifee foreground actions (Answer / Decline / Tap on call banner)
  useEffect(() => {
    return notifee.onForegroundEvent(({ type, detail }) => {
      const { notification, pressAction } = detail || {};
      const data = notification?.data || {};
      const isCall = data.type === 'call' || data.type === 'group-call';
      if (!isCall) return;

      if (type === EventType.ACTION_PRESS) {
        if (pressAction?.id === 'decline') {
          rejectCall();
        } else if (pressAction?.id === 'answer') {
          cancelCallNotification(data.callerId || data.roomId);
          answerCall(data);
        }
      } else if (type === EventType.PRESS) {
        cancelCallNotification(data.callerId || data.roomId);
      }
    });
  }, [call, socket]);

  // Complete WebRTC answer using a known SDP offer
  const answerWithOffer = async (callData) => {
    const targetId = callData?.callerId || callData?.from;
    if (isAnsweringRef.current) {
      console.log('Already answering call, ignoring duplicate trigger for:', targetId);
      return;
    }
    const sessionId = ++callSessionIdRef.current;
    isAnsweringRef.current = true;
    callAcceptedRef.current = true;
    activeCallRemoteIdRef.current = targetId;

    console.log('Answering call from:', targetId);
    stopRingtoneAndVibration();
    cancelCallNotification(targetId || callData?.roomId);
    cleanupStreams();
    setIsCalling(false);
    setCallAccepted(true);
    setCall((prev) => ({ ...prev, ...callData, isReceivingCall: false }));
    startDurationTimer();

    const isVideo = callData?.callType === 'video';
    setIsSpeakerOn(isVideo);
    if (AudioRouter) {
      AudioRouter.setSpeakerphoneOn(isVideo).catch(() => {});
    }
    const stream = await getLocalMediaStream(isVideo);
    if (!stream) {
      isAnsweringRef.current = false;
      if (callSessionIdRef.current === sessionId) {
        resetCallState();
      }
      return;
    }
    if (callSessionIdRef.current !== sessionId) {
      isAnsweringRef.current = false;
      try {
        stream.getTracks().forEach((track) => track.stop());
      } catch (_) {}
      return;
    }
    const pc = createPeerConnectionInstance(stream);

    try {
      const remoteDesc = new RTCSessionDescription({
        type: callData.signal.type || 'offer',
        sdp: callData.signal.sdp,
      });
      await pc.setRemoteDescription(remoteDesc);
      if (callSessionIdRef.current !== sessionId || peerConnection.current !== pc) return;

      const answer = await pc.createAnswer();
      if (callSessionIdRef.current !== sessionId || peerConnection.current !== pc) return;
      await pc.setLocalDescription(answer);

      const completeAnswer = await waitForCompleteSdp(pc, 4000);
      if (callSessionIdRef.current !== sessionId || peerConnection.current !== pc) return;
      if (!completeAnswer?.sdp) {
        throw new Error('Failed to generate SDP answer');
      }

      if (socket && targetId) {
        socket.emit('answerCall', {
          to: targetId,
          signal: completeAnswer,
        });
      }
    } catch (err) {
      console.error('Error answering call:', err);
      if (callSessionIdRef.current === sessionId) {
        resetCallState();
      }
    } finally {
      if (callSessionIdRef.current === sessionId) {
        isAnsweringRef.current = false;
      }
    }
  };
  answerWithOfferRef.current = answerWithOffer;

  // Answer Incoming Call
  const answerCall = async (notifData = null) => {
    const safeNotifData = notifData && !notifData.nativeEvent ? notifData : null;
    const isGroup = call.isGroup || safeNotifData?.type === 'group-call';
    const roomId = call.roomId || safeNotifData?.roomId;
    if (isGroup && roomId) {
      clearSignalWait();
      await joinGroupCall(roomId, call.callType || safeNotifData?.callType || 'audio');
      return;
    }

    if (call.signal?.sdp) {
      clearSignalWait();
      await answerWithOffer(call);
      return;
    }

    // When the app launches from killed state via notification, the SDP offer may still be
    // arriving from the server over Socket.IO. Request it and wait briefly before failing.
    const callerId = call.callerId || call.from || safeNotifData?.callerId || safeNotifData?.roomId;
    console.log('Caller signal not loaded yet, requesting from server:', callerId);
    stopRingtoneAndVibration();
    cancelCallNotification(callerId || call.roomId);
    pendingAnswerRef.current = true;
    pendingCallerIdRef.current = callerId;

    if (safeNotifData && callerId && !call.callerId) {
      setCall((prev) => ({
        ...prev,
        isReceivingCall: true,
        from: callerId,
        callerId,
        name: safeNotifData.callerName || prev?.name || 'Unknown',
        callType: safeNotifData.callType || prev?.callType || 'audio',
        roomId: safeNotifData.roomId || prev?.roomId,
        isGroup,
      }));
      if (safeNotifData.callType) {
        setCallType(safeNotifData.callType);
      }
    }

    if (socket && callerId && !isGroup) {
      socket.emit('requestCallSignal', { callerId });
    }

    if (signalWaitTimerRef.current) {
      clearTimeout(signalWaitTimerRef.current);
    }
    signalWaitTimerRef.current = setTimeout(() => {
      if (pendingAnswerRef.current) {
        pendingAnswerRef.current = false;
        pendingCallerIdRef.current = null;
        Toast.show({
          type: 'error',
          text1: 'Call Not Ready',
          text2: 'Caller signal missing. Please try calling again.',
        });
        resetCallState();
      }
    }, 10000);
  };

  // Reject Incoming Call
  const rejectCall = () => {
    console.log('Rejecting call from:', call.from);
    stopRingtoneAndVibration();
    cancelCallNotification(call.callerId || call.from || call.roomId);
    if (socket && call.from) {
      socket.emit('rejectCall', {
        to: call.from,
        roomId: call.roomId,
        isGroup: !!(call.isGroup || call.roomId),
        name: authUserRef.current?.user?.name || 'User',
      });
    }
    resetCallState();
  };

  // End Active Call
  const endCall = () => {
    console.log('Ending active call');
    if (isGroupCall && groupCallRoom) {
      // In a multi-user / group call, only leave the room so everyone else continues talking
      if (socket) {
        socket.emit('leave-group-call', {
          roomId: groupCallRoom,
          userId: authUser?.user?._id,
        });
      }
    } else {
      const remoteId = targetUser?._id || call?.callerId || call?.from;
      if (socket && remoteId) {
        socket.emit('endCall', { to: remoteId });
      }
      if (socket && call?.from && call.from !== remoteId) {
        socket.emit('endCall', { to: call.from });
      }
    }
    resetCallState();
  };

  // Controls
  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsMuted((prev) => !prev);
    }
  };

  const upgradeCallToVideo = async (remoteId, shouldSendOffer = false) => {
    const pc = peerConnection.current;
    if (!pc) return false;
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          Toast.show({
            type: 'error',
            text1: 'Camera Permission Denied',
            text2: 'Allow camera permission to switch to video call.',
          });
          return false;
        }
      }

      const camStream = await mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { min: 320, ideal: 640, max: 1280 },
          height: { min: 240, ideal: 480, max: 720 },
          frameRate: { min: 15, ideal: 30 },
        },
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return false;

      if (localStreamRef.current) {
        localStreamRef.current.addTrack(videoTrack);
        setLocalStream(localStreamRef.current);
        setLocalStreamURL(localStreamRef.current.toURL());
      } else {
        localStreamRef.current = camStream;
        setLocalStream(camStream);
        setLocalStreamURL(camStream.toURL());
      }
      // Force local RTCView PiP to re-bind the newly added video track
      setLocalVideoVersion((v) => v + 1);

      const existingVideoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (existingVideoSender) {
        await existingVideoSender.replaceTrack(videoTrack);
      } else {
        pc.addTrack(videoTrack, localStreamRef.current);
      }

      setCallType('video');
      setIsCameraOff(false);
      setIsSpeakerOn(true);
      if (AudioRouter) {
        AudioRouter.setSpeakerphoneOn(true).catch(() => {});
      }

      if (shouldSendOffer && remoteId && socketRef.current) {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        const completeOffer = await waitForCompleteSdp(pc, 4000);
        if (completeOffer?.sdp) {
          socketRef.current.emit('renegotiate-offer', {
            to: remoteId,
            offer: completeOffer,
          });
        }
      }
      return true;
    } catch (err) {
      console.error('Error upgrading call to video:', err);
      Toast.show({ type: 'error', text1: 'Could not start camera' });
      return false;
    }
  };

  const requestVideoSwitch = () => {
    const remoteId =
      targetUserRef.current?._id ||
      activeCallRemoteIdRef.current ||
      call?.callerId ||
      call?.from;
    if (!socketRef.current || !remoteId) return;
    socketRef.current.emit('video-switch-request', {
      to: remoteId,
      fromName: authUser?.user?.name || 'User',
    });
    Toast.show({
      type: 'info',
      text1: 'Request Sent',
      text2: 'Waiting for the other user to accept video call...',
    });
  };

  const acceptVideoSwitch = async () => {
    const req = incomingVideoSwitch;
    setIncomingVideoSwitch(null);
    if (!req?.from) return;
    // Acceptor adds their camera track FIRST so it's included in the renegotiate-answer
    const ok = await upgradeCallToVideo(req.from, false);
    if (socketRef.current) {
      socketRef.current.emit('video-switch-response', {
        to: req.from,
        accepted: ok,
      });
    }
  };

  const declineVideoSwitch = () => {
    const req = incomingVideoSwitch;
    setIncomingVideoSwitch(null);
    if (req?.from && socketRef.current) {
      socketRef.current.emit('video-switch-response', {
        to: req.from,
        accepted: false,
      });
    }
  };

  const toggleCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsCameraOff((prev) => !prev);
    }
  };

  const toggleFrontCamera = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        if (track._switchCamera) {
          track._switchCamera();
        }
      });
      setIsFrontCamera((prev) => !prev);
    }
  };

  const emitScreenShareStatus = (isSharing) => {
    if (!socketRef.current) return;
    if (isGroupCallRef.current && groupCallRoom) {
      socketRef.current.emit('screen-share-status', {
        roomId: groupCallRoom,
        isSharing,
      });
    } else {
      const remoteId = targetUserRef.current?._id || activeCallRemoteIdRef.current || call?.callerId || call?.from;
      if (remoteId) {
        socketRef.current.emit('screen-share-status', { to: remoteId, isSharing });
      }
    }
  };

  const stopScreenShare = async () => {
    cleanupScreenShareMedia();
    setIsScreenSharing(false);
    isScreenSharingRef.current = false;

    const pc = peerConnection.current;
    const camTrack = localStreamRef.current?.getVideoTracks?.()[0] || null;
    if (pc) {
      try {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(camTrack);
        }
      } catch (err) {
        console.error('Error restoring camera after screen share:', err);
      }
    }

    if (localStreamRef.current) {
      setLocalStreamURL(localStreamRef.current.toURL());
    } else {
      setLocalStreamURL(null);
    }

    emitScreenShareStatus(false);
  };

  const beginScreenCapture = async (entireScreenOnly = false) => {
    const pc = peerConnection.current;
    if (!pc) {
      Toast.show({ type: 'error', text1: 'Not in an active call' });
      return;
    }

    try {
      const constraints =
        Platform.OS === 'android'
          ? {
              android: {
                createConfigForDefaultDisplay: entireScreenOnly,
              },
            }
          : { video: true };

      // react-native-webrtc automatically starts MediaProjectionService AFTER the user
      // taps "START NOW" in the Android system dialog (when enableMediaProjectionService=true).
      const screenStream = await mediaDevices.getDisplayMedia(constraints);
      const screenVideoTrack = screenStream.getVideoTracks()[0];
      if (!screenVideoTrack) {
        cleanupScreenShareMedia();
        Toast.show({ type: 'error', text1: 'Screen Share Failed' });
        return;
      }
      // Keep the track enabled continuously so Android backgrounding never freezes the stream.
      screenVideoTrack.enabled = true;
      screenStreamRef.current = screenStream;

      const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(screenVideoTrack);
      } else {
        // Audio-only call: add screen video track and renegotiate
        pc.addTrack(screenVideoTrack, screenStream);
        const remoteId =
          targetUserRef.current?._id ||
          activeCallRemoteIdRef.current ||
          call?.callerId ||
          call?.from;
        if (remoteId && socketRef.current) {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          const completeOffer = await waitForCompleteSdp(pc, 4000);
          if (completeOffer?.sdp) {
            socketRef.current.emit('renegotiate-offer', { to: remoteId, offer: completeOffer });
          }
        }
      }

      setLocalStreamURL(screenStream.toURL());
      screenVideoTrack.onended = () => {
        stopScreenShare();
      };

      setIsScreenSharing(true);
      isScreenSharingRef.current = true;
      emitScreenShareStatus(true);

      Toast.show({
        type: 'success',
        text1: 'Screen sharing started',
      });
    } catch (err) {
      cleanupScreenShareMedia();
      console.error('Error starting screen share:', err);
      Toast.show({ type: 'info', text1: 'Screen share cancelled' });
    }
  };

  const confirmScreenShare = async (entireScreenOnly = true) => {
    setShowScreenSharePicker(false);
    await beginScreenCapture(entireScreenOnly);
  };

  const cancelScreenSharePicker = () => {
    setShowScreenSharePicker(false);
  };

  const startScreenShare = async () => {
    if (isScreenSharingRef.current) {
      await stopScreenShare();
      return;
    }

    if (!peerConnection.current) {
      Toast.show({ type: 'error', text1: 'Not in an active call' });
      return;
    }

    if (Platform.OS === 'android') {
      setShowScreenSharePicker(true);
      return;
    }

    await beginScreenCapture(false);
  };

  const selectAudioRoute = async (route) => {
    if (!route) return;
    if (AudioRouter?.setAudioRoute) {
      try {
        const applied = await AudioRouter.setAudioRoute(route);
        const finalRoute = applied || route;
        setAudioRoute(finalRoute);
        setIsSpeakerOn(finalRoute === 'speaker');
        const labels = {
          bluetooth: 'Bluetooth audio ON',
          wired: 'Earphones ON',
          speaker: 'Loudspeaker ON',
          earpiece: 'Phone earpiece ON',
        };
        Toast.show({
          type: 'info',
          text1: labels[finalRoute] || 'Audio switched',
          visibilityTime: 1200,
        });
      } catch (e) {
        console.error('Error switching audio route:', e);
      }
    } else {
      const nextSpeaker = route === 'speaker';
      setIsSpeakerOn(nextSpeaker);
      setAudioRoute(nextSpeaker ? 'speaker' : 'earpiece');
    }
  };

  const toggleSpeaker = async () => {
    const nextRoute = audioRoute === 'speaker' ? 'earpiece' : 'speaker';
    await selectAudioRoute(nextRoute);
  };

  // Format Duration seconds -> MM:SS
  const formatDuration = (totalSeconds) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  // Invite another user into an ongoing call (max 6 participants total)
  const inviteUserToCall = (userToInvite) => {
    if (!socket || !userToInvite?._id) return;

    const myId = authUser?.user?._id;
    if (userToInvite._id === myId) return;

    const currentIds = new Set(groupParticipants.map((p) => p.userId).filter(Boolean));
    if (myId) currentIds.add(myId);
    if (targetUser?._id) currentIds.add(targetUser._id);
    if (call?.callerId) currentIds.add(call.callerId);

    if (currentIds.has(userToInvite._id)) {
      Toast.show({
        type: 'info',
        text1: 'Already in Call',
        text2: `${userToInvite.name || 'User'} is already in this call`,
      });
      return;
    }

    if (currentIds.size >= MAX_CALL_PARTICIPANTS) {
      Toast.show({
        type: 'error',
        text1: 'Call Full',
        text2: `Maximum ${MAX_CALL_PARTICIPANTS} users allowed in a call`,
      });
      return;
    }

    const roomId = groupCallRoomRef.current || groupCallRoom || `call-${myId}-${Date.now()}`;
    const existingPeerId = !isGroupCallRef.current
      ? targetUserRef.current?._id || activeCallRemoteIdRef.current || call?.callerId || call?.from || null
      : null;

    if (existingPeerId) {
      promoteOneToOneToGroup(
        roomId,
        existingPeerId,
        targetUserRef.current?.name || callNameRef.current || 'User'
      );
    } else {
      if (!groupCallRoomRef.current) {
        setGroupCallRoom(roomId);
        groupCallRoomRef.current = roomId;
      }
      if (!isGroupCallRef.current) {
        setIsGroupCall(true);
        isGroupCallRef.current = true;
      }
    }

    setGroupParticipants((prev) => {
      const next = [...prev];
      if (myId && !next.some((p) => p.userId === myId)) {
        next.push({ userId: myId, name: authUser?.user?.name || 'You' });
      }
      if (existingPeerId && !next.some((p) => p.userId === existingPeerId)) {
        next.push({ userId: existingPeerId, name: targetUser?.name || call?.name || 'User' });
      }
      if (!next.some((p) => p.userId === userToInvite._id)) {
        next.push({ userId: userToInvite._id, name: userToInvite.name || 'User' });
      }
      return next;
    });

    socket.emit('invite-to-call', {
      roomId,
      userId: myId,
      name: authUser?.user?.name || 'User',
      callType,
      inviteeId: userToInvite._id,
      existingPeerId,
    });

    Toast.show({
      type: 'success',
      text1: 'Calling...',
      text2: `Invited ${userToInvite.name || 'user'} to the call`,
    });
  };

  // Compute current participant count (including self & active 1-to-1 peer)
  const participantIds = new Set(groupParticipants.map((p) => p.userId).filter(Boolean));
  if (authUser?.user?._id) participantIds.add(authUser.user._id);
  if (targetUser?._id) participantIds.add(targetUser._id);
  if (call?.callerId) participantIds.add(call.callerId);
  const participantCount = Math.max(participantIds.size, callAccepted ? 2 : 1);

  const dismissNoAnswer = () => {
    setNoAnswerInfo(null);
  };

  return (
    <CallContext.Provider
      value={{
        call,
        isCalling,
        callStatus,
        callAccepted,
        callEnded,
        callType,
        targetUser,
        isMuted,
        isCameraOff,
        isSpeakerOn,
        audioRoute,
        availableAudioRoutes,
        selectAudioRoute,
        isFrontCamera,
        callDuration,
        formatDuration,
        isCallActive: isCalling || callAccepted || !!call.isReceivingCall,
        hideAppDuringCall,
        isCallMinimized,
        isInPipMode,
        minimizeCall,
        maximizeCall,
        isGroupCall,
        groupParticipants,
        peers,
        remoteSharingUsers,
        participantCount,
        maxCallParticipants: MAX_CALL_PARTICIPANTS,
        localStream,
        remoteStream,
        localStreamURL,
        remoteStreamURL,
        localVideoVersion,
        remoteVideoVersion,
        initiateCall,
        startGroupCall,
        joinGroupCall,
        answerCall,
        rejectCall,
        endCall,
        inviteUserToCall,
        toggleMute,
        toggleCamera,
        toggleSpeaker,
        toggleFrontCamera,
        isScreenSharing,
        remoteScreenSharing,
        remoteSharingName,
        showScreenSharePicker,
        confirmScreenShare,
        cancelScreenSharePicker,
        incomingVideoSwitch,
        noAnswerInfo,
        dismissNoAnswer,
        requestVideoSwitch,
        acceptVideoSwitch,
        declineVideoSwitch,
        startScreenShare,
        stopScreenShare,
      }}
    >
      {children}
    </CallContext.Provider>
  );
};
