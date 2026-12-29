import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import RNFS from "react-native-fs";
import { unregisterFcmToken } from "../utils/pushNotifications";
import { clearAllLocalCaches } from "../utils/localCache";

export const AuthContext = createContext();

const LEGACY_AUTH_KEY = "ChatApp";
const AUTH_FILE_PATH = `${RNFS.DocumentDirectoryPath}/chatapp_auth_user.json`;
const AUTH_LITE_FILE_PATH = `${RNFS.DocumentDirectoryPath}/chatapp_auth_lite.json`;

const buildLiteUser = (userData) => {
  if (!userData?.user) return userData;
  return {
    ...userData,
    user: {
      ...userData.user,
      profilepic: "",
    },
  };
};

// Utility to clean up corrupted encryption sessions
const cleanupCorruptedSessions = async () => {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const keysToDelete = keys.filter(key => key.startsWith("sess_") || key.startsWith("dec_msg_"));
    if (keysToDelete.length > 0) {
      await AsyncStorage.multiRemove(keysToDelete);
    }
  } catch (error) {
    console.error("Error cleaning up sessions:", error);
  }
};

export const Authprovider = ({ children }) => {
  const [authUser, setAuthUser] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const didCleanupRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    const loadUser = async () => {
      try {
        // Fast path: read tiny lite auth file (~300 bytes, no base64 avatar) in a single bridge call
        // so navigation, chat screen, and incoming calls render immediately without a spinner.
        let loadedLite = false;
        try {
          const liteRaw = await RNFS.readFile(AUTH_LITE_FILE_PATH, "utf8");
          if (liteRaw && mounted) {
            setAuthUser(JSON.parse(liteRaw));
            setLoading(false);
            loadedLite = true;
          }
        } catch {}

        // Hydrate full auth user (including base64 profilepic) silently in background
        try {
          const storedUser = await RNFS.readFile(AUTH_FILE_PATH, "utf8");
          if (storedUser && mounted) {
            const parsed = JSON.parse(storedUser);
            setAuthUser(parsed);
            if (!loadedLite) {
              setLoading(false);
              RNFS.writeFile(AUTH_LITE_FILE_PATH, JSON.stringify(buildLiteUser(parsed)), "utf8").catch(() => {});
            }
            return;
          }
        } catch {}

        if (loadedLite) return;

        // One-time migration from legacy AsyncStorage key
        try {
          const legacyUser = await AsyncStorage.getItem(LEGACY_AUTH_KEY);
          if (legacyUser && mounted) {
            const parsed = JSON.parse(legacyUser);
            await Promise.all([
              RNFS.writeFile(AUTH_FILE_PATH, legacyUser, "utf8"),
              RNFS.writeFile(AUTH_LITE_FILE_PATH, JSON.stringify(buildLiteUser(parsed)), "utf8"),
            ]);
            await AsyncStorage.removeItem(LEGACY_AUTH_KEY);
            setAuthUser(parsed);
          }
        } catch (legacyError) {
          const msg = legacyError?.message || "";
          if (msg.includes("CursorWindow") || msg.includes("Row too big")) {
            await AsyncStorage.removeItem(LEGACY_AUTH_KEY).catch(() => {});
            console.warn("Cleared oversized legacy ChatApp storage entry.");
          } else {
            throw legacyError;
          }
        }
      } catch (error) {
        console.error("Error loading user from storage:", error);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadUser();
    return () => {
      mounted = false;
    };
  }, []);

  // Defer legacy session cleanup so startup, incoming calls, and notification taps stay instant
  useEffect(() => {
    if (authUser && !didCleanupRef.current) {
      didCleanupRef.current = true;
      const timer = setTimeout(() => {
        cleanupCorruptedSessions();
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [authUser]);

  const login = async (userData) => {
    try {
      await Promise.all([
        RNFS.writeFile(AUTH_FILE_PATH, JSON.stringify(userData), "utf8"),
        RNFS.writeFile(AUTH_LITE_FILE_PATH, JSON.stringify(buildLiteUser(userData)), "utf8"),
      ]);
      await AsyncStorage.removeItem(LEGACY_AUTH_KEY).catch(() => {});
      setAuthUser(userData);
    } catch (error) {
      console.error("Error saving user to storage:", error);
    }
  };

  const logout = async () => {
    try {
      if (authUser?.token) {
        await unregisterFcmToken(authUser.token);
      }
      await Promise.all([
        RNFS.unlink(AUTH_FILE_PATH).catch(() => {}),
        RNFS.unlink(AUTH_LITE_FILE_PATH).catch(() => {}),
        AsyncStorage.removeItem(LEGACY_AUTH_KEY).catch(() => {}),
        clearAllLocalCaches(),
      ]);
      setAuthUser(null);
    } catch (error) {
      console.error("Error removing user from storage:", error);
    }
  };

  return (
    <AuthContext.Provider value={[authUser, setAuthUser, loading, login, logout]}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
