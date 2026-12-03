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

test("orders parser extracts phone, laptop and unrelated purchases from links and nearby text", () => {
  const { document } = parseHTML(fixture("orders-sample.html"));
  document.location = { href: "https://www.flipkart.com/account/orders" };
  const orders = reader.parseOrdersDocument(document);
  assert.equal(orders.length, 3);
  assert.deepEqual(orders.map((order) => [order.category, order.price]), [["phone", 15082], ["laptop", 62990], ["other", 599]]);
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
