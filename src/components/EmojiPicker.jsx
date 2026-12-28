import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  FlatList,
  Dimensions,
} from 'react-native';

const { width } = Dimensions.get('window');

const EMOJI_CATEGORIES = [
  {
    id: 'smileys',
    icon: '😃',
    title: 'Smileys & Emotion',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '🥹', '😊',
      '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙',
      '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎',
      '🥸', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁',
      '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😮‍💨', '😤', '😠',
      '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥',
      '😓', '🤗', '🤔', '🫣', '🤭', '🫢', '🫡', '🤫', '🫠', '🤥',
      '😶', '🫥', '😐', '😑', '🫨', '😬', '🙄', '😯', '😦', '😧',
      '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '😵‍💫', '🤐', '🥴',
      '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿',
      '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾', '🤖', '🎃'
    ]
  },
  {
    id: 'people',
    icon: '👋',
    title: 'People & Body',
    emojis: [
      '👋', '🤚', '🖐️', '✋', '🖖', '🫱', '🫲', '🫳', '🫴', '👌',
      '🤌', '🤏', '✌️', '🤞', '🫰', '🤟', '🤘', '🤙', '👈', '👉',
      '👆', '🖕', '👇', '☝️', '🫵', '👍', '👎', '✊', '👊', '🤛',
      '🤜', '👏', '🙌', '🫶', '👐', '🤲', '🤝', '🙏', '✍️', '💅',
      '🤳', '💪', '🦾', '🦿', '🦵', '🦶', '👂', '🦻', '👃', '🫀',
      '🫁', '🧠', '👀', '👁️', '👅', '👄', '🫦', '💋'
    ]
  },
  {
    id: 'animals',
    icon: '🐶',
    title: 'Animals & Nature',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨',
      '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤',
      '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛',
      '🦋', '🐌', '🐞', '🐜', '🪰', '🪲', '🪳', '🦟', '🦗', '🕷️',
      '🦂', '🐢', '🐍', '🦎', '🦖', '🐙', '🦑', '🦐', '🦞', '🦀',
      '🐡', '🐠', '🐟', '🐬', '🐳', '🦈', '🐊', '🐅', '🐆', '🦓',
      '🦍', '🦧', '🐘', '🦛', '🦏', '🐪', '🐫', '🦒', '🦘', '🦬',
      '🌲', '🌳', '🌴', '🌵', '🌾', '🌿', '☘️', '🍀', '🍁', '🍂',
      '🍃', '🍄', '🌸', '💐', '🌹', '🌻', '🌺'
    ]
  },
  {
    id: 'food',
    icon: '🍔',
    title: 'Food & Drink',
    emojis: [
      '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐',
      '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🥑', '🍆',
      '🥔', '🥕', '🌽', '🌶️', '🫑', '🥒', '🥬', '🥦', '🧄', '🧅',
      '🍞', '🥐', '🥖', '🥨', '🥯', '🥞', '🧇', '🧀', '🍖', '🍗',
      '🥩', '🥓', '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🥙',
      '🥚', '🍳', '🥘', '🍲', '🥣', '🥗', '🍿', '🧈', '🍙', '🍚',
      '🍛', '🍜', '🍝', '🍣', '🍤', '🍦', '🍧', '🍨', '🍩', '🍪',
      '🎂', '🍰', '🧁', '🥧', '🍫', '🍬', '🍭', '🍮', '🍯', '☕',
      '🫖', '🍵', '🍶', '🍾', '🍷', '🍸', '🍹', '🍺', '🍻', '🥂', '🥤'
    ]
  },
  {
    id: 'activity',
    icon: '⚽',
    title: 'Activities & Sports',
    emojis: [
      '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱',
      '🏓', '🏸', '🏒', '🏑', '🏏', '🪃', '🥅', '⛳', '🪁', '🏹',
      '🎣', '🤿', '🥊', '🥋', '🛹', '🛼', '🛷', '⛸️', '🎿', '🏂',
      '🏋️', '🤼', '🤸', '⛹️', '🤺', '🤾', '🧗', '🏌️', '🏇', '🧘',
      '🏄', '🏊', '🚣', '🚴', '🏆', '🥇', '🥈', '🥉', '🏅', '🎖️',
      '🎫', '🎟️', '🎪', '🎭', '🎨', '🎬', '🎤', '🎧', '🎼', '🎹',
      '🥁', '🎷', '🎺', '🎸', '🎻', '🎲', '♟️', '🎯', '🎳', '🎮'
    ]
  },
  {
    id: 'travel',
    icon: '🚗',
    title: 'Travel & Places',
    emojis: [
      '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚐',
      '🛻', '🚚', '🚛', '🚜', '🛵', '🏍️', '🛺', '🚲', '🛴', '🚨',
      '✈️', '🛫', '🛬', '🛩️', '🛰️', '🚀', '🛸', '🚁', '🛶', '⛵',
      '🚤', '🛳️', '⛴️', '🚢', '⚓', '⛽', '🚧', '🚦', '🚥', '🗺️',
      '🗿', '🗽', '🗼', '🏰', '🏯', '🏟️', '🎡', '🎢', '⛱️', '🏖️',
      '🏝️', '🏜️', '🌋', '⛰️', '🏔️', '🏕️', '⛺', '🏠', '🏡', '🏢'
    ]
  },
  {
    id: 'objects',
    icon: '💡',
    title: 'Objects & Symbols',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔',
      '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '✨',
      '🌟', '⭐', '💥', '🔥', '⚡', '🌈', '🎉', '🎊', '🎁', '🎈',
      '🔔', '🔕', '📢', '📣', '💬', '💭', '🗯️', '♠️', '♣️', '♥️',
      '♦️', '🔒', '🔓', '🔏', '🔐', '🔑', '🗝️', '💡', '🔦', '🕯️',
      '📱', '💻', '🖥️', '📷', '📸', '📹', '⏱️', '⏰', '⏳', '⌛',
      '💯', '✅', '❌', '⚠️', '⛔', '🚫', '🔴', '🟢', '🔵', '⚪', '⚫'
    ]
  },
];

