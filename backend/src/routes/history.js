// history.js: the user's past "Should I Buy This?" checks, newest first.
const router = require("express").Router({ mergeParams: true });
const Interaction = require("../models/Interaction");

// GET /api/users/:userId/history?limit=20
router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const items = await Interaction.find({ user: req.params.userId }).sort({ createdAt: -1 }).limit(limit);
    res.json(items);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/users/:userId/history  → clears the history
router.delete("/", async (req, res, next) => {
  try {
    const { deletedCount } = await Interaction.deleteMany({ user: req.params.userId });
    res.json({ deleted: deletedCount });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
