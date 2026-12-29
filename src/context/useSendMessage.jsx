import { useState } from "react";
import useConversation from "../zustand/useConversation.js";
import axios from "axios";
import { useAuth } from "../context/Authprovider.jsx";
import { SignalManager } from "../utils/SignalManager.js";
import { API_URL } from "../config/api";
import Toast from "react-native-toast-message";

// In-memory cache of recipient Signal key bundles to avoid extra HTTP round-trips on every message
const KEY_CACHE_TTL_MS = 5 * 60 * 1000;
const recipientKeyCache = new Map();

const fetchKeyBundleCached = async (userId, token) => {
  const cached = recipientKeyCache.get(userId);
  if (cached && Date.now() - cached.fetchedAt < KEY_CACHE_TTL_MS) {
    return cached.data;
  }
  const res = await axios.get(`${API_URL}/user/keys/fetch/${userId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.data) {
    recipientKeyCache.set(userId, { data: res.data, fetchedAt: Date.now() });
  }
  return res.data;
};

function useSendMessage() {
  const [loading, setLoading] = useState(false);
  const { setMessage, selectedConversation } = useConversation();
  const [authUser] = useAuth();

  const sendMessages = async (newMessage, messageType = "text", options = {}) => {
    const conversation = options.targetConversation || selectedConversation;
    const senderId = authUser?.user?._id;
    const token = authUser?.token;
    const replyTo = options.replyTo || null;
    const isForwarded = Boolean(options.isForwarded);

    if (!newMessage || !conversation?._id || !senderId) {
      console.log("Message, selected conversation, or auth user is missing");
      return null;
    }

    const conversationId = conversation._id;
    const conversationIdStr = conversationId.toString();
    const isActiveConversation =
      selectedConversation?._id?.toString() === conversationIdStr;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();
    const messageTime = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const previewText = messageType === "text" ? newMessage : `[${messageType}]`;

    // 1. Optimistically render the message & update sidebar immediately (0 ms perceived latency)
    const optimisticMessage = {
      _id: tempId,
      senderId,
      receiverId: conversationId,
      message: newMessage,
      messageType,
      createdAt: nowIso,
      isPending: true,
      isForwarded,
      ...(replyTo ? { replyTo } : {}),
    };

    const { updateLastMessage, setUsers, setGroups } = useConversation.getState();
    updateLastMessage(conversationIdStr, previewText, messageTime, Date.now());
    if (conversation.isGroup) {
      setGroups((prev) => {
        const list = prev || [];
        const existingIndex = list.findIndex((g) => g._id?.toString() === conversationIdStr);
        if (existingIndex === -1) return [conversation, ...list];
        if (existingIndex === 0) return list;
        const updated = [...list];
        const [group] = updated.splice(existingIndex, 1);
        updated.unshift(group);
        return updated;
      });
    } else {
      setUsers((prev) => {
        const list = prev || [];
        const existingIndex = list.findIndex((u) => u._id?.toString() === conversationIdStr);
        if (existingIndex === -1) return [conversation, ...list];
        if (existingIndex === 0) return list;
        const updated = [...list];
        const [user] = updated.splice(existingIndex, 1);
        updated.unshift(user);
        return updated;
      });
    }

    if (isActiveConversation) {
      setMessage((prev) => [...(prev || []), optimisticMessage]);
    }

    // 2. Encrypt & send in background without blocking subsequent sends
    setLoading(false);
    try {
      const encryptedPayload = await SignalManager.encryptMessage(
        conversationId,
        newMessage,
        senderId,
        (userId) => fetchKeyBundleCached(userId, token),
        conversation.isGroup
          ? (conversation.members || []).map((m) => (typeof m === "object" ? m._id : m))
          : null,
      );

      const requestBody = {
        message: encryptedPayload,
        messageType,
        ...(isForwarded ? { isForwarded: true } : {}),
        ...(replyTo ? { replyTo } : {}),
      };

      const res = await axios.post(
        `${API_URL}/message/send/${conversationId}`,
        requestBody,
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const savedMessage = {
        ...res.data.newMessage,
        message: newMessage,
        isPending: false,
        isForwarded: res.data.newMessage?.isForwarded ?? isForwarded,
        ...(replyTo && !res.data.newMessage?.replyTo ? { replyTo } : {}),
      };

      if (isActiveConversation) {
        setMessage((prev) => {
          const list = prev || [];
          // Replace optimistic message with confirmed server message (avoid duplicates from socket echo)
          const withoutDuplicate = list.filter(
            (m) => m._id !== savedMessage._id || m._id === tempId,
          );
          const hasTemp = withoutDuplicate.some((m) => m._id === tempId);
          if (hasTemp) {
            return withoutDuplicate.map((m) => (m._id === tempId ? savedMessage : m));
          }
          return list.some((m) => m._id === savedMessage._id)
            ? list
            : [...list, savedMessage];
        });
      }

      return savedMessage;
    } catch (error) {
      console.log("Error in send messages", error);
      // Remove cached key in case a stale key caused encryption failure
      if (!conversation.isGroup) {
        recipientKeyCache.delete(conversationId);
      }
      if (isActiveConversation) {
        setMessage((prev) => (prev || []).filter((m) => m._id !== tempId));
      }
      if (!options.suppressErrorToast) {
        Toast.show({
          type: "error",
          text1: "Failed to send message",
          text2: error?.response?.data?.error || "Please try again",
        });
      }
      throw error;
    }
  };

  return { loading, sendMessages };
}

export default useSendMessage;
