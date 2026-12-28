import React from 'react';
import { View, StyleSheet, Image } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Feather from 'react-native-vector-icons/Feather';

const AvatarImg = require('../assets/avatar.jpg');

export const ChatsTabIcon = ({ focused, color, size = 24 }) => (
  <View style={styles.iconContainer}>
    <MaterialCommunityIcons 
      name={focused ? "chat" : "chat-outline"} 
      size={size} 
      color={color} 
    />
  </View>
);

export const UpdatesTabIcon = ({ focused, color, size = 24 }) => (
  <View style={styles.iconContainer}>
    <MaterialIcons 
      name="motion-photos-on" 
      size={size} 
      color={color} 
    />
  </View>
);

export const CommunitiesTabIcon = ({ focused, color, size = 24 }) => (
  <View style={styles.iconContainer}>
    <MaterialCommunityIcons 
      name={focused ? "account-group" : "account-group-outline"} 
      size={size} 
      color={color} 
    />
  </View>
);

export const CallsTabIcon = ({ focused, color, size = 24 }) => (
  <View style={styles.iconContainer}>
    <Ionicons 
      name={focused ? "call" : "call-outline"} 
      size={size} 
      color={color} 
    />
  </View>
);

export const YouTabIcon = ({ focused, profilepic, color, size = 26 }) => (
  <View style={[styles.avatarContainer, focused && styles.avatarFocused]}>
    <Image 
      source={profilepic ? { uri: profilepic } : AvatarImg} 
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]} 
    />
  </View>
);

const styles = StyleSheet.create({
  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarContainer: {
    padding: 2,
    borderRadius: 20,
  },
  avatarFocused: {
    borderWidth: 2,
    borderColor: '#22c55e',
  },
  avatar: {
    resizeMode: 'cover',
  },
});
