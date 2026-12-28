import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import useConversation from '../zustand/useConversation';

const MessageIcon = require('../assets/message.png');
const TelephoneIcon = require('../assets/telephone.png');
const AvatarImg = require('../assets/avatar.jpg');

const CustomTabBar = ({ state, descriptors, navigation }) => {
  const [authUser] = useAuth();
  const { colors } = useTheme();
  const { unreadCounts } = useConversation();
  const insets = useSafeAreaInsets();

  // Total unread messages count
  const totalUnread = Object.values(unreadCounts || {}).reduce((acc, count) => acc + (count || 0), 0);

  const getTabIcon = (name, isFocused) => {
    const activeColor = colors.accentText;
    const inactiveColor = colors.iconTint;
    const iconColor = isFocused ? activeColor : inactiveColor;

    switch (name) {
      case 'Chats':
        return (
          <Image 
            source={MessageIcon} 
            style={[styles.tabIconImage, { tintColor: iconColor }]} 
            resizeMode="contain"
          />
        );
      case 'Calls':
        return (
          <Image 
            source={TelephoneIcon} 
            style={[styles.tabIconImage, { tintColor: iconColor }]} 
            resizeMode="contain"
          />
        );
      case 'Profile':
      case 'You':
        return (
          <View
            style={[
              styles.avatarCircle,
              { borderColor: isFocused ? colors.accentText : colors.avatarBorder },
              isFocused && styles.avatarCircleFocused,
            ]}
          >
            <Image 
              source={authUser?.user?.profilepic ? { uri: authUser.user.profilepic } : AvatarImg} 
              style={styles.avatarImage} 
            />
          </View>
        );
      default:
        return null;
    }
  };

  const getTabLabel = (name) => {
    switch (name) {
      case 'Chats': return 'Chats';
      case 'Calls': return 'Calls';
      case 'Profile':
      case 'You': return 'You';
      default: return name;
    }
  };

  return (
    <View
      style={[
        styles.tabBarContainer,
        {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const label = getTabLabel(route.name);

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        const onLongPress = () => {
          navigation.emit({
            type: 'tabLongPress',
            target: route.key,
          });
        };

        return (
          <TouchableOpacity
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            testID={options.tabBarTestID}
            onPress={onPress}
            onLongPress={onLongPress}
            style={styles.tabItem}
            activeOpacity={0.7}
          >
            {/* Pill Capsule Indicator for active tab */}
            <View
              style={[
                styles.iconWrapper,
                isFocused && { backgroundColor: colors.accentSoft },
              ]}
            >
              {getTabIcon(route.name, isFocused)}
              
              {/* Unread badge for Chats */}
              {route.name === 'Chats' && totalUnread > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {totalUnread > 99 ? '99+' : totalUnread}
                  </Text>
                </View>
              )}
            </View>

            {/* Tab Label */}
            <Text
              style={[
                styles.tabLabel,
                isFocused
                  ? [styles.tabLabelFocused, { color: colors.text }]
                  : [styles.tabLabelInactive, { color: colors.tabLabelInactive }],
              ]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: 'row',
    backgroundColor: '#0b141a',
    borderTopWidth: 1,
    borderTopColor: '#1a2730',
    paddingVertical: 8,
    paddingHorizontal: 20,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    width: 64,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  activePill: {
    backgroundColor: '#103529',
  },
  tabIconImage: {
    width: 24,
    height: 24,
  },
  tabLabel: {
    fontSize: 12,
    marginTop: 4,
    fontWeight: '600',
    textAlign: 'center',
  },
  tabLabelFocused: {
    color: '#ffffff',
    fontWeight: '700',
  },
  tabLabelInactive: {
    color: '#94a3b8',
    fontWeight: '500',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: 8,
    backgroundColor: '#25d366',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#0b141a',
    fontSize: 10,
    fontWeight: 'bold',
  },
  avatarCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#64748b',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarCircleFocused: {
    borderColor: '#a8f5c8',
    borderWidth: 2,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
  },
});

export default CustomTabBar;
