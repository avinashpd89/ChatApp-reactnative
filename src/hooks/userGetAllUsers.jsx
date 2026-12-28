import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/Authprovider";
import axios from "axios";
import { API_URL } from "../config/api";
import useConversation from "../zustand/useConversation";

const USERS_CACHE_TTL_MS = 60 * 1000;
let lastUsersFetchAt = 0;

export const invalidateUsersCache = () => {
  lastUsersFetchAt = 0;
};

export const fetchAllUsers = async (token) => {
  if (!token) return null;
  const response = await axios.get(`${API_URL}/user/allusers`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (Array.isArray(response.data)) {
    useConversation.getState().setUsers(response.data);
    lastUsersFetchAt = Date.now();
    return response.data;
  }
  return null;
};

function userGetAllUsers() {
  const { users: allUsers, setUsers } = useConversation();
  const [loading, setLoading] = useState(false);
  const [authUser] = useAuth();

  const refreshUsers = useCallback(
    async ({ force = false } = {}) => {
      const token = authUser?.token;
      if (!token) return;

      const currentUsers = useConversation.getState().users || [];
      const hasCache = currentUsers.length > 0;
      const isFresh = Date.now() - lastUsersFetchAt < USERS_CACHE_TTL_MS;

      if (!force && hasCache && isFresh) {
        return;
      }

      if (!hasCache) {
        setLoading(true);
      }
      try {
        await fetchAllUsers(token);
      } catch (error) {
        console.log("Error in getting all users", error);
      } finally {
        setLoading(false);
      }
    },
    [authUser?.token],
  );

  useEffect(() => {
    refreshUsers();
  }, [refreshUsers, setUsers]);

  return [allUsers || [], loading, refreshUsers];
}

export default userGetAllUsers;
