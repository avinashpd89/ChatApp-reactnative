import { useEffect, useState } from "react";
import { useAuth } from "../context/Authprovider";
import axios from "axios";
import { API_URL } from "../config/api";
import useConversation from "../zustand/useConversation";

function useGetGroups() {
  const [loading, setLoading] = useState(false);
  const { groups, setGroups } = useConversation();
  const [authUser] = useAuth();

  useEffect(() => {
    const getGroups = async () => {
      if (!authUser) return;
      setLoading(true);
      try {
        const response = await axios.get(`${API_URL}/user/get-groups`, {
            headers: { 'Authorization': `Bearer ${authUser.token}` }
        });
        setGroups(response.data);
      } catch (error) {
        console.log("Error in getting groups", error);
      } finally {
        setLoading(false);
      }
    };
    getGroups();
  }, [authUser, setGroups]);

  return [groups, loading];
}

export default useGetGroups;
