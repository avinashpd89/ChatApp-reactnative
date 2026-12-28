import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { useAuth } from '../context/Authprovider';
import useConversation from '../zustand/useConversation';
import useDeleteMessage from '../context/useDeleteMessage';
import { useSocketContext } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Toast from 'react-native-toast-message';

const AvatarImg = require('../assets/avatar.jpg');
const CopyIcon = require('../assets/copy.png');
const DeleteIcon = require('../assets/delete.png');
const SingleTickIcon = require('../assets/Singletick.png');
const DoubleTickIcon = require('../assets/doubletick.png');

const MessageBubble = ({ message, onMediaPress }) => {
  const [authUser] = useAuth();
  const { selectedConversation } = useConversation();
  const { deleteMessage } = useDeleteMessage();
  const { onlineUsers } = useSocketContext();
  const { colors } = useTheme();
  const [showMenu, setShowMenu] = useState(false);

  const itsMe = message.senderId === authUser?.user?._id;
  const isGroup = selectedConversation?.isGroup;
  let senderInfo = null;

  if (isGroup && !itsMe && selectedConversation?.members) {
    senderInfo = selectedConversation.members.find(
      (member) => member._id?.toString() === message.senderId?.toString()
    );
  }

  const createdAt = new Date(message.createdAt || Date.now());
  const formattedTime = createdAt.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const isDeleted = message.isDeletedForEveryone || message.message === '[This message was deleted]';

  // Delivery & Read Logic
  const receiverId = isGroup ? null : (selectedConversation?._id || message.receiverId);
  const isReceiverOnline = receiverId && (onlineUsers || []).some(
    (id) => id?.toString() === receiverId?.toString()
  );
  const isRead = message.isRead || message.status === 'read';
  const isDelivered = isRead || message.status === 'delivered' || isReceiverOnline || isGroup;

  const handleDelete = (type) => {
    setShowMenu(false);
    deleteMessage(message._id, type);
  };

  const handleCopy = () => {
    setShowMenu(false);
    Toast.show({ type: 'info', text1: 'Message Copied' });
  };

  const renderContent = () => {
    if (isDeleted) {
      return (
        <View style={styles.deletedContainer}>
          <MaterialIcons name="block" size={14} color={colors.textSecondary} style={{ marginRight: 4 }} />
          <Text style={[styles.deletedText, { color: colors.textSecondary }]}>This message was deleted</Text>
        </View>
      );
    }

    if (message.messageType === 'image' && message.message?.startsWith('data:image')) {
      return (
        <TouchableOpacity
          onPress={() => onMediaPress && onMediaPress(message.message, 'image')}
          activeOpacity={0.9}
        >
          <Image source={{ uri: message.message }} style={styles.messageImage} resizeMode="cover" />
        </TouchableOpacity>
      );
    }

    if (message.messageType === 'video' && message.message?.startsWith('data:video')) {
      return (
        <TouchableOpacity
          style={styles.videoPreview}
          onPress={() => onMediaPress && onMediaPress(message.message, 'video')}
          activeOpacity={0.9}
        >
          <View style={styles.playIconContainer}>
            <Ionicons name="play" size={32} color="#fff" />
          </View>
          <Text style={styles.videoLabel}>Video</Text>
        </TouchableOpacity>
      );
    }

    return <Text style={[styles.text, { color: colors.text }]}>{message.message}</Text>;
  };

  return (
    <>
      <View style={[styles.container, itsMe ? styles.myContainer : styles.theirContainer]}>
        {isGroup && !itsMe && (
          <Image
            source={senderInfo?.profilepic ? { uri: senderInfo.profilepic } : AvatarImg}
            style={styles.smallAvatar}
          />
        )}

        <TouchableOpacity
          onLongPress={() => !isDeleted && setShowMenu(true)}
          activeOpacity={0.9}
          style={[
            styles.bubble,
            itsMe
              ? [styles.myBubble, { backgroundColor: colors.bubbleMe }]
              : [styles.theirBubble, { backgroundColor: colors.bubbleThem }],
          ]}
        >
          {isGroup && !itsMe && senderInfo && (
            <Text style={styles.senderName}>{senderInfo.name}</Text>
          )}

          {renderContent()}

          <View style={styles.metaContainer}>
            <Text style={[styles.time, { color: colors.textSecondary }]}>{formattedTime}</Text>
            {itsMe && !isDeleted && (
              <View style={styles.tickContainer}>
                {isDelivered ? (
                  <Image
                    source={DoubleTickIcon}
                    style={[styles.statusTick, { tintColor: isRead ? colors.tickBlue : colors.tickGray }]}
                    resizeMode="contain"
                  />
                ) : (
                  <Image
                    source={SingleTickIcon}
                    style={[styles.statusTick, { tintColor: colors.tickGray }]}
                    resizeMode="contain"
                  />
                )}
              </View>
            )}
          </View>
        </TouchableOpacity>
      </View>

      {/* Message Options Action Sheet Modal */}
      <Modal visible={showMenu} transparent animationType="fade" onRequestClose={() => setShowMenu(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowMenu(false)}>
          <View style={[styles.menuContainer, { backgroundColor: colors.surface }]}>
            <Text style={[styles.menuHeader, { color: colors.textSecondary }]}>Message Options</Text>

            <TouchableOpacity style={[styles.menuItem, { borderBottomColor: colors.borderStrong }]} onPress={handleCopy}>
              <Image source={CopyIcon} style={[styles.menuActionIcon, { tintColor: colors.text }]} resizeMode="contain" />
              <Text style={[styles.menuItemText, { color: colors.text }]}>Copy</Text>
            </TouchableOpacity>

            {itsMe && (
              <TouchableOpacity style={[styles.menuItem, { borderBottomColor: colors.borderStrong }]} onPress={() => handleDelete('everyone')}>
                <Image source={DeleteIcon} style={[styles.menuActionIcon, { tintColor: colors.danger }]} resizeMode="contain" />
                <Text style={[styles.menuItemText, { color: colors.danger }]}>Delete for everyone</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={[styles.menuItem, { borderBottomColor: colors.borderStrong }]} onPress={() => handleDelete('me')}>
              <Image source={DeleteIcon} style={[styles.menuActionIcon, { tintColor: colors.danger }]} resizeMode="contain" />
              <Text style={[styles.menuItemText, { color: colors.danger }]}>Delete for me</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.menuItem, styles.cancelItem]} onPress={() => setShowMenu(false)}>
              <Text style={[styles.cancelText, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    marginVertical: 3,
    paddingHorizontal: 12,
    alignItems: 'flex-end',
  },
  myContainer: {
    justifyContent: 'flex-end',
  },
  theirContainer: {
    justifyContent: 'flex-start',
  },
  smallAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 6,
    marginBottom: 4,
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  myBubble: {
    backgroundColor: '#005c4b',
    borderTopRightRadius: 2,
  },
  theirBubble: {
    backgroundColor: '#202c33',
    borderTopLeftRadius: 2,
  },
  senderName: {
    color: '#25d366',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  text: {
    fontSize: 15,
    color: '#ffffff',
    lineHeight: 20,
  },
  myText: {
    color: '#ffffff',
  },
  theirText: {
    color: '#ffffff',
  },
  deletedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deletedText: {
    fontSize: 13,
    color: '#8696a0',
    fontStyle: 'italic',
  },
  metaContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 3,
  },
  time: {
    fontSize: 10,
    color: '#8696a0',
  },
  tickContainer: {
    marginLeft: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusTick: {
    width: 15,
    height: 15,
  },
  grayTick: {
    tintColor: '#8696a0',
  },
  blueTick: {
    tintColor: '#53bdeb',
  },
  messageImage: {
    width: 240,
    height: 240,
    borderRadius: 8,
    marginBottom: 4,
  },
  videoPreview: {
    width: 220,
    height: 140,
    backgroundColor: '#111b21',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  playIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoLabel: {
    color: '#fff',
    fontSize: 12,
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  menuContainer: {
    backgroundColor: '#1f2c34',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    paddingBottom: 30,
  },
  menuHeader: {
    color: '#8696a0',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2a3942',
  },
  menuActionIcon: {
    width: 20,
    height: 20,
    tintColor: '#e2e8f0',
  },
  menuItemText: {
    color: '#e2e8f0',
    fontSize: 15,
    marginLeft: 14,
    fontWeight: '500',
  },
  cancelItem: {
    justifyContent: 'center',
    borderBottomWidth: 0,
    marginTop: 6,
  },
  cancelText: {
    color: '#8696a0',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    width: '100%',
  },
});

export default MessageBubble;
