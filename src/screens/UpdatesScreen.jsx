import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
} from 'react-native';
import { useAuth } from '../context/Authprovider';
import userGetAllUsers from '../hooks/userGetAllUsers';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Toast from 'react-native-toast-message';

const AvatarImg = require('../assets/avatar.jpg');

const UpdatesScreen = () => {
  const [authUser] = useAuth();
  const [allUsers] = userGetAllUsers();
  const [myStatus, setMyStatus] = useState(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatusText, setNewStatusText] = useState('');
  const [activeStory, setActiveStory] = useState(null);

  const sampleStatuses = (allUsers || []).slice(0, 5).map((u, i) => ({
    id: u._id,
    name: u.name,
    profilepic: u.profilepic,
    time: `${i + 1}0 minutes ago`,
    text: i % 2 === 0 ? "Enjoying a great weekend! 🌟" : "Working on new mobile app features! 🚀",
  }));

  const handleAddStatus = () => {
    if (!newStatusText.trim()) return;
    setMyStatus({
      text: newStatusText,
      time: 'Just now',
    });
    setNewStatusText('');
    setShowStatusModal(false);
    Toast.show({ type: 'success', text1: 'Status updated' });
  };

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Top Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Updates</Text>
          <View style={styles.headerIcons}>
            <TouchableOpacity style={styles.iconBtn}>
              <Ionicons name="search-outline" size={22} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn}>
              <MaterialCommunityIcons name="dots-vertical" size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Status Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Status</Text>

          {/* My Status */}
          <TouchableOpacity
            style={styles.statusItem}
            onPress={() => (myStatus ? setActiveStory({ name: 'My Status', text: myStatus.text, profilepic: authUser?.user?.profilepic }) : setShowStatusModal(true))}
          >
            <View style={styles.myAvatarWrapper}>
              <Image
                source={authUser?.user?.profilepic ? { uri: authUser.user.profilepic } : AvatarImg}
                style={[styles.avatar, myStatus && styles.activeRing]}
              />
              {!myStatus && (
                <View style={styles.plusBadge}>
                  <Ionicons name="add" size={14} color="#fff" />
                </View>
              )}
            </View>
            <View style={styles.statusInfo}>
              <Text style={styles.statusName}>My status</Text>
              <Text style={styles.statusSubtitle}>
                {myStatus ? myStatus.time : 'Tap to add status update'}
              </Text>
            </View>
            <TouchableOpacity style={styles.editStatusBtn} onPress={() => setShowStatusModal(true)}>
              <MaterialIcons name="edit" size={20} color="#25d366" />
            </TouchableOpacity>
          </TouchableOpacity>

          {/* Recent Updates */}
          <Text style={styles.subSectionTitle}>Recent updates</Text>
          {sampleStatuses.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.statusItem}
              onPress={() => setActiveStory(item)}
            >
              <View style={styles.storyRingWrapper}>
                <Image
                  source={item.profilepic ? { uri: item.profilepic } : AvatarImg}
                  style={styles.storyAvatar}
                />
              </View>
              <View style={styles.statusInfo}>
                <Text style={styles.statusName}>{item.name}</Text>
                <Text style={styles.statusSubtitle}>{item.time}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Channels Section */}
        <View style={styles.channelsSection}>
          <View style={styles.channelsHeader}>
            <Text style={styles.sectionTitle}>Channels</Text>
            <TouchableOpacity>
              <Text style={styles.exploreText}>Explore</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.channelsDesc}>
            Stay updated on topics you care about. Find channels to follow below.
          </Text>

          <View style={styles.channelItem}>
            <View style={styles.channelIcon}>
              <MaterialCommunityIcons name="newspaper-variant" size={24} color="#25d366" />
            </View>
            <View style={styles.channelInfo}>
              <Text style={styles.channelName}>ChatApp News & Updates</Text>
              <Text style={styles.channelFollowers}>1.2M followers</Text>
            </View>
            <TouchableOpacity style={styles.followBtn}>
              <Text style={styles.followBtnText}>Follow</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Floating Action Buttons */}
      <View style={styles.fabContainer}>
        <TouchableOpacity style={styles.smallFab} onPress={() => setShowStatusModal(true)}>
          <MaterialIcons name="edit" size={20} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.largeFab} onPress={() => setShowStatusModal(true)}>
          <Ionicons name="camera" size={24} color="#0b141a" />
        </TouchableOpacity>
      </View>

      {/* Status Viewer Modal */}
      {activeStory && (
        <Modal visible={true} transparent animationType="fade" onRequestClose={() => setActiveStory(null)}>
          <View style={styles.storyViewerContainer}>
            <View style={styles.storyProgressBar}>
              <View style={styles.storyProgressFill} />
            </View>
            <View style={styles.storyHeader}>
              <Image
                source={activeStory.profilepic ? { uri: activeStory.profilepic } : AvatarImg}
                style={styles.storyViewerAvatar}
              />
              <Text style={styles.storyViewerName}>{activeStory.name}</Text>
              <TouchableOpacity onPress={() => setActiveStory(null)} style={{ marginLeft: 'auto' }}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={styles.storyContent}>
              <Text style={styles.storyText}>{activeStory.text}</Text>
            </View>
          </View>
        </Modal>
      )}

      {/* Add Status Modal */}
      <Modal visible={showStatusModal} transparent animationType="slide" onRequestClose={() => setShowStatusModal(false)}>
        <View style={styles.addStatusContainer}>
          <View style={styles.addStatusHeader}>
            <TouchableOpacity onPress={() => setShowStatusModal(false)}>
              <Ionicons name="close" size={28} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.addStatusTitle}>New Status</Text>
            <TouchableOpacity onPress={handleAddStatus}>
              <Ionicons name="send" size={24} color="#25d366" />
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.addStatusInput}
            placeholder="Type a status update..."
            placeholderTextColor="#8696a0"
            multiline
            value={newStatusText}
            onChangeText={setNewStatusText}
            autoFocus
          />
        </View>
      </Modal>
    </View>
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
  iconBtn: { marginLeft: 16 },
  section: { paddingHorizontal: 16, marginTop: 8 },
  sectionTitle: { color: '#ffffff', fontSize: 18, fontWeight: '700', marginBottom: 12 },
  subSectionTitle: { color: '#8696a0', fontSize: 13, fontWeight: '600', marginTop: 20, marginBottom: 12 },
  statusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  myAvatarWrapper: { position: 'relative' },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  activeRing: { borderWidth: 2.5, borderColor: '#25d366' },
  plusBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#25d366',
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0b141a',
  },
  storyRingWrapper: {
    padding: 2.5,
    borderRadius: 29,
    borderWidth: 2.5,
    borderColor: '#25d366',
  },
  storyAvatar: { width: 48, height: 48, borderRadius: 24 },
  statusInfo: { flex: 1, marginLeft: 14 },
  statusName: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  statusSubtitle: { color: '#8696a0', fontSize: 13, marginTop: 2 },
  editStatusBtn: { padding: 8 },
  channelsSection: { paddingHorizontal: 16, marginTop: 24, paddingBottom: 100 },
  channelsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  exploreText: { color: '#25d366', fontSize: 14, fontWeight: '600' },
  channelsDesc: { color: '#8696a0', fontSize: 13, marginTop: 4, marginBottom: 16 },
  channelItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111b21',
    padding: 12,
    borderRadius: 12,
  },
  channelIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#102820',
    justifyContent: 'center',
    alignItems: 'center',
  },
  channelInfo: { flex: 1, marginLeft: 12 },
  channelName: { color: '#fff', fontSize: 15, fontWeight: '600' },
  channelFollowers: { color: '#8696a0', fontSize: 12, marginTop: 2 },
  followBtn: {
    backgroundColor: '#25d366',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
  },
  followBtnText: { color: '#0b141a', fontWeight: 'bold', fontSize: 13 },
  fabContainer: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    alignItems: 'center',
  },
  smallFab: {
    backgroundColor: '#202c33',
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    elevation: 4,
  },
  largeFab: {
    backgroundColor: '#25d366',
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
  },
  storyViewerContainer: {
    flex: 1,
    backgroundColor: '#000',
    paddingTop: 40,
    paddingHorizontal: 16,
  },
  storyProgressBar: {
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  storyProgressFill: {
    height: '100%',
    width: '100%',
    backgroundColor: '#25d366',
  },
  storyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  storyViewerAvatar: { width: 38, height: 38, borderRadius: 19 },
  storyViewerName: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginLeft: 10 },
  storyContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  storyText: {
    color: '#fff',
    fontSize: 24,
    textAlign: 'center',
    fontWeight: '600',
    lineHeight: 34,
  },
  addStatusContainer: {
    flex: 1,
    backgroundColor: '#0b141a',
    paddingTop: 50,
    paddingHorizontal: 20,
  },
  addStatusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addStatusTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  addStatusInput: {
    flex: 1,
    color: '#fff',
    fontSize: 22,
    textAlignVertical: 'center',
    textAlign: 'center',
  },
});

export default UpdatesScreen;
