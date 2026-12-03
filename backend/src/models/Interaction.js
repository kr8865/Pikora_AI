// Interaction: one "Should I Buy This?" check, saved as the user's history.
const mongoose = require("mongoose");

const interactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    mode: { type: String, enum: ["should_i_buy"], default: "should_i_buy" },
    // The product that was checked, as it was sent (title, brand, price, rating, specs, url).
    product: { type: Object, required: true },
    // Keep an explainable record of the preferences used for this score.
    preferencesUsed: { type: Object, default: {} },
    score: { type: Number, required: true },
    matched: { type: [String], default: [] },
    drawbacks: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Interaction", interactionSchema);
