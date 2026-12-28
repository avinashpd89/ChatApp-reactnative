import React from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';

const AvatarImg = require('../assets/avatar.jpg');
const BackArrowIcon = require('../assets/BackArrow.png');

const GroupInfoModal = ({ visible, isOpen, onClose, group }) => {
  const isVisible = visible !== undefined ? visible : !!isOpen;
  const { colors } = useTheme();

  if (!group || !isVisible) return null;

  const members = group.members || [];

  return (
    <Modal visible={isVisible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <StatusBar barStyle={colors.statusBarStyle} backgroundColor={colors.background} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.borderStrong }]}>
          <TouchableOpacity onPress={onClose} style={styles.backButton}>
            <Image source={BackArrowIcon} style={[styles.modalBackIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Group Info</Text>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Profile Section */}
          <View style={[styles.profileSection, { borderBottomColor: colors.surfaceAlt }]}>
            <Image
              source={group.groupProfilePic ? { uri: group.groupProfilePic } : AvatarImg}
              style={styles.avatar}
            />
            <Text style={[styles.name, { color: colors.text }]}>{group.groupName}</Text>
            <Text style={[styles.memberCount, { color: colors.textSecondary }]}>Group • {members.length} members</Text>
          </View>

          {/* Members List */}
          <View style={styles.membersSection}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{members.length} members</Text>
            {members.map((member, index) => {
              const mName = typeof member === 'object' ? member.name : 'Member';
              const mAvatar = typeof member === 'object' ? member.profilepic : null;
              return (
                <View key={index} style={[styles.memberItem, { borderBottomColor: colors.border }]}>
                  <Image
                    source={mAvatar ? { uri: mAvatar } : AvatarImg}
                    style={styles.memberAvatar}
                  />
                  <Text style={[styles.memberName, { color: colors.text }]}>{mName}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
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
  memberCount: { color: '#8696a0', fontSize: 14, marginTop: 4 },
  membersSection: { padding: 16 },
  sectionTitle: { color: '#8696a0', fontSize: 13, fontWeight: '600', marginBottom: 12 },
  memberItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#111b21',
  },
  memberAvatar: { width: 44, height: 44, borderRadius: 22, marginRight: 12 },
  memberName: { color: '#fff', fontSize: 16, fontWeight: '500' },
});

export default GroupInfoModal;
