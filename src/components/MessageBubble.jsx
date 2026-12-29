import React, { useMemo, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Vibration,
} from 'react-native';
import { useAuth } from '../context/Authprovider';
import useConversation from '../zustand/useConversation';
import { useSocketContext } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';

const AvatarImg = require('../assets/avatar.jpg');
const SingleTickIcon = require('../assets/Singletick.png');
const DoubleTickIcon = require('../assets/doubletick.png');

const SWIPE_REPLY_THRESHOLD = 52;
const MAX_SWIPE_DISTANCE = 72;

const MessageBubble = ({
  message,
  onMediaPress,
  isSelected = false,
  isSelectionMode = false,
  isHighlighted = false,
  isPinned = false,
  onSelect,
  onReply,
  onForward,
  onReplyPress,
}) => {
  const [authUser] = useAuth();
  const { selectedConversation } = useConversation();
  const { onlineUsers } = useSocketContext();
  const { colors, isDark } = useTheme();

  const translateX = useRef(new Animated.Value(0)).current;
  const didTriggerHaptic = useRef(false);

  const itsMe = message.senderId === authUser?.user?._id;
  const isGroup = selectedConversation?.isGroup;
  let senderInfo = null;

  if (isGroup && !itsMe && selectedConversation?.members) {
    senderInfo = selectedConversation.members.find(
      (member) => member._id?.toString() === message.senderId?.toString()
    );
  }

  const createdAt = new Date(message.createdAt || Date.now());
  const formattedTime = createdAt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const isDeleted =
    message.isDeletedForEveryone ||
    message.message === '[This message was deleted]' ||
    message.message === '[Message deleted]';

  const isMedia =
    !isDeleted &&
    ((message.messageType === 'image' && message.message?.startsWith('data:image')) ||
      (message.messageType === 'video' && message.message?.startsWith('data:video')));

  // Delivery & Read Logic
  const receiverId = isGroup ? null : selectedConversation?._id || message.receiverId;
  const isReceiverOnline =
    receiverId &&
    (onlineUsers || []).some((id) => id?.toString() === receiverId?.toString());
  const isRead = message.isRead || message.status === 'read';
  const isDelivered = isRead || message.status === 'delivered' || isReceiverOnline || isGroup;

  // Keep latest callbacks accessible inside PanResponder without recreating it
  const latestRef = useRef({ isDeleted, isSelectionMode, onReply, message });
  latestRef.current = { isDeleted, isSelectionMode, onReply, message };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          const { isDeleted: del, isSelectionMode: sel } = latestRef.current;
          if (del || sel) return false;
          // Capture clear left-to-right horizontal swipes anywhere on the message line
          // (including directly on top of the bubble or image/video)
          return (
            gestureState.dx > 10 &&
            Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.3
          );
        },
        onMoveShouldSetPanResponder: (_, gestureState) => {
          const { isDeleted: del, isSelectionMode: sel } = latestRef.current;
          if (del || sel) return false;
          return (
            gestureState.dx > 10 &&
            Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.3
          );
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dx <= 0) {
            translateX.setValue(0);
            return;
          }
          const damped = Math.min(gestureState.dx * 0.8, MAX_SWIPE_DISTANCE);
          translateX.setValue(damped);

          if (damped >= SWIPE_REPLY_THRESHOLD && !didTriggerHaptic.current) {
            didTriggerHaptic.current = true;
            try {
              Vibration.vibrate(15);
            } catch (_) {}
          } else if (damped < SWIPE_REPLY_THRESHOLD && didTriggerHaptic.current) {
            didTriggerHaptic.current = false;
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          const shouldReply =
            gestureState.dx * 0.8 >= SWIPE_REPLY_THRESHOLD ||
            didTriggerHaptic.current;
          didTriggerHaptic.current = false;

          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
            speed: 20,
          }).start();

          if (shouldReply && latestRef.current.onReply && !latestRef.current.isDeleted) {
            latestRef.current.onReply(latestRef.current.message);
          }
        },
        onPanResponderTerminate: () => {
          didTriggerHaptic.current = false;
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [translateX]
  );

  const replyIconOpacity = translateX.interpolate({
    inputRange: [0, 18, SWIPE_REPLY_THRESHOLD],
    outputRange: [0, 0.4, 1],
    extrapolate: 'clamp',
  });

  const replyIconScale = translateX.interpolate({
    inputRange: [0, SWIPE_REPLY_THRESHOLD, MAX_SWIPE_DISTANCE],
    outputRange: [0.5, 1, 1.12],
    extrapolate: 'clamp',
  });

  const handleRowPress = () => {
    if (isSelectionMode && !isDeleted && onSelect) {
      onSelect(message);
    }
  };

  const handleLongPress = () => {
    if (!isDeleted && onSelect) {
      onSelect(message);
    }
  };

  const renderReplyPreview = () => {
    if (isDeleted || !message.replyTo?.messageId) return null;

    const reply = message.replyTo;
    const isReplyMine = reply.senderId?.toString() === authUser?.user?._id?.toString();
    const replySenderLabel = isReplyMine ? 'You' : reply.senderName || 'Message';
    const replySnippet =
      reply.messageType === 'image'
        ? 'Photo'
        : reply.messageType === 'video'
        ? 'Video'
        : reply.message || '';

    const replyAccentColor = isReplyMine
      ? (isDark ? '#25d366' : '#008069')
      : (isDark ? '#53bdeb' : '#0284c7');

    const replyQuoteBg = isDark
      ? (itsMe ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.06)')
      : (itsMe ? 'rgba(0,0,0,0.06)' : 'rgba(0,0,0,0.05)');

    return (
      <TouchableOpacity
        style={[
          styles.replyQuoteBox,
          {
            backgroundColor: replyQuoteBg,
            borderLeftColor: replyAccentColor,
          },
        ]}
        activeOpacity={0.7}
        onPress={() => onReplyPress && onReplyPress(reply.messageId)}
      >
        <Text
          style={[
            styles.replyQuoteSender,
            { color: replyAccentColor },
          ]}
          numberOfLines={1}
        >
          {replySenderLabel}
        </Text>
        <View style={styles.replyQuoteRow}>
          {reply.messageType === 'image' && (
            <Ionicons
              name="image"
              size={13}
              color={colors.textSecondary}
              style={{ marginRight: 4 }}
            />
          )}
          {reply.messageType === 'video' && (
            <Ionicons
              name="videocam"
              size={13}
              color={colors.textSecondary}
              style={{ marginRight: 4 }}
            />
          )}
          <Text
            style={[styles.replyQuoteText, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {replySnippet}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderContent = () => {
    if (isDeleted) {
      return (
        <View style={styles.deletedContainer}>
          <MaterialIcons
            name="block"
            size={14}
            color={colors.textSecondary}
            style={{ marginRight: 4 }}
          />
          <Text style={[styles.deletedText, { color: colors.textSecondary }]}>
            This message was deleted
          </Text>
        </View>
      );
    }

    if (message.messageType === 'image' && message.message?.startsWith('data:image')) {
      return (
        <TouchableOpacity
          onPress={() => {
            if (isSelectionMode && onSelect) {
              onSelect(message);
            } else if (onMediaPress) {
              onMediaPress(message.message, 'image');
            }
          }}
          onLongPress={handleLongPress}
          activeOpacity={0.9}
        >
          <Image
            source={{ uri: message.message }}
            style={styles.messageImage}
            resizeMode="cover"
          />
        </TouchableOpacity>
      );
    }

    if (message.messageType === 'video' && message.message?.startsWith('data:video')) {
      return (
        <TouchableOpacity
          style={styles.videoPreview}
          onPress={() => {
            if (isSelectionMode && onSelect) {
              onSelect(message);
            } else if (onMediaPress) {
              onMediaPress(message.message, 'video');
            }
          }}
          onLongPress={handleLongPress}
          activeOpacity={0.9}
        >
          <View style={styles.playIconContainer}>
            <Ionicons name="play" size={32} color="#fff" />
          </View>
          <Text style={styles.videoLabel}>Video</Text>
        </TouchableOpacity>
      );
    }

    return <Text style={[styles.text, { color: colors.text }]}>{message.message}</Text>;
  };

  const renderInlineForwardBtn = () => {
    if (!isMedia || isSelectionMode || !onForward) return null;
    return (
      <TouchableOpacity
        style={[
          styles.inlineForwardBtn,
          { backgroundColor: colors.surface },
          itsMe ? { marginRight: 8 } : { marginLeft: 8 },
        ]}
        onPress={() => onForward(message)}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        activeOpacity={0.75}
      >
        <MaterialCommunityIcons
          name="share"
          size={18}
          color={colors.textSecondary}
        />
      </TouchableOpacity>
    );
  };

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.rowWrapper,
        isSelected && styles.selectedRow,
        isHighlighted && styles.highlightedRow,
      ]}
    >
      <TouchableOpacity
        activeOpacity={isSelectionMode ? 0.85 : 1}
        onPress={handleRowPress}
        onLongPress={handleLongPress}
        delayLongPress={260}
        style={styles.rowTouchArea}
      >
        {/* Reply Icon revealed behind bubble on swipe left-to-right */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.swipeReplyIconWrap,
            {
              opacity: replyIconOpacity,
              transform: [{ scale: replyIconScale }],
            },
          ]}
        >
          <View style={[styles.swipeReplyCircle, { backgroundColor: colors.surface }]}>
            <Ionicons name="arrow-undo" size={18} color={isDark ? colors.accent : colors.accentText} />
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.container,
            itsMe ? styles.myContainer : styles.theirContainer,
            { transform: [{ translateX }] },
          ]}
        >
        {isGroup && !itsMe && (
          <Image
            source={senderInfo?.profilepic ? { uri: senderInfo.profilepic } : AvatarImg}
            style={styles.smallAvatar}
          />
        )}

        {itsMe && renderInlineForwardBtn()}

        <TouchableOpacity
          onPress={isSelectionMode ? handleRowPress : undefined}
          onLongPress={handleLongPress}
          delayLongPress={260}
          activeOpacity={0.9}
          style={[
            styles.bubble,
            itsMe
              ? [styles.myBubble, { backgroundColor: colors.bubbleMe }]
              : [styles.theirBubble, { backgroundColor: colors.bubbleThem }],
          ]}
        >
          {isGroup && !itsMe && senderInfo && (
            <Text style={[styles.senderName, { color: colors.accentText }]}>{senderInfo.name}</Text>
          )}

          {!isDeleted && message.isForwarded && (
            <View style={styles.forwardedRow}>
              <MaterialCommunityIcons
                name="share"
                size={13}
                color={colors.textSecondary}
                style={{ marginRight: 4 }}
              />
              <Text style={[styles.forwardedText, { color: colors.textSecondary }]}>
                Forwarded
              </Text>
            </View>
          )}

          {renderReplyPreview()}

          {renderContent()}

          <View style={styles.metaContainer}>
            {isPinned && !isDeleted && (
              <MaterialCommunityIcons
                name="pin"
                size={12}
                color={colors.textSecondary}
                style={{ marginRight: 4 }}
              />
            )}
            <Text style={[styles.time, { color: colors.textSecondary }]}>
              {formattedTime}
            </Text>
            {itsMe && !isDeleted && (
              <View style={styles.tickContainer}>
                {isDelivered ? (
                  <Image
                    source={DoubleTickIcon}
                    style={[
                      styles.statusTick,
                      { tintColor: isRead ? colors.tickBlue : colors.tickGray },
                    ]}
                    resizeMode="contain"
                  />
                ) : (
                  <Image
                    source={SingleTickIcon}
                    style={[styles.statusTick, { tintColor: colors.tickGray }]}
                    resizeMode="contain"
                  />
                )}
              </View>
            )}
          </View>
        </TouchableOpacity>

        {!itsMe && renderInlineForwardBtn()}
        </Animated.View>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  rowWrapper: {
    position: 'relative',
    justifyContent: 'center',
    width: '100%',
  },
  rowTouchArea: {
    position: 'relative',
    justifyContent: 'center',
    width: '100%',
  },
  selectedRow: {
    backgroundColor: 'rgba(37, 211, 102, 0.18)',
  },
  highlightedRow: {
    backgroundColor: 'rgba(37, 211, 102, 0.28)',
  },
  swipeReplyIconWrap: {
    position: 'absolute',
    left: 14,
    zIndex: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  swipeReplyCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  container: {
    flexDirection: 'row',
    marginVertical: 3,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  myContainer: {
    justifyContent: 'flex-end',
  },
  theirContainer: {
    justifyContent: 'flex-start',
  },
  smallAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 6,
    marginBottom: 4,
    alignSelf: 'flex-end',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  myBubble: {
    backgroundColor: '#005c4b',
    borderTopRightRadius: 2,
  },
  theirBubble: {
    backgroundColor: '#202c33',
    borderTopLeftRadius: 2,
  },
  senderName: {
    color: '#25d366',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  forwardedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  forwardedText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  replyQuoteBox: {
    borderLeftWidth: 3,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 5,
  },
  replyQuoteSender: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 1,
  },
  replyQuoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  replyQuoteText: {
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
  },
  text: {
    fontSize: 15,
    color: '#ffffff',
    lineHeight: 20,
  },
  deletedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deletedText: {
    fontSize: 13,
    color: '#8696a0',
    fontStyle: 'italic',
  },
  metaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 3,
  },
  time: {
    fontSize: 10,
    color: '#8696a0',
  },
  tickContainer: {
    marginLeft: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusTick: {
    width: 15,
    height: 15,
  },
  messageImage: {
    width: 240,
    height: 240,
    borderRadius: 8,
    marginBottom: 4,
  },
  videoPreview: {
    width: 220,
    height: 140,
    backgroundColor: '#111b21',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  playIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoLabel: {
    color: '#fff',
    fontSize: 12,
    marginTop: 6,
  },
  inlineForwardBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    opacity: 0.9,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
});

export default MessageBubble;
