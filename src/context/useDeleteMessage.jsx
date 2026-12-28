import { useState } from 'react';
import axios from 'axios';
import useConversation from '../zustand/useConversation';
import { useAuth } from './Authprovider';
import { API_URL } from '../config/api';
import Toast from 'react-native-toast-message';

const useDeleteMessage = () => {
  const [authUser] = useAuth();
  const [loading, setLoading] = useState(false);
  const { message, setMessage, selectedConversation, updateLastMessage, clearLastMessage } = useConversation();

  const deleteMessage = async (messageId, type = 'me') => {
    setLoading(true);
    try {
      await axios.delete(`${API_URL}/message/deleteMessage/${messageId}?type=${type}`, {
        headers: { Authorization: `Bearer ${authUser?.token}` },
      });

      const targetId = selectedConversation?._id?.toString();

      if (type === 'everyone') {
        const updatedMessages = (message || []).map((msg) =>
          msg._id === messageId
            ? {
                ...msg,
                message: '[This message was deleted]',
                isDeletedForEveryone: true,
              }
            : msg
        );
        setMessage(updatedMessages);

        if (targetId && updatedMessages[updatedMessages.length - 1]?._id === messageId) {
          const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          updateLastMessage(targetId, '[This message was deleted]', time, Date.now());
        }
      } else {
        const filteredMessages = (message || []).filter((msg) => msg._id !== messageId);
        setMessage(filteredMessages);

        if (targetId) {
          if (filteredMessages.length === 0) {
            clearLastMessage(targetId);
          } else if (message[message.length - 1]?._id === messageId) {
            const newLast = filteredMessages[filteredMessages.length - 1];
            const time = new Date(newLast.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            const previewText = newLast.messageType === 'text' ? newLast.message : `[${newLast.messageType}]`;
            updateLastMessage(targetId, previewText, time, Date.now());
          }
        }
      }

      Toast.show({
        type: 'success',
        text1: type === 'everyone' ? 'Message deleted for everyone' : 'Message deleted for you',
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

  return { loading, deleteMessage };
};

export default useDeleteMessage;
