// Imported order data is deliberately limited to shopping details, never account or payment data.
const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true },
    brand: { type: String, trim: true, default: "" },
    category: { type: String, enum: ["phone", "laptop", "other"], required: true },
    price: { type: Number, min: 0, required: true },
    date: { type: Date, required: true },
    url: { type: String, required: true },
    specs: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
    source: { type: String, enum: ["flipkart"], default: "flipkart" },
    importedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

orderSchema.index({ user: 1, url: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("Order", orderSchema);
