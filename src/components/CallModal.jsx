import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  Animated,
  Dimensions,
  StatusBar,
  FlatList,
  PanResponder,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  BackHandler,
} from 'react-native';
import axios from 'axios';
import { useCall } from '../context/CallContext';
import { useAuth } from '../context/Authprovider';
import useConversation from '../zustand/useConversation';
import { SignalManager } from '../utils/SignalManager';
import { cancelCallNotification } from '../utils/pushNotifications';
import { API_URL } from '../config/api';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import { RTCView } from 'react-native-webrtc';

const { width, height } = Dimensions.get('window');
const SWIPE_ACCEPT_THRESHOLD = -70;
const QUICK_REPLIES = [
  "Can't talk right now.",
  "I'll call you back soon.",
  "I'm busy, please text me.",
  'On my way!',
];
const AvatarImg = require('../assets/avatar.jpg');
const TelephoneIcon = require('../assets/telephone.png');
const VideocallIcon = require('../assets/Videocall.png');
const VideocallOffIcon = require('../assets/Videocall off.png');
const CallOnSpeakerIcon = require('../assets/call on Speaker.png');
const CallCancelIcon = require('../assets/Call Cancel.png');
const MicOpenIcon = require('../assets/Mic open.png');
const MuteMicIcon = require('../assets/mute Mic.png');

