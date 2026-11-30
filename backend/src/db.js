// db.js: opens one MongoDB connection for the whole app.
const mongoose = require("mongoose");

async function connectDB(uri) {
  if (!uri) throw new Error("MONGODB_URI is missing. Copy .env.example to .env and set it.");
  await mongoose.connect(uri);
  console.log("MongoDB connected");
}

module.exports = { connectDB };
