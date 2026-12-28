import React, { useState } from "react";
import useConversation from "../zustand/useConversation.js";
import axios from "axios";
import { useAuth } from "../context/Authprovider.jsx";
import { SignalManager } from "../utils/SignalManager.js";
import { E2EValidator } from "../utils/E2EValidator.js";
import { API_URL } from "../config/api";

function useSendMessage() {
  const [loading, setLoading] = useState(false);
  const { message, setMessage, selectedConversation } = useConversation();
  const [authUser] = useAuth();

  const sendMessages = async (newMessage, messageType = "text") => {
    if (!newMessage || !selectedConversation?._id || !authUser?.user?._id) {
      console.log("Message, selected conversation, or auth user is missing");
      return;
    }

    setLoading(true);
    try {
      let isValid = true;
      if (!selectedConversation.isGroup) {
        isValid = await E2EValidator.validateBeforeSend(
          authUser.user._id,
          selectedConversation._id,
          authUser.token
        );
      }

      if (!isValid) {
        console.error("E2E encryption validation failed");
      }

      const encryptedPayload = await SignalManager.encryptMessage(
        selectedConversation?._id,
        newMessage,
        authUser?.user?._id,
        async (userId) => {
          const res = await axios.get(`${API_URL}/user/keys/fetch/${userId}`, {
              headers: { 'Authorization': `Bearer ${authUser.token}` }
          });
          return res.data;
        },
        selectedConversation.isGroup
          ? selectedConversation.members.map((m) =>
              typeof m === "object" ? m._id : m,
            )
          : null,
      );

      const res = await axios.post(
        `${API_URL}/message/send/${selectedConversation._id}`,
        { message: encryptedPayload, messageType },
        { headers: { 'Authorization': `Bearer ${authUser.token}` } }
      );

      const decryptedResMessage = {
        ...res.data.newMessage,
        message: newMessage, 
      };

      const { updateLastMessage } = useConversation.getState();
      const messageTime = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const previewText = messageType === "text" ? newMessage : `[${messageType}]`;
      updateLastMessage(
        selectedConversation._id?.toString(),
        previewText,
        messageTime,
        Date.now(),
      );

      setMessage((prev) =>
        (prev || []).some((m) => m._id === decryptedResMessage._id)
          ? prev
          : [...(prev || []), decryptedResMessage],
      );
      setLoading(false);
    } catch (error) {
      console.log("Error in send messages", error);
      setLoading(false);
    }
  };

  return { loading, sendMessages };
}

export default useSendMessage;
