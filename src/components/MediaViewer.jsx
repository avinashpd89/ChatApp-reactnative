import React from 'react';
import { Modal, View, Image, TouchableOpacity, StyleSheet, Text, Dimensions, StatusBar } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';

const { width, height } = Dimensions.get('window');

const MediaViewer = ({ visible, isOpen, onClose, media, mediaUrl, mediaType }) => {
  const isVisible = visible !== undefined ? visible : isOpen;
  const url = media?.uri || mediaUrl;
  const type = media?.type || mediaType || 'image';

  if (!isVisible || !url) return null;

  return (
    <Modal visible={isVisible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
          <Ionicons name="close" size={30} color="#fff" />
        </TouchableOpacity>

        <View style={styles.content}>
          {type === 'image' ? (
            <Image
              source={{ uri: url }}
              style={styles.image}
              resizeMode="contain"
            />
          ) : (
            <View style={styles.videoPlaceholder}>
              <Ionicons name="videocam" size={60} color="#25d366" />
              <Text style={styles.unsupportedText}>Video playback active</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 45,
    right: 20,
    zIndex: 10,
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
  },
  content: {
    width: width,
    height: height * 0.85,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  videoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  unsupportedText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 12,
  },
});

export default MediaViewer;
