const test = require("node:test");
const assert = require("node:assert/strict");
const { suggestPreferences } = require("../src/learning/suggest");

test("suggests average category budgets and repeated brands, and infers only observed feature priorities", () => {
  const result = suggestPreferences([
    { category: "phone", price: 18001, brand: "Samsung", specs: { battery_mah: 6000, ram_gb: 8 } },
    { category: "phone", price: 21000, brand: "Samsung", specs: { battery_mah: 5000, ram_gb: 8 } },
    { category: "phone", price: 12000, brand: "Other", specs: { battery_mah: 4000, ram_gb: 4 } },
    { category: "laptop", price: 61001, brand: "Dell", specs: { ram_gb: 16 } },
  ]);
  assert.deepEqual(result.budgets, { phone: 20000, laptop: 65000 });
  assert.deepEqual(result.brandsByCategory.phone, ["Samsung"]);
  assert.deepEqual(result.brandsByCategory.laptop, ["Dell"]);
  assert.equal(result.prioritiesByCategory.phone.battery, 3);
  assert.equal(result.prioritiesByCategory.phone.camera, undefined);
});

test("one order is enough to suggest its brand and budget across dynamic categories", () => {
  const result = suggestPreferences([
    { category: "phone", price: 4999, brand: "Pixel", specs: {} },
    { category: "home", price: 100000, brand: "Gift", specs: {} },
  ]);
  assert.deepEqual(result.budgets, { phone: 5000, home: 100000 });
  assert.deepEqual(result.brandsByCategory, { phone: ["Pixel"], home: ["Gift"] });
  assert.deepEqual(result.prioritiesByCategory.phone, {});
  assert.equal(result.prioritiesByCategory.laptop, undefined);
});

test("suggests the rounded average price and infers known brands from titles", () => {
  const result = suggestPreferences([
    { category: "books", price: 500, title: "Atomic Habits Paperback", brand: "", specs: {} },
    { category: "books", price: 750, title: "The Alchemist", brand: "", specs: {} },
    { category: "books", price: 1000, title: "Rich Dad Poor Dad", brand: "", specs: {} },
    { category: "laptop", price: 60000, title: "Apple MacBook Air M2", brand: "", specs: {} },
  ]);
  assert.equal(result.budgets.books, 800);
  assert.deepEqual(result.brandsByCategory.books, []);
  assert.deepEqual(result.brandsByCategory.laptop, ["Apple"]);
  assert.equal(result.orderInsightsByCategory.books.orderCount, 3);
  assert.deepEqual(result.orderInsightsByCategory.books.spending, {
    min: 500, average: 750, median: 750, max: 1000,
  });
  assert.deepEqual(result.orderInsightsByCategory.books.brands, []);
  assert.equal(result.orderInsightsByCategory.laptop.orderCount, 1);
});

test("empty or incomplete order data returns safe empty suggestions", () => {
  assert.deepEqual(suggestPreferences([]), {
    budgets: {}, brandsByCategory: {}, prioritiesByCategory: {},
    orderInsightsByCategory: {}, budgetMax: 0, preferredBrands: [], priorities: {},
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
  assert.equal(result.prioritiesByCategory.phone.battery, undefined);
});

test("reads specification values stored in a Mongoose Map", () => {
  const result = suggestPreferences([
    { category: "phone", price: 18000, brand: "A", specs: new Map([["battery_mah", 6000]]) },
    { category: "phone", price: 18000, brand: "A", specs: new Map([["battery_mah", 6000]]) },
  ]);
  assert.equal(result.prioritiesByCategory.phone.battery, 3);
});
