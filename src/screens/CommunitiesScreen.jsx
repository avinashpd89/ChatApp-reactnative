import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import useGetGroups from '../hooks/useGetGroups';
import useConversation from '../zustand/useConversation';

const CommunitiesScreen = ({ navigation }) => {
  const [groups] = useGetGroups();
  const { setSelectedConversation } = useConversation();

  const handleOpenGroup = (group) => {
    setSelectedConversation(group);
    navigation.navigate('Chat', { title: group.groupName });
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Communities</Text>
        <View style={styles.headerIcons}>
          <TouchableOpacity style={styles.iconBtn}>
            <Ionicons name="search-outline" size={22} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn}>
            <MaterialCommunityIcons name="dots-vertical" size={22} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* New Community CTA Card */}
        <TouchableOpacity style={styles.newCommunityCard}>
          <View style={styles.newCommunityIconContainer}>
            <MaterialCommunityIcons name="account-group" size={30} color="#fff" />
            <View style={styles.plusOverlay}>
              <Ionicons name="add" size={14} color="#fff" />
            </View>
          </View>
          <Text style={styles.newCommunityText}>New community</Text>
        </TouchableOpacity>

        <View style={styles.divider} />

        {/* Communities Info Banner */}
        <View style={styles.infoBanner}>
          <View style={styles.illustrationCircle}>
            <MaterialCommunityIcons name="account-multiple-outline" size={48} color="#25d366" />
          </View>
          <Text style={styles.infoTitle}>Stay connected with a community</Text>
          <Text style={styles.infoSubtitle}>
            Communities bring members together in topic-based groups, and make it easy to get admin announcements.
          </Text>
          <TouchableOpacity style={styles.startBtn}>
            <Text style={styles.startBtnText}>Start your community</Text>
          </TouchableOpacity>
        </View>

        {/* Existing Groups in Communities */}
        {groups && groups.length > 0 && (
          <View style={styles.groupsSection}>
            <Text style={styles.sectionTitle}>Your Groups</Text>
            {groups.map((group) => (
              <TouchableOpacity
                key={group._id}
                style={styles.groupItem}
                onPress={() => handleOpenGroup(group)}
              >
                <View style={styles.groupIconWrapper}>
                  <MaterialCommunityIcons name="account-group" size={24} color="#25d366" />
                </View>
                <View style={styles.groupInfo}>
                  <Text style={styles.groupName}>{group.groupName}</Text>
                  <Text style={styles.groupMembers}>
                    {group.members?.length || 1} members • Announcements
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#64748b" />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>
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
  scrollContent: { paddingBottom: 40 },
  newCommunityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  newCommunityIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#64748b',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  plusOverlay: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#25d366',
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#0b141a',
  },
  newCommunityText: { color: '#ffffff', fontSize: 16, fontWeight: '600', marginLeft: 14 },
  divider: { height: 8, backgroundColor: '#111b21' },
  infoBanner: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  illustrationCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#102820',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  infoTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  infoSubtitle: {
    color: '#8696a0',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  startBtn: {
    backgroundColor: '#25d366',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
    width: '100%',
    alignItems: 'center',
  },
  startBtnText: { color: '#0b141a', fontSize: 15, fontWeight: 'bold' },
  groupsSection: { paddingHorizontal: 16, marginTop: 10 },
  sectionTitle: { color: '#8696a0', fontSize: 13, fontWeight: '600', marginBottom: 12 },
  groupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1a2730',
  },
  groupIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#102820',
    justifyContent: 'center',
    alignItems: 'center',
  },
  groupInfo: { flex: 1, marginLeft: 12 },
  groupName: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  groupMembers: { color: '#8696a0', fontSize: 13, marginTop: 2 },
});

export default CommunitiesScreen;
