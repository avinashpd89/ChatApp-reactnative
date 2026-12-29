import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { zustandFileStorage } from '../utils/localCache'

const useConversation = create(
    persist(
        (set) => ({
            selectedConversation: null,
            setSelectedConversation: (selectedConversation) => {
                const idStr = selectedConversation?._id?.toString();
                set((state) => ({
                    selectedConversation,
                    unreadCounts: idStr ? {
                        ...(state.unreadCounts || {}),
                        [idStr]: 0
                    } : (state.unreadCounts || {})
                }));
            },
            isModalOpen: false,
            setIsModalOpen: (isOpen) => set({ isModalOpen: isOpen }),
            callHistory: [],
            addCallHistory: (callData, ownerId) => set((state) => ({
                callHistory: [{ ...callData, ownerId }, ...(state.callHistory || [])]
            })),
            deleteCallHistory: (callId) => set((state) => ({
                callHistory: (state.callHistory || []).filter(call => call.id !== callId)
            })),
            clearCallHistory: (ownerId) => set((state) => ({
                callHistory: ownerId
                    ? (state.callHistory || []).filter(call => call.ownerId !== ownerId)
                    : []
            })),
            message: [],
            setMessage: (message) => {
                if (typeof message === 'function') {
                    set((state) => ({ message: message(state.message) }));
                } else {
                    set({ message });
                }
            },
            users: [],
            setUsers: (users) => {
                if (typeof users === 'function') {
                    set((state) => ({ users: users(state.users) }));
                } else {
                    set({ users });
                }
            },
            groups: [],
            setGroups: (groups) => {
                if (typeof groups === 'function') {
                    set((state) => ({ groups: groups(state.groups) }));
                } else {
                    set({ groups });
                }
            },
            unreadCounts: {},
            lastMessages: {},
            pinnedChats: [],
            mutedChats: [],
            pinnedMessages: {},
            togglePinMessage: (conversationId, msg) => set((state) => {
                if (!conversationId || !msg?._id) return state;
                const convKey = conversationId.toString();
                const currentMap = state.pinnedMessages || {};
                const existing = currentMap[convKey];
                const isSame = existing?._id === msg._id;
                const nextMap = { ...currentMap };
                if (isSame) {
                    delete nextMap[convKey];
                } else {
                    nextMap[convKey] = {
                        _id: msg._id,
                        senderId: msg.senderId,
                        messageType: msg.messageType || 'text',
                        message:
                            msg.messageType === 'image'
                                ? 'Photo'
                                : msg.messageType === 'video'
                                ? 'Video'
                                : msg.messageType === 'document'
                                ? 'Document'
                                : (msg.message || '').slice(0, 120),
                    };
                }
                return { pinnedMessages: nextMap };
            }),
            togglePinChats: (ids = []) => set((state) => {
                const current = state.pinnedChats || [];
                const allPinned = ids.length > 0 && ids.every((id) => current.includes(id));
                const next = allPinned
                    ? current.filter((id) => !ids.includes(id))
                    : Array.from(new Set([...current, ...ids]));
                return { pinnedChats: next };
            }),
            toggleMuteChats: (ids = []) => set((state) => {
                const current = state.mutedChats || [];
                const allMuted = ids.length > 0 && ids.every((id) => current.includes(id));
                const next = allMuted
                    ? current.filter((id) => !ids.includes(id))
                    : Array.from(new Set([...current, ...ids]));
                return { mutedChats: next };
            }),
            removeChats: (ids = []) => set((state) => {
                const idSet = new Set(ids.map((id) => id?.toString()));
                const newLastMessages = { ...(state.lastMessages || {}) };
                const newUnreadCounts = { ...(state.unreadCounts || {}) };
                idSet.forEach((id) => {
                    delete newLastMessages[id];
                    delete newUnreadCounts[id];
                });
                return {
                    users: (state.users || []).filter((u) => !idSet.has(u._id?.toString())),
                    groups: (state.groups || []).filter((g) => !idSet.has(g._id?.toString())),
                    pinnedChats: (state.pinnedChats || []).filter((id) => !idSet.has(id?.toString())),
                    mutedChats: (state.mutedChats || []).filter((id) => !idSet.has(id?.toString())),
                    lastMessages: newLastMessages,
                    unreadCounts: newUnreadCounts,
                    selectedConversation:
                        state.selectedConversation && idSet.has(state.selectedConversation._id?.toString())
                            ? null
                            : state.selectedConversation,
                };
            }),
            setUnreadCounts: (unreadCounts) => set({ unreadCounts }),
            incrementUnreadCount: (userId) => {
                if (!userId) return;
                const idStr = userId.toString();
                set((state) => ({
                    unreadCounts: {
                        ...(state.unreadCounts || {}),
                        [idStr]: ((state.unreadCounts && state.unreadCounts[idStr]) || 0) + 1
                    }
                }));
            },
            updateLastMessage: (userId, text, time, timestamp) => {
                if (!userId) return;
                const idStr = userId.toString();
                set((state) => ({
                    lastMessages: {
                        ...(state.lastMessages || {}),
                        [idStr]: { text, time, timestamp }
                    }
                }));
            },
            clearLastMessage: (userId) => {
                if (!userId) return;
                const idStr = userId.toString();
                set((state) => {
                    const newLastMessages = { ...(state.lastMessages || {}) };
                    delete newLastMessages[idStr];
                    return { lastMessages: newLastMessages };
                });
            },
            clearAllData: () => set({
                selectedConversation: null,
                unreadCounts: {},
                lastMessages: {},
                users: [],
                groups: [],
                message: []
            }),
        }),
        {
            name: 'chat-metadata',
            storage: createJSONStorage(() => zustandFileStorage),
            partialize: (state) => ({
                unreadCounts: state.unreadCounts,
                lastMessages: state.lastMessages,
                users: state.users,
                groups: state.groups,
                callHistory: state.callHistory,
                pinnedChats: state.pinnedChats,
                mutedChats: state.mutedChats,
                pinnedMessages: state.pinnedMessages,
            }),
        }
    )
)

export default useConversation;
