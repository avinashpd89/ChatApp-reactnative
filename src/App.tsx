import React, { useEffect } from 'react';
import {
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Authprovider, useAuth } from './context/Authprovider';
import { SocketProvider } from './context/SocketContext';
import { CallProvider, useCall } from './context/CallContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import AppNavigator from './navigation/AppNavigator';
import CallModal from './components/CallModal';
import PermissionsOnboardingModal from './components/PermissionsOnboardingModal';
import Toast from 'react-native-toast-message';
import {
  registerFcmToken,
  setupForegroundNotifications,
} from './utils/pushNotifications';
import './utils/polyfills';

function ThemedAppContent(): React.JSX.Element {
  const { isDark } = useTheme();
  const [authUser] = useAuth();
  const {
    hideAppDuringCall,
    isInPipMode,
    isCallActive,
    callAccepted,
    isCallMinimized,
  } = useCall();
  const showPipOnly = isInPipMode && isCallActive;

  const hideNavForCall =
    hideAppDuringCall || isInPipMode || (callAccepted && !isCallMinimized);

  useEffect(() => {
    const token = authUser?.token;
    if (!token) return;

    registerFcmToken(token);
    const cleanup = setupForegroundNotifications(token);
    return cleanup;
  }, [authUser?.token]);

  return (
    <View style={[styles.root, hideNavForCall && styles.callRootBg]}>
      <StatusBar
        barStyle={hideNavForCall || isDark ? 'light-content' : 'dark-content'}
        backgroundColor={hideNavForCall ? '#0c3d35' : 'transparent'}
        translucent={!hideNavForCall}
      />
      {!hideAppDuringCall ? (
        <View style={showPipOnly ? styles.hiddenBehindPip : styles.flex1}>
          <AppNavigator />
        </View>
      ) : (
        <View style={styles.incomingCallBackdrop} />
      )}
      <CallModal />

      <PermissionsOnboardingModal enabled={!!authUser?.token} />

      {!isInPipMode && <Toast />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  hiddenBehindPip: {
    width: 0,
    height: 0,
    overflow: 'hidden',
    opacity: 0,
  },
  root: {
    flex: 1,
  },
  callRootBg: {
    backgroundColor: '#0b141a',
  },
  hiddenView: {
    display: 'none',
  },
  incomingCallBackdrop: {
    flex: 1,
    backgroundColor: '#0c3d35',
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
