import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  TouchableOpacity,
  Modal,
  Image,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import userGetAllUsers from '../hooks/userGetAllUsers';
import useGetGroups from '../hooks/useGetGroups';
import useConversation from '../zustand/useConversation';
import UserItem from '../components/UserItem';
import UserInfoModal from '../components/UserInfoModal';
import GroupInfoModal from '../components/GroupInfoModal';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import axios from 'axios';
import { API_URL } from '../config/api';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import Toast from 'react-native-toast-message';

const SearchIcon = require('../assets/search.png');
const MessagePlusIcon = require('../assets/message plus.png');
const CameraIcon = require('../assets/camera.png');
const BackArrowIcon = require('../assets/BackArrow.png');
const ThreeDotsIcon = require('../assets/Three dots.png');

const ChatsScreen = ({ navigation }) => {
  const [allUsers, loadingUsers, refreshUsers] = userGetAllUsers();
  const [groups, loadingGroups, setGroups] = useGetGroups();

  useFocusEffect(
    useCallback(() => {
      refreshUsers();
    }, [refreshUsers])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All'); // 'All' | 'Unread' | 'Groups'
  const {
    setSelectedConversation,
    lastMessages,
    unreadCounts,
    pinnedChats,
    mutedChats,
    togglePinChats,
    toggleMuteChats,
    removeChats,
  } = useConversation();
  const [authUser] = useAuth();
  const { colors } = useTheme();

  // Create Group Modal states
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [profileUser, setProfileUser] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const combinedItems = [...(groups || []), ...(allUsers || [])];

  const filteredItems = combinedItems.filter((item) => {
    const name = item.isGroup ? item.groupName : item.name;
    const matchesSearch = name?.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;

    if (filterType === 'Unread') {
      return (unreadCounts[item._id] || 0) > 0;
    }
    if (filterType === 'Groups') {
      return !!item.isGroup;
    }
    return true;
  });

  // Sort pinned chats first, then by last message timestamp
  filteredItems.sort((a, b) => {
    const aPinned = (pinnedChats || []).includes(a._id);
    const bPinned = (pinnedChats || []).includes(b._id);
    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;
    const tA = new Date(lastMessages[a._id]?.timestamp || 0).getTime();
    const tB = new Date(lastMessages[b._id]?.timestamp || 0).getTime();
    return tB - tA;
  });

  const isSelectionMode = selectedIds.length > 0;
  const allSelectedPinned =
    selectedIds.length > 0 && selectedIds.every((id) => (pinnedChats || []).includes(id));
  const allSelectedMuted =
    selectedIds.length > 0 && selectedIds.every((id) => (mutedChats || []).includes(id));

  const toggleSelectItem = (userId) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSelectUser = (user) => {
    if (isSelectionMode) {
      toggleSelectItem(user._id);
      return;
    }
    setSelectedConversation(user);
    navigation.navigate('Chat', { title: user.isGroup ? user.groupName : user.name });
  };

  const handleLongPressUser = (user) => {
    toggleSelectItem(user._id);
  };

  const handlePinSelected = () => {
    if (selectedIds.length === 0) return;
    togglePinChats(selectedIds);
    Toast.show({
      type: 'success',
      text1: allSelectedPinned ? 'Chat unpinned' : 'Chat pinned',
    });
    setSelectedIds([]);
  };

  const handleMuteSelected = () => {
    if (selectedIds.length === 0) return;
    toggleMuteChats(selectedIds);
    Toast.show({
      type: 'success',
      text1: allSelectedMuted ? 'Notifications unmuted' : 'Notifications muted',
    });
    setSelectedIds([]);
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    const count = selectedIds.length;
    Alert.alert(
      count === 1 ? 'Delete chat?' : `Delete ${count} chats?`,
      'This will delete the chat history and remove selected users from your contact list.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const idsToDelete = [...selectedIds];
            setSelectedIds([]);
            try {
              const headers = authUser?.token
                ? { Authorization: `Bearer ${authUser.token}` }
                : {};
              await Promise.all(
                idsToDelete.map(async (id) => {
                  const targetItem = combinedItems.find((item) => item._id === id);
                  try {
                    await axios.delete(`${API_URL}/message/delete/${id}`, { headers });
                  } catch (_) {}
                  if (!targetItem?.isGroup) {
                    try {
                      await axios.post(
                        `${API_URL}/user/remove-contact`,
                        { contactId: id },
                        { headers }
                      );
                    } catch (_) {}
                  }
                })
              );
              removeChats(idsToDelete);
              Toast.show({
                type: 'success',
                text1: count === 1 ? 'Chat deleted' : `${count} chats deleted`,
              });
            } catch (error) {
              Toast.show({ type: 'error', text1: 'Failed to delete chat' });
            }
          },
        },
      ]
    );
  };

  const handleToggleMember = (userId) => {
    if (selectedMembers.includes(userId)) {
      setSelectedMembers(selectedMembers.filter((id) => id !== userId));
    } else {
      setSelectedMembers([...selectedMembers, userId]);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      Toast.show({ type: 'error', text1: 'Please enter a group name' });
      return;
    }
    if (selectedMembers.length === 0) {
      Toast.show({ type: 'error', text1: 'Select at least one member' });
      return;
    }

    setCreatingGroup(true);
    try {
      const res = await axios.post(
        `${API_URL}/message/create-group`,
        {
          groupName: groupName.trim(),
          members: selectedMembers,
        },
        { headers: { Authorization: `Bearer ${authUser?.token}` } }
      );

      if (res.data) {
        Toast.show({ type: 'success', text1: 'Group created successfully' });
        if (setGroups) {
          setGroups((prev) => [res.data, ...(prev || [])]);
        }
        setShowCreateGroupModal(false);
        setGroupName('');
        setSelectedMembers([]);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Group creation failed',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top App Bar / Multi-select Action Bar */}
      {isSelectionMode ? (
        <View style={[styles.selectionBar, { backgroundColor: colors.surface }]}>
          <View style={styles.selectionLeft}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setSelectedIds([])}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.selectionCount, { color: colors.text }]}>
              {selectedIds.length}
            </Text>
          </View>
          <View style={styles.topBarActions}>
            <TouchableOpacity
              style={styles.selectionIconBtn}
              onPress={handlePinSelected}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons
                name={allSelectedPinned ? 'pin-off-outline' : 'pin-outline'}
                size={23}
                color={colors.text}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.selectionIconBtn}
              onPress={handleDeleteSelected}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="trash-outline" size={22} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.selectionIconBtn}
              onPress={handleMuteSelected}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={allSelectedMuted ? 'notifications-outline' : 'notifications-off-outline'}
                size={22}
                color={colors.text}
              />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.topBar}>
          <Text style={styles.appTitle}>ChatApp</Text>
          <View style={styles.topBarActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setShowCreateGroupModal(true)}>
              <Image source={ThreeDotsIcon} style={[styles.headerDotsIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: colors.surface }]}>
          <Image source={SearchIcon} style={[styles.inputSearchIcon, { tintColor: colors.textSecondary }]} resizeMode="contain" />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search chats, contacts..."
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {/* Filter Chips */}
      <View style={styles.filterChipsContainer}>
        {['All', 'Unread', 'Groups'].map((type) => (
          <TouchableOpacity
            key={type}
            style={[
              styles.chip,
              { backgroundColor: filterType === type ? colors.accentSoft : colors.chipBg },
            ]}
            onPress={() => setFilterType(type)}
          >
            <Text
              style={[
                styles.chipText,
                filterType === type && styles.chipTextActive,
                { color: filterType === type ? colors.accentText : colors.textSecondary },
              ]}
            >
              {type}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Conversations List */}
      {loadingUsers && (!allUsers || allUsers.length === 0) ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item._id}
          renderItem={({ item }) => (
            <UserItem
              user={item}
              onPress={handleSelectUser}
              onLongPress={handleLongPressUser}
              onAvatarPress={(u) => setProfileUser(u)}
              isMultiSelected={selectedIds.includes(item._id)}
              isPinned={(pinnedChats || []).includes(item._id)}
              isMuted={(mutedChats || []).includes(item._id)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No chats found</Text>
            </View>
          }
        />
      )}

      {/* FAB - New Chat / Group with MessagePlusIcon */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowCreateGroupModal(true)}
        activeOpacity={0.8}
      >
        <Image source={MessagePlusIcon} style={[styles.fabIcon, { tintColor: colors.onAccent }]} resizeMode="contain" />
      </TouchableOpacity>

      {/* Create Group Modal */}
      {profileUser?.isGroup ? (
        <GroupInfoModal
          visible={!!profileUser}
          group={profileUser}
          onClose={() => setProfileUser(null)}
        />
      ) : (
        <UserInfoModal
          visible={!!profileUser}
          user={profileUser}
          onClose={() => setProfileUser(null)}
        />
      )}

      <Modal
        visible={showCreateGroupModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreateGroupModal(false)}
      >
        <View style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={() => setShowCreateGroupModal(false)}>
              <Image source={BackArrowIcon} style={[styles.modalBackIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
            </TouchableOpacity>
            <Text style={[styles.modalHeaderTitle, { color: colors.text }]}>New Group</Text>
            <TouchableOpacity onPress={handleCreateGroup} disabled={creatingGroup}>
              {creatingGroup ? (
                <ActivityIndicator color={colors.accent} size="small" />
              ) : (
                <Text style={styles.modalCreateText}>Create</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.modalContent}>
            <TextInput
              style={[styles.groupNameInput, { backgroundColor: colors.surface, color: colors.text }]}
              placeholder="Group name"
              placeholderTextColor={colors.textSecondary}
              value={groupName}
              onChangeText={setGroupName}
            />

            <Text style={[styles.selectMembersTitle, { color: colors.textSecondary }]}>Select Members</Text>
            <FlatList
              data={allUsers || []}
              keyExtractor={(item) => item._id}
              renderItem={({ item }) => {
                const isSelected = selectedMembers.includes(item._id);
                return (
                  <TouchableOpacity
                    style={[styles.memberSelectItem, { borderBottomColor: colors.border }]}
                    onPress={() => handleToggleMember(item._id)}
                  >
                    <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                      {isSelected && <Text style={styles.checkText}>✓</Text>}
                    </View>
                    <Text style={[styles.memberName, { color: colors.text }]}>{item.name}</Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
        {showCreateGroupModal && <Toast />}
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b141a' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  appTitle: {
    color: '#25d366',
    fontSize: 22,
    fontWeight: 'bold',
    letterSpacing: 0.3,
  },
  topBarActions: { flexDirection: 'row', alignItems: 'center' },
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  selectionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectionCount: {
    fontSize: 20,
    fontWeight: 'bold',
    marginLeft: 14,
  },
  selectionIconBtn: {
    marginLeft: 18,
    padding: 4,
  },
  iconBtn: { marginLeft: 16 },
  headerCameraIcon: { width: 22, height: 22, tintColor: '#ffffff' },
  headerSearchIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  headerDotsIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  searchContainer: { paddingHorizontal: 16, paddingBottom: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2c34',
    paddingHorizontal: 12,
    borderRadius: 22,
    height: 42,
  },
  inputSearchIcon: {
    width: 18,
    height: 18,
    tintColor: '#8696a0',
    marginRight: 8,
  },
  searchInput: { flex: 1, color: '#ffffff', fontSize: 15 },
  filterChipsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  chip: {
    backgroundColor: '#1f2c34',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: '#103529',
  },
  chipText: {
    color: '#8696a0',
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextActive: {
    fontWeight: '700',
  },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 },
  emptyText: { color: '#8696a0', fontSize: 16 },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    backgroundColor: '#25d366',
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
  },
  fabIcon: {
    width: 26,
    height: 26,
    tintColor: '#0b141a',
  },
  modalContainer: { flex: 1, backgroundColor: '#0b141a', paddingTop: 45 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1a2730',
  },
  modalBackIcon: { width: 22, height: 22, tintColor: '#ffffff' },
  modalHeaderTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  modalCreateText: { color: '#25d366', fontSize: 16, fontWeight: 'bold' },
  modalContent: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  groupNameInput: {
    backgroundColor: '#1f2c34',
    color: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    fontSize: 16,
    marginBottom: 20,
  },
  selectMembersTitle: { color: '#8696a0', fontSize: 14, fontWeight: '600', marginBottom: 10 },
  memberSelectItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#111b21',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#64748b',
    marginRight: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxSelected: {
    backgroundColor: '#25d366',
    borderColor: '#25d366',
  },
  checkText: { color: '#0b141a', fontWeight: 'bold', fontSize: 12 },
  memberName: { color: '#fff', fontSize: 16 },
});

export default ChatsScreen;
