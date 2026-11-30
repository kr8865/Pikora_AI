// preferences.js: save and load one user's buying preferences.
const router = require("express").Router({ mergeParams: true });
const Preference = require("../models/Preference");
const User = require("../models/User");

// GET /api/users/:userId/preferences → the saved preferences, or 404
router.get("/", async (req, res, next) => {
  try {
    const pref = await Preference.findOne({ user: req.params.userId });
    if (!pref) return res.status(404).json({ error: "No preferences saved yet" });
    res.json(pref);
  } catch (err) {
    next(err);
  }
});

// PUT /api/users/:userId/preferences  { budgetMax, preferredBrands, priorities } → saved preferences
router.put("/", async (req, res, next) => {
  try {
    if (!(await User.exists({ _id: req.params.userId }))) return res.status(404).json({ error: "User not found" });
    const { budgetMax, preferredBrands = [], priorities = {} } = req.body;
    const pref = await Preference.findOneAndUpdate(
      { user: req.params.userId },
      { budgetMax, preferredBrands, priorities },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.json(pref);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
