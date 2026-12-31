import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Alert, AppState, PermissionsAndroid, Platform, NativeModules, Vibration } from 'react-native';
import notifee, { EventType } from '@notifee/react-native';
const { AudioRouter } = NativeModules;
import { useSocketContext } from './SocketContext';
import { useAuth } from './Authprovider';
import useConversation from '../zustand/useConversation';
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
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenSharing, setRemoteScreenSharing] = useState(false);
  const [remoteSharingName, setRemoteSharingName] = useState(null);
  const [showScreenSharePicker, setShowScreenSharePicker] = useState(false);
  const [incomingVideoSwitch, setIncomingVideoSwitch] = useState(null); // { from, fromName }
  const [callDuration, setCallDuration] = useState(0);

  // Group call
  const [isGroupCall, setIsGroupCall] = useState(false);
  const [groupCallRoom, setGroupCallRoom] = useState(null);
  const [groupParticipants, setGroupParticipants] = useState([]);

  const peerConnection = useRef(null);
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
          const targetName = targetUserRef.current?.name || targetUserRef.current?.groupName || 'User';
          const targetId = targetUserRef.current?._id;
          if (socketRef.current && targetId) {
            socketRef.current.emit('endCall', { to: targetId });
          }
          resetCallState();
          Alert.alert('No Answer', `Call not picked up by ${targetName}`);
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
  }, [call.isReceivingCall, callAccepted]);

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
      console.log('Call was rejected');
      Toast.show({
        type: 'info',
        text1: 'Call Declined',
        text2: `${targetUserRef.current?.name || 'User'} declined the call`,
      });
      resetCallState();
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
        const targetName = targetUserRef.current?.name || targetUserRef.current?.groupName || 'User';
        resetCallState();
        Alert.alert('No Answer', `Call not picked up by ${targetName}`);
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

    const onUserJoinedCall = ({ socketId, userId, name }) => {
      setGroupParticipants((prev) => {
        if (prev.some((p) => p.userId === userId)) return prev;
        return [...prev, { socketId, userId, name }];
      });
    };

    const onUserLeftCall = ({ socketId, userId }) => {
      setGroupParticipants((prev) =>
        prev.filter((p) => p.socketId !== socketId && p.userId !== userId)
      );
    };

    const onScreenShareStatus = ({ userId: sharingUserId, isSharing }) => {
      setRemoteScreenSharing(!!isSharing);
      if (isSharing && sharingUserId) {
        const participant = groupParticipantsRef.current.find((p) => p.userId === sharingUserId);
        setRemoteSharingName(participant?.name || null);
      } else {
        setRemoteSharingName(null);
      }
    };

    const onRenegotiateOffer = async ({ from, offer }) => {
      const pc = peerConnection.current;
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
        if (completeAnswer?.sdp && from) {
          socket.emit('renegotiate-answer', { to: from, answer: completeAnswer });
        }
      } catch (err) {
        console.error('Error handling renegotiate-offer:', err);
      }
    };

    const onRenegotiateAnswer = async ({ answer }) => {
      const pc = peerConnection.current;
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
    socket.on('callEnded', onCallEnded);
    socket.on('callTimeout', onCallTimeout);
    socket.on('missedCall', onMissedCall);
    socket.on('group-call-invitation', onGroupCallInvitation);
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
      socket.off('callEnded', onCallEnded);
      socket.off('callTimeout', onCallTimeout);
      socket.off('missedCall', onMissedCall);
      socket.off('group-call-invitation', onGroupCallInvitation);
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
    setIsScreenSharing(false);
    setRemoteScreenSharing(false);
    setRemoteSharingName(null);
    setShowScreenSharePicker(false);
    setIncomingVideoSwitch(null);
    setCallDuration(0);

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

  // Initiate Outgoing Call
  const initiateCall = async (user, type = 'audio') => {
    if (!socket) {
      Toast.show({ type: 'error', text1: 'Not Connected', text2: 'Socket not ready' });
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
          socket.emit('rejectCall', { to: callerId });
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
    if (call.signal?.sdp) {
      clearSignalWait();
      await answerWithOffer(call);
      return;
    }

    const safeNotifData = notifData && !notifData.nativeEvent ? notifData : null;
    // When the app launches from killed state via notification, the SDP offer may still be
    // arriving from the server over Socket.IO. Request it and wait briefly before failing.
    const callerId = call.callerId || call.from || safeNotifData?.callerId || safeNotifData?.roomId;
    const isGroup = call.isGroup || safeNotifData?.type === 'group-call';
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
      socket.emit('rejectCall', { to: call.from });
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

  const toggleSpeaker = async () => {
    const nextState = !isSpeakerOn;
    setIsSpeakerOn(nextState);
    if (AudioRouter) {
      try {
        await AudioRouter.setSpeakerphoneOn(nextState);
        Toast.show({
          type: 'info',
          text1: nextState ? '🔊 Loudspeaker ON' : '👂 Earpiece ON',
          visibilityTime: 1200,
        });
      } catch (e) {
        console.error('Error toggling speaker:', e);
      }
    }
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

    const roomId = groupCallRoom || `call-${myId}-${Date.now()}`;
    if (!groupCallRoom) {
      setGroupCallRoom(roomId);
    }
    if (!isGroupCall) {
      setIsGroupCall(true);
    }

    setGroupParticipants((prev) => {
      const next = [...prev];
      if (myId && !next.some((p) => p.userId === myId)) {
        next.push({ userId: myId, name: authUser?.user?.name || 'You' });
      }
      if (targetUser?._id && !next.some((p) => p.userId === targetUser._id)) {
        next.push({ userId: targetUser._id, name: targetUser.name || 'User' });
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
        isFrontCamera,
        callDuration,
        formatDuration,
        isCallActive: isCalling || callAccepted || !!call.isReceivingCall,
        hideAppDuringCall,
        isGroupCall,
        groupParticipants,
        participantCount,
        maxCallParticipants: MAX_CALL_PARTICIPANTS,
        localStream,
        remoteStream,
        localStreamURL,
        remoteStreamURL,
        localVideoVersion,
        remoteVideoVersion,
        initiateCall,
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
