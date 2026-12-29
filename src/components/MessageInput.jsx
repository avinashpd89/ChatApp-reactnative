import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Text,
  Image,
  Platform,
  Keyboard,
} from 'react-native';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import Ionicons from 'react-native-vector-icons/Ionicons';
import useSendMessage from '../context/useSendMessage';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import useConversation from '../zustand/useConversation';
import EmojiPicker from './EmojiPicker';

const FileSendIcon = require('../assets/File send icon.png');
const MessageSendButtonIcon = require('../assets/MessageSendButton.png');
const CameraIcon = require('../assets/camera.png');
const MicOpenIcon = require('../assets/Mic open.png');

const MessageInput = ({ replyingTo, onCancelReply }) => {
  const [message, setMessage] = useState('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const inputRef = useRef(null);
  const { loading, sendMessages } = useSendMessage();
  const { selectedConversation } = useConversation();
  const [authUser] = useAuth();
  const { colors, isDark } = useTheme();

  useEffect(() => {
    if (replyingTo) {
      setShowEmojiPicker(false);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
    }
  }, [replyingTo]);

  const isTyping = message.trim().length > 0 || message.length > 0;

  const buildReplyPayload = () => {
    if (!replyingTo?._id) return null;
    const isReplyMine = replyingTo.senderId === authUser?.user?._id;
    let senderName = isReplyMine ? 'You' : selectedConversation?.name || 'User';

    if (!isReplyMine && selectedConversation?.isGroup && selectedConversation?.members) {
      const found = selectedConversation.members.find(
        (m) => m._id?.toString() === replyingTo.senderId?.toString()
      );
      if (found?.name) senderName = found.name;
    }

    return {
      messageId: replyingTo._id,
      senderId: replyingTo.senderId,
      senderName,
      message:
        replyingTo.messageType === 'text'
          ? replyingTo.message
          : replyingTo.messageType === 'image'
          ? 'Photo'
          : replyingTo.messageType === 'video'
          ? 'Video'
          : replyingTo.message,
      messageType: replyingTo.messageType || 'text',
    };
  };

  const handleSend = async () => {
    if (message.trim() === '' || loading) return;
    const msgToSend = message.trim();
    const replyPayload = buildReplyPayload();
    setMessage('');
    if (onCancelReply) onCancelReply();
    await sendMessages(msgToSend, 'text', replyPayload ? { replyTo: replyPayload } : {});
  };

  const handleToggleEmoji = () => {
    if (showEmojiPicker) {
      setShowEmojiPicker(false);
    } else {
      Keyboard.dismiss();
      setShowEmojiPicker(true);
    }
  };

  const handleInputFocus = () => {
    if (showEmojiPicker) {
      setShowEmojiPicker(false);
    }
  };

  const handleSelectEmoji = (emoji) => {
    setMessage((prev) => prev + emoji);
  };

  const handleDeleteEmoji = () => {
    setMessage((prev) => {
      if (!prev || prev.length === 0) return '';
      // Array.from handles surrogate pairs for multi-byte emojis correctly
      const chars = Array.from(prev);
      chars.pop();
      return chars.join('');
    });
  };

  const handlePickImage = async () => {
    setShowAttachMenu(false);
    const result = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      quality: 0.7,
    });

    if (result.assets && result.assets[0]) {
      const asset = result.assets[0];
      const base64Data = `data:${asset.type};base64,${asset.base64}`;
      const replyPayload = buildReplyPayload();
      if (onCancelReply) onCancelReply();
      await sendMessages(base64Data, 'image', replyPayload ? { replyTo: replyPayload } : {});
    }
  };

  const handleTakePhoto = async () => {
    setShowAttachMenu(false);
    const result = await launchCamera({
      mediaType: 'photo',
      includeBase64: true,
      quality: 0.7,
    });

    if (result.assets && result.assets[0]) {
      const asset = result.assets[0];
      const base64Data = `data:${asset.type};base64,${asset.base64}`;
      const replyPayload = buildReplyPayload();
      if (onCancelReply) onCancelReply();
      await sendMessages(base64Data, 'image', replyPayload ? { replyTo: replyPayload } : {});
    }
  };

  const isReplyMine = replyingTo?.senderId === authUser?.user?._id;
  let replySenderLabel = isReplyMine ? 'You' : selectedConversation?.name || 'Message';
  if (replyingTo && !isReplyMine && selectedConversation?.isGroup && selectedConversation?.members) {
    const found = selectedConversation.members.find(
      (m) => m._id?.toString() === replyingTo.senderId?.toString()
    );
    if (found?.name) replySenderLabel = found.name;
  }

  const replyAccentColor = isReplyMine
    ? (isDark ? '#25d366' : '#008069')
    : (isDark ? '#53bdeb' : '#0284c7');

  return (
    <View style={[styles.wrapper, { backgroundColor: colors.chatBackground }]}>
      {/* Reply Preview Bar */}
      {replyingTo && (
        <View style={[styles.replyBar, { backgroundColor: colors.surface }]}>
          <View
            style={[
              styles.replyAccentBar,
              { backgroundColor: replyAccentColor },
            ]}
          />
          <View style={styles.replyContent}>
            <Text
              style={[
                styles.replySenderName,
                { color: replyAccentColor },
              ]}
              numberOfLines={1}
            >
              {replySenderLabel}
            </Text>
            <View style={styles.replySnippetRow}>
              {replyingTo.messageType === 'image' && (
                <Ionicons
                  name="image"
                  size={14}
                  color={colors.textSecondary}
                  style={{ marginRight: 4 }}
                />
              )}
              {replyingTo.messageType === 'video' && (
                <Ionicons
                  name="videocam"
                  size={14}
                  color={colors.textSecondary}
                  style={{ marginRight: 4 }}
                />
              )}
              <Text
                style={[styles.replySnippetText, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {replyingTo.messageType === 'image'
                  ? 'Photo'
                  : replyingTo.messageType === 'video'
                  ? 'Video'
                  : replyingTo.message}
              </Text>
            </View>
          </View>
          {replyingTo.messageType === 'image' &&
            replyingTo.message?.startsWith('data:image') && (
              <Image
                source={{ uri: replyingTo.message }}
                style={styles.replyThumb}
                resizeMode="cover"
              />
            )}
          <TouchableOpacity
            style={styles.replyCloseBtn}
            onPress={onCancelReply}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="close" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      <View style={[styles.container, { backgroundColor: colors.chatBackground }]}>
        {/* Input Pill Container */}
        <View style={[styles.inputContainer, { backgroundColor: colors.surface }]}>
          {/* Emoji / Keyboard Toggle Button */}
          <TouchableOpacity style={styles.iconBtn} onPress={handleToggleEmoji}>
            <Text style={styles.emojiToggleText}>{showEmojiPicker ? '⌨️' : '😊'}</Text>
          </TouchableOpacity>

          <TextInput
            ref={inputRef}
            style={[styles.input, { color: colors.text }]}
            placeholder="Message"
            placeholderTextColor={colors.textSecondary}
            value={message}
            onChangeText={setMessage}
            onFocus={handleInputFocus}
            multiline
          />

          {/* Attachment / Paperclip file send icon */}
          <TouchableOpacity style={styles.iconBtn} onPress={() => setShowAttachMenu(true)}>
            <Image source={FileSendIcon} style={[styles.attachIcon, { tintColor: colors.iconMuted }]} resizeMode="contain" />
          </TouchableOpacity>

          {/* Camera icon only when not typing */}
          {!isTyping && (
            <TouchableOpacity style={styles.iconBtn} onPress={handleTakePhoto}>
              <Image source={CameraIcon} style={[styles.cameraInputIcon, { tintColor: colors.iconMuted }]} resizeMode="contain" />
            </TouchableOpacity>
          )}
        </View>

        {/* Message Send Button after typing or Mic when empty */}
        <TouchableOpacity
          style={styles.actionButton}
          onPress={isTyping ? handleSend : () => {}}
          disabled={loading}
          activeOpacity={0.7}
        >
          {loading ? (
            <ActivityIndicator size="small" color={colors.onAccent} />
          ) : isTyping ? (
            <Image
              source={MessageSendButtonIcon}
              style={[styles.sendButtonImage, { tintColor: colors.onAccent }]}
              resizeMode="contain"
            />
          ) : (
            <Image
              source={MicOpenIcon}
              style={[styles.micIconImage, { tintColor: colors.onAccent }]}
              resizeMode="contain"
            />
          )}
        </TouchableOpacity>

        {/* Attachment Options Modal */}
        <Modal visible={showAttachMenu} transparent animationType="fade" onRequestClose={() => setShowAttachMenu(false)}>
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowAttachMenu(false)}>
            <View style={[styles.attachCard, { backgroundColor: colors.surface }]}>
              <TouchableOpacity style={styles.attachOption} onPress={handleTakePhoto}>
                <View style={[styles.attachIconCircle, { backgroundColor: '#e11d48' }]}>
                  <Image source={CameraIcon} style={styles.modalCameraIcon} resizeMode="contain" />
                </View>
                <Text style={[styles.attachOptionText, { color: colors.text }]}>Camera</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.attachOption} onPress={handlePickImage}>
                <View style={[styles.attachIconCircle, { backgroundColor: '#8b5cf6' }]}>
                  <Image source={FileSendIcon} style={styles.modalGalleryIcon} resizeMode="contain" />
                </View>
                <Text style={[styles.attachOptionText, { color: colors.text }]}>Gallery</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>
      </View>

      {/* Emoji Picker Panel */}
      {showEmojiPicker && (
        <EmojiPicker
          onSelectEmoji={handleSelectEmoji}
          onDeleteEmoji={handleDeleteEmoji}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#0b141a',
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
    marginTop: 6,
    borderRadius: 10,
    overflow: 'hidden',
    paddingRight: 6,
    minHeight: 52,
  },
  replyAccentBar: {
    width: 4,
    alignSelf: 'stretch',
  },
  replyContent: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  replySenderName: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  replySnippetRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  replySnippetText: {
    fontSize: 13,
    flexShrink: 1,
  },
  replyThumb: {
    width: 42,
    height: 42,
    borderRadius: 6,
    marginRight: 4,
  },
  replyCloseBtn: {
    padding: 6,
  },
  container: {
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: '#0b141a',
  },
  inputContainer: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#1f2c34',
    borderRadius: 25,
    paddingHorizontal: 8,
    paddingVertical: Platform.OS === 'ios' ? 8 : 2,
    alignItems: 'center',
    minHeight: 48,
    maxHeight: 120,
  },
  iconBtn: {
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiToggleText: {
    fontSize: 20,
  },
  attachIcon: {
    width: 22,
    height: 22,
    tintColor: '#8696a0',
  },
  cameraInputIcon: {
    width: 22,
    height: 22,
    tintColor: '#8696a0',
  },
  input: {
    flex: 1,
    color: '#ffffff',
    fontSize: 16,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  actionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  sendButtonImage: {
    width: 24,
    height: 24,
    tintColor: '#0b141a',
  },
  micIconImage: {
    width: 24,
    height: 24,
    tintColor: '#0b141a',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
    paddingBottom: 70,
    paddingHorizontal: 16,
  },
  attachCard: {
    backgroundColor: '#1f2c34',
    borderRadius: 16,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  attachOption: {
    alignItems: 'center',
  },
  attachIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalCameraIcon: {
    width: 26,
    height: 26,
    tintColor: '#ffffff',
  },
  modalGalleryIcon: {
    width: 26,
    height: 26,
    tintColor: '#ffffff',
  },
  attachOptionText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '500',
  },
});

export default MessageInput;
