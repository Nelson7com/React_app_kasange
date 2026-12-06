import { mockApi, mockLogin } from "./mock";

export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
export const MOCK = import.meta.env.VITE_MOCK === "true";

export async function loginRequest(email, password) {
  if (MOCK) return mockLogin(email, password);

  const body = new URLSearchParams({ username: email, password });
  const res = await fetch(`${API_URL}/auth/login`, { method: "POST", body });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Email au password si sahihi");
  }
  return res.json(); // { access_token, role, name }
}

export async function api(path, options = {}) {
  if (MOCK) return mockApi(path, options);

  const token = localStorage.getItem("token");
  const makeRequest = (accessToken) => fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      ...(options.headers || {}),
    },
  });
  let res = await makeRequest(token);

  if (res.status === 401 && path !== "/auth/refresh" && path !== "/auth/logout") {
    const refreshToken = localStorage.getItem("refresh_token");
    if (refreshToken) {
      const refreshRes = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (refreshRes.ok) {
        const refreshed = await refreshRes.json();
        localStorage.setItem("token", refreshed.access_token);
        localStorage.setItem("refresh_token", refreshed.refresh_token);
        res = await makeRequest(refreshed.access_token);
      }
    }
  }

  if (res.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("role");
    localStorage.removeItem("name");
    localStorage.removeItem("must_change_password");
    window.location.href = "/login";
    throw new Error("Muda wa kuingia umeisha, ingia tena");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const detail = Array.isArray(err.detail) ? err.detail.map((d) => d.msg).join(", ") : err.detail;
    throw new Error(detail || "Kuna hitilafu imetokea");
  }
  if (res.status === 204) return null;
  return res.json();
}
