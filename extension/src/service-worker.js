// All network access to the Pickora API is centralized in this service worker.
const API_BASE = "http://localhost:5001/api";
const scoringRequests = new Map();

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || `API request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function signedInUserId() {
  const { pickoraUser } = await chrome.storage.local.get("pickoraUser");
  if (!pickoraUser?._id) throw new Error("Sign in to Pickora first.");
  return pickoraUser._id;
}

function scoreProduct(userId, product, url) {
  const key = `${userId}|${url}`;
  if (scoringRequests.has(key)) return scoringRequests.get(key);
  const operation = request(`/users/${userId}/analyze`, { method: "POST", body: { product } })
    .then(async (result) => {
      const cached = { url, product, result };
      await chrome.storage.local.set({ lastProductScore: cached });
      return cached;
    })
    .finally(() => scoringRequests.delete(key));
  scoringRequests.set(key, operation);
  return operation;
}

async function handleMessage(message) {
  switch (message?.type) {
    case "GET_CONTEXT": {
      const { pickoraUser, cachedPreferences, orderLearningProgress, orderSuggestion } =
        await chrome.storage.local.get(["pickoraUser", "cachedPreferences", "orderLearningProgress", "orderSuggestion"]);
      return { user: pickoraUser || null, preferences: cachedPreferences || null, progress: orderLearningProgress || null, suggestion: orderSuggestion || null };
    }
    case "LOGIN": {
      const user = await request("/users", { method: "POST", body: { email: message.email } });
      await chrome.storage.local.remove(["cachedPreferences", "orderSuggestion", "lastProductScore", "orderLearningProgress", "orderLearningConsent"]);
      await chrome.storage.local.set({ pickoraUser: user });
      const preferences = await request(`/users/${user._id}/preferences`).catch((error) => {
        if (error.status === 404) return null;
        throw error;
      });
      await chrome.storage.local.set({ cachedPreferences: preferences });
      return { user, preferences };
    }
    case "LOGOUT":
      await chrome.storage.local.remove([
        "pickoraUser", "cachedPreferences", "orderSuggestion", "lastProductScore",
        "orderLearningProgress", "orderLearningConsent",
      ]);
      return { ok: true };
    case "GET_RULES":
      return request("/rules");
    case "GET_PREFERENCES": {
      const userId = await signedInUserId();
      const preferences = await request(`/users/${userId}/preferences`).catch((error) => {
        if (error.status === 404) return null;
        throw error;
      });
      await chrome.storage.local.set({ cachedPreferences: preferences });
      return { preferences };
    }
    case "SAVE_PREFERENCES": {
      const userId = await signedInUserId();
      const preferences = await request(`/users/${userId}/preferences`, { method: "PUT", body: message.preferences });
      await chrome.storage.local.set({ cachedPreferences: preferences, orderSuggestion: null });
      await chrome.storage.local.remove("lastProductScore");
      return { preferences };
    }
    case "GET_SUGGESTION": {
      const userId = await signedInUserId();
      const response = await request(`/users/${userId}/orders/suggestion`);
      await chrome.storage.local.set({ orderSuggestion: response.suggestion });
      return response;
    }
    case "GET_ORDERS": {
      const userId = await signedInUserId();
      return request(`/users/${userId}/orders`);
    }
    case "START_ORDER_LEARNING": {
      await signedInUserId();
      await chrome.storage.local.set({
        orderLearningConsent: true,
        orderLearningProgress: { status: "opening", count: 0, updatedAt: Date.now() },
        orderSuggestion: null,
      });
      await chrome.tabs.create({ url: "https://www.flipkart.com/account/orders" });
      return { ok: true };
    }
    case "ORDER_PROGRESS":
      await chrome.storage.local.set({ orderLearningProgress: message.progress });
      if (message.progress?.suggestion) await chrome.storage.local.set({ orderSuggestion: message.progress.suggestion });
      return { ok: true };
    case "IMPORT_ORDERS": {
      const userId = await signedInUserId();
      const response = await request(`/users/${userId}/orders/import`, {
        method: "POST",
        body: { orders: message.orders },
      });
      await chrome.storage.local.set({
        orderSuggestion: response.suggestion,
        orderLearningProgress: { status: "complete", count: message.orders.length, imported: response.imported, updatedAt: Date.now() },
      });
      return response;
    }
    case "GET_HISTORY": {
      const userId = await signedInUserId();
      return request(`/users/${userId}/history`);
    }
    case "CLEAR_HISTORY": {
      const userId = await signedInUserId();
      return request(`/users/${userId}/history`, { method: "DELETE" });
    }
    case "DELETE_ORDER_DATA": {
      const userId = await signedInUserId();
      const response = await request(`/users/${userId}/orders`, { method: "DELETE" });
      await chrome.storage.local.set({ orderSuggestion: null });
      return response;
    }
    case "GET_ACTIVE_PRODUCT": {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.url || !tab.url.startsWith("https://www.flipkart.com/") || !tab.url.includes("/p/")) return null;
      const { lastProductScore, pickoraUser } = await chrome.storage.local.get(["lastProductScore", "pickoraUser"]);
      if (!pickoraUser?._id) return null;
      if (lastProductScore?.url === tab.url) return lastProductScore;
      let response;
      try {
        response = await chrome.tabs.sendMessage(tab.id, { type: "READ_PRODUCT" });
      } catch (error) {
        console.warn("Pickora product reader is not ready on the active tab:", error.message);
        return null;
      }
      if (!response?.product?.category) return null;
      let cached;
      try {
        cached = await scoreProduct(pickoraUser._id, response.product, response.url || tab.url);
      } catch (error) {
        if (error.status === 404) return { needsPreferences: true, product: response.product, url: tab.url };
        throw error;
      }
      try {
        await chrome.tabs.sendMessage(tab.id, { type: "SHOW_SCORE", product: cached.product, result: cached.result });
      } catch (error) {
        console.warn("Pickora score badge could not be shown:", error.message);
      }
      return cached;
    }
    case "SCORE_PRODUCT": {
      const userId = await signedInUserId();
      try {
        const cached = await scoreProduct(userId, message.product, message.url);
        return { result: cached.result };
      } catch (error) {
        if (error.status === 404) return { needsPreferences: true };
        throw error;
      }
    }
    default:
      throw new Error("Unknown Pickora message.");
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse(result))
    .catch((error) => sendResponse({ error: error.message }));
  return true;
});
