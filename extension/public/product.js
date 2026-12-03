// Product script is passive: it reads only the current product page and asks the worker to score it.
(function () {
  if (!/\/p\//.test(location.pathname) || !globalThis.PickoraFlipkartReader) return;
  const product = readProduct();
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "READ_PRODUCT") {
      sendResponse({ product: readProduct(), url: location.href });
      return false;
    }
    if (message?.type === "SHOW_SCORE") {
      showBadge(message.product, message.result);
      sendResponse({ ok: true });
      return false;
    }
  });

  if (!product?.category) return;
  chrome.runtime.sendMessage({ type: "SCORE_PRODUCT", product, url: location.href }, (response) => {
    if (chrome.runtime.lastError || !response?.result) return;
    showBadge(product, response.result);
  });

  function readProduct() {
    return globalThis.PickoraFlipkartReader.readProduct(document, location.href);
  }

  function showBadge(productData, result) {
    document.getElementById("pickora-score-badge")?.remove();
    const host = document.createElement("div");
    host.id = "pickora-score-badge";
    host.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:2147483647";
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      .badge{font:14px/1.4 Arial,sans-serif;color:#14251e;background:#fff;border:1px solid #cfe7d8;
        border-radius:12px;box-shadow:0 6px 24px #0003;padding:12px 14px;width:255px}
      .top{display:flex;align-items:center;justify-content:space-between}
      .score{font-size:23px;font-weight:700;color:#087443}.close{border:0;background:transparent;font-size:20px;cursor:pointer}
      .reason{margin:6px 0 0;color:#42534a;font-size:12px}
    `;
    const card = document.createElement("div");
    card.className = "badge";
    const good = result.matched || [];
    const reasons = [...good.slice(0, 2), ...(good.length < 2 ? (result.drawbacks || []).slice(0, 2 - good.length) : [])];
    card.innerHTML = `<div class="top"><strong>Pickora match</strong><button class="close" aria-label="Dismiss">×</button></div>
      <div class="score">${Number(result.score)} / 100</div>`;
    for (const reason of reasons) {
      const line = document.createElement("p");
      line.className = "reason";
      line.textContent = reason;
      card.appendChild(line);
    }
    card.querySelector(".close").addEventListener("click", () => host.remove());
    shadow.append(style, card);
    document.documentElement.appendChild(host);
  }
})();
