import React, { useEffect, useState } from 'react';
import {
  AppState,
  Modal,
  NativeModules,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Authprovider, useAuth } from './context/Authprovider';
import { SocketProvider } from './context/SocketContext';
import { CallProvider, useCall } from './context/CallContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import AppNavigator from './navigation/AppNavigator';
import CallModal from './components/CallModal';
import Toast from 'react-native-toast-message';
import {
  registerFcmToken,
  setupForegroundNotifications,
} from './utils/pushNotifications';
import './utils/polyfills';

const OVERLAY_PROMPT_DISMISSED_KEY = 'overlayPermissionPromptDismissed';

function ThemedAppContent(): React.JSX.Element {
  const { isDark, colors } = useTheme();
  const [authUser] = useAuth();
  const { hideAppDuringCall } = useCall();
  const [showOverlayPrompt, setShowOverlayPrompt] = useState(false);

  useEffect(() => {
    const token = authUser?.token;
    if (!token) return;

    registerFcmToken(token);
    const cleanup = setupForegroundNotifications(token);
    return cleanup;
  }, [authUser?.token]);

  // Android blocks apps from silently turning on "Display over other apps" on install.
  // Prompt once after login and jump straight to Chatapp's permission toggle.
  useEffect(() => {
    if (Platform.OS !== 'android' || !authUser?.token) return;

    const checkOverlay = async () => {
      try {
        const canDraw = await NativeModules.AudioRouter?.canDrawOverlays?.();
        if (canDraw) {
          setShowOverlayPrompt(false);
          return;
        }
        const dismissed = await AsyncStorage.getItem(OVERLAY_PROMPT_DISMISSED_KEY);
        if (!dismissed) {
          setShowOverlayPrompt(true);
        }
      } catch {}
    };

    checkOverlay();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        NativeModules.AudioRouter?.canDrawOverlays?.()
          .then((canDraw: boolean) => {
            if (canDraw) setShowOverlayPrompt(false);
          })
          .catch(() => {});
      }
    });
    return () => sub.remove();
  }, [authUser?.token]);

  const handleAllowOverlay = async () => {
    setShowOverlayPrompt(false);
    await NativeModules.AudioRouter?.openOverlayPermissionSettings?.().catch(() => {});
  };

  const handleDismissOverlay = async () => {
    setShowOverlayPrompt(false);
    await AsyncStorage.setItem(OVERLAY_PROMPT_DISMISSED_KEY, '1').catch(() => {});
  };

  return (
    <>
      <StatusBar
        barStyle={hideAppDuringCall || isDark ? 'light-content' : 'dark-content'}
        backgroundColor={hideAppDuringCall ? '#0c3d35' : 'transparent'}
        translucent={!hideAppDuringCall}
      />
      {!hideAppDuringCall ? (
        <AppNavigator />
      ) : (
        <View style={styles.incomingCallBackdrop} />
      )}
      <CallModal />

      <Modal
        visible={showOverlayPrompt}
        transparent
        animationType="fade"
        onRequestClose={handleDismissOverlay}
      >
        <View style={styles.overlayBackdrop}>
          <View style={[styles.overlayCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.overlayTitle, { color: colors.text }]}>
              Enable Full-Screen Calls
            </Text>
            <Text style={[styles.overlayBody, { color: colors.textSecondary }]}>
              Allow "Display over other apps" for Chatapp so incoming voice and video calls open full screen automatically even when you're on another app or the home screen.
            </Text>
            <View style={styles.overlayActions}>
              <TouchableOpacity
                style={[styles.overlayBtn, { backgroundColor: colors.surfaceAlt }]}
                onPress={handleDismissOverlay}
              >
                <Text style={[styles.overlayBtnText, { color: colors.text }]}>Later</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.overlayBtn, { backgroundColor: colors.accent }]}
                onPress={handleAllowOverlay}
              >
                <Text style={[styles.overlayBtnText, { color: '#0b141a' }]}>Allow</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Toast />
    </>
  );
}

const styles = StyleSheet.create({
  incomingCallBackdrop: {
    flex: 1,
    backgroundColor: '#0c3d35',
  },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  overlayCard: {
    borderRadius: 16,
    padding: 20,
  },
  overlayTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  overlayBody: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 20,
  },
  overlayActions: {
    flexDirection: 'row',
    gap: 12,
  },
  overlayBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  overlayBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});

function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Authprovider>
          <SocketProvider>
            <CallProvider>
              <ThemedAppContent />
            </CallProvider>
          </SocketProvider>
        </Authprovider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
