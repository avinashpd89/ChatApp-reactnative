import React, { createContext, useContext, useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { unregisterFcmToken } from "../utils/pushNotifications";

export const AuthContext = createContext();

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

  useEffect(() => {
    const loadUser = async () => {
      try {
        const storedUser = await AsyncStorage.getItem("ChatApp");
        if (storedUser) {
          setAuthUser(JSON.parse(storedUser));
        }
      } catch (error) {
        console.error("Error loading user from storage:", error);
      } finally {
        setLoading(false);
      }
    };
    loadUser();
  }, []);

  // Clean up corrupted sessions on auth state change
  useEffect(() => {
    if (authUser) {
      cleanupCorruptedSessions();
    }
  }, [authUser]);

  const login = async (userData) => {
    try {
      await AsyncStorage.setItem("ChatApp", JSON.stringify(userData));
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
      await AsyncStorage.removeItem("ChatApp");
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
