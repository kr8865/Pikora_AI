// Preference: what one user cares about when buying. One document per user.
const mongoose = require("mongoose");
const { PRIORITY_KEYS } = require("../scoring/rules");

const preferenceSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    // Highest price the user wants to pay, in rupees.
    budgetMax: { type: Number, required: true, min: 0 },
    // Brands the user likes, e.g. ["Samsung", "OnePlus"]. Compared case-insensitively.
    preferredBrands: { type: [String], default: [] },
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
  },
  { timestamps: true }
);

module.exports = mongoose.model("Preference", preferenceSchema);
