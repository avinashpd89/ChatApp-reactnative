import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Modal,
  NativeModules,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useTheme } from '../context/ThemeContext';
import { ensureNotificationChannels } from '../utils/pushNotifications';

const PERMISSIONS_DISMISSED_KEY = 'permissionsOnboardingDismissed_v1';
const { AudioRouter } = NativeModules;

const checkAllPermissions = async () => {
  if (Platform.OS !== 'android') {
    return {
      notifications: true,
      microphone: true,
      camera: true,
      bluetooth: true,
      fullScreenIntent: true,
      overlay: true,
      battery: true,
    };
  }

  const sdk = Number(Platform.Version) || 0;

  const [
    notifications,
    microphone,
    camera,
    bluetooth,
    fullScreenIntent,
    overlay,
    battery,
  ] = await Promise.all([
    sdk >= 33
      ? PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        ).catch(() => false)
      : Promise.resolve(true),
    PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    ).catch(() => false),
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA).catch(
      () => false,
    ),
    sdk >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
      ? PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ).catch(() => false)
      : Promise.resolve(true),
    AudioRouter?.canUseFullScreenIntent
      ? AudioRouter.canUseFullScreenIntent().catch(() => true)
      : Promise.resolve(true),
    AudioRouter?.canDrawOverlays
      ? AudioRouter.canDrawOverlays().catch(() => true)
      : Promise.resolve(true),
    AudioRouter?.isIgnoringBatteryOptimizations
      ? AudioRouter.isIgnoringBatteryOptimizations().catch(() => true)
      : Promise.resolve(true),
  ]);

  return {
    notifications: !!notifications,
    microphone: !!microphone,
    camera: !!camera,
    bluetooth: !!bluetooth,
    fullScreenIntent: !!fullScreenIntent,
    overlay: !!overlay,
    battery: !!battery,
  };
};

