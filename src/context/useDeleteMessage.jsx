import { useState } from 'react';
import axios from 'axios';
import useConversation from '../zustand/useConversation';
import { useAuth } from './Authprovider';
import { API_URL } from '../config/api';
import Toast from 'react-native-toast-message';

const useDeleteMessage = () => {
  const [authUser] = useAuth();
  const [loading, setLoading] = useState(false);
  const { setMessage, selectedConversation, updateLastMessage, clearLastMessage } = useConversation();

  const deleteMessages = async (messageIds, type = 'me') => {
    const ids = (Array.isArray(messageIds) ? messageIds : [messageIds]).filter(Boolean);
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    setLoading(true);
    try {
      await Promise.all(
        ids.map((messageId) =>
          axios.delete(`${API_URL}/message/deleteMessage/${messageId}?type=${type}`, {
            headers: { Authorization: `Bearer ${authUser?.token}` },
          })
        )
      );

      const targetId = selectedConversation?._id?.toString();

      if (type === 'everyone') {
        setMessage((prev) => {
          const list = prev || [];
          const updatedMessages = list.map((msg) =>
            idSet.has(msg._id)
              ? {
                  ...msg,
                  message: '[This message was deleted]',
                  isDeletedForEveryone: true,
                }
              : msg
          );

          if (targetId && updatedMessages.length > 0 && idSet.has(updatedMessages[updatedMessages.length - 1]._id)) {
            const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            updateLastMessage(targetId, '[This message was deleted]', time, Date.now());
          }
          return updatedMessages;
        });
      } else {
        setMessage((prev) => {
          const list = prev || [];
          const lastBefore = list[list.length - 1];
          const filteredMessages = list.filter((msg) => !idSet.has(msg._id));

          if (targetId) {
            if (filteredMessages.length === 0) {
              clearLastMessage(targetId);
            } else if (lastBefore && idSet.has(lastBefore._id)) {
              const newLast = filteredMessages[filteredMessages.length - 1];
              const time = new Date(newLast.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              const previewText = newLast.messageType === 'text' ? newLast.message : `[${newLast.messageType}]`;
              updateLastMessage(targetId, previewText, time, Date.now());
            }
          }
          return filteredMessages;
        });
      }

      const plural = ids.length > 1 ? `${ids.length} messages` : 'Message';
      Toast.show({
        type: 'success',
        text1: type === 'everyone' ? `${plural} deleted for everyone` : `${plural} deleted for you`,
      });
    } catch (error) {
      console.log('Error deleting message:', error);
      Toast.show({
        type: 'error',
        text1: 'Delete failed',
        text2: error.response?.data?.error || error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const deleteMessage = (messageId, type = 'me') => deleteMessages([messageId], type);

  return { loading, deleteMessage, deleteMessages };
};

export default useDeleteMessage;
