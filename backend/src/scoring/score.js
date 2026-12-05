// score.js: the compatibility score for "Should I Buy This?".
// Pure function: no database, no network. Same input always gives the same output,
// which makes it easy to test and easy to explain.
const { WEIGHTS, RATING_MIN, RATING_FULL, RATING_GOOD, CATEGORY_RULES } = require("./rules");

const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const round1 = (n) => Math.round(n * 10) / 10;
const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const normalizeText = (value) => String(value).toLowerCase().replace(/[^a-z0-9]/g, "");

function brandMatch(productBrand, preferredBrands) {
  const product = normalizeText(productBrand);
  if (!product) return { score: 0, type: "missing" };
  for (const brand of preferredBrands) {
    const preferred = normalizeText(brand);
    if (!preferred) continue;
    if (product === preferred) return { score: 1, type: "exact" };
  }
  for (const brand of preferredBrands) {
    const preferred = normalizeText(brand);
    if (preferred.length >= 4 && (product.includes(preferred) || preferred.includes(product))) {
      return { score: 0.5, type: "similar" };
    }
  }
  return { score: 0, type: "different" };
}

// Checks one priority rule against the product's specs.
// Returns { ok, text } for the explanation, or { ok: null } if the spec is missing.
function checkSpec(rule, specs = {}) {
  const value = specs[rule.spec];
  if (value === undefined || value === null || value === "") {
    return { ok: null, text: `No ${rule.label} information on the page` };
  }
  if (rule.oneOf) {
    const ok = rule.oneOf.includes(String(value).toLowerCase());
    return { ok, quality: ok ? 1 : 0, text: ok ? `${value} ${rule.label}` : `${value} ${rule.label}, not ${rule.oneOf[0].toUpperCase()}` };
  }
  const n = Number(value);
  if (!Number.isFinite(n)) return { ok: null, quality: 0, text: `Could not read the ${rule.label}` };
  if (rule.min !== undefined) {
    const ok = n >= rule.min;
    const quality = clamp(n / rule.min);
    return { ok, quality, text: ok ? `${n} ${rule.unit} ${rule.label}` : `${n} ${rule.unit} ${rule.label}, below ${rule.min} ${rule.unit}` };
  }
  if (rule.max !== undefined) {
    const ok = n <= rule.max;
    const quality = n > 0 ? clamp(rule.max / n) : 1;
    return { ok, quality, text: ok ? `${n} ${rule.unit}, light enough` : `${n} ${rule.unit}, heavier than ${rule.max} ${rule.unit}` };
  }
  return { ok: null, quality: 0, text: `No rule for ${rule.label}` };
}

/**
 * computeScore(product, prefs)
 *
 * product: { title, brand, category, price, rating, specs: {...} }
 * prefs:   { budgetMax, preferredBrands: [...], priorities: { battery: 3, camera: 2, ... } }
 *
 * Returns { score (0-100), breakdown: [{ check, points, max }], matched: [...], drawbacks: [...] }
 */
function computeScore(product, prefs) {
  const matched = [];
  const drawbacks = [];
  const breakdown = [];
  const add = (check, points, max) => breakdown.push({ check, points: round1(points), max });

  // 1. Budget (30): full at or below budget, then decrease proportionally to budget / price.
  const price = Number(product.price);
  const budget = (prefs.budgets && prefs.budgets[product.category]) ?? prefs.budgetMax;
  if (!Number.isFinite(price)) {
    add("budget", 0, WEIGHTS.budget);
    drawbacks.push("Price not found on the page");
  } else {
    let budgetQuality;
    if (budget === undefined || budget === null || budget < 0) budgetQuality = 0.5;
    else if (budget === 0) budgetQuality = price === 0 ? 1 : 0;
    else if (price <= budget) budgetQuality = 1;
    else budgetQuality = clamp(budget / price);
    add("budget", WEIGHTS.budget * budgetQuality, WEIGHTS.budget);
    if (budgetQuality === 1) matched.push(`Within your ${rupees(budget)} budget`);
    else drawbacks.push(`${rupees(price - budget)} over your ${rupees(budget)} budget`);
  }

  // 2. Brand (15): a preferred brand earns the points. Other brands are not a drawback.
  const categoryBrands = prefs.brandsByCategory && prefs.brandsByCategory[product.category];
  const brands = (categoryBrands || prefs.preferredBrands || []).map((b) => b.toLowerCase().trim());
  const brand = brandMatch(product.brand, brands);
  add("brand", WEIGHTS.brand * brand.score, WEIGHTS.brand);
  if (brand.type === "exact") matched.push(`${product.brand} is ${categoryBrands ? "a brand you buy often" : "a brand you prefer"}`);
  else if (brand.type === "similar") matched.push(`${product.brand} is similar to a preferred brand`);
  else if (brands.length) drawbacks.push("Not one of your preferred brands");

  // 3. Rating (15): scaled between RATING_MIN and RATING_FULL.
  const rating = Number(product.rating);
  if (Number.isFinite(rating)) {
    const share = Math.max(0, Math.min(1, (rating - RATING_MIN) / (RATING_FULL - RATING_MIN)));
    add("rating", WEIGHTS.rating * share, WEIGHTS.rating);
    (rating >= RATING_GOOD ? matched : drawbacks).push(`Rated ${rating}★`);
  } else {
    add("rating", 0, WEIGHTS.rating);
    drawbacks.push("No rating yet");
  }

  // 4. Priorities (40): split by the weight the user gave each feature.
  const rules = CATEGORY_RULES[product.category] || {};
  const prioritiesForCategory = (prefs.prioritiesByCategory && prefs.prioritiesByCategory[product.category]) || prefs.priorities || {};
  const priorities = Object.entries(prioritiesForCategory).filter(([key, w]) => w > 0 && rules[key]);
  const totalWeight = priorities.reduce((sum, [, w]) => sum + w, 0);
  for (const [key, w] of priorities) {
    const max = (WEIGHTS.priorities * w) / totalWeight;
    const { ok, quality, text } = checkSpec(rules[key], product.specs);
    add(key, max * (quality || 0), round1(max));
    if (ok === true) matched.push(w === 3 ? `${text} (matters most to you)` : text);
    else drawbacks.push(text);
  }

  // Score = points earned / points possible, as a percentage.
  // If the user set no priorities for this category, that is out of 60 instead of 100, scaled to 100.
  const earned = breakdown.reduce((s, b) => s + b.points, 0);
  const possible = breakdown.reduce((s, b) => s + b.max, 0);
  const score = possible ? Math.round((earned / possible) * 100) : 0;

  return { score, breakdown, matched, drawbacks };
}

module.exports = { computeScore, checkSpec };
