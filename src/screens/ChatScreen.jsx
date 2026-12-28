import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Platform,
  TouchableOpacity,
  Image,
  Modal,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import KeyboardAwareView from '../components/KeyboardAwareView';
import useGetMessage from '../hooks/useGetMessage';
import MessageBubble from '../components/MessageBubble';
import MessageInput from '../components/MessageInput';
import useConversation from '../zustand/useConversation';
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
  const { selectedConversation } = useConversation();
  const { initiateCall } = useCall();
  const { onlineUsers } = useSocketContext();
  const [authUser] = useAuth();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const flatListRef = useRef(null);

  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [mediaViewerData, setMediaViewerData] = useState(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const handleKeyboardToggle = useCallback((isOpen) => {
    setKeyboardOpen(isOpen);
    if (isOpen) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, []);

  const isGroup = selectedConversation?.isGroup;
  const conversationId = selectedConversation?._id;
  const isOnline = !isGroup && (onlineUsers || []).includes(conversationId);

  const displayName = isGroup
    ? selectedConversation?.groupName
    : selectedConversation?.name || route.params?.title || 'Chat';
  const displayAvatar = selectedConversation?.profilepic;

  // Scroll to bottom when messages update
  useEffect(() => {
    if (message && message.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [message]);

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

  return (
    <KeyboardAwareView
      style={[styles.container, { backgroundColor: colors.chatBackground }]}
      onKeyboardToggle={handleKeyboardToggle}
    >
      {/* WhatsApp Header */}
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
          <Image source={BackArrowIcon} style={[styles.headerBackIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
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
            <Image source={VideocallIcon} style={[styles.headerVideoIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerActionBtn}
            onPress={handleAudioCall}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Image source={TelephoneIcon} style={[styles.headerCallIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerActionBtn}
            onPress={() => setShowMenu(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Image source={ThreeDotsIcon} style={[styles.headerDotsIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
          </TouchableOpacity>
        </View>
      </View>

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
                <MessageBubble message={item} onMediaPress={handleMediaPress} />
              </View>
            );
          }}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
        />
      )}

      {/* Message Input Box */}
      <View style={{ paddingBottom: keyboardOpen ? 0 : insets.bottom, backgroundColor: colors.chatBackground }}>
        <MessageInput />
      </View>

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
      <Modal visible={showMenu} transparent animationType="fade" onRequestClose={() => setShowMenu(false)}>
        <TouchableOpacity style={styles.menuOverlay} activeOpacity={1} onPress={() => setShowMenu(false)}>
          <View style={[styles.dropdownMenu, { backgroundColor: colors.menuBg, top: insets.top + 50 }]}>
            <TouchableOpacity
              style={styles.dropdownItem}
              onPress={() => {
                setShowMenu(false);
                setShowInfoModal(true);
              }}
            >
              <Text style={[styles.dropdownText, { color: colors.text }]}>{isGroup ? 'Group info' : 'View contact'}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.dropdownItem, styles.dropdownItemRow]} onPress={handleClearChat}>
              <Image source={DeleteIcon} style={[styles.clearChatIcon, { tintColor: colors.danger }]} resizeMode="contain" />
              <Text style={[styles.dropdownText, { color: colors.danger }]}>Clear chat</Text>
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
  },
  backBtn: { padding: 8, marginRight: 2 },
  headerBackIcon: { width: 22, height: 22, tintColor: '#ffffff' },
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
  headerActionBtn: { padding: 8, marginLeft: 4 },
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
