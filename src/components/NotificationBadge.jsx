import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const NotificationBadge = ({ count, style }) => {
  if (!count || count <= 0) return null;

  return (
    <View style={[styles.badge, style]}>
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    backgroundColor: '#25d366',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  text: {
    color: '#0b141a',
    fontSize: 11,
    fontWeight: 'bold',
  },
});

export default NotificationBadge;
