// Flipkart-specific parsing lives here so markup changes can be handled in one place.
(function (root, factory) {
  const reader = factory();
  if (typeof module === "object" && module.exports) module.exports = reader;
  root.PickoraFlipkartReader = reader;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const PATTERNS = {
    ram: /(\d+(?:\.\d+)?)\s*GB\s*RAM/i,
    phoneStorage: /(\d+(?:\.\d+)?)\s*GB\s*(?:ROM|internal\s+storage)/i,
    ssd: /(\d+(?:\.\d+)?)\s*GB\s*(?:SSD|NVMe)|(\d+(?:\.\d+)?)\s*TB\s*(?:SSD|NVMe)/i,
    battery: /(\d+(?:\.\d+)?)\s*mAh/i,
    camera: /(\d+(?:\.\d+)?)\s*MP/i,
    display: /\b(IPS|Super AMOLED|AMOLED|OLED)\b/i,
    weight: /(\d+(?:\.\d+)?)\s*kg\b/i,
    weightGrams: /(\d{3,4})\s*g\b/i,
    batteryHours: /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\s*(?:battery|battery\s+life|backup)?/i,
    price: /₹\s*([\d,]+(?:\.\d{1,2})?)/,
    date: /(?:Delivered|Ordered)\s+on\s+(\d{1,2}\s+[A-Za-z]{3,9},?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i,
  };

  function number(match, index = 1) {
    if (!match || !match[index]) return undefined;
    const result = Number(match[index].replace(/,/g, ""));
    return Number.isFinite(result) ? result : undefined;
  }

  function productNodes(value) {
    if (Array.isArray(value)) return value.flatMap(productNodes);
    if (!value || typeof value !== "object") return [];
    if (value["@type"] === "Product" || (Array.isArray(value["@type"]) && value["@type"].includes("Product"))) return [value];
    return value["@graph"] ? value["@graph"].flatMap(productNodes) : [];
  }

  function readProduct(document, url = document?.location?.href || "") {
    const scripts = [...(document?.querySelectorAll?.('script[type="application/ld+json"]') || [])];
    let data;
    for (const script of scripts) {
      try {
        const found = productNodes(JSON.parse(script.textContent || script.innerText || ""));
        if (found.length) { data = found[0]; break; }
      } catch {
        // A malformed unrelated JSON-LD block should not block other Product blocks.
      }
    }
    if (!data) return null;

    const title = document.querySelector("h1")?.textContent?.trim() || data.name || "";
    const combined = `${data.description || ""} ${title}`;
    const categoryText = `${data.category || ""} ${title}`.toLowerCase();
    const category = /mobile|smartphone|phone/.test(categoryText)
      ? "phone"
      : /laptop|notebook|computer/.test(categoryText) ? "laptop" : "";
    const rawBrand = data.brand;
    const brand = typeof rawBrand === "string" ? rawBrand : rawBrand?.name || "";
    const offer = Array.isArray(data.offers) ? data.offers[0] : data.offers;
    const price = Number(String(offer?.price ?? "").replace(/[₹,]/g, ""));
    const ratingValue = Number(data.aggregateRating?.ratingValue);
    const specs = {};
    const ram = number(combined.match(PATTERNS.ram));
    const phoneStorage = number(combined.match(PATTERNS.phoneStorage));
    const ssdMatch = combined.match(PATTERNS.ssd);
    let storage = phoneStorage ?? number(ssdMatch, ssdMatch?.[1] ? 1 : 2);
    if (storage === undefined) {
      const titleCapacity = title.match(/(\d+(?:\.\d+)?)\s*(GB|TB)\b(?!\s*RAM)/i);
      if (titleCapacity) storage = Number(titleCapacity[1]) * (titleCapacity[2].toUpperCase() === "TB" ? 1024 : 1);
    }
    if (ssdMatch?.[2]) storage = Number(ssdMatch[2]) * 1024;
    if (ram !== undefined) specs.ram_gb = ram;
    if (storage !== undefined) specs.storage_gb = storage;
    if (category === "phone") {
      const battery = number(combined.match(PATTERNS.battery));
      const camera = number(combined.match(PATTERNS.camera));
      if (battery !== undefined) specs.battery_mah = battery;
      if (camera !== undefined) specs.camera_mp = camera;
    } else if (category === "laptop") {
      const weight = number(combined.match(PATTERNS.weight));
      const weightGrams = number(combined.match(PATTERNS.weightGrams));
      const batteryHours = number(combined.match(PATTERNS.batteryHours));
      if (weight !== undefined) specs.weight_kg = weight;
      else if (weightGrams !== undefined) specs.weight_kg = weightGrams / 1000;
      if (batteryHours !== undefined) specs.battery_hours = batteryHours;
    }
    const display = combined.match(PATTERNS.display);
    if (display) specs.display_type = display[1];

    return {
      title,
      brand,
      category,
      price: Number.isFinite(price) ? price : undefined,
      rating: Number.isFinite(ratingValue) ? ratingValue : undefined,
      url,
      specs,
    };
  }

  function textForCard(anchor) {
    let node = anchor;
    let best = anchor.textContent || "";
    for (let depth = 0; node && depth < 12; depth += 1, node = node.parentElement) {
      const text = node.textContent || "";
      if (PATTERNS.price.test(text)) best = text;
      if (PATTERNS.price.test(text) && PATTERNS.date.test(text)) return text;
    }
    return best;
  }

  function parseDate(text) {
    const match = text.match(PATTERNS.date);
    if (!match) return undefined;
    const date = new Date(match[1].trim());
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  function categoryForTitle(title) {
    const normalized = title.toLowerCase();
    if (/case|cover|charger|cable|protector|adapter|bag|mouse|keyboard|stand/.test(normalized)) return "other";
    if (/mobile|smartphone|phone|galaxy|iphone|pixel|redmi|realme|oneplus|vivo|oppo/.test(normalized)) return "phone";
    if (/laptop|notebook|macbook|thinkpad|inspiron|pavilion|vivobook|ideapad/.test(normalized)) return "laptop";
    return "other";
  }

  function parseOrdersDocument(document) {
    const found = [];
    const seen = new Set();
    for (const anchor of document.querySelectorAll('a[href*="/p/"]')) {
      const url = new URL(anchor.getAttribute("href"), document.location?.href || "https://www.flipkart.com").href;
      const title = (anchor.textContent || anchor.getAttribute("title") || "").trim();
      const context = textForCard(anchor);
      const price = number(context.match(PATTERNS.price));
      const date = parseDate(context);
      const category = categoryForTitle(title || context);
      if (!title || price === undefined || !date) continue;
      const key = `${url}|${date}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ title, category, price, date, url, brand: "", specs: {} });
    }
    return found;
  }

  return { PATTERNS, readProduct, parseOrdersDocument, categoryForTitle };
});
