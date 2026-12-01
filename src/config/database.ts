/** @file MongoDB connection. */
import mongoose from "mongoose";

/** Connection string; `MONGO_URI` overrides the local default. */
const database =
  process.env.MONGO_URI || "mongodb://localhost:27017/nodexpressDB";

/**
 * Connects Mongoose to MongoDB and logs the outcome. Does not wait: Mongoose
 * buffers queries made before the connection is open.
 */
export default function setupDatabase(): void {
  // Start connecting; the shared connection object reports progress
  mongoose.connect(database);
  const db = mongoose.connection;

  // Logged once. The tests wait for this line before sending requests
  db.once("open", () => {
    console.log("Connected to MongoDB");
  });

  // Later connection errors are logged, not thrown
  db.on("error", (err) => {
    console.log(err);
  });
}
