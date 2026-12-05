// Consent is collected by the extension; this route only receives its selected product fields.
const router = require("express").Router({ mergeParams: true });
const mongoose = require("mongoose");
const Order = require("../models/Order");
const User = require("../models/User");
const { suggestPreferences } = require("../learning/suggest");

const ALLOWED_SPECS = new Set([
  "ram_gb", "storage_gb", "battery_mah", "camera_mp", "display_type",
  "battery_hours", "weight_kg",
]);

function cleanOrder(order) {
  if (!order || typeof order.category !== "string" || !order.category.trim()) return null;
  const category = order.category.toLowerCase().trim().replace(/\s+/g, "-").slice(0, 50);
  const price = Number(order.price);
  const date = new Date(order.date);
  if (typeof order.title !== "string" || !order.title.trim() || order.date === undefined || order.date === null ||
      !Number.isFinite(price) || price < 0 ||
      Number.isNaN(date.getTime()) || !/^https:\/\/www\.flipkart\.com\//i.test(String(order.url || ""))) return null;
  const specs = {};
  for (const [key, value] of Object.entries(order.specs || {})) {
    if (ALLOWED_SPECS.has(key) && ["string", "number", "boolean"].includes(typeof value)) specs[key] = value;
  }
  return {
    title: String(order.title).slice(0, 500),
    brand: String(order.brand || "").slice(0, 100),
    category,
    price,
    date,
    url: String(order.url).slice(0, 2000),
    specs,
    source: "flipkart",
    importedAt: new Date(),
  };
}

router.post("/import", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ error: "Invalid user id" });
    if (!(await User.exists({ _id: req.params.userId }))) return res.status(404).json({ error: "User not found" });
    if (!Array.isArray(req.body.orders)) return res.status(400).json({ error: "orders must be an array" });
    if (req.body.orders.length > 40) return res.status(400).json({ error: "A maximum of 40 orders can be imported at once" });
    const cleaned = req.body.orders.map(cleanOrder);
    if (cleaned.some((order) => !order)) return res.status(400).json({ error: "Each order must include a supported category, title, price, date and Flipkart URL" });
    let imported = 0;
    for (const order of cleaned) {
      const result = await Order.updateOne(
        { user: req.params.userId, url: order.url, date: order.date },
        { $setOnInsert: { ...order, user: req.params.userId } },
        { upsert: true }
      );
      if (result.upsertedCount) imported += 1;
    }
    const stored = await Order.find({ user: req.params.userId }).lean();
    res.json({ imported, suggestion: suggestPreferences(stored) });
  } catch (err) {
    next(err);
  }
});

router.get("/suggestion", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ error: "Invalid user id" });
    const orders = await Order.find({ user: req.params.userId }).lean();
    res.json({ suggestion: suggestPreferences(orders) });
  } catch (err) {
    next(err);
  }
});

router.get("/", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ error: "Invalid user id" });
    const records = await Order.find({ user: req.params.userId }).sort({ date: -1 }).lean();
    const orders = records.map((order) => ({
      _id: order._id,
      title: order.title,
      brand: order.brand,
      category: order.category,
      price: order.price,
      date: order.date,
      url: order.url,
      specs: order.specs instanceof Map ? Object.fromEntries(order.specs) : order.specs || {},
    }));
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.delete("/", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ error: "Invalid user id" });
    const { deletedCount } = await Order.deleteMany({ user: req.params.userId });
    res.json({ deleted: deletedCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
