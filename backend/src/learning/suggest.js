// Pure order-to-preference rules, separated from MongoDB so they are easy to explain and test.
const { CATEGORY_RULES } = require("../scoring/rules");

const DEFAULT_PRIORITIES = {
  phone: { battery: 2, camera: 2, display: 1, performance: 2, storage: 1 },
  laptop: { battery: 1, performance: 2, storage: 2, display: 1, weight: 1 },
};

function roundBudget(price) {
  return Math.ceil(price / 5000) * 5000;
}

function suggestPreferences(orders) {
  const grouped = {};
  for (const order of orders || []) {
    if (!CATEGORY_RULES[order.category]) continue;
    if (!grouped[order.category]) grouped[order.category] = [];
    grouped[order.category].push(order);
  }

  const budgets = {};
  const brandsByCategory = {};
  const prioritiesByCategory = {};

  for (const [category, items] of Object.entries(grouped)) {
    const prices = items.map((item) => Number(item.price)).filter((price) => Number.isFinite(price) && price >= 0);
    if (prices.length) budgets[category] = roundBudget(Math.max(...prices));

    const brandCounts = new Map();
    for (const item of items) {
      const brand = String(item.brand || "").trim();
      if (brand) brandCounts.set(brand, (brandCounts.get(brand) || 0) + 1);
    }
    const mostBought = [...brandCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const repeated = mostBought.filter(([, count]) => count >= 2).map(([brand]) => brand);
    brandsByCategory[category] = repeated.length ? repeated : (mostBought[0] ? [mostBought[0][0]] : []);

    const priorities = { ...DEFAULT_PRIORITIES[category] };
    for (const [feature, rule] of Object.entries(CATEGORY_RULES[category])) {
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
      if (goodCount > items.length / 2) priorities[feature] = 3;
    }
    prioritiesByCategory[category] = priorities;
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
    // Legacy fields keep older clients and the website's preference form working.
    budgetMax: Math.max(0, ...Object.values(budgets)),
    preferredBrands: allBrands,
    priorities: flatPriorities,
  };
}

module.exports = { suggestPreferences, DEFAULT_PRIORITIES, roundBudget };
