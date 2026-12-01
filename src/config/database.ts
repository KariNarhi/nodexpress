/** @file MongoDB connection. */
import mongoose from "mongoose";

/** Connection string; `MONGO_URI` overrides the local default. */
const database =
  process.env.MONGO_URI || "mongodb://localhost:27017/nodexpressDB";

// Query filters built from request data cannot smuggle in operators like $ne
mongoose.set("sanitizeFilter", true);

/**
 * Connects Mongoose to MongoDB.
 *
 * @returns Resolves once connected
 * @throws If no server can be reached within 10 seconds
 */
export default async function setupDatabase(): Promise<void> {
  // Errors after the first connection are logged, not thrown
  mongoose.connection.on("error", (err) => {
    console.log(err);
  });

  await mongoose.connect(database, { serverSelectionTimeoutMS: 10_000 });
  // The tests wait for this line before sending requests
  console.log("Connected to MongoDB");
}
