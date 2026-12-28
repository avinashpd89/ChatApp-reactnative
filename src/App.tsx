import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Authprovider, useAuth } from './context/Authprovider';
import { SocketProvider } from './context/SocketContext';
import { CallProvider } from './context/CallContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import AppNavigator from './navigation/AppNavigator';
import CallModal from './components/CallModal';
import Toast from 'react-native-toast-message';
import {
  registerFcmToken,
  setupForegroundNotifications,
} from './utils/pushNotifications';
import './utils/polyfills';

function ThemedAppContent(): React.JSX.Element {
  const { isDark, colors } = useTheme();
  const [authUser] = useAuth();

  useEffect(() => {
    const token = authUser?.token;
    if (!token) return;

    registerFcmToken(token);
    const cleanup = setupForegroundNotifications(token);
    return cleanup;
  }, [authUser?.token]);

  return (
    <>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor="transparent"
        translucent
      />
      <AppNavigator />
      <CallModal />
      <Toast />
    </>
  );
}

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
