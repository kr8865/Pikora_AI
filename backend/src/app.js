// app.js: builds the Express app (kept separate from server.js so tests can use it without a port).
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { CATEGORY_RULES, PRIORITY_KEYS } = require("./scoring/rules");

function createApp({ clientOrigin } = {}) {
  const app = express();
  app.use(cors({ origin: clientOrigin || true }));
  app.use(express.json());

  app.get("/api/health", (req, res) => res.json({ ok: true }));
  // The frontend reads this to build the preferences form, so the categories and features live in one place.
  app.get("/api/rules", (req, res) =>
    res.json({ categories: Object.keys(CATEGORY_RULES), priorityKeys: PRIORITY_KEYS, rules: CATEGORY_RULES })
  );

  app.use("/api/users", require("./routes/users"));
  app.use("/api/users/:userId/preferences", require("./routes/preferences"));
  app.use("/api/users/:userId/analyze", require("./routes/analyze"));
  app.use("/api/users/:userId/history", require("./routes/history"));
  app.use("/api/users/:userId/orders", require("./routes/orders"));

  // One place to turn errors into JSON.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof mongoose.Error.ValidationError) return res.status(400).json({ error: err.message });
    if (err instanceof mongoose.Error.CastError) return res.status(400).json({ error: `Invalid ${err.path}` });
    console.error(err);
    res.status(500).json({ error: "Something went wrong" });
  });

  return app;
}

module.exports = { createApp };
