// Preference: what one user cares about when buying. One document per user.
const mongoose = require("mongoose");
const { PRIORITY_KEYS, CATEGORY_RULES } = require("../scoring/rules");

const preferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    // Highest price the user wants to pay, in rupees.
    budgetMax: { type: Number, required: true, min: 0 },
    // Brands the user likes, e.g. ["Samsung", "OnePlus"]. Compared case-insensitively.
    preferredBrands: { type: [String], default: [] },
    // Category-specific values take precedence; the original fields remain fallbacks.
    budgets: { type: Map, of: { type: Number, min: 0 }, default: {} },
    brandsByCategory: { type: Map, of: [String], default: {} },
    orderInsightsByCategory: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
    // How much each feature matters, 0 (ignore) to 3 (matters most), e.g. { battery: 3, camera: 2 }.
    priorities: {
      type: Map,
      of: { type: Number, min: 0, max: 3 },
      default: {},
      validate: {
        validator: (m) => [...m.keys()].every((k) => PRIORITY_KEYS.includes(k)),
        message: `priorities can only use: ${PRIORITY_KEYS.join(", ")}`,
      },
    },
    prioritiesByCategory: {
      type: Map,
      of: { type: Map, of: { type: Number, min: 0, max: 3 } },
      default: {},
      validate: {
        validator: (categories) => [...categories].every(([category, values]) =>
          typeof category === "string" &&
          (!CATEGORY_RULES[category] || [...values.keys()].every((key) => CATEGORY_RULES[category][key]))
        ),
        message: "prioritiesByCategory can only use feature names known for that category",
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Preference", preferenceSchema);
