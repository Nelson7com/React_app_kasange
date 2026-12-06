import { createContext, useContext, useState } from "react";
import { api, loginRequest } from "../api/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem("token");
    return token
      ? {
          token,
          role: localStorage.getItem("role"),
          name: localStorage.getItem("name"),
          mustChangePassword: localStorage.getItem("must_change_password") === "true",
        }
      : null;
  });

  const login = async (email, password) => {
    const data = await loginRequest(email, password);
    const displayName = data.name || (data.role === "admin" ? "Administrator" : "Mwalimu");
    localStorage.setItem("token", data.access_token);
    if (data.refresh_token) localStorage.setItem("refresh_token", data.refresh_token);
    localStorage.setItem("role", data.role);
    localStorage.setItem("name", displayName);
    localStorage.setItem("must_change_password", String(Boolean(data.must_change_password)));
    setUser({
      token: data.access_token,
      role: data.role,
      name: displayName,
      mustChangePassword: Boolean(data.must_change_password),
    });
    return data.role;
  };

  const passwordChanged = () => {
    localStorage.setItem("must_change_password", "false");
    setUser((current) => current ? { ...current, mustChangePassword: false } : current);
  };

  const replaceToken = (token, refreshToken) => {
    localStorage.setItem("token", token);
    if (refreshToken) localStorage.setItem("refresh_token", refreshToken);
    setUser((current) => current ? { ...current, token } : current);
  };

  const logout = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // Local logout still clears credentials if the server is unavailable.
    }
    localStorage.removeItem("token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("role");
    localStorage.removeItem("name");
    localStorage.removeItem("must_change_password");
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, login, logout, passwordChanged, replaceToken }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
