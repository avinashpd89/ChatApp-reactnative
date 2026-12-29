import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
} from 'react-native';

/**
 * Reliable keyboard-avoiding container for both iOS and Android (including
 * Android 15/16+ edge-to-edge). On Android, avoids React Native's built-in
 * KeyboardAvoidingView bug that can leave a stale blank gap after the
 * keyboard closes by explicitly resetting paddingBottom to 0 on keyboardDidHide.
 */
const KeyboardAwareView = ({
  children,
  style,
  keyboardVerticalOffset = 0,
  onKeyboardToggle,
}) => {
  const [keyboardPadding, setKeyboardPadding] = useState(0);
  const fullHeightRef = useRef(0);
  const currentHeightRef = useRef(0);
  const lastKbHeightRef = useRef(0);
  const keyboardVisibleRef = useRef(false);

  const applyAndroidPadding = useCallback((kbHeight) => {
    const shrunkBy = fullHeightRef.current - currentHeightRef.current;
    // If Android adjustResize already shrunk the view by most of the
    // keyboard height, don't double-pad.
    if (fullHeightRef.current > 0 && shrunkBy > kbHeight * 0.5) {
      setKeyboardPadding(0);
    } else {
      setKeyboardPadding(Math.max(kbHeight - keyboardVerticalOffset, 0));
    }
  }, [keyboardVerticalOffset]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      keyboardVisibleRef.current = true;
      if (onKeyboardToggle) onKeyboardToggle(true);

      if (Platform.OS === 'android') {
        const kbHeight = e?.endCoordinates?.height || 0;
        lastKbHeightRef.current = kbHeight;
        applyAndroidPadding(kbHeight);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardVisibleRef.current = false;
      lastKbHeightRef.current = 0;
      setKeyboardPadding(0);
      if (onKeyboardToggle) onKeyboardToggle(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [applyAndroidPadding, onKeyboardToggle]);

  if (Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView
        style={style}
        behavior="padding"
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        {children}
      </KeyboardAvoidingView>
    );
  }

  return (
    <View
      style={[style, { paddingBottom: keyboardPadding }]}
      onLayout={(e) => {
        const h = e.nativeEvent.layout.height;
        currentHeightRef.current = h;
        if (!keyboardVisibleRef.current) {
          fullHeightRef.current = Math.max(fullHeightRef.current, h);
        } else if (lastKbHeightRef.current > 0) {
          // Re-check after Android adjustResize finishes laying out so we never double-pad
          applyAndroidPadding(lastKbHeightRef.current);
        }
      }}
    >
      {children}
    </View>
  );
};

export default KeyboardAwareView;