const PermissionsOnboardingModal = ({ enabled }) => {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState({
    notifications: true,
    microphone: true,
    camera: true,
    bluetooth: true,
    fullScreenIntent: true,
    overlay: true,
    battery: true,
  });

  const refresh = useCallback(
    async ({ allowAutoOpen = false } = {}) => {
      if (Platform.OS !== 'android' || !enabled) return;
      try {
        const next = await checkAllPermissions();
        setStatus(next);

        const missingAny = Object.values(next).some(val => !val);
        if (!missingAny) {
          setVisible(false);
          await AsyncStorage.removeItem(PERMISSIONS_DISMISSED_KEY).catch(
            () => {},
          );
          return;
        }

        if (allowAutoOpen) {
          const dismissed = await AsyncStorage.getItem(
            PERMISSIONS_DISMISSED_KEY,
          );
          if (!dismissed) {
            setVisible(true);
          }
        }
      } catch (_) {}
    },
    [enabled],
  );

  useEffect(() => {
    if (!enabled || Platform.OS !== 'android') return;

    refresh({ allowAutoOpen: true });

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh({ allowAutoOpen: false });
      }
    });
    return () => sub.remove();
  }, [enabled, refresh]);

  const requestRuntimePermission = async key => {
    const sdk = Number(Platform.Version) || 0;
    try {
      if (key === 'notifications') {
        await ensureNotificationChannels();
        if (sdk >= 33) {
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          );
        }
      } else if (key === 'microphone') {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        );
      } else if (key === 'camera') {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      } else if (key === 'bluetooth') {
        if (sdk >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          );
        }
      } else if (key === 'fullScreenIntent') {
        await AudioRouter?.openFullScreenIntentSettings?.();
      } else if (key === 'overlay') {
        await AudioRouter?.openOverlayPermissionSettings?.();
      } else if (key === 'battery') {
        await AudioRouter?.openBatteryOptimizationSettings?.();
      }
    } catch (_) {}
    await refresh({ allowAutoOpen: false });
  };

  const handleAllowAll = async () => {
    const sdk = Number(Platform.Version) || 0;
    const runtimeList = [];

    if (!status.notifications && sdk >= 33) {
      runtimeList.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    if (!status.microphone) {
      runtimeList.push(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    }
    if (!status.camera) {
      runtimeList.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    }
    if (
      !status.bluetooth &&
      sdk >= 31 &&
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
    ) {
      runtimeList.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
    }

    try {
      await ensureNotificationChannels();
      if (runtimeList.length > 0) {
        await PermissionsAndroid.requestMultiple(runtimeList);
      }
    } catch (_) {}

    const latest = await checkAllPermissions();
    setStatus(latest);

    // Guide the user to the next missing special Android Settings toggle one at a time.
    if (!latest.fullScreenIntent) {
      await AudioRouter?.openFullScreenIntentSettings?.().catch(() => {});
      return;
    }
    if (!latest.overlay) {
      await AudioRouter?.openOverlayPermissionSettings?.().catch(() => {});
      return;
    }
    if (!latest.battery) {
      await AudioRouter?.openBatteryOptimizationSettings?.().catch(() => {});
      return;
    }

    setVisible(false);
  };

  const handleDismiss = async () => {
    setVisible(false);
    await AsyncStorage.setItem(PERMISSIONS_DISMISSED_KEY, '1').catch(() => {});
  };

  if (Platform.OS !== 'android' || !visible) {
    return null;
  }

  const sdk = Number(Platform.Version) || 0;
  const items = [
    {
      key: 'notifications',
      icon: 'notifications-outline',
      title: 'Notifications',
      desc: 'Receive incoming call alerts and chat messages.',
      granted: status.notifications,
      show: sdk >= 33,
    },
    {
      key: 'fullScreenIntent',
      icon: 'phone-portrait-outline',
      title: 'Full-Screen Incoming Calls',
      desc: 'Show incoming calls automatically on the lock screen.',
      granted: status.fullScreenIntent,
      show: sdk >= 34,
    },
    {
      key: 'overlay',
      icon: 'layers-outline',
      title: 'Display Over Other Apps',
      desc: 'Open the incoming call interface on the home screen & other apps.',
      granted: status.overlay,
      show: true,
    },
    {
      key: 'microphone',
      icon: 'mic-outline',
      title: 'Microphone',
      desc: 'Required for voice and video calls.',
      granted: status.microphone,
      show: true,
    },
    {
      key: 'camera',
      icon: 'videocam-outline',
      title: 'Camera',
      desc: 'Required for video calls.',
      granted: status.camera,
      show: true,
    },
    {
      key: 'bluetooth',
      icon: 'bluetooth-outline',
      title: 'Bluetooth Devices',
      desc: 'Route call audio to earbuds and headsets.',
      granted: status.bluetooth,
      show: sdk >= 31,
    },
    {
      key: 'battery',
      icon: 'battery-charging-outline',
      title: 'Unrestricted Background Activity',
      desc: 'Stop Android from blocking or delaying incoming call screens.',
      granted: status.battery,
      show: true,
    },
  ].filter(item => item.show);

  const missingCount = items.filter(i => !i.granted).length;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleDismiss}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.text }]}>
            Allow Call & App Permissions
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Enable these permissions so incoming calls ring and appear full
            screen on your lock screen, home screen, and over other apps.
          </Text>

          <ScrollView
            style={styles.list}
            showsVerticalScrollIndicator={false}
          >
            {items.map(item => (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.row,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: item.granted ? colors.accent : 'transparent',
                  },
                ]}
                activeOpacity={0.75}
                disabled={item.granted}
                onPress={() => requestRuntimePermission(item.key)}
              >
                <View style={styles.rowIcon}>
                  <Ionicons
                    name={item.icon}
                    size={22}
                    color={item.granted ? colors.accent : colors.textSecondary}
                  />
                </View>
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {item.title}
                  </Text>
                  <Text
                    style={[styles.rowDesc, { color: colors.textSecondary }]}
                  >
                    {item.desc}
                  </Text>
                </View>
                <View style={styles.rowBadge}>
                  {item.granted ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={22}
                      color={colors.accent}
                    />
                  ) : (
                    <Text style={[styles.allowLabel, { color: colors.accent }]}>
                      Allow
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.surfaceAlt }]}
              onPress={handleDismiss}
            >
              <Text style={[styles.btnText, { color: colors.text }]}>
                Later
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.accent }]}
              onPress={handleAllowAll}
            >
              <Text style={[styles.btnText, { color: '#0b141a' }]}>
                {missingCount > 0 ? 'Allow All' : 'Done'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  card: {
    borderRadius: 18,
    padding: 20,
    maxHeight: '88%',
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 14,
  },
  list: {
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  rowIcon: {
    width: 30,
    alignItems: 'center',
    marginRight: 10,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  rowDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
  rowBadge: {
    marginLeft: 10,
    minWidth: 42,
    alignItems: 'flex-end',
  },
  allowLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});

export default PermissionsOnboardingModal;
