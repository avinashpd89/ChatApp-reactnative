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
  const [contactEmail, setContactEmail] = useState('');

  const handleUpdateAvatar = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      quality: 0.5,
    });

    if (result.didCancel || !result.assets || result.assets.length === 0) {
      return;
    }

    const asset = result.assets[0];
    const base64Data = `data:${asset.type};base64,${asset.base64}`;

    setLoading(true);
    try {
      const res = await axios.put(
        `${API_URL}/user/update`,
        { profilepic: base64Data },
        { headers: { Authorization: `Bearer ${authUser?.token}` } }
      );

      if (res.data) {
        const updatedUser = {
          ...authUser,
          user: { ...authUser.user, profilepic: res.data.user.profilepic },
        };
        setAuthUser(updatedUser);
        Toast.show({ type: 'success', text1: 'Profile photo updated' });
      }
    } catch (error) {
      console.log('Error updating profile pic:', error);
      Toast.show({ type: 'error', text1: 'Update failed', text2: error.message });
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

  const handleLogout = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out of ChatApp?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await axios.post(`${API_URL}/user/logout`);
          } catch (e) {}
          logout();
        },
      },
    ]);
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
          <TouchableOpacity style={styles.avatarWrapper} onPress={handleUpdateAvatar} activeOpacity={0.8}>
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

          <TouchableOpacity style={styles.menuItem}>
            <View style={[styles.menuIconCircle, { backgroundColor: colors.iconCircleBg }]}>
              <MaterialIcons name="security" size={22} color="#3b82f6" />
            </View>
            <View style={styles.menuTextContainer}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>Privacy & Security</Text>
              <Text style={[styles.menuSubtitle, { color: colors.textSecondary }]}>Block contacts, disappearing messages</Text>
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
});

export default ProfileScreen;
