import { useEffect, useState } from "react";
import { useAuth } from "../context/Authprovider";
import axios from "axios";
import { API_URL } from "../config/api";
import useConversation from "../zustand/useConversation";

const GROUPS_CACHE_TTL_MS = 60 * 1000;
let lastGroupsFetchAt = 0;

function useGetGroups() {
  const [loading, setLoading] = useState(false);
  const { groups, setGroups } = useConversation();
  const [authUser] = useAuth();

  useEffect(() => {
    const token = authUser?.token;
    if (!token) return;

    const hasCache = (groups || []).length > 0;
    const isFresh = Date.now() - lastGroupsFetchAt < GROUPS_CACHE_TTL_MS;

    // Serve cached groups immediately; skip redundant fetch if still fresh
    if (hasCache && isFresh) {
      return;
    }

    let cancelled = false;
    const getGroups = async () => {
      // Only show loading spinner if there are no cached groups to display yet
      if (!hasCache) {
        setLoading(true);
      }
      try {
        const response = await axios.get(`${API_URL}/user/get-groups`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!cancelled && Array.isArray(response.data)) {
          setGroups(response.data);
          lastGroupsFetchAt = Date.now();
        }
      } catch (error) {
        console.log("Error in getting groups", error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    getGroups();

    return () => {
      cancelled = true;
    };
  }, [authUser?.token, setGroups]);

  return [groups || [], loading, setGroups];
}

export default useGetGroups;
