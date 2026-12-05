// Run with: npm test   (uses Node's built-in test runner, no extra packages)
const test = require("node:test");
const assert = require("node:assert/strict");
const { computeScore, checkSpec } = require("../src/scoring/score");

const prefs = {
  budgetMax: 25000,
  preferredBrands: ["OnePlus", "Samsung"],
  priorities: { battery: 3, camera: 2, display: 1 },
};

const redmi = {
  title: "Redmi Note 13 Pro",
  brand: "Redmi",
  category: "phone",
  price: 23999,
  rating: 4.2,
  specs: { battery_mah: 5100, camera_mp: 200, display_type: "LCD" },
};

test("the README example scores 75: budget 30 + brand 0 + rating 12 + battery 20 + camera 13.3 + display 0", () => {
  const r = computeScore(redmi, prefs);
  assert.equal(r.score, 75);
  const pts = Object.fromEntries(r.breakdown.map((b) => [b.check, b.points]));
  assert.deepEqual(pts, { budget: 30, brand: 0, rating: 12, battery: 20, camera: 13.3, display: 0 });
  assert.ok(r.matched.includes("Within your ₹25,000 budget"));
  assert.ok(r.matched.includes("5100 mAh battery (matters most to you)"));
  assert.ok(r.drawbacks.includes("LCD display, not AMOLED"));
  assert.ok(r.drawbacks.includes("Not one of your preferred brands"));
});

test("a perfect product scores 100", () => {
  const p = { ...redmi, brand: "oneplus", rating: 4.8, specs: { battery_mah: 5500, camera_mp: 50, display_type: "AMOLED" } };
  assert.equal(computeScore(p, prefs).score, 100);
});

test("over budget receives gradual proportional credit", () => {
  const r = computeScore({ ...redmi, price: 30000 }, prefs);
  assert.equal(r.breakdown.find((b) => b.check === "budget").points, 25);
});

test("a small absolute overspend on a small budget does not collapse the budget score", () => {
  const result = computeScore({ ...redmi, price: 291 }, { ...prefs, budgetMax: 200 });
  assert.equal(result.breakdown.find((b) => b.check === "budget").points, 20.6);
  assert.ok(result.drawbacks.includes("₹91 over your ₹200 budget"));
});

test("specifications receive partial credit using their ratio to the category rule", () => {
  const r = computeScore({ ...redmi, specs: { battery_mah: 2500, camera_mp: 50, display_type: "LCD" } }, {
    ...prefs,
    priorities: { battery: 1 },
  });
  assert.equal(r.breakdown.find((b) => b.check === "battery").points, 20);
});

test("brand match ignores case and spaces", () => {
  const r = computeScore({ ...redmi, brand: "  samsung " }, prefs);
  assert.equal(r.breakdown.find((b) => b.check === "brand").points, 15);
});

test("brand match gives partial credit for a close brand name", () => {
  const r = computeScore({ ...redmi, brand: "Samsung India" }, prefs);
  assert.equal(r.breakdown.find((b) => b.check === "brand").points, 7.5);
  assert.ok(r.matched.includes("Samsung India is similar to a preferred brand"));
});

test("rating scales between 3★ (0 points) and 4.5★ (15 points)", () => {
  const pts = (rating) => computeScore({ ...redmi, rating }, prefs).breakdown.find((b) => b.check === "rating").points;
  assert.equal(pts(2.5), 0);
  assert.equal(pts(3), 0);
  assert.equal(pts(3.75), 7.5);
  assert.equal(pts(4.5), 15);
  assert.equal(pts(5), 15);
});

test("missing price, rating and specs never crash and show as drawbacks", () => {
  const r = computeScore({ title: "Mystery", brand: "X", category: "phone" }, prefs);
  assert.ok(r.score >= 0 && r.score <= 100);
  assert.ok(r.drawbacks.includes("Price not found on the page"));
  assert.ok(r.drawbacks.includes("No rating yet"));
  assert.ok(r.drawbacks.includes("No battery information on the page"));
});

test("with no priorities, the score is out of the other 60 points, scaled to 100", () => {
  const r = computeScore(redmi, { ...prefs, priorities: {} });
  // budget 30 + brand 0 + rating 12 = 42 of 60 = 70
  assert.equal(r.score, 70);
});

test("priorities that do not apply to the category are ignored", () => {
  const r = computeScore(redmi, { ...prefs, priorities: { battery: 1, weight: 3 } }); // weight is a laptop rule
  assert.ok(!r.breakdown.some((b) => b.check === "weight"));
  assert.equal(r.breakdown.find((b) => b.check === "battery").max, 40);
});

test("laptop rules: weight uses a maximum, not a minimum", () => {
  const laptop = { brand: "Dell", category: "laptop", price: 60000, rating: 4.4, specs: { weight_kg: 1.9, ram_gb: 16 } };
  const r = computeScore(laptop, { budgetMax: 70000, preferredBrands: [], priorities: { weight: 2, performance: 2 } });
  assert.ok(r.drawbacks.includes("1.9 kg, heavier than 1.6 kg"));
  assert.ok(r.matched.includes("16 GB RAM"));
});

test("checkSpec reports missing and unreadable specs instead of failing", () => {
  assert.equal(checkSpec({ spec: "ram_gb", min: 8, unit: "GB", label: "RAM" }, {}).ok, null);
  assert.equal(checkSpec({ spec: "ram_gb", min: 8, unit: "GB", label: "RAM" }, { ram_gb: "lots" }).ok, null);
});

test("category budgets and brands override legacy fallbacks without affecting other categories", () => {
  const categoryPrefs = {
    ...prefs,
    budgetMax: 10000,
    preferredBrands: ["Other"],
    budgets: { phone: 25000 },
    brandsByCategory: { phone: ["Samsung"] },
  };
  const result = computeScore({ ...redmi, brand: "Samsung" }, categoryPrefs);
  assert.ok(result.matched.includes("Within your ₹25,000 budget"));
  assert.ok(result.matched.includes("Samsung is a brand you buy often"));

  const laptop = computeScore(
    { ...redmi, category: "laptop", price: 15000, brand: "Other" },
    categoryPrefs
  );
  assert.ok(laptop.drawbacks.includes("₹5,000 over your ₹10,000 budget"));
  assert.ok(laptop.matched.includes("Other is a brand you prefer"));
});

test("category priorities take precedence while old priority preferences remain a fallback", () => {
  const product = { ...redmi, specs: { battery_mah: 4500, camera_mp: 100 } };
  const result = computeScore(product, {
    ...prefs,
    priorities: { battery: 3 },
    prioritiesByCategory: { phone: { camera: 2 } },
  });
  assert.ok(result.breakdown.some((item) => item.check === "camera"));
  assert.ok(!result.breakdown.some((item) => item.check === "battery"));
});
