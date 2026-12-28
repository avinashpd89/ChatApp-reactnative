import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SignalManager } from "./SignalManager";
import { API_URL } from "../config/api";

export const E2EValidator = {
  validateCurrentUserKeys: async (token) => {
    try {
      const hasIdentityKey = await AsyncStorage.getItem("identityKey");
      const hasRegistrationId = await AsyncStorage.getItem("registrationId");
      
      if (!hasIdentityKey || !hasRegistrationId) {
        console.warn("⚠️ Current user missing encryption keys, reinitializing...");
        const identity = await SignalManager.generateIdentity("reinit");
        await axios.post(`${API_URL}/user/keys/publish`, identity, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        return true;
      }
      return true;
    } catch (error) {
      console.error("Error validating current user keys:", error);
      return false;
    }
  },

  validateRecipientKeys: async (recipientId, token) => {
    try {
      const response = await axios.get(`${API_URL}/user/keys/fetch/${recipientId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!response.data?.identityKey) {
        console.warn("⚠️ Recipient missing public encryption key");
        return false;
      }
      return true;
    } catch (error) {
      console.error("Error validating recipient keys:", error);
      return false;
    }
  },

  validateBeforeSend: async (senderId, recipientId, token) => {
    try {
      const senderOk = await E2EValidator.validateCurrentUserKeys(token);
      if (!senderOk) throw new Error("Sender encryption setup failed");

      const recipientOk = await E2EValidator.validateRecipientKeys(recipientId, token);
      if (!recipientOk) throw new Error("Recipient has no encryption keys");

      return true;
    } catch (error) {
      console.error("Pre-send validation failed:", error);
      return false;
    }
  },

  validateMessageFormat: (message) => {
    if (!message) return false;
    try {
      const parsed = JSON.parse(message);
      return !!(parsed.recipientPayload || parsed.senderPayload) && !!parsed.senderId;
    } catch (e) {
      return typeof message === "string";
    }
  },

  checkSessionHealth: async (userId) => {
    try {
      const sessionData = await AsyncStorage.getItem(`sess_${userId}`);
      if (!sessionData) return { healthy: false, reason: "No session established" };
      if (sessionData.length < 100) return { healthy: false, reason: "Session data corrupted" };
      return { healthy: true, reason: "Session OK", size: sessionData.length };
    } catch (error) {
      return { healthy: false, reason: error.message };
    }
  },

  resetEncryptionSession: async (recipientId, token) => {
    try {
      await AsyncStorage.removeItem(`sess_${recipientId}`);
      await axios.get(`${API_URL}/user/keys/fetch/${recipientId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      console.log("✅ Encryption session reset for:", recipientId);
      return true;
    } catch (error) {
      console.error("Failed to reset encryption session:", error);
      return false;
    }
  }
};

export default E2EValidator;
