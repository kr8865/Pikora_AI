// Pure order-to-preference rules, separated from MongoDB so they are easy to explain and test.
const { CATEGORY_RULES } = require("../scoring/rules");

const COMMON_BRANDS = [
  "Hewlett Packard", "Peter England", "Louis Philippe", "Allen Solly", "The North Face",
  "OnePlus", "Motorola", "Microsoft", "Samsung", "Xiaomi", "Redmi", "Realme", "Google",
  "Nothing", "Infinix", "Fastrack", "Woodland", "Skechers", "Whirlpool", "Panasonic",
  "Wonderchef", "Portronics", "Logitech", "Havells", "Crompton", "Prestige", "Adidas",
  "Reebok", "Casio", "Fossil", "Canon", "Nikon", "Wacom", "Huion", "Apple", "Dell",
  "Lenovo", "Acer", "Asus", "MSI", "HP", "Sony", "Philips", "Bosch", "Haier", "Godrej",
  "IFB", "Bajaj", "Nike", "Puma", "Bata", "Levi's", "Zara", "Titan", "boAt", "Noise",
  "JBL", "LG",
].sort((a, b) => b.length - a.length);

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function average(values) {
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function brandFromTitle(title) {
  const text = String(title || "").trim();
  return COMMON_BRANDS.find((brand) => {
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`^${escaped}(?=$|[\\s\\-:/|,(])`, "i").test(text);
  }) || "";
}

function roundBudget(price) {
  const step = price < 2000 ? 100 : price < 10000 ? 500 : 5000;
  return Math.ceil(price / step) * step;
}

function suggestPreferences(orders) {
  const grouped = {};
  for (const order of orders || []) {
    if (!order.category) continue;
    if (!grouped[order.category]) grouped[order.category] = [];
    grouped[order.category].push(order);
  }

  const budgets = {};
  const brandsByCategory = {};
  const prioritiesByCategory = {};
  const orderInsightsByCategory = {};

  for (const [category, items] of Object.entries(grouped)) {
    const prices = items.map((item) => Number(item.price)).filter((price) => Number.isFinite(price) && price >= 0);
    const spending = prices.length ? {
      min: Math.min(...prices),
      average: average(prices),
      median: median(prices),
      max: Math.max(...prices),
    } : null;
    if (spending) budgets[category] = roundBudget(spending.average);

    const brandCounts = new Map();
    for (const item of items) {
      const brand = String(item.brand || "").trim() || brandFromTitle(item.title);
      if (brand) brandCounts.set(brand, (brandCounts.get(brand) || 0) + 1);
    }
    const mostBought = [...brandCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const repeated = mostBought.filter(([, count]) => count >= 2).map(([brand]) => brand);
    brandsByCategory[category] = repeated.length ? repeated : (mostBought[0] ? [mostBought[0][0]] : []);

    const priorities = {};
    const featureEvidence = {};
    for (const [feature, rule] of Object.entries(CATEGORY_RULES[category] || {})) {
      const observed = items.map((item) => item.specs instanceof Map
        ? item.specs.get(rule.spec)
        : item.specs?.[rule.spec]
      ).filter((value) => value !== undefined && value !== null && value !== "");
      if (!observed.length) continue;
      const goodCount = observed.filter((value) => {
        if (rule.oneOf) return rule.oneOf.includes(String(value).toLowerCase());
        const number = Number(value);
        if (!Number.isFinite(number)) return false;
        if (rule.min !== undefined) return number >= rule.min;
        if (rule.max !== undefined) return number <= rule.max;
        return false;
      }).length;
      featureEvidence[feature] = {
        observations: observed.length,
        meetingRule: goodCount,
        matchRate: goodCount / observed.length,
      };
      if (observed.length >= 2 && goodCount > observed.length / 2) priorities[feature] = 3;
    }
    prioritiesByCategory[category] = priorities;

    const specValues = new Map();
    for (const item of items) {
      const specs = item.specs instanceof Map ? Object.fromEntries(item.specs) : item.specs || {};
      for (const [key, value] of Object.entries(specs)) {
        if (value === undefined || value === null || value === "") continue;
        if (!specValues.has(key)) specValues.set(key, []);
        specValues.get(key).push(value);
      }
    }
    const specifications = {};
    for (const [key, values] of specValues) {
      const numericValues = values.map(Number);
      if (numericValues.every(Number.isFinite)) {
        specifications[key] = {
          count: numericValues.length,
          min: Math.min(...numericValues),
          average: average(numericValues),
          median: median(numericValues),
          max: Math.max(...numericValues),
        };
      } else {
        const counts = new Map();
        for (const value of values) {
          const label = String(value).trim();
          counts.set(label, (counts.get(label) || 0) + 1);
        }
        specifications[key] = {
          count: values.length,
          values: [...counts.entries()]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([value, count]) => ({ value, count })),
        };
      }
    }
    orderInsightsByCategory[category] = {
      orderCount: items.length,
      spending,
      brands: mostBought.map(([brand, count]) => ({ brand, count })),
      specifications,
      featureEvidence,
    };
  }

  const allBrands = [...new Set(Object.values(brandsByCategory).flat())];
  const flatPriorities = {};
  for (const priorities of Object.values(prioritiesByCategory)) {
    for (const [feature, weight] of Object.entries(priorities)) {
      flatPriorities[feature] = Math.max(flatPriorities[feature] || 0, weight);
    }
  }
  return {
    budgets,
    brandsByCategory,
    prioritiesByCategory,
    orderInsightsByCategory,
    // Legacy fields keep older clients and the website's preference form working.
    budgetMax: Math.max(0, ...Object.values(budgets)),
    preferredBrands: allBrands,
    priorities: flatPriorities,
  };
}

module.exports = { suggestPreferences, roundBudget, brandFromTitle };
