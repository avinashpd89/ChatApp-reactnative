import { AppState, Platform, PermissionsAndroid, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import {
  getMessaging,
  requestPermission,
  getToken,
  onMessage,
  onTokenRefresh,
  AuthorizationStatus,
} from '@react-native-firebase/messaging';
import axios from 'axios';
import { API_URL } from '../config/api';

export const MESSAGES_CHANNEL_ID = 'messages';
export const CALLS_CHANNEL_ID = 'calls_ringtone_v2';
export const PENDING_CALL_ACTION_KEY = 'pendingCallAction';

/**
 * Create Android 8+ notification channels with HIGH importance
 * so heads-up banners, sound, vibration, and full-screen call intents work.
 * Messages use the default notification sound.
 * Calls use a silent notification channel while AudioRouter.playRingtone() plays the real
 * looping phone call ringtone (Notifee cannot resolve content:// URIs for channel sounds).
 */
export async function ensureNotificationChannels() {
  if (Platform.OS !== 'android') return;
  try {
    // Clean up legacy call channels that fell back to the short notification chime
    await notifee.deleteChannel('calls').catch(() => {});
    await notifee.deleteChannel('calls_ringtone').catch(() => {});

    await notifee.createChannel({
      id: MESSAGES_CHANNEL_ID,
      name: 'Messages',
      description: 'Chat message notifications',
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      sound: 'default',
      vibration: true,
      badge: true,
    });

    await notifee.createChannel({
      id: CALLS_CHANNEL_ID,
      name: 'Incoming Calls',
      description: 'Incoming voice and video calls',
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      vibration: true,
      vibrationPattern: [500, 1000, 500, 1000],
      bypassDnd: true,
      badge: true,
    });
  } catch (error) {
    console.log('Error creating notification channels:', error);
  }
}

/**
 * Display a heads-up message banner notification via Notifee.
 */
export async function displayMessageNotification(data = {}) {
  try {
    await ensureNotificationChannels();
    await notifee.displayNotification({
      id: data.chatId ? `msg-${data.chatId}` : undefined,
      title: data.title || 'New Message',
      body: data.body || '',
      data,
      android: {
        channelId: MESSAGES_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        sound: 'default',
        pressAction: {
          id: 'default',
          launchActivity: 'default',
        },
        smallIcon: 'ic_launcher',
      },
    });
  } catch (error) {
    console.log('Error displaying message notification:', error);
  }
}

/**
 * Display a high-priority incoming call notification with Answer & Decline buttons
 * and fullScreenAction so it wakes the screen / shows over lock screen.
 */
export async function displayIncomingCallNotification(data = {}) {
  try {
    await ensureNotificationChannels();
    const callId = data.callerId || data.roomId || 'incoming';
    const typeLabel = data.callType === 'video' ? 'video' : 'voice';
    const title = data.title || `Incoming ${typeLabel} call`;
    const body =
      data.body ||
      (data.callerName
        ? `${data.callerName} is calling you...`
        : `Incoming ${typeLabel} call`);

    // Play the device's actual looping phone ringtone instead of notification chime
    if (Platform.OS === 'android') {
      NativeModules.AudioRouter?.playRingtone?.().catch(() => {});
    }

    // If the app is already active in the foreground, CallModal handles the incoming UI.
    if (AppState.currentState === 'active') {
      return;
    }

    // Try to launch ONLY the full-screen incoming call interface directly (no banner).
    // Native launchIncomingCallScreen() waits and verifies MainActivity actually resumed;
    // it only returns true when the incoming call screen really opened on screen.
    if (Platform.OS === 'android') {
      const launchedFullScreen = !!(await NativeModules.AudioRouter?.launchIncomingCallScreen?.({
        type: String(data.type || 'call'),
        callerId: String(data.callerId || ''),
        callerName: String(data.callerName || 'Unknown'),
        callType: String(data.callType || 'audio'),
        roomId: String(data.roomId || ''),
      }).catch(() => false));

      if (launchedFullScreen) {
        return;
      }
    }

    // Fallback only if Android blocked the direct launch (e.g. locked screen / OEM block):
    // post a Notifee fullScreenAction notification so the incoming call screen can still wake up.
    await notifee.displayNotification({
      id: `call-${callId}`,
      title,
      body,
      data: {
        ...data,
        type: data.type || 'call',
        callerId: String(data.callerId || ''),
        callerName: String(data.callerName || 'Unknown'),
        callType: String(data.callType || 'audio'),
        roomId: String(data.roomId || ''),
      },
      android: {
        channelId: CALLS_CHANNEL_ID,
        importance: AndroidImportance.HIGH,
        category: AndroidCategory.CALL,
        visibility: AndroidVisibility.PUBLIC,
        ongoing: true,
        autoCancel: false,
        vibrationPattern: [500, 1000, 500, 1000],
        timeoutAfter: 45000,
        smallIcon: 'ic_launcher',
        fullScreenAction: {
          id: 'default',
          launchActivity: 'default',
        },
        pressAction: {
          id: 'default',
          launchActivity: 'default',
        },
        actions: [
          {
            title: 'Answer',
            pressAction: {
              id: 'answer',
              launchActivity: 'default',
            },
          },
          {
            title: 'Decline',
            pressAction: {
              id: 'decline',
            },
          },
        ],
      },
    });
  } catch (error) {
    console.log('Error displaying incoming call notification:', error);
  }
}

/**
 * Cancel an active incoming call notification (when answered, declined, ended, or superseded
 * by the full-screen CallModal).
 */
export async function cancelCallNotification(callId, { stopRingtone = true } = {}) {
  try {
    if (Platform.OS === 'android' && stopRingtone) {
      NativeModules.AudioRouter?.stopRingtone?.().catch(() => {});
    }
    if (callId) {
      await notifee.cancelNotification(`call-${callId}`);
    }
    const displayed = await notifee.getDisplayedNotifications();
    await Promise.all(
      displayed
        .filter(n => n.id && n.id.startsWith('call-'))
        .map(n => notifee.cancelNotification(n.id)),
    );
  } catch (error) {
    console.log('Error cancelling call notification:', error);
  }
}

/**
 * Persist a pending call action (e.g. from killed state) so CallContext can handle it on boot.
 */
export async function savePendingCallAction(action, data) {
  try {
    await AsyncStorage.setItem(
      PENDING_CALL_ACTION_KEY,
      JSON.stringify({ action, data, timestamp: Date.now() }),
    );
  } catch (error) {
    console.log('Error saving pending call action:', error);
  }
}

/**
 * Read and clear any pending call action.
 */
export async function consumePendingCallAction() {
  try {
    const raw = await AsyncStorage.getItem(PENDING_CALL_ACTION_KEY);
    if (!raw) return null;
    await AsyncStorage.removeItem(PENDING_CALL_ACTION_KEY);
    const parsed = JSON.parse(raw);
    // Ignore stale actions older than 60 seconds
    if (!parsed?.timestamp || Date.now() - parsed.timestamp > 60000) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

/**
 * Request notification permission on Android 13+ and iOS.
 */
export async function requestNotificationPermission() {
  try {
    await ensureNotificationChannels();

    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        return false;
      }
    }

    const authStatus = await requestPermission(getMessaging());
    return (
      authStatus === AuthorizationStatus.AUTHORIZED ||
      authStatus === AuthorizationStatus.PROVISIONAL
    );
  } catch (error) {
    console.log('Error requesting notification permission:', error);
    return false;
  }
}

/**
 * Register the device's FCM token with the backend.
 */
export async function registerFcmToken(authToken) {
  if (!authToken) return null;
  try {
    const hasPermission = await requestNotificationPermission();
    if (!hasPermission) {
      console.log('Notification permission denied');
      return null;
    }

    const fcmToken = await getToken(getMessaging());
    if (!fcmToken) return null;

    await axios.post(
      `${API_URL}/notifications/register-device`,
      {
        token: fcmToken,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      },
      {
        headers: { Authorization: `Bearer ${authToken}` },
      },
    );

    console.log('FCM token registered with backend');
    return fcmToken;
  } catch (error) {
    console.log('Error registering FCM token:', error?.message || error);
    return null;
  }
}

/**
 * Unregister the device's FCM token on logout.
 */
export async function unregisterFcmToken(authToken) {
  if (!authToken) return;
  try {
    const fcmToken = await getToken(getMessaging());
    if (!fcmToken) return;

    await axios.delete(`${API_URL}/notifications/unregister-device`, {
      data: { token: fcmToken },
      headers: { Authorization: `Bearer ${authToken}` },
    });
  } catch (error) {
    console.log('Error unregistering FCM token:', error?.message || error);
  }
}

/**
 * Subscribe to foreground FCM messages and token refreshes.
 * Returns a cleanup function.
 */
export function setupForegroundNotifications(authToken) {
  ensureNotificationChannels();
  const messagingInstance = getMessaging();

  const unsubscribeMessage = onMessage(
    messagingInstance,
    async remoteMessage => {
      const data = remoteMessage?.data || {};
      const title =
        remoteMessage?.notification?.title || data.title || 'New Notification';
      const body = remoteMessage?.notification?.body || data.body || '';
      const isCall = data.type === 'call' || data.type === 'group-call';

      if (isCall) {
        // CallContext handles in-app CallModal & ringtone when foregrounded.
        // Do not show a duplicate banner when socket already opens the modal.
        return;
      }

      await displayMessageNotification({ ...data, title, body });
    },
  );

  const unsubscribeRefresh = onTokenRefresh(
    messagingInstance,
    async newToken => {
      if (!authToken || !newToken) return;
      try {
        await axios.post(
          `${API_URL}/notifications/register-device`,
          {
            token: newToken,
            platform: Platform.OS === 'ios' ? 'ios' : 'android',
          },
          {
            headers: { Authorization: `Bearer ${authToken}` },
          },
        );
      } catch (error) {
        console.log('Error refreshing FCM token:', error?.message || error);
      }
    },
  );

  return () => {
    unsubscribeMessage();
    unsubscribeRefresh();
  };
}
