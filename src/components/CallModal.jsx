import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Dimensions,
  StatusBar,
  FlatList,
} from 'react-native';
import { useCall } from '../context/CallContext';
import { useAuth } from '../context/Authprovider';
import useConversation from '../zustand/useConversation';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

import { RTCView } from 'react-native-webrtc';

const { width, height } = Dimensions.get('window');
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
    isFrontCamera,
    callDuration,
    formatDuration,
    isCallActive,
    localStreamURL,
    remoteStreamURL,
    answerCall,
    rejectCall,
    endCall,
    inviteUserToCall,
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
      Animated.loop(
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
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isCallActive]);

  if (!isCallActive) return null;

  const isIncoming = !callAccepted && !!call?.isReceivingCall && !isCalling;
  const isOutgoing = isCalling && !callAccepted;
  const isVideo = callType === 'video';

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

  return (
    <Modal visible={isCallActive} animationType="slide" transparent={false}>
      <StatusBar barStyle="light-content" backgroundColor="#0b141a" />
      <View style={styles.container}>
        {/* Background / Main View */}
        {isVideo && callAccepted ? (
          /* Video Call View */
          <View style={styles.videoContainer}>
            {remoteStreamURL ? (
              <RTCView
                streamURL={remoteStreamURL}
                style={styles.remoteVideo}
                objectFit="cover"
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

            {/* Local Video Pip */}
            {localStreamURL && !isCameraOff && (
              <View style={styles.localVideoPip}>
                <RTCView
                  streamURL={localStreamURL}
                  style={styles.pipImage}
                  objectFit="cover"
                  zOrder={1}
                />
                <Text style={styles.pipText}>You</Text>
              </View>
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

        {/* Video Mode Top Bar (when accepted) */}
        {isVideo && callAccepted && (
          <View style={styles.videoTopBar}>
            <Text style={styles.videoCallerName} numberOfLines={1}>{displayName}</Text>
            <Text style={styles.videoTimer}>{formatDuration(callDuration)}</Text>
          </View>
        )}

        {/* Bottom Control Bar */}
        <View style={styles.controlsContainer}>
          {isIncoming ? (
            /* Incoming Call Actions */
            <View style={styles.incomingActions}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.declineBtn]}
                onPress={rejectCall}
                activeOpacity={0.8}
              >
                <Image source={CallCancelIcon} style={styles.actionIconImage} resizeMode="contain" />
                <Text style={styles.btnLabel}>Decline</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.acceptBtn]}
                onPress={answerCall}
                activeOpacity={0.8}
              >
                <Image
                  source={isVideo ? VideocallIcon : TelephoneIcon}
                  style={styles.acceptBtnIcon}
                  resizeMode="contain"
                />
                <Text style={styles.btnLabel}>Accept</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Active / Outgoing Call Controls */
            <View style={styles.activeCallControls}>
              {/* Speaker Toggle */}
              <TouchableOpacity
                style={[styles.controlBtn, isSpeakerOn && styles.controlBtnActive]}
                onPress={toggleSpeaker}
              >
                <Image
                  source={CallOnSpeakerIcon}
                  style={[styles.controlBtnIcon, { tintColor: isSpeakerOn ? '#0b141a' : '#fff' }]}
                  resizeMode="contain"
                />
              </TouchableOpacity>

              {/* Video Toggle (if video call) */}
              {isVideo && (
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
              )}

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
        </View>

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
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0b141a',
    justifyContent: 'space-between',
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
    top: 50,
    left: 20,
    maxWidth: '65%',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'flex-start',
    zIndex: 20,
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
  incomingActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  actionBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },
  declineBtn: {
    backgroundColor: '#ef4444',
  },
  acceptBtn: {
    backgroundColor: '#22c55e',
  },
  actionIconImage: {
    width: 32,
    height: 32,
    tintColor: '#ffffff',
  },
  acceptBtnIcon: {
    width: 32,
    height: 32,
    tintColor: '#ffffff',
  },
  btnLabel: {
    color: '#fff',
    fontSize: 12,
    marginTop: 4,
    fontWeight: '600',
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
});

export default CallModal;
