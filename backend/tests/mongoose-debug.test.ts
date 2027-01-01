import { expect, test } from "@jest/globals";
import mongoose from "mongoose";
import app from "../src/app.js";

test("importing the Express app does not open a MongoDB connection", () => {
  expect(typeof app).toBe("function");
  expect(mongoose.connection.readyState).toBe(0);
});
