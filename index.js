/**
 * @format
 */

import './src/utils/polyfills';
import { AppRegistry } from 'react-native';
import notifee, { EventType } from '@notifee/react-native';
import {
  getMessaging,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import App from './src/App';
import { name as appName } from './app.json';
import {
  ensureNotificationChannels,
  displayIncomingCallNotification,
  displayMessageNotification,
  cancelCallNotification,
  savePendingCallAction,
} from './src/utils/pushNotifications';

// Ensure channels exist as early as possible
ensureNotificationChannels();

// Handle FCM messages when app is in background or completely closed (killed)
const messagingInstance = getMessaging();
setBackgroundMessageHandler(messagingInstance, async remoteMessage => {
  console.log('Background FCM message:', remoteMessage?.messageId, remoteMessage?.data);
  const data = remoteMessage?.data || {};
  const isCall = data.type === 'call' || data.type === 'group-call';

  if (isCall) {
    await savePendingCallAction('open', data);
    await displayIncomingCallNotification(data);
  } else if (!remoteMessage?.notification) {
    // Only display if FCM didn't already include a system notification block
    await displayMessageNotification(data);
  }
});

// Handle Notifee button presses (Answer / Decline / Tap) when app is backgrounded or closed
notifee.onBackgroundEvent(async ({ type, detail }) => {
  const { notification, pressAction } = detail || {};
  const data = notification?.data || {};
  const isCall = data.type === 'call' || data.type === 'group-call';

  if (type === EventType.ACTION_PRESS && isCall) {
    if (pressAction?.id === 'decline') {
      await cancelCallNotification(data.callerId || data.roomId);
      await savePendingCallAction('decline', data);
    } else if (pressAction?.id === 'answer') {
      await cancelCallNotification(data.callerId || data.roomId);
      await savePendingCallAction('answer', data);
    }
  } else if (type === EventType.PRESS && isCall) {
    await cancelCallNotification(data.callerId || data.roomId);
    await savePendingCallAction('open', data);
  }
});

AppRegistry.registerComponent(appName, () => App);
