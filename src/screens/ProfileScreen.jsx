import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import useConversation from '../zustand/useConversation';
import { invalidateUsersCache, fetchAllUsers } from '../hooks/userGetAllUsers';
import axios from 'axios';
import { API_URL } from '../config/api';
import { launchImageLibrary } from 'react-native-image-picker';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const AvatarImg = require('../assets/avatar.jpg');
const SearchIcon = require('../assets/search.png');
const CameraIcon = require('../assets/camera.png');
const LogoutIcon = require('../assets/Logout.png');
const EditIcon = require('../assets/Edit.png');

const ProfileScreen = ({ navigation }) => {
  const [authUser, setAuthUser, , , logout] = useAuth();
  const { isDark, colors, toggleTheme, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);
  const [actionUserId, setActionUserId] = useState(null);
  const [showBlockPicker, setShowBlockPicker] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showLogoutConfirmModal, setShowLogoutConfirmModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showPhotoOptionsModal, setShowPhotoOptionsModal] = useState(false);
  const [showPhotoViewerModal, setShowPhotoViewerModal] = useState(false);
  const [previewPhotoUri, setPreviewPhotoUri] = useState(null);
  const [contactEmail, setContactEmail] = useState('');
  const { users } = useConversation();

  const handlePickAvatar = async () => {
    setShowPhotoOptionsModal(false);
    const result = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      quality: 0.5,
    });

    if (result.didCancel || !result.assets || result.assets.length === 0) {
      return;
    }

    const asset = result.assets[0];
    const base64Data = `data:${asset.type || 'image/jpeg'};base64,${asset.base64}`;
    setPreviewPhotoUri(base64Data);
  };

  const handleSaveAvatar = async () => {
    if (!previewPhotoUri) return;
    setLoading(true);
    try {
      const res = await axios.put(
        `${API_URL}/user/update`,
        { profilepic: previewPhotoUri },
        { headers: { Authorization: `Bearer ${authUser?.token}` } }
      );

      if (res.data?.user) {
        const updatedUser = {
          ...authUser,
          user: { ...authUser.user, profilepic: res.data.user.profilepic },
        };
        setAuthUser(updatedUser);
        Toast.show({ type: 'success', text1: 'Profile photo updated' });
      }
      setPreviewPhotoUri(null);
    } catch (error) {
      console.log('Error updating profile pic:', error);
      Toast.show({ type: 'error', text1: 'Update failed', text2: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setShowPhotoOptionsModal(false);
    setLoading(true);
    try {
      const res = await axios.put(
        `${API_URL}/user/update`,
        { profilepic: '' },
        { headers: { Authorization: `Bearer ${authUser?.token}` } }
      );

      if (res.data?.user) {
        const updatedUser = {
          ...authUser,
          user: { ...authUser.user, profilepic: '' },
        };
        setAuthUser(updatedUser);
        Toast.show({ type: 'success', text1: 'Profile photo removed' });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Remove failed',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAddContact = async () => {
    if (!contactEmail.trim()) return;
    try {
      const res = await axios.post(
        `${API_URL}/user/add`,
        { email: contactEmail.trim() },
        { headers: { Authorization: `Bearer ${authUser?.token}` } }
      );
      const newContact = res.data?.user;
      if (newContact?._id) {
        const newContactId = newContact._id.toString();
        useConversation.getState().setUsers((prev) => {
          const list = prev || [];
          const filtered = list.filter((u) => u._id?.toString() !== newContactId);
          return [newContact, ...filtered];
        });
      }
      invalidateUsersCache();
      fetchAllUsers(authUser?.token).catch(() => {});
      Toast.show({ type: 'success', text1: 'Contact added successfully' });
      setShowAddContactModal(false);
      setContactEmail('');
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Failed to add contact',
        text2: error.response?.data?.error || error.message,
      });
    }
  };

  const fetchBlockedUsers = async () => {
    if (!authUser?.token) return;
    setLoadingBlocked(true);
    try {
      const res = await axios.get(`${API_URL}/user/blocked`, {
        headers: { Authorization: `Bearer ${authUser.token}` },
      });
      setBlockedUsers(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Failed to load blocked users',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setLoadingBlocked(false);
    }
  };

  const handleOpenPrivacy = () => {
    setShowBlockPicker(false);
    setShowPrivacyModal(true);
    fetchBlockedUsers();
  };

  const handleBlockUser = async (user) => {
    if (!user?._id || !authUser?.token) return;
    setActionUserId(user._id);
    try {
      const res = await axios.post(
        `${API_URL}/user/block`,
        { blockId: user._id },
        { headers: { Authorization: `Bearer ${authUser.token}` } }
      );
      const blocked = res.data?.blockedUser || user;
      setBlockedUsers((prev) =>
        prev.some((b) => b._id?.toString() === blocked._id?.toString())
          ? prev
          : [blocked, ...prev]
      );
      useConversation.getState().setUsers((prev) =>
        (prev || []).filter((u) => u._id?.toString() !== user._id.toString())
      );
      invalidateUsersCache();
      setShowBlockPicker(false);
      Toast.show({
        type: 'success',
        text1: 'User blocked',
        text2: `${user.name || 'User'} has been blocked.`,
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Failed to block user',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setActionUserId(null);
    }
  };

  const handleUnblockUser = async (user) => {
    if (!user?._id || !authUser?.token) return;
    setActionUserId(user._id);
    try {
      await axios.post(
        `${API_URL}/user/unblock`,
        { unblockId: user._id },
        { headers: { Authorization: `Bearer ${authUser.token}` } }
      );
      setBlockedUsers((prev) =>
        prev.filter((b) => b._id?.toString() !== user._id.toString())
      );
      invalidateUsersCache();
      fetchAllUsers(authUser.token).catch(() => {});
      Toast.show({
        type: 'success',
        text1: 'User unblocked',
        text2: `${user.name || 'User'} can contact you again.`,
      });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Failed to unblock user',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setActionUserId(null);
    }
  };

  const handleDeleteAccount = () => {
    setShowDeleteConfirmModal(true);
  };

  const confirmDeleteAccount = async () => {
    if (!authUser?.user?._id || !authUser?.token) return;
    setDeletingAccount(true);
    try {
      await axios.delete(`${API_URL}/user/delete/${authUser.user._id}`, {
        headers: { Authorization: `Bearer ${authUser.token}` },
      });
      setShowDeleteConfirmModal(false);
      setShowPrivacyModal(false);
      invalidateUsersCache();
      useConversation.getState().setSelectedConversation(null);
      useConversation.getState().setUsers([]);
      useConversation.getState().setGroups([]);
      Toast.show({
        type: 'success',
        text1: 'Account deleted',
        text2: 'Your account has been permanently removed.',
      });
      await logout();
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Delete failed',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const blockedIdSet = new Set(blockedUsers.map((b) => b._id?.toString()));
  const blockableUsers = (users || []).filter(
    (u) =>
      u?._id &&
      u._id.toString() !== authUser?.user?._id?.toString() &&
      !blockedIdSet.has(u._id.toString())
  );

  const handleLogout = () => {
    setShowLogoutConfirmModal(true);
  };

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      await axios.post(`${API_URL}/user/logout`).catch(() => {});
      setShowLogoutConfirmModal(false);
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        <View style={styles.headerIcons}>
          <TouchableOpacity style={styles.iconBtn}>
            <Image source={SearchIcon} style={[styles.headerSearchIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn}>
            <MaterialCommunityIcons name="qrcode-scan" size={22} color={colors.iconTint} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* User Profile Card */}
        <View style={[styles.profileCard, { borderBottomColor: colors.border }]}>
          <TouchableOpacity
            style={styles.avatarWrapper}
            onPress={() => setShowPhotoOptionsModal(true)}
            activeOpacity={0.8}
          >
            <Image
              source={authUser?.user?.profilepic ? { uri: authUser.user.profilepic } : AvatarImg}
              style={styles.avatar}
            />
            <View style={[styles.cameraIconBadge, { borderColor: colors.background }]}>
              <Image source={CameraIcon} style={styles.badgeCameraIcon} resizeMode="contain" />
            </View>
          </TouchableOpacity>

          <View style={styles.profileInfo}>
            <Text style={[styles.userName, { color: colors.text }]}>{authUser?.user?.name || 'User'}</Text>
            <Text style={[styles.userEmail, { color: colors.textSecondary }]}>{authUser?.user?.email}</Text>
            <View style={[styles.encryptionBadge, { backgroundColor: colors.badgeBg }]}>
              <MaterialCommunityIcons name="shield-check" size={14} color={colors.accent} />
              <Text style={[styles.encryptionBadgeText, { color: colors.accentText }]}>E2E Encryption Active</Text>
            </View>
          </View>
        </View>

        {/* Quick Menu Options */}
        <View style={styles.menuSection}>
          <TouchableOpacity style={styles.menuItem} onPress={() => setShowAddContactModal(true)}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.badgeBg }]}>
              <MaterialIcons name="person-add" size={22} color={colors.accent} />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Add Contact</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>Add friend by email</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={() => setShowThemeModal(true)}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.iconCircleBg }]}>
              <Ionicons
                name={isDark ? 'moon-outline' : 'sunny-outline'}
                size={22}
                color={isDark ? '#f59e0b' : '#f97316'}
              />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Theme</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>
                {isDark ? 'Dark Mode' : 'Light Mode'}
              </Text>
            </View>
            <Switch
              value={!isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: '#334155', true: '#25d366' }}
              thumbColor={isDark ? '#f1f5f9' : '#ffffff'}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={handleOpenPrivacy}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.iconCircleBg }]}>
              <MaterialIcons name="security" size={22} color="#3b82f6" />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Privacy & Security</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>Block contacts, delete account</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.iconCircleBg }]}>
              <Ionicons name="notifications-outline" size={22} color="#f59e0b" />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Notifications</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>Message, group & call tones</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={() => setShowThemeModal(true)}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.iconCircleBg }]}>
              <Ionicons name="chatbubbles-outline" size={22} color="#8b5cf6" />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Chats</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>Theme, wallpapers, chat history</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.iconCircleBg }]}>
              <Ionicons name="help-circle-outline" size={22} color="#06b6d4" />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Help</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>Help center, contact us, privacy policy</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Logout Button */}
        <TouchableOpacity
          style={[styles.logoutBtn, { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder }]}
          onPress={handleLogout}
        >
          <Image source={LogoutIcon} style={[styles.logoutIconImage, { tintColor: colors.danger }]} resizeMode="contain" />
          <Text style={[styles.logoutText, { color: colors.danger }]}>Log Out</Text>
        </TouchableOpacity>

        {loading && (
          <View style={styles.loaderOverlay}>
            <ActivityIndicator size="large" color={colors.accent} />
          </View>
        )}
      </ScrollView>

      {/* Theme Selection Modal */}
      <Modal
        visible={showThemeModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowThemeModal(false)}
      >
        <TouchableOpacity
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
          activeOpacity={1}
          onPress={() => setShowThemeModal(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.addContactCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>Choose theme</Text>

            <TouchableOpacity
              style={styles.themeOptionRow}
              onPress={() => {
                setTheme('light');
                setShowThemeModal(false);
              }}
            >
              <Ionicons
                name={!isDark ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={!isDark ? colors.accent : colors.textSecondary}
              />
              <Ionicons name="sunny-outline" size={20} color={colors.text} style={{ marginLeft: 12 }} />
              <Text style={[styles.themeOptionText, { color: colors.text }]}>Light Mode</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.themeOptionRow}
              onPress={() => {
                setTheme('dark');
                setShowThemeModal(false);
              }}
            >
              <Ionicons
                name={isDark ? 'radio-button-on' : 'radio-button-off'}
                size={22}
                color={isDark ? colors.accent : colors.textSecondary}
              />
              <Ionicons name="moon-outline" size={20} color={colors.text} style={{ marginLeft: 12 }} />
              <Text style={[styles.themeOptionText, { color: colors.text }]}>Dark Mode</Text>
            </TouchableOpacity>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowThemeModal(false)}>
                <Text style={[styles.cancelBtnText, { color: colors.accentText }]}>Close</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Privacy & Security Modal */}
      <Modal
        visible={showPrivacyModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowPrivacyModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.privacyCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.privacyHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitle, { color: colors.text, marginBottom: 0 }]}>
                Privacy & Security
              </Text>
              <TouchableOpacity
                onPress={() => setShowPrivacyModal(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.privacyScroll}>
              {/* Security Status */}
              <View style={[styles.privacyInfoBox, { backgroundColor: colors.badgeBg }]}>
                <MaterialCommunityIcons name="shield-lock-outline" size={20} color={colors.accent} />
                <Text style={[styles.privacyInfoText, { color: colors.accentText }]}>
                  Messages are protected with end-to-end encryption.
                </Text>
              </View>

              {/* Blocked Users Header */}
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Blocked Contacts ({blockedUsers.length})
                </Text>
                <TouchableOpacity
                  style={[styles.blockNewBtn, { backgroundColor: colors.iconCircleBg }]}
                  onPress={() => setShowBlockPicker((prev) => !prev)}
                >
                  <Ionicons
                    name={showBlockPicker ? 'chevron-up' : 'person-remove-outline'}
                    size={16}
                    color={colors.danger}
                  />
                  <Text style={[styles.blockNewBtnText, { color: colors.danger }]}>
                    {showBlockPicker ? 'Hide' : 'Block User'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Pick user to block */}
              {showBlockPicker && (
                <View style={[styles.blockPickerBox, { borderColor: colors.border }]}>
                  {blockableUsers.length === 0 ? (
                    <Text style={[styles.emptyPrivacyText, { color: colors.textSecondary }]}>
                      No contacts available to block.
                    </Text>
                  ) : (
                    blockableUsers.map((user) => (
                      <View
                        key={user._id}
                        style={[styles.privacyUserRow, { borderBottomColor: colors.border }]}
                      >
                        <Image
                          source={user.profilepic ? { uri: user.profilepic } : AvatarImg}
                          style={styles.privacyAvatar}
                        />
                        <View style={styles.privacyUserInfo}>
                          <Text style={[styles.privacyUserName, { color: colors.text }]} numberOfLines={1}>
                            {user.name || 'User'}
                          </Text>
                          {!!user.email && (
                            <Text style={[styles.privacyUserEmail, { color: colors.textSecondary }]} numberOfLines={1}>
                              {user.email}
                            </Text>
                          )}
                        </View>
                        <TouchableOpacity
                          style={[styles.rowActionBtn, { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder }]}
                          onPress={() => handleBlockUser(user)}
                          disabled={actionUserId === user._id}
                        >
                          {actionUserId === user._id ? (
                            <ActivityIndicator size="small" color={colors.danger} />
                          ) : (
                            <Text style={[styles.rowActionText, { color: colors.danger }]}>Block</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </View>
              )}

              {/* Currently blocked users list */}
              {loadingBlocked ? (
                <ActivityIndicator size="small" color={colors.accent} style={{ marginVertical: 18 }} />
              ) : blockedUsers.length === 0 ? (
                <Text style={[styles.emptyPrivacyText, { color: colors.textSecondary }]}>
                  You haven't blocked any users yet.
                </Text>
              ) : (
                blockedUsers.map((user) => (
                  <View
                    key={user._id}
                    style={[styles.privacyUserRow, { borderBottomColor: colors.border }]}
                  >
                    <Image
                      source={user.profilepic ? { uri: user.profilepic } : AvatarImg}
                      style={styles.privacyAvatar}
                    />
                    <View style={styles.privacyUserInfo}>
                      <Text style={[styles.privacyUserName, { color: colors.text }]} numberOfLines={1}>
                        {user.name || 'Blocked User'}
                      </Text>
                      {!!user.email && (
                        <Text style={[styles.privacyUserEmail, { color: colors.textSecondary }]} numberOfLines={1}>
                          {user.email}
                        </Text>
                      )}
                    </View>
                    <TouchableOpacity
                      style={[styles.rowActionBtn, { backgroundColor: colors.badgeBg, borderColor: colors.accent }]}
                      onPress={() => handleUnblockUser(user)}
                      disabled={actionUserId === user._id}
                    >
                      {actionUserId === user._id ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                      ) : (
                        <Text style={[styles.rowActionText, { color: colors.accentText }]}>Unblock</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ))
              )}

              {/* Delete Account Section */}
              <View style={[styles.dangerZone, { borderTopColor: colors.border }]}>
                <Text style={[styles.sectionTitle, { color: colors.danger }]}>Danger Zone</Text>
                <Text style={[styles.dangerDescription, { color: colors.textSecondary }]}>
                  Permanently delete your account, encryption keys, and notification tokens.
                </Text>
                <TouchableOpacity
                  style={[
                    styles.deleteAccountBtn,
                    { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
                    deletingAccount && { opacity: 0.6 },
                  ]}
                  onPress={handleDeleteAccount}
                  disabled={deletingAccount}
                >
                  {deletingAccount ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <>
                      <MaterialIcons name="delete-forever" size={20} color={colors.danger} />
                      <Text style={[styles.deleteAccountText, { color: colors.danger }]}>
                        Delete My Account
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
        {showPrivacyModal && <Toast />}
      </Modal>

      {/* Profile Photo Options Sheet */}
      <Modal
        visible={showPhotoOptionsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhotoOptionsModal(false)}
      >
        <TouchableOpacity
          style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}
          activeOpacity={1}
          onPress={() => setShowPhotoOptionsModal(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.addContactCard, { backgroundColor: colors.surface }]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>Profile Photo</Text>

            <TouchableOpacity
              style={styles.themeOptionRow}
              onPress={() => {
                setShowPhotoOptionsModal(false);
                setShowPhotoViewerModal(true);
              }}
            >
              <Ionicons name="eye-outline" size={22} color={colors.text} />
              <Text style={[styles.themeOptionText, { color: colors.text }]}>View Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.themeOptionRow} onPress={handlePickAvatar}>
              <Ionicons name="image-outline" size={22} color={colors.accent} />
              <Text style={[styles.themeOptionText, { color: colors.text }]}>Change Photo</Text>
            </TouchableOpacity>

            {!!authUser?.user?.profilepic && (
              <TouchableOpacity style={styles.themeOptionRow} onPress={handleRemoveAvatar}>
                <MaterialIcons name="delete-outline" size={22} color={colors.danger} />
                <Text style={[styles.themeOptionText, { color: colors.danger }]}>Remove Photo</Text>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Full-Screen Profile Photo Viewer */}
      <Modal
        visible={showPhotoViewerModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPhotoViewerModal(false)}
      >
        <View style={styles.photoViewerOverlay}>
          <TouchableOpacity
            style={styles.photoViewerClose}
            onPress={() => setShowPhotoViewerModal(false)}
          >
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <Image
            source={authUser?.user?.profilepic ? { uri: authUser.user.profilepic } : AvatarImg}
            style={styles.photoViewerImage}
            resizeMode="contain"
          />
        </View>
      </Modal>

      {/* Preview Profile Photo Before Saving */}
      <Modal
        visible={!!previewPhotoUri}
        transparent
        animationType="fade"
        onRequestClose={() => !loading && setPreviewPhotoUri(null)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.confirmCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.confirmTitle, { color: colors.text }]}>Preview Profile Photo</Text>
            {!!previewPhotoUri && (
              <Image
                source={{ uri: previewPhotoUri }}
                style={styles.previewAvatarLarge}
                resizeMode="cover"
              />
            )}
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong }]}
                onPress={() => setPreviewPhotoUri(null)}
                disabled={loading}
              >
                <Text style={[styles.confirmCancelText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmDeleteBtn, { backgroundColor: colors.accent }]}
                onPress={handleSaveAvatar}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#0b141a" />
                ) : (
                  <Text style={styles.submitBtnText}>Save</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {!!previewPhotoUri && <Toast />}
      </Modal>

      {/* Log Out Confirmation Popup */}
      <Modal
        visible={showLogoutConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => !loggingOut && setShowLogoutConfirmModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.confirmCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.confirmIconCircle, { backgroundColor: colors.dangerBg }]}>
              <Image
                source={LogoutIcon}
                style={[styles.logoutPopupIcon, { tintColor: colors.danger }]}
                resizeMode="contain"
              />
            </View>
            <Text style={[styles.confirmTitle, { color: colors.text }]}>
              Log Out?
            </Text>
            <Text style={[styles.confirmSubtitle, { color: colors.textSecondary }]}>
              Are you sure you want to log out of ChatApp?
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong }]}
                onPress={() => setShowLogoutConfirmModal(false)}
                disabled={loggingOut}
                activeOpacity={0.8}
              >
                <Text style={[styles.confirmCancelText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.confirmBtn,
                  styles.confirmDeleteBtn,
                  { backgroundColor: colors.danger },
                  loggingOut && { opacity: 0.7 },
                ]}
                onPress={confirmLogout}
                disabled={loggingOut}
                activeOpacity={0.8}
              >
                {loggingOut ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.confirmDeleteText}>Log Out</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {showLogoutConfirmModal && <Toast />}
      </Modal>

      {/* Delete Account Confirmation Popup */}
      <Modal
        visible={showDeleteConfirmModal}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingAccount && setShowDeleteConfirmModal(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.confirmCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.confirmIconCircle, { backgroundColor: colors.dangerBg }]}>
              <MaterialIcons name="delete-forever" size={30} color={colors.danger} />
            </View>
            <Text style={[styles.confirmTitle, { color: colors.text }]}>
              Delete My Account?
            </Text>
            <Text style={[styles.confirmSubtitle, { color: colors.textSecondary }]}>
              This will permanently delete your ChatApp account, encryption keys, and device tokens. This action cannot be undone.
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong }]}
                onPress={() => setShowDeleteConfirmModal(false)}
                disabled={deletingAccount}
                activeOpacity={0.8}
              >
                <Text style={[styles.confirmCancelText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.confirmBtn,
                  styles.confirmDeleteBtn,
                  { backgroundColor: colors.danger },
                  deletingAccount && { opacity: 0.7 },
                ]}
                onPress={confirmDeleteAccount}
                disabled={deletingAccount}
                activeOpacity={0.8}
              >
                {deletingAccount ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.confirmDeleteText}>Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {showDeleteConfirmModal && <Toast />}
      </Modal>

      {/* Add Contact Modal */}
      <Modal visible={showAddContactModal} transparent animationType="slide" onRequestClose={() => setShowAddContactModal(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
          <View style={[styles.addContactCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Add New Contact</Text>
            <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>Enter the email address of the person you want to chat with.</Text>
            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceAlt,
                  color: colors.text,
                  borderColor: colors.borderStrong,
                },
              ]}
              placeholder="user@example.com"
              placeholderTextColor={colors.textSecondary}
              keyboardType="email-address"
              autoCapitalize="none"
              value={contactEmail}
              onChangeText={setContactEmail}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddContactModal(false)}>
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.submitBtn} onPress={handleAddContact}>
                <Text style={styles.submitBtnText}>Add Contact</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        {showAddContactModal && <Toast />}
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b141a' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#0b141a',
  },
  headerTitle: { color: '#ffffff', fontSize: 22, fontWeight: 'bold' },
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  headerSearchIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  iconBtn: { marginLeft: 16 },
  scrollContent: { paddingBottom: 40 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#1a2730',
  },
  avatarWrapper: { position: 'relative' },
  avatar: { width: 68, height: 68, borderRadius: 34 },
  cameraIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#25d366',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0b141a',
  },
  badgeCameraIcon: {
    width: 14,
    height: 14,
    tintColor: '#0b141a',
  },
  profileInfo: { flex: 1, marginLeft: 16 },
  userName: { color: '#ffffff', fontSize: 20, fontWeight: 'bold' },
  userEmail: { color: '#8696a0', fontSize: 14, marginTop: 2 },
  encryptionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    backgroundColor: '#102820',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  encryptionBadgeText: {
    color: '#a8f5c8',
    fontSize: 11,
    marginLeft: 4,
    fontWeight: '600',
  },
  menuSection: { marginTop: 12 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  menuIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuTextContainer: { flex: 1, marginLeft: 14 },
  menuTitle: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  menuSubtitle: { color: '#8696a0', fontSize: 13, marginTop: 2 },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1c1517',
    marginHorizontal: 16,
    marginTop: 28,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#7f1d1d',
  },
  logoutIconImage: {
    width: 20,
    height: 20,
    tintColor: '#ef4444',
  },
  logoutText: { color: '#ef4444', fontSize: 16, fontWeight: 'bold', marginLeft: 8 },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  addContactCard: {
    backgroundColor: '#1f2c34',
    padding: 20,
    borderRadius: 16,
  },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  modalSubtitle: { color: '#8696a0', fontSize: 13, marginBottom: 16, lineHeight: 18 },
  modalInput: {
    backgroundColor: '#111b21',
    color: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#2a3942',
    marginBottom: 20,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  cancelBtn: { paddingVertical: 8, paddingHorizontal: 16, marginRight: 8 },
  cancelBtnText: { color: '#8696a0', fontSize: 15, fontWeight: '600' },
  submitBtn: {
    backgroundColor: '#25d366',
    paddingVertical: 8,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  submitBtnText: { color: '#0b141a', fontSize: 15, fontWeight: 'bold' },
  themeOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  themeOptionText: {
    fontSize: 16,
    fontWeight: '500',
    marginLeft: 10,
  },
  privacyCard: {
    borderRadius: 16,
    padding: 18,
    maxHeight: '82%',
  },
  privacyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  privacyScroll: {
    flexGrow: 0,
  },
  privacyInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 16,
  },
  privacyInfoText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '500',
    marginLeft: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  blockNewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  blockNewBtnText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  blockPickerBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  privacyUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  privacyAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  privacyUserInfo: {
    flex: 1,
    marginLeft: 10,
    marginRight: 8,
  },
  privacyUserName: {
    fontSize: 14,
    fontWeight: '600',
  },
  privacyUserEmail: {
    fontSize: 12,
    marginTop: 1,
  },
  rowActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 68,
    alignItems: 'center',
  },
  rowActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyPrivacyText: {
    fontSize: 13,
    paddingVertical: 12,
    textAlign: 'center',
  },
  dangerZone: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  dangerDescription: {
    fontSize: 12.5,
    marginTop: 4,
    marginBottom: 12,
    lineHeight: 18,
  },
  deleteAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  deleteAccountText: {
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  confirmCard: {
    borderRadius: 18,
    padding: 22,
    alignItems: 'center',
  },
  confirmIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  confirmTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
  },
  confirmActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 12,
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  confirmDeleteBtn: {
    borderColor: 'transparent',
  },
  confirmCancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  confirmDeleteText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: 'bold',
  },
  photoViewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoViewerClose: {
    position: 'absolute',
    top: 44,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  photoViewerImage: {
    width: '92%',
    height: '75%',
  },
  previewAvatarLarge: {
    width: 180,
    height: 180,
    borderRadius: 90,
    marginVertical: 18,
    borderWidth: 3,
    borderColor: '#25d366',
  },
  logoutPopupIcon: {
    width: 28,
    height: 28,
  },
});

export default ProfileScreen;
