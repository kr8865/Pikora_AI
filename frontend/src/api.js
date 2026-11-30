// api.js: every call to the Express backend goes through here.
const BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  rules: () => request("/rules"),
  login: (email, name) => request("/users", { method: "POST", body: { email, name } }),
  getPreferences: (userId) => request(`/users/${userId}/preferences`),
  savePreferences: (userId, prefs) => request(`/users/${userId}/preferences`, { method: "PUT", body: prefs }),
  analyze: (userId, product) => request(`/users/${userId}/analyze`, { method: "POST", body: { product } }),
  history: (userId) => request(`/users/${userId}/history`),
  clearHistory: (userId) => request(`/users/${userId}/history`, { method: "DELETE" }),
};
