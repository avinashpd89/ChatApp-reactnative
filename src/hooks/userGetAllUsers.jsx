import { useEffect, useState } from "react";
import { useAuth } from "../context/Authprovider";
import axios from "axios";
import { API_URL } from "../config/api";

function userGetAllUsers() {
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [authUser] = useAuth();

  useEffect(() => {
    const getUsers = async () => {
      if (!authUser) return;
      setLoading(true);
      try {
        const response = await axios.get(`${API_URL}/user/allusers`, {
            headers: { 'Authorization': `Bearer ${authUser.token}` }
        });
        setAllUsers(response.data);
      } catch (error) {
        console.log("Error in getting all users", error);
      } finally {
        setLoading(false);
      }
    };
    getUsers();
  }, [authUser]);

  return [allUsers, loading];
}

export default userGetAllUsers;
