import { useEffect } from "react";
import { AppState, NativeModules, Vibration } from "react-native";
import { useSocketContext } from "../context/SocketContext.jsx";
const { AudioRouter } = NativeModules;
import useConversation from "../zustand/useConversation.js";
import axios from "axios";
import { useAuth } from "../context/Authprovider.jsx";
import { SignalManager } from "../utils/SignalManager.js";
import Toast from "react-native-toast-message";
import { API_URL } from "../config/api";
import { displayMessageNotification } from "../utils/pushNotifications.js";

function useGetSocketMessage() {
  const { socket } = useSocketContext();
  const { message, setMessage, setUsers, selectedConversation } = useConversation();
  const [authUser] = useAuth();

  useEffect(() => {
    if (!socket) return;

    socket.on("newMessage", async (newMessage) => {
      console.log("Socket: New message received", newMessage);

      let decryptedMessage = "";
      try {
        decryptedMessage = await SignalManager.decryptMessage(
          newMessage.senderId,
          newMessage.message,
          authUser?.user?._id,
          newMessage._id,
        );
      } catch (decryptError) {
        console.error("Socket message decryption error:", decryptError);
        decryptedMessage = "[Message could not be decrypted]";
      }

      const decryptedMsg = {
        ...newMessage,
        message: decryptedMessage,
      };

      const { selectedConversation: currentSelection, users: currentUsers, groups, incrementUnreadCount, updateLastMessage } = useConversation.getState();

      const senderId = newMessage.senderId?.toString();
      const receiverId = newMessage.receiverId?.toString();
      const currentSelectionId = currentSelection?._id?.toString();
      const authUserId = authUser?.user?._id?.toString();
      const isGroupMsg = (groups || []).some(
        (g) => g._id?.toString() === receiverId,
      );
      const isFromMe = senderId === authUserId;
      const conversationId = isGroupMsg
        ? receiverId
        : isFromMe
        ? receiverId
        : senderId;

      const messageTime = new Date(newMessage.createdAt || Date.now()).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const previewText = newMessage.messageType === "text" ? decryptedMessage : `[${newMessage.messageType}]`;

      updateLastMessage(
        conversationId,
        previewText,
        messageTime,
        newMessage.createdAt || Date.now(),
      );

      // Play phone notification sound & vibrate for incoming messages from others (unless muted)
      const isMuted = (useConversation.getState().mutedChats || []).includes(conversationId);
      if (!isFromMe && !isMuted) {
        if (AudioRouter?.playNotificationSound) {
          AudioRouter.playNotificationSound().catch((err) => {
            console.log("Notification sound failed:", err);
          });
        }
        try {
          Vibration.vibrate(200);
        } catch (_) {}
      }

      const isChatOpen = currentSelectionId === conversationId;
      const isAppBackgrounded = AppState.currentState !== "active";

      if (isChatOpen) {
        setMessage((prev) =>
          (prev || []).some((m) => m._id === decryptedMsg._id)
            ? prev
            : [...(prev || []), decryptedMsg],
        );
      }

      if (!isFromMe && (!isChatOpen || isAppBackgrounded)) {
        if (!isChatOpen && incrementUnreadCount) incrementUnreadCount(conversationId);

        if (!isMuted) {
          const sender = currentUsers.find((u) => u._id?.toString() === senderId);
          let title = sender ? sender.name : "New Message";

          if (isGroupMsg) {
            const group = groups.find((g) => g._id === conversationId);
            const groupName = group ? group.groupName : "Group";
            title = `${groupName} (${title})`;
          }

          if (isAppBackgrounded) {
            displayMessageNotification({
              chatId: conversationId,
              title,
              body: previewText,
              type: "message",
            });
          } else {
            Toast.show({
              type: 'info',
              text1: title,
              text2: previewText,
              onPress: () => {
                // handle notification click if needed
              }
            });
          }
        }
      }

      // Reorder the list
      if (isGroupMsg) {
        const { groups, setGroups } = useConversation.getState();
        const groupIndex = groups.findIndex((g) => g._id === conversationId);
        if (groupIndex !== -1) {
          const updatedGroups = [...groups];
          const [group] = updatedGroups.splice(groupIndex, 1);
          updatedGroups.unshift(group);
          setGroups(updatedGroups);
        }
      } else {
        const { users, setUsers } = useConversation.getState();
        const userIndex = users.findIndex((u) => u._id?.toString() === conversationId);
        if (userIndex !== -1) {
          const updatedUsers = [...users];
          const [user] = updatedUsers.splice(userIndex, 1);
          updatedUsers.unshift(user);
          setUsers(updatedUsers);
        } else {
          try {
            const response = await axios.get(`${API_URL}/user/allusers`, {
              headers: { Authorization: `Bearer ${authUser.token}` },
            });
            setUsers(response.data);
          } catch (error) {
            console.log("Error refreshing users:", error);
          }
        }
      }
    });

    socket.on("messageDeleted", ({ messageId }) => {
      setMessage((prev) =>
        prev.map((msg) =>
          msg._id === messageId
            ? {
                ...msg,
                message: "[Message deleted]",
                isDeletedForEveryone: true,
              }
            : msg,
        ),
      );
    });

    return () => {
      socket.off("newMessage");
      socket.off("messageDeleted");
    };
  }, [socket, setMessage, setUsers, authUser?.user?._id]);
}

export default useGetSocketMessage;
