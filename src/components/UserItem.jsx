import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import useConversation from '../zustand/useConversation';
import { useSocketContext } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import NotificationBadge from './NotificationBadge';

const AvatarImg = require('../assets/avatar.jpg');
const SingleTickIcon = require('../assets/Singletick.png');
const DoubleTickIcon = require('../assets/doubletick.png');

const UserItem = ({
  user,
  onPress,
  onLongPress,
  onAvatarPress,
  isMultiSelected = false,
  isPinned = false,
  isMuted = false,
}) => {
  const { selectedConversation, unreadCounts, lastMessages } = useConversation();
  const isSelected = selectedConversation?._id === user._id;
  const { onlineUsers } = useSocketContext();
  const { colors } = useTheme();

  const isOnline = (onlineUsers || []).some((id) => id?.toString() === user._id?.toString());
  const lastMsg = lastMessages?.[user._id?.toString()];
  const unreadCount = unreadCounts?.[user._id?.toString()] || 0;

  return (
    <TouchableOpacity
      style={[
        styles.container,
        isSelected && { backgroundColor: colors.selectedRow },
        isMultiSelected && styles.multiSelectedContainer,
      ]}
      onPress={() => onPress(user)}
      onLongPress={() => onLongPress && onLongPress(user)}
      delayLongPress={280}
      activeOpacity={0.7}
    >
      <TouchableOpacity
        style={styles.avatarContainer}
        onPress={() =>
          isMultiSelected
            ? onPress(user)
            : onAvatarPress
            ? onAvatarPress(user)
            : onPress(user)
        }
        activeOpacity={0.8}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      >
        <Image
          source={user.profilepic ? { uri: user.profilepic } : AvatarImg}
          style={[styles.avatar, { backgroundColor: colors.surface }]}
        />
        {isMultiSelected ? (
          <View style={[styles.selectedCheckBadge, { borderColor: colors.background }]}>
            <Ionicons name="checkmark" size={13} color="#0b141a" />
          </View>
        ) : (
          isOnline && <View style={[styles.onlineStatus, { borderColor: colors.background }]} />
        )}
      </TouchableOpacity>

      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
            {user.isGroup ? user.groupName : user.name}
          </Text>
          {lastMsg?.time && (
            <Text style={[styles.time, { color: colors.textSecondary }, unreadCount > 0 && styles.timeUnread]}>
              {lastMsg.time}
            </Text>
          )}
        </View>

        <View style={styles.footer}>
          <View style={styles.lastMsgRow}>
            {lastMsg?.text && unreadCount === 0 && (
              <Image
                source={isOnline ? DoubleTickIcon : SingleTickIcon}
                style={[styles.previewTick, { tintColor: colors.textSecondary }]}
                resizeMode="contain"
              />
            )}
            <Text style={[styles.lastMsg, { color: colors.textSecondary }]} numberOfLines={1}>
              {lastMsg?.text || ''}
            </Text>
          </View>
          <View style={styles.footerRightIcons}>
            {isMuted && (
              <Ionicons
                name="notifications-off"
                size={15}
                color={colors.textSecondary}
                style={styles.statusIcon}
              />
            )}
            {isPinned && (
              <MaterialCommunityIcons
                name="pin"
                size={15}
                color={colors.textSecondary}
                style={styles.statusIcon}
              />
            )}
            {unreadCount > 0 && <NotificationBadge count={unreadCount} />}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  selectedContainer: { backgroundColor: '#102820' },
  multiSelectedContainer: { backgroundColor: 'rgba(37, 211, 102, 0.16)' },
  avatarContainer: { position: 'relative' },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#1f2c34' },
  selectedCheckBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#25d366',
    borderWidth: 2,
    borderColor: '#0b141a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  onlineStatus: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#25d366',
    borderWidth: 2,
    borderColor: '#0b141a',
  },
  content: { flex: 1, marginLeft: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: '#ffffff', fontSize: 16, fontWeight: '600', flex: 1 },
  time: { color: '#8696a0', fontSize: 12 },
  timeUnread: { color: '#25d366', fontWeight: 'bold' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  lastMsgRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 },
  previewTick: { width: 14, height: 14, tintColor: '#8696a0', marginRight: 4 },
  lastMsg: { color: '#8696a0', fontSize: 14, flex: 1 },
  footerRightIcons: { flexDirection: 'row', alignItems: 'center' },
  statusIcon: { marginRight: 5 },
});

export default UserItem;
