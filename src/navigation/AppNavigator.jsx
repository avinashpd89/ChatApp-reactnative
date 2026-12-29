import React, { useEffect, useRef } from 'react';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { View, ActivityIndicator } from 'react-native';
import notifee, { EventType } from '@notifee/react-native';
import {
  getMessaging,
  getInitialNotification,
  onNotificationOpenedApp,
} from '@react-native-firebase/messaging';
import { useAuth } from '../context/Authprovider';
import { useTheme } from '../context/ThemeContext';
import useConversation from '../zustand/useConversation';
import { getCachedMessagesSync } from '../utils/localCache';
import AuthNavigator from './AuthNavigator';
import MainNavigator from './MainNavigator';

export const navigationRef = createNavigationContainerRef();

let pendingNotificationData = null;

function extractChatId(data = {}) {
  if (data.chatId) return String(data.chatId);
  if (data.senderId) return String(data.senderId);
  if (typeof data.url === 'string') {
    const match = data.url.match(/[?&]conversation=([^&]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return null;
}

function isCallNotification(data = {}) {
  return data.type === 'call' || data.type === 'group-call';
}

export function openChatFromNotification(data) {
  if (!data || isCallNotification(data)) return;
  const chatId = extractChatId(data);
  if (!chatId) return;

  if (!navigationRef.isReady()) {
    pendingNotificationData = data;
    return;
  }

  const { users, groups, setSelectedConversation, setMessage } = useConversation.getState();
  const matchedGroup = (groups || []).find((g) => g._id?.toString() === chatId);
  const matchedUser = (users || []).find((u) => u._id?.toString() === chatId);

  const conversation = matchedGroup ||
    matchedUser || {
      _id: chatId,
      name: data.title || 'Chat',
      isGroup: false,
    };

  const title = conversation.isGroup
    ? conversation.groupName || data.title || 'Group'
    : conversation.name || data.title || 'Chat';

  const cachedMsgs = getCachedMessagesSync(chatId);
  if (cachedMsgs && cachedMsgs.length > 0) {
    setMessage(cachedMsgs);
  }
  setSelectedConversation(conversation);
  navigationRef.navigate('Chat', { title });
}

const AppNavigator = () => {
  const [authUser, , loading] = useAuth();
  const { colors } = useTheme();
  const handledInitialRef = useRef(false);

  // Flush any notification tap that arrived before auth/navigation was ready
  useEffect(() => {
    if (!loading && authUser && navigationRef.isReady() && pendingNotificationData) {
      const data = pendingNotificationData;
      pendingNotificationData = null;
      openChatFromNotification(data);
    }
  }, [loading, authUser]);

  // Listen for notification taps (foreground Notifee, background FCM, and killed cold-start)
  useEffect(() => {
    const unsubscribeNotifee = notifee.onForegroundEvent(({ type, detail }) => {
      if (type !== EventType.PRESS) return;
      const data = detail?.notification?.data;
      if (!data || isCallNotification(data)) return;
      openChatFromNotification(data);
    });

    const messagingInstance = getMessaging();
    const unsubscribeFcmOpen = onNotificationOpenedApp(
      messagingInstance,
      (remoteMessage) => {
        const data = remoteMessage?.data;
        if (!data || isCallNotification(data)) return;
        if (authUser) {
          openChatFromNotification(data);
        } else {
          pendingNotificationData = data;
        }
      },
    );

    if (!handledInitialRef.current) {
      handledInitialRef.current = true;
      let opened = false;
      const handleInitialData = (data) => {
        if (opened || !data || isCallNotification(data)) return;
        opened = true;
        if (authUser && navigationRef.isReady()) {
          openChatFromNotification(data);
        } else {
          pendingNotificationData = data;
        }
      };

      // Handle whichever initial notification resolves first (no waiting for both)
      notifee
        .getInitialNotification()
        .then((n) => handleInitialData(n?.notification?.data))
        .catch(() => {});
      getInitialNotification(messagingInstance)
        .then((m) => handleInitialData(m?.data))
        .catch(() => {});
    }

    return () => {
      unsubscribeNotifee();
      unsubscribeFcmOpen();
    };
  }, [authUser]);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.authBg }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        if (authUser && pendingNotificationData) {
          const data = pendingNotificationData;
          pendingNotificationData = null;
          openChatFromNotification(data);
        }
      }}
    >
      {authUser ? <MainNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
};

export default AppNavigator;
