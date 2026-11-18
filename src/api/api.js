import { mockApi, mockLogin } from "./mock";

export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
export const MOCK = import.meta.env.VITE_MOCK === "true";

export async function loginRequest(email, password) {
  if (MOCK) return mockLogin(email, password);

  const body = new URLSearchParams({ username: email, password });
  const res = await fetch(`${API_URL}/login`, { method: "POST", body });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Email au password si sahihi");
  }
  return res.json(); // { access_token, role, name }
}

export async function api(path, options = {}) {
  if (MOCK) return mockApi(path, options);

  const token = localStorage.getItem("token");
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    localStorage.clear();
    window.location.href = "/login";
    throw new Error("Muda wa kuingia umeisha, ingia tena");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const detail = Array.isArray(err.detail) ? err.detail.map((d) => d.msg).join(", ") : err.detail;
    throw new Error(detail || "Kuna hitilafu imetokea");
  }
  return res.json();
}
