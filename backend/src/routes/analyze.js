// analyze.js: "Should I Buy This?". Scores one product against the user's saved preferences
// and saves the result to their history.
const router = require("express").Router({ mergeParams: true });
const Preference = require("../models/Preference");
const Interaction = require("../models/Interaction");
const { computeScore } = require("../scoring/score");
const { CATEGORY_RULES } = require("../scoring/rules");

// POST /api/users/:userId/analyze  { product } → { score, breakdown, matched, drawbacks, interactionId }
router.post("/", async (req, res, next) => {
  try {
    const { product } = req.body;
    if (!product || typeof product !== "object") return res.status(400).json({ error: "product is required" });
    if (typeof product.category !== "string" || !product.category.trim()) {
      return res.status(400).json({ error: "product category is required" });
    }
    product.category = product.category.toLowerCase().trim().replace(/\s+/g, "-").slice(0, 50);
    const pref = await Preference.findOne({ user: req.params.userId });
    if (!pref) return res.status(404).json({ error: "Save your preferences first" });

    const result = computeScore(product, {
      budgetMax: pref.budgetMax,
      preferredBrands: pref.preferredBrands,
      budgets: Object.fromEntries(pref.budgets || []),
      brandsByCategory: Object.fromEntries(pref.brandsByCategory || []),
      priorities: Object.fromEntries(pref.priorities),
      prioritiesByCategory: Object.fromEntries(
        [...(pref.prioritiesByCategory || [])].map(([category, values]) => [category, Object.fromEntries(values)])
      ),
    });

    const preferencesUsed = {
      budgetMax: pref.budgetMax,
      preferredBrands: pref.preferredBrands,
      budgets: Object.fromEntries(pref.budgets || []),
      brandsByCategory: Object.fromEntries(pref.brandsByCategory || []),
      priorities: Object.fromEntries(pref.priorities),
      prioritiesByCategory: Object.fromEntries(
        [...(pref.prioritiesByCategory || [])].map(([category, values]) => [category, Object.fromEntries(values)])
      ),
    };
    const saved = await Interaction.create({ user: req.params.userId, product, preferencesUsed, ...result });
    res.json({ ...result, interactionId: saved._id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
