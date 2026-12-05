// Order reading runs only after the user explicitly allows it in the extension popup.
(async function () {
  if (!location.pathname.startsWith("/account/orders") || !globalThis.PickoraFlipkartReader) return;
  const { orderLearningConsent } = await chrome.storage.local.get("orderLearningConsent");
  if (!orderLearningConsent) return;
  await chrome.storage.local.set({ orderLearningConsent: false });

  const started = Date.now();
  const maxDuration = 3 * 60 * 1000;
  const maxOrders = 40;
  const maxSpecFetches = 15;
  const byKey = new Map();
  const overlay = makeOverlay();
  let unchangedRounds = 0;

  try {
    while (byKey.size < maxOrders && Date.now() - started < maxDuration && unchangedRounds < 3) {
      const before = byKey.size;
      for (const order of globalThis.PickoraFlipkartReader.parseOrdersDocument(document)) {
        byKey.set(`${order.url}|${order.date}`, order);
        if (byKey.size >= maxOrders) break;
      }
      if (byKey.size === before) unchangedRounds += 1;
      else unchangedRounds = 0;
      const orders = [...byKey.values()];
      await report("reading", orders.length);
      overlay.update(`Reading orders… ${orders.length} found`, "Scroll or use “Load more” as needed.");
      clickLoadMore();
      window.scrollTo(0, document.documentElement.scrollHeight);
      await delay(1100);
    }

    const orders = [...byKey.values()].slice(0, maxOrders);
    overlay.update(`Reading product details… ${orders.length} orders`, "Reading available product details across all categories.");
    let fetched = 0;
    for (const order of orders) {
      if (Date.now() - started >= maxDuration) break;
      if (!new URL(order.url).pathname.includes("/p/")) continue;
      if (fetched >= maxSpecFetches) break;
      fetched += 1;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(order.url, { credentials: "same-origin", signal: controller.signal });
        if (!response.ok) continue;
        const html = await response.text();
        const detailDocument = new DOMParser().parseFromString(html, "text/html");
        const details = globalThis.PickoraFlipkartReader.readProduct(detailDocument, order.url);
        if (!details) continue;
        order.brand = details.brand || "";
        order.category = details.category || order.category;
        order.specs = details.specs || {};
      } catch (error) {
        console.warn("Pickora: could not read product details for an order", error);
      } finally {
        clearTimeout(timeout);
      }
    }

    console.info("Pickora order parser found", orders.length, "orders.");
    console.table(orders.map(({ title, category, price, date }) => ({ title, category, price, date })));
    chrome.runtime.sendMessage({ type: "IMPORT_ORDERS", orders }, (response) => {
      if (chrome.runtime.lastError || response?.error) {
        overlay.update("Could not import orders", response?.error || "Please reopen the extension and try again.");
        report("error", orders.length, response?.error || "Import failed");
        return;
      }
      overlay.update("Order learning complete", `${orders.length} orders read; ${response.imported} new orders imported. Review your suggestions in Pickora.`);
      report("complete", orders.length, "", response.suggestion);
    });
  } catch (error) {
    console.error("Pickora order reading failed", error);
    overlay.update("Could not read orders", "Refresh this page and try again.");
    await report("error", byKey.size, "Could not read orders page");
  }

  function clickLoadMore() {
    const button = [...document.querySelectorAll("button, a")].find((item) => /load more|show more/i.test(item.textContent || ""));
    if (button) button.click();
  }

  function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

  async function report(status, count, error = "", suggestion) {
    const progress = { status, count, error, updatedAt: Date.now() };
    if (suggestion) progress.suggestion = suggestion;
    await chrome.storage.local.set({ orderLearningProgress: progress });
    chrome.runtime.sendMessage({ type: "ORDER_PROGRESS", progress });
  }

  function makeOverlay() {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;right:16px;top:80px;z-index:2147483647";
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = ".box{font:14px Arial;background:#fff;color:#15271f;border:1px solid #b7ddc6;border-radius:10px;padding:13px 16px;box-shadow:0 4px 20px #0003;max-width:290px}.sub{color:#607169;font-size:12px;margin:6px 0 0}";
    const box = document.createElement("div");
    box.className = "box";
    const title = document.createElement("strong");
    const sub = document.createElement("p");
    sub.className = "sub";
    box.append(title, sub);
    shadow.append(style, box);
    document.documentElement.appendChild(host);
    return { update(message, detail) { title.textContent = message; sub.textContent = detail; } };
  }
})();
