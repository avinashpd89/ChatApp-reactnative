import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import axios from 'axios';
import { API_URL } from '../config/api';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const AvatarImg = require('../assets/avatar.jpg');
const BackArrowIcon = require('../assets/BackArrow.png');
const VideocallIcon = require('../assets/Videocall.png');

const UserInfoModal = ({ visible, isOpen, onClose, user }) => {
  const isVisible = visible !== undefined ? visible : !!isOpen;
  const [authUser] = useAuth();
  const { colors } = useTheme();
  const [mediaItems, setMediaItems] = useState([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [showFullAvatar, setShowFullAvatar] = useState(false);

  useEffect(() => {
    if (isVisible && user?._id) {
      const fetchMedia = async () => {
        setLoadingMedia(true);
        try {
          const res = await axios.get(`${API_URL}/message/get/${user._id}`, {
            headers: { Authorization: `Bearer ${authUser?.token}` },
          });
          const messages = res.data || [];
          const extractedMedia = messages
            .filter((m) => m.messageType === 'image' || m.messageType === 'video')
            .map((m) => ({
              id: m._id,
              type: m.messageType,
              url: m.message,
              timestamp: m.createdAt,
            }));
          setMediaItems(extractedMedia);
        } catch (err) {
          console.error('Error fetching media', err);
        } finally {
          setLoadingMedia(false);
        }
      };
      fetchMedia();
    }
  }, [isVisible, user?._id]);

  if (!user || !isVisible) return null;

  return (
    <Modal visible={isVisible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <StatusBar barStyle={colors.statusBarStyle} backgroundColor={colors.background} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderStrong }]}>
          <TouchableOpacity onPress={onClose} style={styles.backButton}>
            <Image source={BackArrowIcon} style={[styles.modalBackIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Contact Info</Text>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Profile Card */}
          <View style={[styles.profileSection, { borderBottomColor: colors.surfaceAlt }]}>
            <TouchableOpacity activeOpacity={0.85} onPress={() => setShowFullAvatar(true)}>
              <Image
                source={user.profilepic ? { uri: user.profilepic } : AvatarImg}
                style={styles.avatar}
              />
            </TouchableOpacity>
            <Text style={[styles.name, { color: colors.text }]}>{user.name || 'User'}</Text>
            <Text style={[styles.email, { color: colors.textSecondary }]}>{user.email}</Text>
            <View style={[styles.encryptionBadge, { backgroundColor: colors.badgeBg }]}>
              <MaterialCommunityIcons name="lock" size={14} color={colors.accent} />
              <Text style={[styles.encryptionBadgeText, { color: colors.accentText }]}>End-to-End Encrypted</Text>
            </View>
          </View>

          {/* Media Section */}
          <View style={styles.mediaSection}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Media, links, and docs</Text>
              <Text style={[styles.mediaCount, { color: colors.textSecondary }]}>{mediaItems.length}</Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaGrid}>
              {loadingMedia ? (
                <ActivityIndicator color={colors.accent} style={{ margin: 20 }} />
              ) : mediaItems.length > 0 ? (
                mediaItems.map((item) => (
                  <View key={item.id} style={styles.mediaItem}>
                    {item.type === 'image' ? (
                      <Image source={{ uri: item.url }} style={styles.mediaThumbnail} />
                    ) : (
                      <View style={[styles.videoThumbnail, { backgroundColor: colors.surface }]}>
                        <Ionicons name="videocam" size={24} color={colors.iconTint} />
                      </View>
                    )}
                  </View>
                ))
              ) : (
                <Text style={[styles.noMediaText, { color: colors.textSecondary }]}>No media shared yet</Text>
              )}
            </ScrollView>
          </View>
        </ScrollView>

        {/* Full-screen Profile Photo Preview */}
        <Modal
          visible={showFullAvatar}
          transparent
          animationType="fade"
          onRequestClose={() => setShowFullAvatar(false)}
        >
          <View style={styles.fullAvatarOverlay}>
            <TouchableOpacity
              style={styles.fullAvatarClose}
              onPress={() => setShowFullAvatar(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="close" size={28} color="#ffffff" />
            </TouchableOpacity>
            <Image
              source={user.profilepic ? { uri: user.profilepic } : AvatarImg}
              style={styles.fullAvatarImage}
              resizeMode="contain"
            />
          </View>
        </Modal>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0b141a' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#1f2c34',
    borderBottomWidth: 1,
    borderBottomColor: '#2a3942',
  },
  backButton: { padding: 4, marginRight: 16 },
  modalBackIcon: { width: 22, height: 22, tintColor: '#ffffff' },
  headerTitle: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  scrollContent: { paddingBottom: 40 },
  profileSection: {
    alignItems: 'center',
    paddingVertical: 24,
    borderBottomWidth: 8,
    borderBottomColor: '#111b21',
  },
  avatar: { width: 100, height: 100, borderRadius: 50, marginBottom: 12 },
  name: { color: '#ffffff', fontSize: 22, fontWeight: 'bold' },
  email: { color: '#8696a0', fontSize: 14, marginTop: 4 },
  encryptionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    backgroundColor: '#102820',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  encryptionBadgeText: { color: '#a8f5c8', fontSize: 12, marginLeft: 4, fontWeight: '600' },
  mediaSection: { padding: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { color: '#ffffff', fontSize: 15, fontWeight: '600' },
  mediaCount: { color: '#8696a0', fontSize: 14 },
  mediaGrid: { flexDirection: 'row', alignItems: 'center' },
  mediaItem: { width: 75, height: 75, borderRadius: 8, marginRight: 8, overflow: 'hidden' },
  mediaThumbnail: { width: '100%', height: '100%' },
  videoThumbnail: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1f2c34',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noMediaText: { color: '#8696a0', fontSize: 13, paddingVertical: 10 },
  fullAvatarOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullAvatarClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    padding: 6,
  },
  fullAvatarImage: {
    width: '92%',
    height: '70%',
  },
});

export default UserInfoModal;
