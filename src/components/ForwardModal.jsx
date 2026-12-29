import React, { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  Image,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import useConversation from '../zustand/useConversation';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import useSendMessage from '../context/useSendMessage';
import Toast from 'react-native-toast-message';

const AvatarImg = require('../assets/avatar.jpg');

const ForwardModal = ({ visible, messagesToForward = [], onClose, onForwarded }) => {
  const { users, groups, lastMessages } = useConversation();
  const [authUser] = useAuth();
  const { colors } = useTheme();
  const { sendMessages } = useSendMessage();
  const insets = useSafeAreaInsets();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [sending, setSending] = useState(false);

  const currentUserId = authUser?.user?._id?.toString();

  const contacts = useMemo(() => {
    const combined = [...(groups || []), ...(users || [])].filter((item) => {
      if (!item?._id) return false;
      if (!item.isGroup && item._id.toString() === currentUserId) return false;
      return true;
    });

    const filtered = combined.filter((item) => {
      const name = item.isGroup ? item.groupName : item.name;
      return (name || '').toLowerCase().includes(searchQuery.trim().toLowerCase());
    });

    return filtered.sort((a, b) => {
      const tA = new Date(lastMessages?.[a._id]?.timestamp || 0).getTime();
      const tB = new Date(lastMessages?.[b._id]?.timestamp || 0).getTime();
      return tB - tA;
    });
  }, [users, groups, currentUserId, searchQuery, lastMessages]);

  const toggleTarget = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleClose = () => {
    if (sending) return;
    setSearchQuery('');
    setSelectedIds([]);
    onClose && onClose();
  };

  const forwardPreviewText = useMemo(() => {
    if (!messagesToForward || messagesToForward.length === 0) return '';
    if (messagesToForward.length === 1) {
      const msg = messagesToForward[0];
      if (msg.messageType === 'image') return 'Photo';
      if (msg.messageType === 'video') return 'Video';
      return msg.message || 'Message';
    }
    return `${messagesToForward.length} messages`;
  }, [messagesToForward]);

  const selectedNames = useMemo(() => {
    const all = [...(groups || []), ...(users || [])];
    return selectedIds
      .map((id) => {
        const found = all.find((item) => item._id === id);
        return found ? (found.isGroup ? found.groupName : found.name) : null;
      })
      .filter(Boolean)
      .join(', ');
  }, [selectedIds, groups, users]);

  const handleForwardSend = async () => {
    if (selectedIds.length === 0 || messagesToForward.length === 0 || sending) return;

    setSending(true);
    try {
      const allTargets = [...(groups || []), ...(users || [])];
      const targets = selectedIds
        .map((id) => allTargets.find((item) => item._id === id))
        .filter(Boolean);

      let successCount = 0;
      let failCount = 0;

      for (const target of targets) {
        for (const msg of messagesToForward) {
          try {
            await sendMessages(msg.message, msg.messageType || 'text', {
              isForwarded: true,
              targetConversation: target,
              suppressErrorToast: true,
            });
            successCount += 1;
          } catch (err) {
            failCount += 1;
          }
        }
      }

      if (successCount > 0) {
        Toast.show({
          type: failCount > 0 ? 'info' : 'success',
          text1:
            failCount > 0
              ? `Forwarded ${successCount}, ${failCount} failed`
              : targets.length === 1
              ? `Forwarded to ${targets[0].isGroup ? targets[0].groupName : targets[0].name}`
              : `Forwarded to ${targets.length} chats`,
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Failed to forward message',
        });
      }

      setSearchQuery('');
      setSelectedIds([]);
      onForwarded && onForwarded();
      onClose && onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <View style={[styles.container, { backgroundColor: colors.chatBackground }]}>
        {/* Header */}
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
            onPress={handleClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="arrow-back" size={24} color={colors.iconTint || colors.text} />
          </TouchableOpacity>
          <View style={styles.headerTextWrap}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Forward to...</Text>
            <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {selectedIds.length > 0 ? `${selectedIds.length} selected` : forwardPreviewText}
            </Text>
          </View>
        </View>

        {/* Search Input */}
        <View style={[styles.searchContainer, { backgroundColor: colors.surface }]}>
          <Ionicons name="search" size={18} color={colors.textSecondary} style={styles.searchIcon} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search contacts or groups..."
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Preview Banner */}
        {messagesToForward.length > 0 && (
          <View
            style={[
              styles.previewBanner,
              { backgroundColor: colors.surfaceAlt || colors.surface, borderBottomColor: colors.borderStrong },
            ]}
          >
            <MaterialCommunityIcons
              name={
                messagesToForward.length === 1 && messagesToForward[0].messageType === 'image'
                  ? 'image'
                  : messagesToForward.length === 1 && messagesToForward[0].messageType === 'video'
                  ? 'video'
                  : 'share'
              }
              size={18}
              color={colors.accent}
              style={{ marginRight: 8 }}
            />
            <Text style={[styles.previewBannerText, { color: colors.textSecondary }]} numberOfLines={1}>
              Forwarding: {forwardPreviewText}
            </Text>
          </View>
        )}

        {/* Contacts List */}
        <FlatList
          data={contacts}
          keyExtractor={(item) => item._id}
          contentContainerStyle={{ paddingBottom: selectedIds.length > 0 ? 96 : 24 }}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No contacts found
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isSelected = selectedIds.includes(item._id);
            const name = item.isGroup ? item.groupName : item.name;
            const avatar = item.isGroup ? item.groupProfilePic : item.profilepic;
            const subtitle = item.isGroup
              ? `${item.members?.length || 1} members`
              : item.about || item.email || 'Available';

            return (
              <TouchableOpacity
                style={[
                  styles.contactRow,
                  isSelected && { backgroundColor: 'rgba(37, 211, 102, 0.14)' },
                ]}
                onPress={() => toggleTarget(item._id)}
                activeOpacity={0.75}
              >
                <View style={styles.avatarWrap}>
                  <Image
                    source={avatar ? { uri: avatar } : AvatarImg}
                    style={styles.avatar}
                  />
                  {isSelected && (
                    <View style={[styles.checkBadge, { borderColor: colors.chatBackground }]}>
                      <Ionicons name="checkmark" size={13} color={colors.onAccent} />
                    </View>
                  )}
                </View>

                <View style={styles.contactInfo}>
                  <Text style={[styles.contactName, { color: colors.text }]} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={[styles.contactSub, { color: colors.textSecondary }]} numberOfLines={1}>
                    {subtitle}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />

        {/* Bottom Selected Bar + Forward Send Button */}
        {selectedIds.length > 0 && (
          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.borderStrong,
                paddingBottom: insets.bottom + 10,
              },
            ]}
          >
            <Text style={[styles.selectedNamesText, { color: colors.text }]} numberOfLines={1}>
              {selectedNames}
            </Text>
            <TouchableOpacity
              style={[styles.sendFab, { backgroundColor: colors.accent }]}
              onPress={handleForwardSend}
              disabled={sending}
              activeOpacity={0.85}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <Ionicons name="send" size={20} color={colors.onAccent} />
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    padding: 8,
    marginRight: 6,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 20,
    height: 42,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  previewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  previewBannerText: {
    fontSize: 13,
    flex: 1,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },
  checkBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  contactInfo: {
    flex: 1,
    marginLeft: 14,
  },
  contactName: {
    fontSize: 16,
    fontWeight: '600',
  },
  contactSub: {
    fontSize: 13,
    marginTop: 2,
  },
  emptyWrap: {
    paddingTop: 60,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  selectedNamesText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    marginRight: 12,
  },
  sendFab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});

export default ForwardModal;
