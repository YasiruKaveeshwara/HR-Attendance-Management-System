import assert from "node:assert/strict";
import test from "node:test";
import app from "./app.js";

test("Express app can be imported without starting a server", () => {
  assert.equal(typeof app, "function");
  assert.equal(typeof app.listen, "function");
});
