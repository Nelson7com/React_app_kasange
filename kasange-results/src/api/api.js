import { mockApi, mockLogin } from "./mock";
import { cacheResponse, deleteMutation, enqueueMutation, getCachedResponse, listMutations } from "../offline";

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
  return res.json();
}

export async function api(path, options = {}) {
  if (MOCK) return mockApi(path, options);

  const token = localStorage.getItem("token");
  const method = (options.method || "GET").toUpperCase();
  const isMutation = method !== "GET";
  const syncing = options.__syncing === true;
  const requestOptions = { ...options };
  delete requestOptions.__syncing;

  if (isMutation && navigator.onLine === false && !syncing) {
    await enqueueMutation(path, requestOptions);
    window.dispatchEvent(new Event("kasange:offline-queued"));
    return { queued: true, offline: true };
  }

  const makeRequest = (accessToken) => fetch(`${API_URL}${path}`, {
    ...requestOptions,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      ...(requestOptions.headers || {}),
    },
  });

  let res;
  try {
    res = await makeRequest(token);
  } catch (error) {
    if (isMutation) throw error;
    const cached = getCachedResponse(path);
    if (cached !== undefined) return cached;
    throw error;
  }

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
  const value = await res.json();
  if (!isMutation) cacheResponse(path, value);
  return value;
}

export async function syncPendingMutations() {
  if (navigator.onLine === false) return 0;
  const mutations = await listMutations();
  let synced = 0;
  for (const mutation of mutations) {
    await api(mutation.path, { ...mutation.options, __syncing: true });
    await deleteMutation(mutation.id);
    synced += 1;
  }
  window.dispatchEvent(new CustomEvent("kasange:offline-synced", { detail: { count: synced } }));
  return synced;
}
