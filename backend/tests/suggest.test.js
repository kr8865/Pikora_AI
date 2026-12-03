const test = require("node:test");
const assert = require("node:assert/strict");
const { suggestPreferences } = require("../src/learning/suggest");

test("suggests rounded category budgets and repeated brands, and raises rules met by most orders", () => {
  const result = suggestPreferences([
    { category: "phone", price: 18001, brand: "Samsung", specs: { battery_mah: 6000, ram_gb: 8 } },
    { category: "phone", price: 21000, brand: "Samsung", specs: { battery_mah: 5000, ram_gb: 8 } },
    { category: "phone", price: 12000, brand: "Other", specs: { battery_mah: 4000, ram_gb: 4 } },
    { category: "laptop", price: 61001, brand: "Dell", specs: { ram_gb: 16 } },
  ]);
  assert.deepEqual(result.budgets, { phone: 25000, laptop: 65000 });
  assert.deepEqual(result.brandsByCategory.phone, ["Samsung"]);
  assert.deepEqual(result.brandsByCategory.laptop, ["Dell"]);
  assert.equal(result.prioritiesByCategory.phone.battery, 3);
  assert.equal(result.prioritiesByCategory.phone.camera, 2);
});

test("one order is enough to suggest its brand and budget; unrelated categories do not leak", () => {
  const result = suggestPreferences([
    { category: "phone", price: 4999, brand: "Pixel", specs: {} },
    { category: "home", price: 100000, brand: "Gift", specs: {} },
  ]);
  assert.deepEqual(result.budgets, { phone: 5000 });
  assert.deepEqual(result.brandsByCategory, { phone: ["Pixel"] });
  assert.equal(result.prioritiesByCategory.phone.battery, 2);
  assert.equal(result.prioritiesByCategory.laptop, undefined);
});

test("empty or incomplete order data returns safe empty suggestions", () => {
  assert.deepEqual(suggestPreferences([]), {
    budgets: {}, brandsByCategory: {}, prioritiesByCategory: {},
    budgetMax: 0, preferredBrands: [], priorities: {},
  });
  const result = suggestPreferences([{ category: "laptop", price: "bad", brand: "", specs: {} }]);
  assert.deepEqual(result.budgets, {});
  assert.deepEqual(result.brandsByCategory.laptop, []);
});

test("missing specs do not make a single known good product count as most purchases", () => {
  const result = suggestPreferences([
    { category: "phone", price: 10000, brand: "A", specs: { battery_mah: 6000 } },
    { category: "phone", price: 10000, brand: "A", specs: {} },
    { category: "phone", price: 10000, brand: "A", specs: {} },
  ]);
  assert.equal(result.prioritiesByCategory.phone.battery, 2);
});

test("reads specification values stored in a Mongoose Map", () => {
  const result = suggestPreferences([
    { category: "phone", price: 18000, brand: "A", specs: new Map([["battery_mah", 6000]]) },
  ]);
  assert.equal(result.prioritiesByCategory.phone.battery, 3);
});
