import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseHTML } from "linkedom";
import "../public/readers/flipkart.js";

const reader = globalThis.PickoraFlipkartReader;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const fixture = (...parts) => fs.readFileSync(path.join(__dirname, "..", "test", "fixtures", ...parts), "utf8");

test("reads product JSON-LD, product fields and phone specs", () => {
  const { document } = parseHTML(fixture("product-phone.html"));
  const product = reader.readProduct(document, "https://www.flipkart.com/samsung/p/phone");
  assert.equal(product.category, "phone");
  assert.equal(product.title, "Samsung Galaxy M35 5G (Thunder Grey, 128 GB) (8 GB RAM)");
  assert.equal(product.brand, "Samsung");
  assert.equal(product.price, 15082);
  assert.equal(product.rating, 4.3);
  assert.deepEqual(product.specs, { ram_gb: 8, storage_gb: 128, battery_mah: 6000, camera_mp: 50, display_type: "Super AMOLED" });
});

test("maps computer laptop product data and reads common laptop specifications", () => {
  const { document } = parseHTML(fixture("product-laptop.html"));
  const product = reader.readProduct(document);
  assert.equal(product.category, "laptop");
  assert.deepEqual(product.specs, { ram_gb: 16, storage_gb: 512, weight_kg: 1.54, battery_hours: 8, display_type: "IPS" });
});

test("reads rendered specification rows and product fields without Product JSON-LD", () => {
  const { document } = parseHTML(`
    <h1>Lenovo IdeaPad Laptop</h1>
    <span itemprop="brand">Lenovo</span>
    <meta itemprop="price" content="62990">
    <span itemprop="ratingValue">4.4</span>
    <table>
      <tr><td>RAM</td><td>16 GB</td></tr>
      <tr><td>Internal Storage</td><td>256 GB SSD</td></tr>
      <tr><td>Battery Life</td><td>Up to 7 hours</td></tr>
      <tr><td>Display Type</td><td>WVA panel</td></tr>
      <tr><td>Weight</td><td>1550 g</td></tr>
    </table>
  `);
  const product = reader.readProduct(document, "https://www.flipkart.com/lenovo/p/laptop");
  assert.equal(product.brand, "Lenovo");
  assert.equal(product.price, 62990);
  assert.equal(product.rating, 4.4);
  assert.deepEqual(product.specs, {
    ram_gb: 16,
    storage_gb: 256,
    weight_kg: 1.55,
    battery_hours: 7,
    display_type: "WVA",
  });
});

test("orders parser extracts product and order-details links from nearby card text", () => {
  const { document } = parseHTML(fixture("orders-sample.html"));
  document.location = { href: "https://www.flipkart.com/account/orders" };
  const orders = reader.parseOrdersDocument(document);
  assert.equal(orders.length, 4);
  assert.deepEqual(orders.map((order) => [order.category, order.price]), [
    ["phone", 15082],
    ["laptop", 62990],
    ["accessories", 599],
    ["laptop", 63348],
  ]);
  assert.equal(orders[0].date, new Date("12 Oct, 2025").toISOString());
  assert.equal(orders[0].url, "https://www.flipkart.com/samsung-galaxy-m35-5g/p/itm-phone1");
});

test("leaves a missing display spec absent instead of guessing", () => {
  const html = fixture("product-phone.html").replace("Super AMOLED display.", "a vibrant display.");
  const { document } = parseHTML(html);
  assert.equal(reader.readProduct(document).specs.display_type, undefined);
});

test("uses the h1 storage capacity when product description omits storage", () => {
  const html = fixture("product-phone.html").replace("128 GB ROM, ", "");
  const { document } = parseHTML(html);
  assert.equal(reader.readProduct(document).specs.storage_gb, 128);
});

test("classifies common non-phone and non-laptop products dynamically", () => {
  assert.equal(reader.categoryForTitle("Samsung 55 inch Smart LED TV"), "television");
  assert.equal(reader.categoryForTitle("Men's cotton shirt"), "fashion");
  assert.equal(reader.categoryForTitle("LG 7 kg washing machine"), "appliances");
  assert.equal(reader.categoryForTitle("Atomic Habits paperback book"), "books");
  assert.equal(reader.categoryForTitle("Unknown random item"), "other");
});
