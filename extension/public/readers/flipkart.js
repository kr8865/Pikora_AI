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
    display: /\b(Super AMOLED|Mini LED|Micro LED|QLED|AMOLED|OLED|WVA|IPS|VA|TN|LCD|LED|Retina)\b/i,
    weight: /(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\b/i,
    weightGrams: /(\d{3,5})\s*(?:g|grams?)\b/i,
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

  function textOf(node) {
    return String(node?.innerText || node?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function specType(label) {
    const text = textOf({ textContent: label }).replace(/[:\s]+/g, " ").toLowerCase();
    if (/^(ram|ram size|ram capacity|system memory|memory)\b/.test(text)) return "ram";
    if (/^(internal storage|storage|storage capacity|rom|ssd|hard disk|hdd)\b/.test(text)) return "storage";
    if (/^(battery|battery life|battery backup|battery capacity|power backup)\b/.test(text)) return "battery";
    if (/^(weight|item weight|product weight)\b/.test(text)) return "weight";
    if (/^(display|display type|display size|display resolution|screen|screen type|screen size|panel type)\b/.test(text)) return "display";
    if (/^(camera|front camera|rear camera|primary camera)\b/.test(text)) return "camera";
    return "";
  }

  function specPairs(document) {
    const pairs = [];
    const seen = new Set();
    const add = (label, value) => {
      const type = specType(label);
      const cleanValue = textOf({ textContent: value });
      if (!type || !cleanValue || cleanValue.length > 300) return;
      const key = `${type}:${cleanValue.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      pairs.push({ type, value: cleanValue });
    };

    for (const row of document.querySelectorAll("tr")) {
      const cells = [...row.querySelectorAll("th, td")];
      if (cells.length > 1) add(textOf(cells[0]), cells.slice(1).map(textOf).join(" "));
    }
    for (const label of document.querySelectorAll("dt")) {
      const value = label.nextElementSibling;
      if (value?.tagName?.toLowerCase() === "dd") add(textOf(label), textOf(value));
    }
    for (const row of document.querySelectorAll("li, div, section")) {
      const children = [...row.children];
      if (children.length < 2 || children.length > 3) continue;
      const label = textOf(children[0]);
      if (label.length < 80 && specType(label)) add(label, children.slice(1).map(textOf).join(" "));
    }
    return pairs;
  }

  function firstNumber(text, pattern) {
    const match = String(text || "").match(pattern);
    return match ? Number(match[1].replace(/,/g, "")) : undefined;
  }

  function storageIn(text) {
    const match = String(text || "").match(/(\d+(?:\.\d+)?)\s*(GB|TB)\b/i);
    if (!match) return undefined;
    return Number(match[1]) * (match[2].toUpperCase() === "TB" ? 1024 : 1);
  }

  function batteryHoursIn(text) {
    const value = String(text || "");
    const match = value.match(/battery(?:\s+(?:life|backup|backup time))?[^.;]{0,60}?(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)/i)
      || value.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\s*(?:of\s+)?battery(?:\s+(?:life|backup))?/i);
    return match ? Number(match[1]) : undefined;
  }

  function weightIn(text) {
    const value = String(text || "");
    const kg = firstNumber(value, /(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\b/i);
    if (kg !== undefined) return kg;
    const grams = firstNumber(value, /(\d{3,5})\s*(?:g|grams?)\b/i);
    return grams === undefined ? undefined : grams / 1000;
  }

  function numericValue(value) {
    const match = String(value || "").match(/(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : undefined;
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
    data ||= {};

    const title = document.querySelector("h1")?.textContent?.trim() || data.name || "";
    if (!title) return null;
    const pairs = specPairs(document);
    const labelled = (type) => pairs.filter((pair) => pair.type === type).map((pair) => pair.value);
    const combined = `${data.description || ""} ${title} ${pairs.map((pair) => pair.value).join(" ")}`;
    const categoryText = `${data.category || ""} ${title}`;
    const category = categoryForTitle(categoryText);
    const rawBrand = data.brand || document.querySelector('[itemprop="brand"]')?.textContent;
    const brand = typeof rawBrand === "string" ? rawBrand : rawBrand?.name || "";
    const offer = Array.isArray(data.offers) ? data.offers[0] : data.offers;
    const priceNode = document.querySelector('[itemprop="price"], meta[property="product:price:amount"]');
    const priceRaw = offer?.price ?? priceNode?.getAttribute("content") ?? textOf(priceNode);
    const price = priceRaw === undefined || priceRaw === null || String(priceRaw).trim() === ""
      ? Number.NaN
      : Number(String(priceRaw).replace(/[₹,\s]/g, ""));
    const ratingNode = document.querySelector('[itemprop="ratingValue"]');
    const ratingRaw = data.aggregateRating?.ratingValue ?? ratingNode?.getAttribute("content") ?? textOf(ratingNode);
    const ratingValue = ratingRaw === undefined || ratingRaw === null || String(ratingRaw).trim() === ""
      ? Number.NaN
      : Number(ratingRaw);
    const specs = {};
    const ramText = labelled("ram").join(" ");
    const ram = firstNumber(ramText, /(\d+(?:\.\d+)?)\s*GB\b/i)
      ?? (/^\s*(\d+(?:\.\d+)?)\s*$/.exec(ramText) ? numericValue(ramText) : undefined)
      ?? number(combined.match(PATTERNS.ram));
    const phoneStorage = storageIn(labelled("storage").join(" ")) ?? number(combined.match(PATTERNS.phoneStorage));
    const ssdMatch = combined.match(PATTERNS.ssd);
    let storage = phoneStorage ?? (ssdMatch ? number(ssdMatch, ssdMatch[1] ? 1 : 2) : undefined);
    if (storage === undefined) storage = storageIn(labelled("storage").join(" "));
    if (storage === undefined) {
      const titleCapacity = title.match(/(\d+(?:\.\d+)?)\s*(GB|TB)\b(?!\s*RAM)/i);
      if (titleCapacity) storage = Number(titleCapacity[1]) * (titleCapacity[2].toUpperCase() === "TB" ? 1024 : 1);
    }
    if (ssdMatch?.[2]) storage = Number(ssdMatch[2]) * 1024;
    if (ram !== undefined) specs.ram_gb = ram;
    if (storage !== undefined) specs.storage_gb = storage;
    if (category === "phone") {
      const battery = number(labelled("battery").join(" ").match(PATTERNS.battery))
        ?? number(combined.match(PATTERNS.battery));
      const camera = number(labelled("camera").join(" ").match(PATTERNS.camera))
        ?? number(combined.match(PATTERNS.camera));
      if (battery !== undefined) specs.battery_mah = battery;
      if (camera !== undefined) specs.camera_mp = camera;
    } else if (category === "laptop") {
      const weight = weightIn(labelled("weight").join(" ")) ?? weightIn(combined);
      const batteryHoursText = pairs.filter((pair) => pair.type === "battery").map((pair) => `battery ${pair.value}`).join(" ");
      const batteryHours = batteryHoursIn(`${batteryHoursText} ${combined}`);
      if (weight !== undefined) specs.weight_kg = weight;
      if (batteryHours !== undefined) specs.battery_hours = batteryHours;
    }
    const display = `${labelled("display").join(" ")} ${combined}`.match(PATTERNS.display);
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
    const normalized = String(title).toLowerCase();
    if (/case|cover|charger|cable|protector|adapter|bag|mouse|keyboard|stand|earbuds|headphone|speaker/.test(normalized)) return "accessories";
    if (/mobile|smartphone|phone|galaxy|iphone|pixel|redmi|realme|oneplus|vivo|oppo/.test(normalized)) return "phone";
    if (/laptop|notebook|macbook|thinkpad|inspiron|pavilion|vivobook|ideapad/.test(normalized)) return "laptop";
    if (/tv|television|monitor|projector/.test(normalized)) return "television";
    if (/washing machine|refrigerator|fridge|microwave|oven|air conditioner|fan|cooler|dishwasher/.test(normalized)) return "appliances";
    if (/shirt|tshirt|t-shirt|dress|jeans|kurta|saree|sari|jacket|trouser|clothing|apparel/.test(normalized)) return "fashion";
    if (/shoe|sandal|footwear|slipper|sneaker|boot/.test(normalized)) return "footwear";
    if (/watch|jewellery|jewelry|ring|bracelet|necklace/.test(normalized)) return "fashion";
    if (/book|novel|textbook|magazine/.test(normalized)) return "books";
    if (/toy|game|board game|puzzle/.test(normalized)) return "toys";
    if (/sofa|chair|table|bed|mattress|furniture|cabinet|wardrobe/.test(normalized)) return "furniture";
    if (/cycle|bicycle|bike|helmet|goggles|gym|fitness|sports/.test(normalized)) return "sports";
    if (/makeup|cosmetic|beauty|cream|lotion|shampoo|perfume/.test(normalized)) return "beauty";
    return "other";
  }

  function parseOrdersDocument(document) {
    const found = [];
    const seen = new Set();
    for (const anchor of document.querySelectorAll('a[href*="/p/"], a[href*="/order_details"]')) {
      const url = new URL(anchor.getAttribute("href"), document.location?.href || "https://www.flipkart.com").href;
      const title = (anchor.textContent || anchor.getAttribute("title") || anchor.querySelector("img")?.getAttribute("alt") || "").trim();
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
