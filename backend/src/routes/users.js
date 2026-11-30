// users.js: create a user (or get the existing one by email).
const router = require("express").Router();
const User = require("../models/User");

// POST /api/users  { email, name? }  → the user (created if new)
router.post("/", async (req, res, next) => {
  try {
    const { email, name } = req.body;
    if (!email) return res.status(400).json({ error: "email is required" });
    const user = await User.findOneAndUpdate(
      { email: email.toLowerCase().trim() },
      { $setOnInsert: { email, name } },
      { new: true, upsert: true }
    );
    res.status(201).json(user);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
