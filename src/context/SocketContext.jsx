import { createContext, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useAuth } from "./Authprovider";
import useConversation from "../zustand/useConversation.js";
import io from "socket.io-client";
import { BASE_URL } from "../config/api";

const socketContext = createContext();

export const useSocketContext = () => {
  return useContext(socketContext);
};

export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [authUser] = useAuth();
  const { groups, setGroups, selectedConversation, setSelectedConversation } =
    useConversation();

  useEffect(() => {
    if (authUser) {
      const socket = io(BASE_URL, {
        query: {
          userId: authUser.user._id,
        },
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      setSocket(socket);

      const appStateSub = AppState.addEventListener("change", (nextState) => {
        if (nextState === "active" && !socket.connected) {
          socket.connect();
        }
      });

      socket.on("getOnlineUsers", (users) => {
        setOnlineUsers(users);
      });

      // Listen for new group creation
      socket.on("newGroup", (newGroup) => {
        console.log("Socket: New group received", newGroup);
        setGroups((prevGroups) => [...prevGroups, newGroup]);
      });

      // Listen for group updates
      socket.on("groupUpdated", (updatedGroup) => {
        console.log("Socket: Group updated", updatedGroup);

        const isMember = updatedGroup.members.some(
          (member) => member._id === authUser.user._id,
        );

        if (isMember) {
          // Update the group in the groups array
          setGroups((prevGroups) =>
            prevGroups.map((g) =>
              g._id === updatedGroup._id ? updatedGroup : g,
            ),
          );

          // Update selected conversation if it matches
          if (selectedConversation?._id === updatedGroup._id) {
            setSelectedConversation(updatedGroup);
          }
        } else {
          // User was removed from group, remove from list
          setGroups((prevGroups) =>
            prevGroups.filter((g) => g._id !== updatedGroup._id),
          );

          if (selectedConversation?._id === updatedGroup._id) {
            setSelectedConversation(null);
            // toast.error("You have been removed from the group");
          }
        }
      });

      // Listen for group deletion
      socket.on("groupDeleted", (deletedGroupId) => {
        console.log("Socket: Group deleted", deletedGroupId);

        setGroups((prevGroups) =>
          prevGroups.filter((g) => g._id !== deletedGroupId),
        );

        if (selectedConversation?._id === deletedGroupId) {
          setSelectedConversation(null);
        }
      });

      return () => {
        appStateSub.remove();
        socket.close();
      };
    } else {
      if (socket) {
        socket.close();
        setSocket(null);
      }
    }
  }, [authUser]);

  return (
    <socketContext.Provider value={{ socket, onlineUsers }}>
      {children}
    </socketContext.Provider>
  );
};