const EmojiPicker = ({ onSelectEmoji, onDeleteEmoji }) => {
  const [activeCategory, setActiveCategory] = useState(0);

  const selectedCategoryData = EMOJI_CATEGORIES[activeCategory] || EMOJI_CATEGORIES[0];

  return (
    <View style={styles.container}>
      {/* Category Header */}
      <View style={styles.categoryHeader}>
        <Text style={styles.categoryTitle}>{selectedCategoryData.title}</Text>
      </View>

      {/* Emoji Grid */}
      <FlatList
        data={selectedCategoryData.emojis}
        keyExtractor={(item, index) => `${item}_${index}`}
        numColumns={8}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.emojiCell}
            onPress={() => onSelectEmoji(item)}
            activeOpacity={0.6}
          >
            <Text style={styles.emojiText}>{item}</Text>
          </TouchableOpacity>
        )}
        contentContainerStyle={styles.emojiListContent}
        showsVerticalScrollIndicator={false}
      />

      {/* Category Tabs & Backspace Footer */}
      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabScroll}>
          {EMOJI_CATEGORIES.map((cat, idx) => {
            const isActive = activeCategory === idx;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.tabButton, isActive && styles.tabButtonActive]}
                onPress={() => setActiveCategory(idx)}
                activeOpacity={0.7}
              >
                <Text style={styles.tabIcon}>{cat.icon}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Backspace / Delete Button */}
        {onDeleteEmoji && (
          <TouchableOpacity
            style={styles.backspaceButton}
            onPress={onDeleteEmoji}
            activeOpacity={0.7}
          >
            <Text style={styles.backspaceIcon}>⌫</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 270,
    backgroundColor: '#1f2c34',
    borderTopWidth: 1,
    borderTopColor: '#2a3942',
  },
  categoryHeader: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#162026',
  },
  categoryTitle: {
    color: '#8696a0',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emojiListContent: {
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  emojiCell: {
    width: (width - 8) / 8,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiText: {
    fontSize: 26,
  },
  tabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0b141a',
    borderTopWidth: 1,
    borderTopColor: '#1f2c34',
    paddingHorizontal: 8,
    height: 46,
  },
  tabScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
  },
  tabButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 4,
  },
  tabButtonActive: {
    backgroundColor: '#1f2c34',
    borderBottomWidth: 2,
    borderBottomColor: '#25d366',
  },
  tabIcon: {
    fontSize: 18,
  },
  backspaceButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1f2c34',
    borderRadius: 8,
    marginLeft: 6,
  },
  backspaceIcon: {
    fontSize: 18,
    color: '#8696a0',
    fontWeight: 'bold',
  },
});

export default EmojiPicker;
