// server.js: entry point. Loads .env, connects to MongoDB, starts listening.
require("dotenv").config();
const { connectDB } = require("./db");
const { createApp } = require("./app");

const PORT = process.env.PORT || 5000;

connectDB(process.env.MONGODB_URI)
  .then(() => {
    createApp({ clientOrigin: process.env.CLIENT_ORIGIN }).listen(PORT, () =>
      console.log(`Pickora API on http://localhost:${PORT}`)
    );
  })
  .catch((err) => {
    console.error("Could not start:", err.message);
    process.exit(1);
  });
