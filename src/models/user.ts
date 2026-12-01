/** @file User model, stored in the `users` collection. */
import { model, Schema } from "mongoose";

/** The data of one account. */
export interface IUser {
  // Display name, shown as the article's author
  name: string;
  email: string;
  // Used to log in; registration rejects duplicates
  username: string;
  // A bcrypt hash, never the password itself
  password: string;
}

/** Fields MongoDB documents must have; checked when saving. */
const userSchema = new Schema<IUser>({
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
  },
  username: {
    type: String,
    required: true,
    // Creates a unique index, which also stops simultaneous registrations
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
});

/** Model used to query and create users. */
export default model<IUser>("User", userSchema);
