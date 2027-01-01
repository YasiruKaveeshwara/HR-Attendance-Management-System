import assert from "node:assert/strict";
import test from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  connectDatabase,
  DatabaseConnectionError,
  disconnectDatabase,
} from "./database.js";

test("connects to an isolated MongoDB instance and disconnects cleanly", async () => {
  const mongoServer = await MongoMemoryServer.create();

  try {
    const uri = mongoServer.getUri("lifecycle_test");
    const [connection, reusedConnection] = await Promise.all([
      connectDatabase(uri),
      connectDatabase(uri),
    ]);

    assert.equal(connection.readyState, 1);
    assert.strictEqual(reusedConnection, connection);

    await disconnectDatabase();
    assert.equal(connection.readyState, 0);
  } finally {
    await disconnectDatabase();
    await mongoServer.stop();
  }
});

test("wraps connection failures without exposing the connection URI", async () => {
  const uri = "mongodb://private-user:private-password@127.0.0.1:1/test_db";

  await assert.rejects(
    connectDatabase(uri),
    (error: unknown) =>
      error instanceof DatabaseConnectionError &&
      !error.message.includes(uri) &&
      !error.message.includes("private-password"),
  );
});
