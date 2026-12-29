import { useEffect, useState } from "react";
import useConversation from "../zustand/useConversation.js";
import axios from "axios";
import { useAuth } from "../context/Authprovider.jsx";
import { SignalManager } from "../utils/SignalManager.js";
import { getCachedMessages, setCachedMessages } from "../utils/localCache.js";
import { API_URL } from "../config/api";

function useGetMessage() {
  const [loading, setLoading] = useState(false);
  const { message, setMessage, selectedConversation } = useConversation();
  const [authUser] = useAuth();

  useEffect(() => {
    let cancelled = false;

    const getMessages = async () => {
      const conversationId = selectedConversation?._id;
      const currentUserId = authUser?.user?._id;

      if (!conversationId || !currentUserId) {
        setMessage([]);
        return;
      }

      // 1. Instantly show cached decrypted messages (0ms perceived load)
      const cached = await getCachedMessages(conversationId);
      const hasCache = Array.isArray(cached) && cached.length > 0;
      if (!cancelled && hasCache) {
        setMessage(cached);
        setLoading(false);
      } else if (!cancelled) {
        setLoading(true);
      }

      // 2. Refresh from server in background & update local cache
      try {
        const res = await axios.get(
          `${API_URL}/message/get/${conversationId}`,
          { headers: { Authorization: `Bearer ${authUser.token}` } }
        );

        if (cancelled || !Array.isArray(res.data)) return;

        const decryptedMessages = [];
        for (const msg of res.data) {
          try {
            const decryptedContent = await SignalManager.decryptMessage(
              msg.senderId,
              msg.message,
              currentUserId,
              msg._id,
            );
            decryptedMessages.push({
              ...msg,
              message: decryptedContent,
            });
          } catch (err) {
            let fallbackMessage = "[Decryption Error]";
            try {
              const parsed = JSON.parse(msg.message);
              if (parsed.plaintext) {
                fallbackMessage = parsed.plaintext;
              } else if (parsed.senderPayload?.body) {
                fallbackMessage = Buffer.from(
                  parsed.senderPayload.body,
                  "base64",
                ).toString("utf8");
              }
            } catch (e) {
              fallbackMessage = msg.message;
            }

            decryptedMessages.push({
              ...msg,
              message: fallbackMessage,
            });
          }
        }

        if (cancelled) return;

        if (decryptedMessages.length > 0) {
          const { updateLastMessage } = useConversation.getState();
          const lastOne = decryptedMessages[decryptedMessages.length - 1];
          const time = new Date(lastOne.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          const preview =
            lastOne.messageType === "text"
              ? lastOne.message
              : `[${lastOne.messageType}]`;
          updateLastMessage(
            conversationId.toString(),
            preview,
            time,
            lastOne.createdAt,
          );
        }

        setCachedMessages(conversationId, decryptedMessages);
        setMessage(decryptedMessages);
      } catch (error) {
        console.log("Error in getting messages", error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    getMessages();
    return () => {
      cancelled = true;
    };
  }, [selectedConversation?._id, setMessage, authUser?.user?._id, authUser?.token]);

  return { loading, message, setMessage };
}

export default useGetMessage;
