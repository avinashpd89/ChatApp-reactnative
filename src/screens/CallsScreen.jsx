import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import useConversation from '../zustand/useConversation';
import { useAuth } from '../context/Authprovider';
import { useCall } from '../context/CallContext';
import { useTheme } from '../context/ThemeContext';
import userGetAllUsers from '../hooks/userGetAllUsers';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Toast from 'react-native-toast-message';

const AvatarImg = require('../assets/avatar.jpg');
const TelephoneIcon = require('../assets/telephone.png');
const SearchIcon = require('../assets/search.png');
const VideocallIcon = require('../assets/Videocall.png');
const BackArrowIcon = require('../assets/BackArrow.png');
const ThreeDotsIcon = require('../assets/Three dots.png');
const DeleteIcon = require('../assets/delete.png');
const IncomingCallIcon = require('../assets/incomingcall.png');
const OutgoingCallIcon = require('../assets/outgoingcall.png');

const CallsScreen = () => {
  const { callHistory, deleteCallHistory, clearCallHistory } = useConversation();
  const [authUser] = useAuth();
  const { initiateCall } = useCall();
  const { colors } = useTheme();
  const [allUsers] = userGetAllUsers();
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMenu, setShowMenu] = useState(false);

  const userCallHistory = (callHistory || []).filter((call) => {
    if (call.ownerId !== authUser?.user?._id) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (call.name || '').toLowerCase().includes(q) ||
      (call.type || '').toLowerCase().includes(q)
    );
  });

  const handleDelete = (id) => {
    deleteCallHistory(id);
    Toast.show({ type: 'success', text1: 'Call log removed' });
  };

  const handleClearCallHistory = () => {
    setShowMenu(false);
    Alert.alert(
      'Clear call history?',
      'Do you want to clear your entire call log?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            clearCallHistory(authUser?.user?._id);
            Toast.show({ type: 'success', text1: 'Call history cleared' });
          },
        },
      ]
    );
  };

  const handleStartCall = (user, type = 'audio') => {
    setShowContactsModal(false);
    initiateCall(user, type);
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (date.toDateString() === today.toDateString()) {
      return `Today, ${timeString}`;
    } else if (date.toDateString() === yesterday.toDateString()) {
      return `Yesterday, ${timeString}`;
    } else {
      const day = date.getDate();
      const month = date.toLocaleString('default', { month: 'short' });
      return `${day} ${month}, ${timeString}`;
    }
  };

  const renderItem = ({ item }) => {
    const isIncoming = item.direction === 'incoming';
    const isMissed = item.direction === 'missed';
    const isVideo = item.type === 'video';

    return (
      <View style={styles.callItem}>
        <Image
          source={item.profilepic ? { uri: item.profilepic } : AvatarImg}
          style={styles.avatar}
        />
        <View style={styles.callInfo}>
          <Text style={[styles.name, { color: colors.text }, isMissed && styles.missedName]}>
            {item.name || 'Unknown'}
          </Text>
          <View style={styles.timeContainer}>
            <Image
              source={isIncoming ? IncomingCallIcon : OutgoingCallIcon}
              style={[
                styles.callDirectionIcon,
                { tintColor: isMissed ? '#ef4444' : '#25d366' },
              ]}
              resizeMode="contain"
            />
            <Text style={[styles.time, { color: colors.textSecondary }]}>{formatTime(item.timestamp)}</Text>
          </View>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.callIconBtn}
            onPress={() => handleStartCall({ _id: item.contactId, name: item.name, profilepic: item.profilepic }, isVideo ? 'video' : 'audio')}
          >
            {isVideo ? (
              <Image source={VideocallIcon} style={styles.actionVideoIcon} resizeMode="contain" />
            ) : (
              <Image source={TelephoneIcon} style={styles.actionPhoneIcon} resizeMode="contain" />
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteBtn}>
            <Image source={DeleteIcon} style={[styles.deleteLogIcon, { tintColor: colors.textSecondary }]} resizeMode="contain" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header / Search Bar */}
      {showSearch ? (
        <View style={[styles.searchHeader, { backgroundColor: colors.surface }]}>
          <TouchableOpacity
            onPress={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            style={styles.searchBackBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search calls..."
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <View style={[styles.header, { backgroundColor: colors.background }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Calls</Text>
          <View style={styles.headerIcons}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setShowSearch(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Image source={SearchIcon} style={[styles.headerSearchIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setShowMenu(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Image source={ThreeDotsIcon} style={[styles.headerDotsIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      <FlatList
        data={userCallHistory}
        keyExtractor={(item, index) => item.id || index.toString()}
        renderItem={renderItem}
        ListHeaderComponent={
          <View>
            {/* Create Call Link Item */}
            <TouchableOpacity style={styles.callLinkCard}>
              <View style={styles.linkIconCircle}>
                <Ionicons name="link" size={22} color={colors.onAccent} />
              </View>
              <View style={styles.callLinkInfo}>
                <Text style={[styles.linkTitle, { color: colors.text }]}>Create call link</Text>
                <Text style={[styles.linkSubtitle, { color: colors.textSecondary }]}>Share a link for your WhatsApp call</Text>
              </View>
            </TouchableOpacity>

            <Text style={[styles.recentSectionTitle, { color: colors.textSecondary }]}>Recent</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialIcons name="phone-missed" size={48} color={colors.textSecondary} style={{ marginBottom: 12 }} />
            <Text style={[styles.emptyText, { color: colors.text }]}>No recent calls</Text>
            <Text style={[styles.emptySubText, { color: colors.textSecondary }]}>
              To start a call with your contacts, tap the call button below.
            </Text>
          </View>
        }
      />

      {/* Floating Action Button for New Call */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowContactsModal(true)}
        activeOpacity={0.8}
      >
        <Image source={TelephoneIcon} style={[styles.fabPhoneIcon, { tintColor: colors.onAccent }]} resizeMode="contain" />
      </TouchableOpacity>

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
          <View style={[styles.dropdownMenu, { backgroundColor: colors.menuBg || colors.surface }]}>
            <TouchableOpacity
              style={styles.dropdownItem}
              onPress={handleClearCallHistory}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger || '#ef4444'} style={{ marginRight: 10 }} />
              <Text style={[styles.dropdownText, { color: colors.danger || '#ef4444' }]}>
                Clear call history
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Select Contact for Call Modal */}
      <Modal
        visible={showContactsModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowContactsModal(false)}
      >
        <View style={[styles.contactsModalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.contactsModalHeader, { borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={() => setShowContactsModal(false)}>
              <Image source={BackArrowIcon} style={[styles.modalBackIcon, { tintColor: colors.iconTint }]} resizeMode="contain" />
            </TouchableOpacity>
            <Text style={[styles.contactsModalTitle, { color: colors.text }]}>Select Contact to Call</Text>
          </View>

          <FlatList
            data={allUsers || []}
            keyExtractor={(item) => item._id}
            renderItem={({ item }) => (
              <View style={[styles.contactItem, { borderBottomColor: colors.border }]}>
                <Image
                  source={item.profilepic ? { uri: item.profilepic } : AvatarImg}
                  style={styles.avatar}
                />
                <Text style={[styles.contactName, { color: colors.text }]}>{item.name}</Text>
                <View style={styles.contactActions}>
                  <TouchableOpacity
                    style={styles.callActionBtn}
                    onPress={() => handleStartCall(item, 'audio')}
                  >
                    <Image source={TelephoneIcon} style={styles.contactPhoneIcon} resizeMode="contain" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.callActionBtn}
                    onPress={() => handleStartCall(item, 'video')}
                  >
                    <Image source={VideocallIcon} style={styles.contactVideoIcon} resizeMode="contain" />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        </View>
        {showContactsModal && <Toast />}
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
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchBackBtn: {
    marginRight: 10,
    padding: 4,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 4,
  },
  headerIcons: { flexDirection: 'row', alignItems: 'center' },
  iconBtn: { marginLeft: 16 },
  headerSearchIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  headerDotsIcon: { width: 20, height: 20, tintColor: '#ffffff' },
  callLinkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  linkIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
  },
  callLinkInfo: { flex: 1, marginLeft: 14 },
  linkTitle: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  linkSubtitle: { color: '#8696a0', fontSize: 13, marginTop: 2 },
  recentSectionTitle: {
    color: '#8696a0',
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
  },
  callItem: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  callInfo: { flex: 1, marginLeft: 14 },
  name: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  missedName: { color: '#ef4444' },
  timeContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 3 },
  time: { color: '#8696a0', fontSize: 13 },
  actions: { flexDirection: 'row', alignItems: 'center' },
  callIconBtn: { padding: 8, marginRight: 6 },
  callDirectionIcon: {
    width: 14,
    height: 14,
    marginRight: 4,
  },
  actionPhoneIcon: { width: 20, height: 20, tintColor: '#25d366' },
  deleteBtn: { padding: 8 },
  deleteLogIcon: { width: 18, height: 18, tintColor: '#8696a0' },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 80,
    paddingHorizontal: 30,
  },
  emptyText: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
  emptySubText: { color: '#8696a0', fontSize: 14, textAlign: 'center', marginTop: 6 },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#25d366',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
  },
  fabPhoneIcon: { width: 24, height: 24, tintColor: '#0b141a' },
  contactsModalContainer: {
    flex: 1,
    backgroundColor: '#0b141a',
    paddingTop: 45,
  },
  contactsModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1a2730',
  },
  contactsModalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 16,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#111b21',
  },
  contactName: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '600', marginLeft: 14 },
  contactActions: { flexDirection: 'row' },
  callActionBtn: { padding: 10, marginLeft: 6 },
  contactPhoneIcon: { width: 20, height: 20, tintColor: '#25d366' },
  contactVideoIcon: { width: 22, height: 22, tintColor: '#25d366' },
  actionVideoIcon: { width: 22, height: 22, tintColor: '#25d366' },
  modalBackIcon: { width: 22, height: 22, tintColor: '#ffffff' },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  dropdownMenu: {
    position: 'absolute',
    top: 52,
    right: 14,
    borderRadius: 8,
    paddingVertical: 6,
    minWidth: 190,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  dropdownText: {
    fontSize: 15,
    fontWeight: '500',
  },
});

export default CallsScreen;
