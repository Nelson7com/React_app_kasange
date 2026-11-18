import { createContext, useContext, useState } from "react";
import { loginRequest } from "../api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem("token");
    return token
      ? { token, role: localStorage.getItem("role"), name: localStorage.getItem("name") }
      : null;
  });

  const login = async (email, password) => {
    const data = await loginRequest(email, password);
    localStorage.setItem("token", data.access_token);
    localStorage.setItem("role", data.role);
    localStorage.setItem("name", data.name);
    setUser({ token: data.access_token, role: data.role, name: data.name });
    return data.role;
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("name");
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
