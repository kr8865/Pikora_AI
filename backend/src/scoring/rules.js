// rules.js: every number the score uses lives here, so the team can tune it in one place.

// Points for each check. They add up to 100.
const WEIGHTS = {
  budget: 30,     // price is within the user's budget
  brand: 15,      // brand is one the user prefers
  rating: 15,     // star rating, scaled from RATING_MIN to RATING_FULL
  priorities: 40, // shared across the features the user cares about
};

// Ratings at or below RATING_MIN earn 0 rating points; at or above RATING_FULL earn all of them.
const RATING_MIN = 3.0;
const RATING_FULL = 4.5;
// A rating at or above this is listed as a plus; below it, as a drawback.
const RATING_GOOD = 4.0;

// Priority rules per category. Each rule says which spec to read and what counts as "good".
//   spec:  the key in product.specs
//   min:   number spec must be at least this
//   oneOf: text spec must be one of these (case-insensitive)
//   label: words used in the ✓ / ✗ explanation
const CATEGORY_RULES = {
  phone: {
    battery: { spec: "battery_mah", min: 5000, unit: "mAh", label: "battery" },
    camera: { spec: "camera_mp", min: 50, unit: "MP", label: "main camera" },
    display: { spec: "display_type", oneOf: ["amoled", "oled", "super amoled"], label: "display" },
    performance: { spec: "ram_gb", min: 8, unit: "GB", label: "RAM" },
    storage: { spec: "storage_gb", min: 128, unit: "GB", label: "storage" },
  },
  laptop: {
    battery: { spec: "battery_hours", min: 8, unit: "hours", label: "battery life" },
    performance: { spec: "ram_gb", min: 16, unit: "GB", label: "RAM" },
    storage: { spec: "storage_gb", min: 512, unit: "GB SSD", label: "storage" },
    display: { spec: "display_type", oneOf: ["ips", "oled", "amoled"], label: "display" },
    weight: { spec: "weight_kg", max: 1.6, unit: "kg", label: "weight" },
  },
};

// Every priority name a user may set, across all categories.
const PRIORITY_KEYS = [...new Set(Object.values(CATEGORY_RULES).flatMap((r) => Object.keys(r)))];

module.exports = { WEIGHTS, RATING_MIN, RATING_FULL, RATING_GOOD, CATEGORY_RULES, PRIORITY_KEYS };
