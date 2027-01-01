import { expect, test } from "@jest/globals";
import app from "./app.js";

test("Express app can be imported without starting a server", () => {
  expect(typeof app).toBe("function");
  expect(typeof app.listen).toBe("function");
});