const CallModal = () => {
  const {
    call,
    isCalling,
    callStatus,
    callAccepted,
    callType,
    targetUser,
    isMuted,
    isCameraOff,
    isSpeakerOn,
    audioRoute,
    availableAudioRoutes,
    selectAudioRoute,
    isFrontCamera,
    isScreenSharing,
    remoteScreenSharing,
    remoteSharingName,
    showScreenSharePicker,
    confirmScreenShare,
    cancelScreenSharePicker,
    incomingVideoSwitch,
    noAnswerInfo,
    dismissNoAnswer,
    initiateCall,
    requestVideoSwitch,
    acceptVideoSwitch,
    declineVideoSwitch,
    startScreenShare,
    stopScreenShare,
    callDuration,
    formatDuration,
    isCallActive,
    isCallMinimized,
    isInPipMode,
    minimizeCall,
    maximizeCall,
    localStream,
    remoteStream,
    localStreamURL,
    remoteStreamURL,
    localVideoVersion,
    remoteVideoVersion,
    answerCall,
    rejectCall,
    endCall,
    inviteUserToCall,
    isGroupCall,
    peers,
    remoteSharingUsers,
    groupParticipants,
    participantCount,
    maxCallParticipants,
    toggleMute,
    toggleCamera,
    toggleSpeaker,
    toggleFrontCamera,
  } = useCall();
  const [authUser] = useAuth();
  const { users } = useConversation();
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showAudioRouteModal, setShowAudioRouteModal] = useState(false);
  const [showReplyModal, setShowReplyModal] = useState(false);
  const [customReply, setCustomReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isLocalMain, setIsLocalMain] = useState(false);

  const controlsOpacity = useRef(new Animated.Value(1)).current;
  const hideControlsTimerRef = useRef(null);
  const floatingPos = useRef(new Animated.ValueXY({ x: width - 144, y: 110 })).current;
  const floatingPanOffsetRef = useRef({ x: width - 144, y: 110 });
  const floatingDragMovedRef = useRef(false);

  const floatingPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        floatingDragMovedRef.current = false;
        floatingPos.setOffset({
          x: floatingPanOffsetRef.current.x,
          y: floatingPanOffsetRef.current.y,
        });
        floatingPos.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, gesture) => {
        if (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4) {
          floatingDragMovedRef.current = true;
        }
        floatingPos.setValue({ x: gesture.dx, y: gesture.dy });
      },
      onPanResponderRelease: (_, gesture) => {
        floatingPos.flattenOffset();
        const nextX = Math.max(8, Math.min(width - 132, floatingPanOffsetRef.current.x + gesture.dx));
        const nextY = Math.max(48, Math.min(height - 210, floatingPanOffsetRef.current.y + gesture.dy));
        floatingPanOffsetRef.current = { x: nextX, y: nextY };
        Animated.spring(floatingPos, {
          toValue: { x: nextX, y: nextY },
          useNativeDriver: false,
          bounciness: 6,
        }).start();
        if (!floatingDragMovedRef.current) {
          maximizeCallRef.current?.();
        }
      },
    })
  ).current;

  const maximizeCallRef = useRef(maximizeCall);
  maximizeCallRef.current = maximizeCall;

  // Auto-hide all call control icons 1 second after call is picked up
  useEffect(() => {
    if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }

    if (callAccepted && isCallActive && !isCallMinimized && !isInPipMode) {
      setControlsVisible(true);
      controlsOpacity.setValue(1);
      hideControlsTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
        Animated.timing(controlsOpacity, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }).start();
      }, 1000);
    } else {
      setControlsVisible(true);
      controlsOpacity.setValue(1);
    }

    return () => {
      if (hideControlsTimerRef.current) {
        clearTimeout(hideControlsTimerRef.current);
        hideControlsTimerRef.current = null;
      }
    };
  }, [callAccepted, isCallActive, isCallMinimized, isInPipMode, controlsOpacity]);

  const handleScreenPress = () => {
    if (!callAccepted) return;
    if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current);
      hideControlsTimerRef.current = null;
    }
    const nextVisible = !controlsVisible;
    setControlsVisible(nextVisible);
    Animated.timing(controlsOpacity, {
      toValue: nextVisible ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  };

  // Handle Android hardware Back button during an active call:
  // keep call running, minimize to floating window, and go to main Chatapp page (like WhatsApp)
  useEffect(() => {
    if (!isCallActive || isCallMinimized || isInPipMode) return;

    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showAddUserModal) {
        setShowAddUserModal(false);
        return true;
      }
      if (showAudioRouteModal) {
        setShowAudioRouteModal(false);
        return true;
      }
      if (showReplyModal) {
        setShowReplyModal(false);
        return true;
      }
      if (showScreenSharePicker) {
        cancelScreenSharePicker();
        return true;
      }
      if (callAccepted) {
        minimizeCall();
        return true;
      }
      return false;
    });

    return () => backSub.remove();
  }, [
    isCallActive,
    isCallMinimized,
    isInPipMode,
    callAccepted,
    showAddUserModal,
    showAudioRouteModal,
    showReplyModal,
    showScreenSharePicker,
    cancelScreenSharePicker,
    minimizeCall,
  ]);

  const answerCallRef = useRef(answerCall);
  answerCallRef.current = answerCall;
  const swipeTriggeredRef = useRef(false);

  // Swipe-up accept drag animation
  const swipeY = useRef(new Animated.Value(0)).current;
  // Double-chevron upward hint animation
  const chevronAnim = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 4,
      onPanResponderGrant: () => {
        swipeTriggeredRef.current = false;
      },
      onPanResponderMove: (_, gesture) => {
        if (swipeTriggeredRef.current) return;
        const clampedY = Math.max(-130, Math.min(0, gesture.dy));
        swipeY.setValue(clampedY);
      },
      onPanResponderRelease: (_, gesture) => {
        if (swipeTriggeredRef.current) return;
        if (gesture.dy <= SWIPE_ACCEPT_THRESHOLD || gesture.vy < -0.6) {
          swipeTriggeredRef.current = true;
          Animated.timing(swipeY, {
            toValue: -140,
            duration: 120,
            useNativeDriver: true,
          }).start(() => {
            swipeY.setValue(0);
            answerCallRef.current?.();
          });
        } else {
          Animated.spring(swipeY, {
            toValue: 0,
            bounciness: 10,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(swipeY, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;

  const handleSendQuickReply = async (text) => {
    const trimmed = (text || '').trim();
    const callerId = call?.callerId || call?.from;
    const senderId = authUser?.user?._id;
    const token = authUser?.token;

    if (!trimmed) return;
    if (!callerId || !senderId || !token || call?.isGroup) {
      setShowReplyModal(false);
      setCustomReply('');
      rejectCall();
      return;
    }

    setSendingReply(true);
    try {
      const fetchKeyBundle = async (uid) => {
        const res = await axios.get(`${API_URL}/user/keys/fetch/${uid}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        return res.data;
      };

      const encryptedPayload = await SignalManager.encryptMessage(
        callerId,
        trimmed,
        senderId,
        fetchKeyBundle,
        null
      );

      await axios.post(
        `${API_URL}/message/send/${callerId}`,
        { message: encryptedPayload, messageType: 'text' },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const messageTime = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      useConversation.getState().updateLastMessage(callerId.toString(), trimmed, messageTime, Date.now());
      Toast.show({ type: 'success', text1: 'Reply sent', text2: trimmed });
    } catch (err) {
      console.log('Error sending quick reply:', err);
      Toast.show({ type: 'error', text1: 'Could not send reply' });
    } finally {
      setSendingReply(false);
      setShowReplyModal(false);
      setCustomReply('');
      rejectCall();
    }
  };

  const isCallFull = participantCount >= (maxCallParticipants || 6);
  const existingUserIds = new Set(
    [
      authUser?.user?._id,
      targetUser?._id,
      call?.callerId,
      ...(groupParticipants || []).map((p) => p.userId),
    ].filter(Boolean)
  );
  const availableUsers = (users || []).filter((u) => !existingUserIds.has(u._id));

  const handleOpenAddUser = () => {
    if (isCallFull) {
      Toast.show({
        type: 'error',
        text1: 'Call Full',
        text2: `Maximum ${maxCallParticipants || 6} users allowed in a call`,
      });
      return;
    }
    setShowAddUserModal(true);
  };

  const handleInviteUser = (user) => {
    inviteUserToCall(user);
    setShowAddUserModal(false);
  };

  // Pulse animation for incoming / calling
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isCallActive) {
      swipeY.setValue(0);
      swipeTriggeredRef.current = false;

      const pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.15,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      const chevronLoop = Animated.loop(
        Animated.timing(chevronAnim, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: true,
        })
      );
      pulseLoop.start();
      chevronLoop.start();

      return () => {
        pulseLoop.stop();
        chevronLoop.stop();
      };
    } else {
      pulseAnim.setValue(1);
      chevronAnim.setValue(0);
      swipeY.setValue(0);
      setShowReplyModal(false);
      setCustomReply('');
      setIsLocalMain(false);
    }
  }, [isCallActive, chevronAnim, pulseAnim, swipeY]);

  const isIncoming = !callAccepted && !!call?.isReceivingCall && !isCalling;
  const isOutgoing = isCalling && !callAccepted;
  const isVideo = callType === 'video';
  const showVideoLayout = (isVideo || remoteScreenSharing || isScreenSharing) && callAccepted;

  // Ensure no duplicate heads-up notification banner remains on top of the full-screen call UI
  useEffect(() => {
    if (isCallActive && isIncoming) {
      cancelCallNotification(call?.callerId || call?.from || call?.roomId, {
        stopRingtone: false,
      });
    }
  }, [isCallActive, isIncoming, call?.callerId, call?.from, call?.roomId]);

  if (!isCallActive) {
    if (!noAnswerInfo) return null;
    const missedAvatar =
      noAnswerInfo.user?.profilepic || noAnswerInfo.user?.groupProfilePic;
    const isVideoMissed = noAnswerInfo.callType === 'video';
    return (
      <Modal
        visible={!!noAnswerInfo}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={dismissNoAnswer}
      >
        <TouchableWithoutFeedback onPress={dismissNoAnswer}>
          <View style={styles.noAnswerOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.noAnswerCard}>
                <View style={styles.noAnswerAvatarWrap}>
                  {missedAvatar ? (
                    <Image
                      source={{ uri: missedAvatar }}
                      style={styles.noAnswerAvatar}
                    />
                  ) : (
                    <View style={[styles.noAnswerAvatar, styles.noAnswerAvatarFallback]}>
                      <Ionicons name="person" size={34} color="#8696a0" />
                    </View>
                  )}
                  <View style={styles.noAnswerIconBadge}>
                    <MaterialIcons
                      name={isVideoMissed ? 'missed-video-call' : 'phone-missed'}
                      size={16}
                      color="#ffffff"
                    />
                  </View>
                </View>

                <Text style={styles.noAnswerTitle}>No Answer</Text>
                <Text style={styles.noAnswerSubtitle}>
                  {noAnswerInfo.name || 'User'} didn't pick up your{' '}
                  {isVideoMissed ? 'video' : 'voice'} call.
                </Text>

                <View style={styles.noAnswerActions}>
                  <TouchableOpacity
                    style={styles.noAnswerCloseBtn}
                    onPress={dismissNoAnswer}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.noAnswerCloseText}>Close</Text>
                  </TouchableOpacity>
                  {noAnswerInfo.user?._id ? (
                    <TouchableOpacity
                      style={styles.noAnswerRetryBtn}
                      onPress={() => {
                        const target = noAnswerInfo.user;
                        const type = noAnswerInfo.callType || 'audio';
                        dismissNoAnswer();
                        initiateCall(target, type);
                      }}
                      activeOpacity={0.85}
                    >
                      <MaterialIcons
                        name={isVideoMissed ? 'videocam' : 'call'}
                        size={18}
                        color="#0b141a"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.noAnswerRetryText}>Call again</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    );
  }

  const displayName = isIncoming
    ? call.name || 'Incoming Call'
    : targetUser?.name || targetUser?.groupName || call?.name || 'In Call';

  const displayAvatar = isIncoming
    ? call.profilepic
    : targetUser?.profilepic || targetUser?.groupProfilePic;

  const getStatusText = () => {
    if (callAccepted) {
      return formatDuration(callDuration);
    }
    if (isIncoming) {
      return isVideo ? 'Incoming video call...' : 'Incoming voice call...';
    }
    if (isOutgoing) {
      if (callStatus === 'ringing') {
        return 'Ringing...';
      }
      return isVideo ? 'Video calling...' : 'Calling...';
    }
    return 'Connecting...';
  };

  const chevronTranslateY = chevronAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [6, -12],
  });
  const topChevronOpacity = chevronAnim.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [0.15, 0.55, 0.25, 0],
  });
  const bottomChevronOpacity = chevronAnim.interpolate({
    inputRange: [0, 0.3, 0.65, 1],
    outputRange: [0.65, 0.9, 0.35, 0.1],
  });
  const hintOpacity = swipeY.interpolate({
    inputRange: [-60, 0],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const shouldFadeControls = callAccepted && !isIncoming && !isOutgoing;
  const effectiveControlsVisible = !shouldFadeControls || controlsVisible;

  // 1) Native Android Picture-in-Picture (OS floating window when app is minimized)
  if (isInPipMode) {
    return (
      <View style={styles.pipModeContainer}>
        {showVideoLayout && remoteStreamURL && (isVideo || remoteScreenSharing) ? (
          <RTCView
            key={`pip-remote-video-${remoteVideoVersion}`}
            streamURL={remoteStreamURL}
            style={styles.pipModeFullVideo}
            objectFit={remoteScreenSharing ? 'contain' : 'cover'}
          />
        ) : (
          <View style={styles.pipModeAudioBody}>
            <Image
              source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
              style={styles.pipModeAvatar}
            />
            <Text style={styles.pipModeName} numberOfLines={1}>
              {displayName}
            </Text>
          </View>
        )}
        <View style={styles.pipModeTimerBadge}>
          <Text style={styles.pipModeTimerText}>{getStatusText()}</Text>
        </View>
      </View>
    );
  }

  // 2) In-app draggable floating call screen (after user presses Back during a call)
  if (isCallMinimized) {
    if (showVideoLayout) {
      return (
        <Animated.View
          {...floatingPanResponder.panHandlers}
          style={[
            styles.floatingVideoCard,
            { transform: floatingPos.getTranslateTransform() },
          ]}
        >
          {remoteStreamURL && (isVideo || remoteScreenSharing) ? (
            <RTCView
              key={`float-remote-video-${remoteVideoVersion}`}
              streamURL={remoteStreamURL}
              style={styles.floatingVideoFill}
              objectFit={remoteScreenSharing ? 'contain' : 'cover'}
            />
          ) : (
            <View style={styles.floatingAudioFallback}>
              <Image
                source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
                style={styles.floatingVideoAvatar}
              />
            </View>
          )}
          <View style={styles.floatingVideoTopBadge}>
            <Text style={styles.floatingTimerText}>{formatDuration(callDuration)}</Text>
          </View>
          <View style={styles.floatingVideoBottomRow}>
            <Text style={styles.floatingNameText} numberOfLines={1}>
              {displayName}
            </Text>
            <TouchableOpacity
              style={styles.floatingEndBtn}
              onPress={endCall}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons name="call-end" size={14} color="#fff" />
            </TouchableOpacity>
          </View>
        </Animated.View>
      );
    }

    return (
      <View style={styles.floatingAudioBarWrap} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.floatingAudioBar}
          onPress={maximizeCall}
          activeOpacity={0.9}
        >
          <Image
            source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
            style={styles.floatingAudioAvatar}
          />
          <View style={styles.floatingAudioInfo}>
            <Text style={styles.floatingAudioTitle} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.floatingAudioSub}>
              Tap to return to call • {getStatusText()}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.floatingBarActionBtn, isMuted && styles.controlBtnMuted]}
            onPress={toggleMute}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons
              name={isMuted ? 'mic-off' : 'mic'}
              size={18}
              color="#fff"
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.floatingBarActionBtn, styles.endCallBtn]}
            onPress={endCall}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <MaterialIcons name="call-end" size={18} color="#fff" />
          </TouchableOpacity>
        </TouchableOpacity>
      </View>
    );
  }

  const hasExternalAudio = (availableAudioRoutes || []).some(
    (r) => r.id === 'bluetooth' || r.id === 'wired'
  );

  const handleAudioOutputPress = () => {
    if (hasExternalAudio) {
      setShowAudioRouteModal(true);
    } else {
      toggleSpeaker();
    }
  };

  const handleSelectAudioRoute = (routeId) => {
    selectAudioRoute(routeId);
    setShowAudioRouteModal(false);
  };

  const getAudioRouteIconName = (type) => {
    if (type === 'bluetooth') return 'bluetooth';
    if (type === 'wired') return 'headset';
    if (type === 'speaker') return 'volume-high';
    return 'call';
  };

  const handleModalRequestClose = () => {
    if (showAddUserModal) {
      setShowAddUserModal(false);
      return;
    }
    if (showAudioRouteModal) {
      setShowAudioRouteModal(false);
      return;
    }
    if (showReplyModal) {
      setShowReplyModal(false);
      return;
    }
    if (showScreenSharePicker) {
      cancelScreenSharePicker();
      return;
    }
    if (callAccepted) {
      minimizeCall();
    }
  };

  return (
    <Modal
      visible={isCallActive && !isCallMinimized && !isInPipMode}
      animationType="none"
      transparent={false}
      onRequestClose={handleModalRequestClose}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={isIncoming ? '#0c3d35' : '#0b141a'}
      />
      <TouchableWithoutFeedback
        disabled={!callAccepted}
        onPress={handleScreenPress}
      >
        <View style={[styles.container, isIncoming && styles.incomingContainer]}>
        {/* Background / Main View */}
        {isScreenSharing && callAccepted ? (
          /* WhatsApp-style Local Screen Sharing View with Me & User B tiles below */
          <View style={styles.sharingOverlay}>
            {/* Top dark panel: sharing status + Stop sharing pill */}
            <View style={styles.sharingTopCard}>
              <View style={styles.sharingHeader}>
                <MaterialCommunityIcons name="lock" size={14} color="#a8f5c8" />
                <Text style={styles.sharingHeaderText}>End-to-end encrypted</Text>
              </View>
              <View style={styles.sharingCenter}>
                <Text style={styles.sharingTitle}>You're sharing your screen</Text>
                <TouchableOpacity
                  style={styles.stopSharingBtn}
                  onPress={stopScreenShare}
                  activeOpacity={0.85}
                >
                  <Text style={styles.stopSharingBtnText}>Stop sharing</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Bottom side-by-side participant tiles: You (left) & User B (right) */}
            <View style={styles.sharingTilesRow}>
              {/* Me ("You") Tile */}
              <View style={styles.sharingTile}>
                {isVideo && !isCameraOff && localStream?.toURL?.() ? (
                  <RTCView
                    key={`share-local-cam-${localVideoVersion}`}
                    streamURL={localStream.toURL()}
                    style={styles.sharingTileVideo}
                    objectFit="cover"
                    zOrder={1}
                  />
                ) : (
                  <View style={styles.sharingTileFallback}>
                    <Image
                      source={
                        authUser?.user?.profilepic
                          ? { uri: authUser.user.profilepic }
                          : AvatarImg
                      }
                      style={styles.sharingTileAvatar}
                    />
                    <View style={styles.sharingAudioDots}>
                      {[0, 1, 2, 3, 4].map((dot) => (
                        <View
                          key={dot}
                          style={[
                            styles.sharingAudioDot,
                            isMuted && { opacity: 0.3 },
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                )}
                <Text style={styles.sharingTileLabel} numberOfLines={1}>
                  You
                </Text>
              </View>

              {/* User B (Remote) Tile */}
              <View style={styles.sharingTile}>
                {remoteStreamURL &&
                (isVideo ||
                  (remoteStream?.getVideoTracks?.()?.length || 0) > 0) ? (
                  <RTCView
                    key={`share-remote-cam-${remoteVideoVersion}`}
                    streamURL={remoteStreamURL}
                    style={styles.sharingTileVideo}
                    objectFit="cover"
                    zOrder={1}
                  />
                ) : (
                  <View style={styles.sharingTileFallback}>
                    <Image
                      source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
                      style={styles.sharingTileAvatar}
                    />
                  </View>
                )}
                <Text style={styles.sharingTileLabel} numberOfLines={1}>
                  {displayName}
                </Text>
              </View>
            </View>
          </View>
        ) : isGroupCall && callAccepted ? (
          /* Group Call Grid View (shows every participant's video & audio stream) */
          <View style={styles.groupGridContainer}>
            <View style={styles.groupGrid}>
              {/* Local "You" tile */}
              <View
                style={[
                  styles.groupTile,
                  (peers?.length || 0) === 0
                    ? styles.groupTileFull
                    : (peers?.length || 0) === 1
                    ? styles.groupTileHalfVertical
                    : styles.groupTileGridCell,
                ]}
              >
                {isVideo && !isCameraOff && localStreamURL ? (
                  <RTCView
                    key={`group-local-video-${localVideoVersion}`}
                    streamURL={localStreamURL}
                    style={styles.groupTileVideo}
                    objectFit="cover"
                  />
                ) : (
                  <View style={styles.groupTileFallback}>
                    <Image
                      source={
                        authUser?.user?.profilepic
                          ? { uri: authUser.user.profilepic }
                          : AvatarImg
                      }
                      style={styles.groupTileAvatar}
                    />
                  </View>
                )}
                <View style={styles.groupTileLabelWrap}>
                  <Text style={styles.groupTileLabel} numberOfLines={1}>
                    You {isMuted ? '🔇' : ''}
                  </Text>
                </View>
              </View>

              {/* Remote Participants */}
              {(peers || []).map((peer) => {
                const isPeerSharing = !!remoteSharingUsers?.[peer.userId];
                const showPeerVideo =
                  !!peer.streamURL && (isVideo || isPeerSharing);
                return (
                  <View
                    key={peer.peerId || peer.userId}
                    style={[
                      styles.groupTile,
                      (peers?.length || 0) === 1
                        ? styles.groupTileHalfVertical
                        : styles.groupTileGridCell,
                    ]}
                  >
                    {showPeerVideo ? (
                      <RTCView
                        key={`group-remote-${peer.peerId}-${peer.videoVersion || 0}`}
                        streamURL={peer.streamURL}
                        style={styles.groupTileVideo}
                        objectFit={isPeerSharing ? 'contain' : 'cover'}
                      />
                    ) : (
                      <View style={styles.groupTileFallback}>
                        {peer.streamURL ? (
                          /* Keep audio stream mounted even in audio-only group calls */
                          <RTCView
                            streamURL={peer.streamURL}
                            style={styles.hiddenAudioRtcView}
                          />
                        ) : null}
                        <Image
                          source={AvatarImg}
                          style={styles.groupTileAvatar}
                        />
                      </View>
                    )}
                    <View style={styles.groupTileLabelWrap}>
                      <Text style={styles.groupTileLabel} numberOfLines={1}>
                        {peer.name || 'User'}
                        {isPeerSharing ? ' • Sharing' : ''}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : showVideoLayout ? (
          /* Video / Screen Share Call View (tap small PiP to swap local <-> remote) */
          <View style={styles.videoContainer}>
            {/* BIG (Main) Video */}
            {isLocalMain && localStreamURL && (isScreenSharing || (isVideo && !isCameraOff)) ? (
              <RTCView
                key={`main-local-video-${localVideoVersion}`}
                streamURL={localStreamURL}
                style={styles.remoteVideo}
                objectFit={isScreenSharing ? 'contain' : 'cover'}
                zOrder={0}
              />
            ) : remoteStreamURL && (isVideo || remoteScreenSharing) ? (
              <RTCView
                key={`main-remote-video-${remoteVideoVersion}`}
                streamURL={remoteStreamURL}
                style={styles.remoteVideo}
                objectFit={remoteScreenSharing ? 'contain' : 'cover'}
                zOrder={0}
              />
            ) : (
              <View style={styles.remoteVideo}>
                <Image
                  source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
                  style={styles.fullVideoPlaceholder}
                  resizeMode="cover"
                />
                <View style={styles.videoOverlayDark} />
              </View>
            )}

            {remoteScreenSharing && !isLocalMain && (
              <View style={styles.screenShareBadge}>
                <MaterialIcons name="screen-share" size={14} color="#fff" />
                <Text style={styles.screenShareBadgeText}>
                  {remoteSharingName || displayName} is sharing screen
                </Text>
              </View>
            )}

            {/* SMALL (PiP) Video — tap to swap with big video */}
            {isLocalMain ? (
              <TouchableOpacity
                style={styles.localVideoPip}
                activeOpacity={0.85}
                onPress={() => setIsLocalMain(false)}
              >
                {remoteStreamURL && (isVideo || remoteScreenSharing) ? (
                  <RTCView
                    key={`pip-remote-swap-${remoteVideoVersion}`}
                    streamURL={remoteStreamURL}
                    style={styles.pipImage}
                    objectFit={remoteScreenSharing ? 'contain' : 'cover'}
                    zOrder={1}
                  />
                ) : (
                  <Image
                    source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
                    style={styles.pipImage}
                    resizeMode="cover"
                  />
                )}
                <Text style={styles.pipText} numberOfLines={1}>
                  {displayName}
                </Text>
              </TouchableOpacity>
            ) : (
              localStreamURL && (isScreenSharing || (isVideo && !isCameraOff)) && (
                <TouchableOpacity
                  style={styles.localVideoPip}
                  activeOpacity={0.85}
                  onPress={() => setIsLocalMain(true)}
                >
                  <RTCView
                    key={`pip-local-swap-${localVideoVersion}`}
                    streamURL={localStreamURL}
                    style={styles.pipImage}
                    objectFit={isScreenSharing ? 'contain' : 'cover'}
                    zOrder={1}
                  />
                  <Text style={styles.pipText}>{isScreenSharing ? 'Screen' : 'You'}</Text>
                </TouchableOpacity>
              )
            )}
          </View>
        ) : (
          /* Audio Call View */
          <View style={styles.audioBackground}>
            {/* End to End Encrypted Header */}
            <View style={styles.encryptionHeader}>
              <MaterialCommunityIcons name="lock" size={14} color="#25d366" />
              <Text style={styles.encryptionText}>End-to-end encrypted</Text>
            </View>

            {/* User Avatar with Pulse Effect */}
            <Animated.View
              style={[
                styles.avatarPulseWrapper,
                !callAccepted && { transform: [{ scale: pulseAnim }] },
              ]}
            >
              <Image
                source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
                style={styles.callAvatar}
              />
            </Animated.View>

            <Text style={styles.callerName} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.callStatus}>{getStatusText()}</Text>
          </View>
        )}

        {/* Top Back/Minimize Button (Audio Call accepted) */}
        {callAccepted && !showVideoLayout && !isScreenSharing && (
          <Animated.View
            pointerEvents={effectiveControlsVisible ? 'auto' : 'none'}
            style={[styles.audioBackBtnWrap, { opacity: controlsOpacity }]}
          >
            <TouchableOpacity
              style={styles.backMinimizeBtn}
              onPress={minimizeCall}
              activeOpacity={0.75}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="chevron-back" size={26} color="#fff" />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Video Mode Top Bar (when accepted) */}
        {isVideo && callAccepted && !isScreenSharing && (
          <Animated.View
            pointerEvents={effectiveControlsVisible ? 'auto' : 'none'}
            style={[styles.videoTopBar, { opacity: controlsOpacity }]}
          >
            <TouchableOpacity
              style={styles.backMinimizeBtn}
              onPress={minimizeCall}
              activeOpacity={0.75}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="chevron-back" size={26} color="#fff" />
            </TouchableOpacity>
            <View style={styles.videoTopTextWrap}>
              <Text style={styles.videoCallerName} numberOfLines={1}>{displayName}</Text>
              <Text style={styles.videoTimer}>{formatDuration(callDuration)}</Text>
            </View>
          </Animated.View>
        )}

        {/* Bottom Control Bar */}
        <Animated.View
          pointerEvents={effectiveControlsVisible ? 'auto' : 'none'}
          style={[
            styles.controlsContainer,
            shouldFadeControls && { opacity: controlsOpacity },
          ]}
        >
          {isIncoming ? (
            /* WhatsApp-style Incoming Call Controls */
            <View style={styles.incomingWrapper}>
              {/* Animated double upward chevrons */}
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.chevronsContainer,
                  {
                    opacity: hintOpacity,
                    transform: [{ translateY: chevronTranslateY }],
                  },
                ]}
              >
                <Animated.View style={{ opacity: topChevronOpacity, marginBottom: -14 }}>
                  <Ionicons name="chevron-up" size={26} color="#b7d4ce" />
                </Animated.View>
                <Animated.View style={{ opacity: bottomChevronOpacity }}>
                  <Ionicons name="chevron-up" size={26} color="#b7d4ce" />
                </Animated.View>
              </Animated.View>

              <View style={styles.incomingActions}>
                {/* Left: Reject / Decline */}
                <TouchableOpacity
                  style={styles.sideCircleBtn}
                  onPress={rejectCall}
                  activeOpacity={0.75}
                >
                  <MaterialIcons name="call-end" size={26} color="#f15c6d" />
                </TouchableOpacity>

                {/* Center: Swipe up to accept */}
                <Animated.View
                  {...panResponder.panHandlers}
                  style={[
                    styles.swipeAcceptBtn,
                    { transform: [{ translateY: swipeY }] },
                  ]}
                >
                  <MaterialIcons
                    name={isVideo ? 'videocam' : 'call'}
                    size={30}
                    color="#ffffff"
                  />
                </Animated.View>

                {/* Right: Quick reply message */}
                <TouchableOpacity
                  style={styles.sideCircleBtn}
                  onPress={() => setShowReplyModal(true)}
                  activeOpacity={0.75}
                >
                  <MaterialIcons name="chat" size={22} color="#ffffff" />
                </TouchableOpacity>
              </View>

              <Animated.Text style={[styles.swipeHintText, { opacity: hintOpacity }]}>
                Swipe up to accept
              </Animated.Text>
            </View>
          ) : (
            /* Active / Outgoing Call Controls */
            <View style={styles.activeCallControls}>
              {/* Speaker / Audio Output Switcher (Bluetooth, Earphones, Phone, Speaker) */}
              <TouchableOpacity
                style={[
                  styles.controlBtn,
                  (isSpeakerOn || audioRoute === 'bluetooth' || audioRoute === 'wired') &&
                    styles.controlBtnActive,
                ]}
                onPress={handleAudioOutputPress}
                activeOpacity={0.8}
              >
                {audioRoute === 'bluetooth' ? (
                  <Ionicons name="bluetooth" size={22} color="#0b141a" />
                ) : audioRoute === 'wired' ? (
                  <Ionicons name="headset" size={21} color="#0b141a" />
                ) : (
                  <Image
                    source={CallOnSpeakerIcon}
                    style={[
                      styles.controlBtnIcon,
                      { tintColor: isSpeakerOn ? '#0b141a' : '#fff' },
                    ]}
                    resizeMode="contain"
                  />
                )}
              </TouchableOpacity>

              {/* Video Toggle (video call) OR Switch-to-Video Request (audio call) */}
              {isVideo ? (
                <TouchableOpacity
                  style={[styles.controlBtn, isCameraOff && styles.controlBtnActive]}
                  onPress={toggleCamera}
                >
                  <Image
                    source={isCameraOff ? VideocallOffIcon : VideocallIcon}
                    style={[styles.controlBtnIcon, { tintColor: isCameraOff ? '#ef4444' : '#fff' }]}
                    resizeMode="contain"
                  />
                </TouchableOpacity>
              ) : callAccepted ? (
                <TouchableOpacity
                  style={styles.controlBtn}
                  onPress={requestVideoSwitch}
                  activeOpacity={0.8}
                >
                  <Image
                    source={VideocallIcon}
                    style={[styles.controlBtnIcon, { tintColor: '#fff' }]}
                    resizeMode="contain"
                  />
                </TouchableOpacity>
              ) : null}

              {/* Mute / Unmute Mic Toggle */}
              <TouchableOpacity
                style={[styles.controlBtn, isMuted && styles.controlBtnMuted]}
                onPress={toggleMute}
              >
                <Image
                  source={isMuted ? MuteMicIcon : MicOpenIcon}
                  style={styles.micControlIcon}
                  resizeMode="contain"
                />
              </TouchableOpacity>

              {/* Switch Camera (if video call) */}
              {isVideo && (
                <TouchableOpacity style={styles.controlBtn} onPress={toggleFrontCamera}>
                  <Ionicons name="camera-reverse-outline" size={22} color="#fff" />
                </TouchableOpacity>
              )}

              {/* Screen Share Toggle */}
              {callAccepted && (
                <TouchableOpacity
                  style={[styles.controlBtn, isScreenSharing && styles.controlBtnScreenShare]}
                  onPress={startScreenShare}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name={isScreenSharing ? 'stop-screen-share' : 'screen-share'}
                    size={22}
                    color="#fff"
                  />
                </TouchableOpacity>
              )}

              {/* Add User to Call (max 6) */}
              <TouchableOpacity
                style={[styles.controlBtn, isCallFull && styles.controlBtnDisabled]}
                onPress={handleOpenAddUser}
                activeOpacity={0.8}
              >
                <Ionicons name="person-add-outline" size={22} color="#fff" />
              </TouchableOpacity>

              {/* End Call / Cancel Button */}
              <TouchableOpacity
                style={[styles.controlBtn, styles.endCallBtn]}
                onPress={endCall}
                activeOpacity={0.8}
              >
                <Image source={CallCancelIcon} style={styles.endCallIcon} resizeMode="contain" />
              </TouchableOpacity>
            </View>
          )}
        </Animated.View>

        {/* Quick Reply Message Modal (Decline with message) */}
        <Modal
          visible={showReplyModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowReplyModal(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.addUserOverlay}
          >
            <View style={styles.addUserSheet}>
              <View style={styles.addUserHeader}>
                <Text style={styles.addUserTitle}>Reply with message</Text>
                <TouchableOpacity
                  onPress={() => setShowReplyModal(false)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={24} color="#fff" />
                </TouchableOpacity>
              </View>

              {QUICK_REPLIES.map((reply) => (
                <TouchableOpacity
                  key={reply}
                  style={styles.quickReplyRow}
                  onPress={() => handleSendQuickReply(reply)}
                  disabled={sendingReply}
                  activeOpacity={0.7}
                >
                  <Text style={styles.quickReplyText}>{reply}</Text>
                </TouchableOpacity>
              ))}

              <View style={styles.customReplyRow}>
                <TextInput
                  style={styles.customReplyInput}
                  placeholder="Write a custom reply..."
                  placeholderTextColor="#8696a0"
                  value={customReply}
                  onChangeText={setCustomReply}
                  editable={!sendingReply}
                  returnKeyType="send"
                  onSubmitEditing={() => handleSendQuickReply(customReply)}
                />
                <TouchableOpacity
                  style={[
                    styles.customReplySendBtn,
                    (!customReply.trim() || sendingReply) && { opacity: 0.5 },
                  ]}
                  onPress={() => handleSendQuickReply(customReply)}
                  disabled={!customReply.trim() || sendingReply}
                  activeOpacity={0.8}
                >
                  {sendingReply ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Ionicons name="send" size={18} color="#fff" />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Incoming Switch-to-Video Request Modal */}
        <Modal
          visible={!!incomingVideoSwitch}
          transparent
          animationType="fade"
          onRequestClose={declineVideoSwitch}
        >
          <View style={styles.screenShareModalOverlay}>
            <View style={styles.screenShareModalCard}>
              <View style={styles.screenShareModalIconWrap}>
                <MaterialIcons name="videocam" size={28} color="#25d366" />
              </View>
              <Text style={styles.screenShareModalTitle}>
                Switch to video call?
              </Text>
              <Text style={styles.screenShareModalDesc}>
                {incomingVideoSwitch?.fromName || displayName} wants to switch this audio call to a video call.
              </Text>
              <View style={styles.screenShareModalActions}>
                <TouchableOpacity
                  style={styles.screenShareCancelBtn}
                  onPress={declineVideoSwitch}
                  activeOpacity={0.8}
                >
                  <Text style={styles.screenShareCancelText}>DECLINE</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.screenShareStartBtn, { backgroundColor: '#25d366' }]}
                  onPress={acceptVideoSwitch}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.screenShareStartText, { color: '#0b141a' }]}>
                    ACCEPT
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Screen Share Confirmation Modal (WhatsApp-style dialog) */}
        <Modal
          visible={!!showScreenSharePicker}
          transparent
          animationType="fade"
          onRequestClose={cancelScreenSharePicker}
        >
          <View style={styles.screenShareModalOverlay}>
            <View style={styles.screenShareModalCard}>
              <View style={styles.screenShareModalIconWrap}>
                <MaterialIcons name="cast" size={26} color="#9eb4d6" />
              </View>
              <Text style={styles.screenShareModalTitle}>
                Start recording or casting?
              </Text>
              <Text style={styles.screenShareModalDesc}>
                Your entire screen will be visible to everyone in this call while sharing, including passwords, notifications, photos, and messages.
              </Text>

              <View style={styles.screenShareModalActions}>
                <TouchableOpacity
                  style={styles.screenShareCancelBtn}
                  onPress={cancelScreenSharePicker}
                  activeOpacity={0.8}
                >
                  <Text style={styles.screenShareCancelText}>CANCEL</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.screenShareStartBtn}
                  onPress={() => confirmScreenShare(true)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.screenShareStartText}>START NOW</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Audio Output Switcher Modal (Bluetooth / Earphones / Phone / Speaker) */}
        <Modal
          visible={showAudioRouteModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowAudioRouteModal(false)}
        >
          <TouchableWithoutFeedback onPress={() => setShowAudioRouteModal(false)}>
            <View style={styles.addUserOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.addUserSheet}>
                  <View style={styles.addUserHeader}>
                    <Text style={styles.addUserTitle}>Audio output</Text>
                    <TouchableOpacity
                      onPress={() => setShowAudioRouteModal(false)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="close" size={24} color="#fff" />
                    </TouchableOpacity>
                  </View>

                  {(availableAudioRoutes || []).map((route) => {
                    const isActive = audioRoute === route.id;
                    return (
                      <TouchableOpacity
                        key={route.id}
                        style={[
                          styles.audioRouteRow,
                          isActive && styles.audioRouteRowActive,
                        ]}
                        onPress={() => handleSelectAudioRoute(route.id)}
                        activeOpacity={0.75}
                      >
                        <View
                          style={[
                            styles.audioRouteIconWrap,
                            isActive && styles.audioRouteIconWrapActive,
                          ]}
                        >
                          <Ionicons
                            name={getAudioRouteIconName(route.type)}
                            size={20}
                            color={isActive ? '#0b141a' : '#fff'}
                          />
                        </View>
                        <Text
                          style={[
                            styles.audioRouteLabel,
                            isActive && styles.audioRouteLabelActive,
                          ]}
                          numberOfLines={1}
                        >
                          {route.label}
                        </Text>
                        {isActive && (
                          <Ionicons name="checkmark-circle" size={22} color="#25d366" />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Add User Picker Modal (Max 6 participants) */}
        <Modal
          visible={showAddUserModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowAddUserModal(false)}
        >
          <View style={styles.addUserOverlay}>
            <View style={styles.addUserSheet}>
              <View style={styles.addUserHeader}>
                <Text style={styles.addUserTitle}>
                  Add to call ({participantCount}/{maxCallParticipants || 6})
                </Text>
                <TouchableOpacity
                  onPress={() => setShowAddUserModal(false)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="close" size={24} color="#fff" />
                </TouchableOpacity>
              </View>

              {availableUsers.length === 0 ? (
                <View style={styles.emptyUsersBox}>
                  <Text style={styles.emptyUsersText}>No more users available to add</Text>
                </View>
              ) : (
                <FlatList
                  data={availableUsers}
                  keyExtractor={(item) => item._id}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.addUserRow}
                      onPress={() => handleInviteUser(item)}
                      activeOpacity={0.7}
                    >
                      <Image
                        source={item.profilepic ? { uri: item.profilepic } : AvatarImg}
                        style={styles.addUserAvatar}
                      />
                      <Text style={styles.addUserName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <View style={styles.addBadge}>
                        <Ionicons name="add" size={18} color="#fff" />
                      </View>
                    </TouchableOpacity>
                  )}
                />
              )}
            </View>
          </View>
        </Modal>
        {isCallActive && <Toast />}
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  fullScreenOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0b141a',
    zIndex: 9999,
    elevation: 9999,
  },
  container: {
    flex: 1,
    backgroundColor: '#0b141a',
    justifyContent: 'space-between',
  },
  audioBackBtnWrap: {
    position: 'absolute',
    top: 46,
    left: 16,
    zIndex: 30,
  },
  backMinimizeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Native OS Picture-in-Picture view
  pipModeContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0c3d35',
    zIndex: 10000,
    elevation: 10000,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pipModeFullVideo: {
    width: '100%',
    height: '100%',
  },
  pipModeAudioBody: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  pipModeAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    marginBottom: 6,
    borderWidth: 2,
    borderColor: '#25d366',
  },
  pipModeName: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  pipModeTimerBadge: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  pipModeTimerText: {
    color: '#25d366',
    fontSize: 10,
    fontWeight: '700',
  },
  // In-app draggable floating video card
  floatingVideoCard: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 124,
    height: 184,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#111b21',
    borderWidth: 2,
    borderColor: '#25d366',
    zIndex: 9998,
    elevation: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
  },
  floatingVideoFill: {
    width: '100%',
    height: '100%',
  },
  floatingAudioFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0c3d35',
  },
  floatingVideoAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  floatingVideoTopBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  floatingTimerText: {
    color: '#25d366',
    fontSize: 10,
    fontWeight: '700',
  },
  floatingVideoBottomRow: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  floatingNameText: {
    flex: 1,
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
    marginRight: 4,
  },
  floatingEndBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#ef4444',
    justifyContent: 'center',
    alignItems: 'center',
  },
  // In-app floating audio call bar (WhatsApp style)
  floatingAudioBarWrap: {
    position: 'absolute',
    top: 44,
    left: 12,
    right: 12,
    zIndex: 9998,
    elevation: 24,
  },
  floatingAudioBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0c3d35',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#25d366',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 16,
  },
  floatingAudioAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: 10,
  },
  floatingAudioInfo: {
    flex: 1,
    marginRight: 8,
  },
  floatingAudioTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  floatingAudioSub: {
    color: '#a8f5c8',
    fontSize: 11,
    marginTop: 1,
  },
  floatingBarActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  incomingContainer: {
    backgroundColor: '#0c3d35',
  },
  audioBackground: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 60,
  },
  encryptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#102820',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 40,
  },
  encryptionText: {
    color: '#a8f5c8',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  avatarPulseWrapper: {
    marginBottom: 24,
    shadowColor: '#25d366',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 10,
  },
  callAvatar: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 3,
    borderColor: '#1f2c34',
  },
  callerName: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  callStatus: {
    color: '#8696a0',
    fontSize: 16,
    fontWeight: '500',
  },
  videoContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  remoteVideo: {
    width: '100%',
    height: '100%',
  },
  fullVideoPlaceholder: {
    width: '100%',
    height: '100%',
  },
  videoOverlayDark: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  screenShareBadge: {
    position: 'absolute',
    top: 100,
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22, 163, 74, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    zIndex: 20,
  },
  screenShareBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 6,
  },
  controlBtnScreenShare: {
    backgroundColor: '#16a34a',
  },
  sharingOverlay: {
    flex: 1,
    backgroundColor: '#000000',
    paddingBottom: 108,
  },
  sharingTopCard: {
    flex: 1,
    backgroundColor: '#2b2b2b',
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    paddingTop: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  sharingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  sharingHeaderText: {
    color: '#d1d5db',
    fontSize: 11.5,
    fontWeight: '500',
    marginLeft: 5,
  },
  sharingCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 16,
  },
  sharingTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 14,
    textAlign: 'center',
  },
  stopSharingBtn: {
    backgroundColor: '#f87171',
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  stopSharingBtnText: {
    color: '#111827',
    fontSize: 13.5,
    fontWeight: '600',
  },
  sharingTilesRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 10,
  },
  sharingTile: {
    flex: 1,
    aspectRatio: 1,
    maxWidth: 156,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#182229',
  },
  sharingTileVideo: {
    width: '100%',
    height: '100%',
  },
  sharingTileFallback: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  sharingTileAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: '#2a3942',
  },
  sharingAudioDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  sharingAudioDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#d1d5db',
  },
  sharingTileLabel: {
    position: 'absolute',
    top: 8,
    left: 10,
    right: 10,
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  screenShareModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  screenShareModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#2d2e32',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
  },
  screenShareModalIconWrap: {
    marginBottom: 14,
  },
  screenShareModalTitle: {
    color: '#f3f4f6',
    fontSize: 20,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 10,
  },
  screenShareModalDesc: {
    color: '#b0b5bd',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 18,
  },
  screenShareOptionRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#36383d',
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
  },
  screenShareOptionRowActive: {
    backgroundColor: '#3c4352',
    borderColor: '#9eb4d6',
  },
  screenShareOptionText: {
    flex: 1,
    color: '#d1d5db',
    fontSize: 15,
    fontWeight: '500',
    marginLeft: 12,
  },
  screenShareOptionTextActive: {
    color: '#ffffff',
  },
  screenShareModalActions: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    gap: 12,
  },
  screenShareCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#7b808a',
    borderRadius: 22,
    paddingVertical: 11,
    alignItems: 'center',
  },
  screenShareCancelText: {
    color: '#d1d5db',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  screenShareStartBtn: {
    flex: 1,
    backgroundColor: '#d9e3f5',
    borderRadius: 22,
    paddingVertical: 11,
    alignItems: 'center',
  },
  screenShareStartText: {
    color: '#1b1d21',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  localVideoPip: {
    position: 'absolute',
    top: 60,
    right: 20,
    width: 100,
    height: 150,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#25d366',
    backgroundColor: '#1f2c34',
  },
  pipImage: {
    width: '100%',
    height: '100%',
  },
  pipText: {
    position: 'absolute',
    bottom: 4,
    right: 6,
    color: '#fff',
    fontSize: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  videoTopBar: {
    position: 'absolute',
    top: 46,
    left: 16,
    maxWidth: '68%',
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 20,
  },
  videoTopTextWrap: {
    marginLeft: 10,
    flexShrink: 1,
  },
  videoCallerName: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  videoTimer: {
    color: '#25d366',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  flipBtn: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 10,
    borderRadius: 25,
  },
  controlsContainer: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    zIndex: 999,
    elevation: 20,
  },
  incomingWrapper: {
    alignItems: 'center',
  },
  chevronsContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  incomingActions: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  sideCircleBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(11, 20, 26, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  swipeAcceptBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#25d366',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 10,
  },
  swipeHintText: {
    color: '#a8c2bd',
    fontSize: 13,
    fontWeight: '500',
    marginTop: 18,
    letterSpacing: 0.2,
  },
  quickReplyRow: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#2a3942',
  },
  quickReplyText: {
    color: '#e9edef',
    fontSize: 15,
  },
  customReplyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  customReplyInput: {
    flex: 1,
    backgroundColor: '#2a3942',
    color: '#fff',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    marginRight: 10,
  },
  customReplySendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeCallControls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#1f2c34',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 36,
  },
  controlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2a3942',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlBtnDisabled: {
    opacity: 0.45,
  },
  controlBtnActive: {
    backgroundColor: '#ffffff',
  },
  controlBtnMuted: {
    backgroundColor: '#ef4444',
  },
  controlBtnIcon: {
    width: 22,
    height: 22,
  },
  micControlIcon: {
    width: 22,
    height: 22,
    tintColor: '#ffffff',
  },
  endCallBtn: {
    backgroundColor: '#ef4444',
  },
  endCallIcon: {
    width: 24,
    height: 24,
    tintColor: '#ffffff',
  },
  addUserOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  addUserSheet: {
    backgroundColor: '#1f2c34',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    maxHeight: height * 0.55,
  },
  addUserHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2a3942',
  },
  addUserTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },
  addUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  addUserAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 12,
  },
  addUserName: {
    flex: 1,
    color: '#fff',
    fontSize: 15,
    fontWeight: '500',
  },
  addBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyUsersBox: {
    paddingVertical: 30,
    alignItems: 'center',
  },
  emptyUsersText: {
    color: '#8696a0',
    fontSize: 14,
  },
  audioRouteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    marginBottom: 6,
  },
  audioRouteRowActive: {
    backgroundColor: 'rgba(37, 211, 102, 0.14)',
  },
  audioRouteIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#2a3942',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  audioRouteIconWrapActive: {
    backgroundColor: '#25d366',
  },
  audioRouteLabel: {
    flex: 1,
    color: '#e9edef',
    fontSize: 15,
    fontWeight: '500',
  },
  audioRouteLabelActive: {
    color: '#25d366',
    fontWeight: '700',
  },
  groupGridContainer: {
    flex: 1,
    backgroundColor: '#0b141a',
    paddingTop: 96,
    paddingBottom: 120,
    paddingHorizontal: 8,
  },
  groupGrid: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignContent: 'center',
    gap: 8,
  },
  groupTile: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#1f2c34',
    position: 'relative',
  },
  groupTileFull: {
    width: '100%',
    height: '100%',
  },
  groupTileHalfVertical: {
    width: '100%',
    height: '48.5%',
  },
  groupTileGridCell: {
    width: '48.5%',
    height: '32%',
  },
  groupTileVideo: {
    width: '100%',
    height: '100%',
  },
  groupTileFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#18242b',
  },
  groupTileAvatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#25d366',
  },
  hiddenAudioRtcView: {
    width: 1,
    height: 1,
    opacity: 0,
    position: 'absolute',
  },
  groupTileLabelWrap: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    alignSelf: 'flex-start',
  },
  groupTileLabel: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0,0,0,0.65)',
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: 'hidden',
  },
  noAnswerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  noAnswerCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#1f2c34',
    borderRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2a3942',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 20,
  },
  noAnswerAvatarWrap: {
    position: 'relative',
    marginBottom: 16,
  },
  noAnswerAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: '#2a3942',
  },
  noAnswerAvatarFallback: {
    backgroundColor: '#2a3942',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noAnswerIconBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ef4444',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
    borderColor: '#1f2c34',
  },
  noAnswerTitle: {
    color: '#e9edef',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  noAnswerSubtitle: {
    color: '#8696a0',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  noAnswerActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  noAnswerCloseBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#2a3942',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noAnswerCloseText: {
    color: '#e9edef',
    fontSize: 14,
    fontWeight: '600',
  },
  noAnswerRetryBtn: {
    flex: 1.25,
    flexDirection: 'row',
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#25d366',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noAnswerRetryText: {
    color: '#0b141a',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default CallModal;
