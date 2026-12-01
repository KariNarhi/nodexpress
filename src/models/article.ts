/** @file Article model, stored in the `articles` collection. */
import { model, Schema, type HydratedDocument } from "mongoose";

/** The data of one article. */
export interface IArticle {
  title: string;
  // The user's _id as a string, not a reference, so there is no `populate`
  author: string;
  body: string;
}

/** A saved article, with `_id` and Mongoose's document methods. */
export type ArticleDocument = HydratedDocument<IArticle>;

/** Fields MongoDB documents must have; checked when saving. */
const articleSchema = new Schema<IArticle>({
  title: {
    type: String,
    required: true,
  },
  author: {
    type: String,
    required: true,
  },
  body: {
    type: String,
    required: true,
  },
});

/** Model used to query and change articles. */
export default model<IArticle>("Article", articleSchema);
