import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  Modal,
  Alert,
  Clipboard,
  BackHandler,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import KeyboardAwareView from '../components/KeyboardAwareView';
import useGetMessage from '../hooks/useGetMessage';
import MessageBubble from '../components/MessageBubble';
import MessageInput from '../components/MessageInput';
import ForwardModal from '../components/ForwardModal';
import useConversation from '../zustand/useConversation';
import useDeleteMessage from '../context/useDeleteMessage';
import { useCall } from '../context/CallContext';
import { useSocketContext } from '../context/SocketContext';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import axios from 'axios';
import { API_URL } from '../config/api';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import UserInfoModal from '../components/UserInfoModal';
import GroupInfoModal from '../components/GroupInfoModal';
import MediaViewer from '../components/MediaViewer';
import Toast from 'react-native-toast-message';

const AvatarImg = require('../assets/avatar.jpg');
const TelephoneIcon = require('../assets/telephone.png');
const VideocallIcon = require('../assets/Videocall.png');
const BackArrowIcon = require('../assets/BackArrow.png');
const ThreeDotsIcon = require('../assets/Three dots.png');
const DeleteIcon = require('../assets/delete.png');
const CopyIcon = require('../assets/copy.png');

const getDateKey = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

const formatDateLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today - msgDay) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';

  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const ChatScreen = ({ navigation, route }) => {
  const { loading, message, setMessage } = useGetMessage();
  const { selectedConversation, pinnedMessages, togglePinMessage } = useConversation();
  const { deleteMessages } = useDeleteMessage();
  const { initiateCall } = useCall();
  const { onlineUsers } = useSocketContext();
  const [authUser] = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef(null);
  const highlightTimerRef = useRef(null);

  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [mediaViewerData, setMediaViewerData] = useState(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Selection, Reply, Delete Popup & Forward states
  const [selectedIds, setSelectedIds] = useState([]);
  const [replyingTo, setReplyingTo] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [forwardMessages, setForwardMessages] = useState([]);
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);

  const isGroup = selectedConversation?.isGroup;
  const conversationId = selectedConversation?._id;
  const isOnline = !isGroup && (onlineUsers || []).includes(conversationId);
  const currentUserId = authUser?.user?._id;

  const displayName = isGroup
    ? selectedConversation?.groupName
    : selectedConversation?.name || route.params?.title || 'Chat';
  const displayAvatar = selectedConversation?.profilepic;

  const selectedMessages = useMemo(() => {
    const idSet = new Set(selectedIds);
    return (message || []).filter((m) => idSet.has(m._id));
  }, [message, selectedIds]);

  const isSelectionMode = selectedMessages.length > 0;
  const pinnedMsg = conversationId ? pinnedMessages?.[conversationId.toString()] : null;
  const isSingleSelectedPinned =
    selectedMessages.length === 1 && pinnedMsg?._id === selectedMessages[0]._id;
  const canDeleteForEveryone =
    selectedMessages.length > 0 &&
    selectedMessages.every((m) => m.senderId === currentUserId);
  const hasCopyableText = selectedMessages.some(
    (m) => (m.messageType === 'text' || !m.messageType) && typeof m.message === 'string'
  );

  // Reset selection & reply when switching conversation
  useEffect(() => {
    setSelectedIds([]);
    setReplyingTo(null);
    setShowDeleteModal(false);
    setShowForwardModal(false);
    setForwardMessages([]);
  }, [conversationId]);

  // Clear highlight timer on unmount
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  // Android hardware back clears selection mode first
  useEffect(() => {
    if (!isSelectionMode) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedIds([]);
      return true;
    });
    return () => sub.remove();
  }, [isSelectionMode]);

  const handleKeyboardToggle = useCallback((isOpen) => {
    setKeyboardOpen(isOpen);
    if (isOpen) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, []);

  // Scroll to bottom when new messages arrive (skip when user is selecting)
  const prevMsgCountRef = useRef(0);
  useEffect(() => {
    const count = message?.length || 0;
    if (count > 0 && count !== prevMsgCountRef.current && !isSelectionMode) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: prevMsgCountRef.current > 0 });
      }, 100);
    }
    prevMsgCountRef.current = count;
  }, [message?.length, isSelectionMode]);

  const handleToggleSelectMessage = useCallback((msg) => {
    if (!msg?._id) return;
    setSelectedIds((prev) =>
      prev.includes(msg._id) ? prev.filter((id) => id !== msg._id) : [...prev, msg._id]
    );
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const handleReplyToMessage = useCallback((msg) => {
    setSelectedIds([]);
    setReplyingTo(msg);
  }, []);

  const handleCopySelected = useCallback(() => {
    const textMessages = selectedMessages
      .filter((m) => (m.messageType === 'text' || !m.messageType) && m.message)
      .map((m) => m.message);

    if (textMessages.length === 0) return;

    const combined = textMessages.join('\n');
    try {
      if (Clipboard && typeof Clipboard.setString === 'function') {
        Clipboard.setString(combined);
      }
    } catch (_) {}

    setSelectedIds([]);
    Toast.show({
      type: 'success',
      text1: textMessages.length > 1 ? `${textMessages.length} messages copied` : 'Message copied',
    });
  }, [selectedMessages]);

  const handleForwardSelected = useCallback(() => {
    if (selectedMessages.length === 0) return;
    setForwardMessages(selectedMessages);
    setShowForwardModal(true);
  }, [selectedMessages]);

  const handleForwardSingle = useCallback((msg) => {
    if (!msg) return;
    setForwardMessages([msg]);
    setShowForwardModal(true);
  }, []);

  const handleTogglePinSelected = useCallback(() => {
    if (selectedMessages.length !== 1 || !conversationId) return;
    const target = selectedMessages[0];
    const wasPinned = pinnedMsg?._id === target._id;
    togglePinMessage(conversationId.toString(), target);
    setSelectedIds([]);
    Toast.show({
      type: 'success',
      text1: wasPinned ? 'Message unpinned' : 'Message pinned',
    });
  }, [selectedMessages, conversationId, pinnedMsg, togglePinMessage]);

  const handleConfirmDelete = useCallback(
    async (type) => {
      const idsToDelete = selectedMessages.map((m) => m._id);
      setShowDeleteModal(false);
      setSelectedIds([]);
      if (idsToDelete.length > 0) {
        await deleteMessages(idsToDelete, type);
      }
    },
    [selectedMessages, deleteMessages]
  );

  const handleScrollToReply = useCallback(
    (replyMessageId) => {
      const index = (message || []).findIndex((m) => m._id === replyMessageId);
      if (index === -1) return;
      try {
        flatListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.4 });
      } catch (_) {}
      setHighlightedMsgId(replyMessageId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedMsgId(null);
      }, 1500);
    },
    [message]
  );

  const handleAudioCall = () => {
    if (selectedConversation) {
      initiateCall(selectedConversation, 'audio');
    }
  };

  const handleVideoCall = () => {
    if (selectedConversation) {
      initiateCall(selectedConversation, 'video');
    }
  };

  const handleClearChat = async () => {
    setShowMenu(false);
    Alert.alert('Clear Chat', 'Are you sure you want to clear all messages in this conversation?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          try {
            await axios.post(
              `${API_URL}/message/clear/${conversationId}`,
              {},
              { headers: { Authorization: `Bearer ${authUser?.token}` } }
            );
            setMessage([]);
            Toast.show({ type: 'success', text1: 'Chat cleared' });
          } catch (e) {
            Toast.show({ type: 'error', text1: 'Failed to clear chat' });
          }
        },
      },
    ]);
  };

  const handleMediaPress = (uri, type) => {
    setMediaViewerData({ uri, type });
  };

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  return (
    <KeyboardAwareView
      style={[styles.container, { backgroundColor: colors.chatBackground }]}
      onKeyboardToggle={handleKeyboardToggle}
    >
      {/* Header: Contextual Selection Bar OR Normal WhatsApp Header */}
      {isSelectionMode ? (
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.borderStrong,
              paddingTop: insets.top + 8,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleClearSelection}
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            activeOpacity={0.7}
          >
            <Image
              source={BackArrowIcon}
              style={[styles.headerBackIcon, { tintColor: colors.iconTint }]}
              resizeMode="contain"
            />
          </TouchableOpacity>

          <Text style={[styles.selectionCount, { color: colors.text }]}>
            {selectedMessages.length}
          </Text>

          <View style={styles.headerActions}>
            {selectedMessages.length === 1 && (
              <>
                <TouchableOpacity
                  style={styles.headerActionBtn}
                  onPress={() => handleReplyToMessage(selectedMessages[0])}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name="arrow-undo"
                    size={22}
                    color={colors.iconTint || colors.text}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.headerActionBtn}
                  onPress={handleTogglePinSelected}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <MaterialCommunityIcons
                    name={isSingleSelectedPinned ? 'pin-off' : 'pin'}
                    size={22}
                    color={
                      isSingleSelectedPinned
                        ? (isDark ? colors.accent : colors.accentText)
                        : (colors.iconTint || colors.text)
                    }
                  />
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={styles.headerActionBtn}
              onPress={() => setShowDeleteModal(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Image
                source={DeleteIcon}
                style={[styles.selectionIcon, { tintColor: colors.iconTint || colors.text }]}
                resizeMode="contain"
              />
            </TouchableOpacity>

            {hasCopyableText && (
              <TouchableOpacity
                style={styles.headerActionBtn}
                onPress={handleCopySelected}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Image
                  source={CopyIcon}
                  style={[styles.selectionIcon, { tintColor: colors.iconTint || colors.text }]}
                  resizeMode="contain"
                />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.headerActionBtn}
              onPress={handleForwardSelected}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialCommunityIcons
                name="share"
                size={24}
                color={colors.iconTint || colors.text}
              />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.borderStrong,
              paddingTop: insets.top + 8,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            activeOpacity={0.7}
          >
            <Image
              source={BackArrowIcon}
              style={[styles.headerBackIcon, { tintColor: colors.iconTint }]}
              resizeMode="contain"
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerUserInfo}
            onPress={() => setShowInfoModal(true)}
            activeOpacity={0.8}
          >
            <Image
              source={displayAvatar ? { uri: displayAvatar } : AvatarImg}
              style={styles.headerAvatar}
            />
            <View style={styles.headerTextContainer}>
              <Text style={[styles.headerName, { color: colors.text }]} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={[styles.headerStatus, { color: colors.textSecondary }]}>
                {isGroup
                  ? `${selectedConversation?.members?.length || 1} members`
                  : isOnline
                  ? 'Online'
                  : 'Offline'}
              </Text>
            </View>
          </TouchableOpacity>

          {/* Action Call Buttons */}
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerActionBtn}
              onPress={handleVideoCall}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Image
                source={VideocallIcon}
                style={[styles.headerVideoIcon, { tintColor: colors.iconTint }]}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerActionBtn}
              onPress={handleAudioCall}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Image
                source={TelephoneIcon}
                style={[styles.headerCallIcon, { tintColor: colors.iconTint }]}
                resizeMode="contain"
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerActionBtn}
              onPress={() => setShowMenu(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Image
                source={ThreeDotsIcon}
                style={[styles.headerDotsIcon, { tintColor: colors.iconTint }]}
                resizeMode="contain"
              />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Pinned Message Banner */}
      {pinnedMsg && (
        <View
          style={[
            styles.pinnedBanner,
            {
              backgroundColor: colors.surfaceAlt || colors.surface,
              borderBottomColor: colors.borderStrong,
            },
          ]}
        >
          <TouchableOpacity
            style={styles.pinnedBannerContent}
            onPress={() => handleScrollToReply(pinnedMsg._id)}
            activeOpacity={0.75}
          >
            <MaterialCommunityIcons
              name="pin"
              size={16}
              color={isDark ? colors.accent : colors.accentText}
              style={{ marginRight: 8 }}
            />
            <Text
              style={[
                styles.pinnedBannerLabel,
                { color: isDark ? colors.accent : colors.accentText },
              ]}
            >
              Pinned:
            </Text>
            <Text
              style={[styles.pinnedBannerText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {pinnedMsg.message}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              togglePinMessage(conversationId.toString(), pinnedMsg);
              Toast.show({ type: 'success', text1: 'Message unpinned' });
            }}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.pinnedUnpinBtn}
          >
            <Ionicons name="close" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Messages List */}
      {loading && (!message || message.length === 0) ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={message || []}
          keyExtractor={(item) => item._id}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="none"
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              flatListRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }, 100);
          }}
          renderItem={({ item, index }) => {
            const currentDateKey = getDateKey(item.createdAt);
            const prevItem = index > 0 ? (message || [])[index - 1] : null;
            const prevDateKey = getDateKey(prevItem?.createdAt);
            const showDateHeader = currentDateKey && currentDateKey !== prevDateKey;

            return (
              <View>
                {showDateHeader && (
                  <View style={styles.dateSeparatorContainer}>
                    <View
                      style={[
                        styles.dateSeparatorPill,
                        { backgroundColor: colors.surface },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dateSeparatorText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {formatDateLabel(item.createdAt)}
                      </Text>
                    </View>
                  </View>
                )}
                <MessageBubble
                  message={item}
                  onMediaPress={handleMediaPress}
                  isSelected={selectedIdSet.has(item._id)}
                  isSelectionMode={isSelectionMode}
                  isHighlighted={highlightedMsgId === item._id}
                  isPinned={pinnedMsg?._id === item._id}
                  onSelect={handleToggleSelectMessage}
                  onReply={handleReplyToMessage}
                  onForward={handleForwardSingle}
                  onReplyPress={handleScrollToReply}
                />
              </View>
            );
          }}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* Message Input Box */}
      <View
        style={{
          paddingBottom: keyboardOpen ? 0 : insets.bottom,
          backgroundColor: colors.chatBackground,
        }}
      >
        <MessageInput
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
        />
      </View>

      {/* Delete Confirmation Popup Modal */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <TouchableOpacity
          style={styles.deleteBackdrop}
          activeOpacity={1}
          onPress={() => setShowDeleteModal(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.deleteDialog, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.deleteTitle, { color: colors.text }]}>
              {selectedMessages.length > 1
                ? `Delete ${selectedMessages.length} messages?`
                : 'Delete message?'}
            </Text>

            <View style={styles.deleteActionsCol}>
              {canDeleteForEveryone && (
                <TouchableOpacity
                  style={styles.deleteOptionBtn}
                  onPress={() => handleConfirmDelete('everyone')}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.deleteOptionText, { color: isDark ? colors.accent : colors.accentText }]}>
                    Delete for everyone
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.deleteOptionBtn}
                onPress={() => handleConfirmDelete('me')}
                activeOpacity={0.7}
              >
                <Text style={[styles.deleteOptionText, { color: isDark ? colors.accent : colors.accentText }]}>
                  Delete for me
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.deleteOptionBtn}
                onPress={() => setShowDeleteModal(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.deleteOptionText, { color: isDark ? colors.accent : colors.accentText }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Forward Contact Picker Modal */}
      <ForwardModal
        visible={showForwardModal}
        messagesToForward={forwardMessages}
        onClose={() => {
          setShowForwardModal(false);
          setForwardMessages([]);
        }}
        onForwarded={() => {
          setSelectedIds([]);
        }}
      />

      {/* Contact / Group Info Modal (Opens ONLY when user explicitly taps header or menu) */}
      {isGroup ? (
        <GroupInfoModal
          visible={showInfoModal}
          group={selectedConversation}
          onClose={() => setShowInfoModal(false)}
        />
      ) : (
        <UserInfoModal
          visible={showInfoModal}
          user={selectedConversation}
          onClose={() => setShowInfoModal(false)}
        />
      )}

      {/* Media Viewer Modal */}
      <MediaViewer
        visible={!!mediaViewerData}
        media={mediaViewerData}
        onClose={() => setMediaViewerData(null)}
      />

      {/* Three-dots Menu Modal */}
      <Modal
        visible={showMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMenu(false)}
      >
        <TouchableOpacity
          style={styles.menuOverlay}
          activeOpacity={1}
          onPress={() => setShowMenu(false)}
        >
          <View
            style={[
              styles.dropdownMenu,
              { backgroundColor: colors.menuBg, top: insets.top + 50 },
            ]}
          >
            <TouchableOpacity
              style={styles.dropdownItem}
              onPress={() => {
                setShowMenu(false);
                setShowInfoModal(true);
              }}
            >
              <Text style={[styles.dropdownText, { color: colors.text }]}>
                {isGroup ? 'Group info' : 'View contact'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.dropdownItem, styles.dropdownItemRow]}
              onPress={handleClearChat}
            >
              <Image
                source={DeleteIcon}
                style={[styles.clearChatIcon, { tintColor: colors.danger }]}
                resizeMode="contain"
              />
              <Text style={[styles.dropdownText, { color: colors.danger }]}>
                Clear chat
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAwareView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b141a' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2c34',
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2a3942',
    minHeight: 58,
  },
  backBtn: { padding: 8, marginRight: 2 },
  headerBackIcon: { width: 22, height: 22, tintColor: '#ffffff' },
  selectionCount: {
    flex: 1,
    fontSize: 19,
    fontWeight: '600',
    marginLeft: 10,
  },
  selectionIcon: {
    width: 21,
    height: 21,
  },
  pinnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pinnedBannerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pinnedBannerLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginRight: 6,
  },
  pinnedBannerText: {
    flex: 1,
    fontSize: 12,
  },
  pinnedUnpinBtn: {
    padding: 4,
    marginLeft: 8,
  },
  headerUserInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 2,
  },
  headerAvatar: { width: 40, height: 40, borderRadius: 20 },
  headerTextContainer: { marginLeft: 10, flex: 1 },
  headerName: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  headerStatus: { color: '#8696a0', fontSize: 12, marginTop: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerActionBtn: { padding: 8, marginLeft: 6 },
  headerCallIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  headerVideoIcon: { width: 22, height: 22, tintColor: '#ffffff' },
  headerDotsIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingVertical: 10 },
  dateSeparatorContainer: {
    alignItems: 'center',
    marginVertical: 10,
  },
  dateSeparatorPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  dateSeparatorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  deleteBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  deleteDialog: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    paddingTop: 22,
    paddingBottom: 14,
    paddingHorizontal: 22,
    elevation: 10,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  deleteTitle: {
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 18,
  },
  deleteActionsCol: {
    alignItems: 'flex-end',
  },
  deleteOptionBtn: {
    paddingVertical: 11,
    paddingHorizontal: 8,
    marginVertical: 1,
  },
  deleteOptionText: {
    fontSize: 15,
    fontWeight: '600',
  },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  dropdownMenu: {
    position: 'absolute',
    top: 50,
    right: 12,
    backgroundColor: '#202c33',
    borderRadius: 8,
    paddingVertical: 6,
    width: 170,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  dropdownItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  dropdownItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  clearChatIcon: {
    width: 18,
    height: 18,
    tintColor: '#ef4444',
    marginRight: 8,
  },
  dropdownText: {
    color: '#ffffff',
    fontSize: 15,
  },
});

export default ChatScreen;
