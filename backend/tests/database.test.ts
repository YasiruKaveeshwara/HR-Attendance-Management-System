import { expect, test } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import {
  connectDatabase,
  DatabaseConnectionError,
  disconnectDatabase,
} from "../src/config/database.js";

test("connects to an isolated MongoDB instance and disconnects cleanly", async () => {
  const mongoServer = await MongoMemoryServer.create();

  try {
    const uri = mongoServer.getUri("lifecycle_test");
    const [connection, reusedConnection] = await Promise.all([
      connectDatabase(uri),
      connectDatabase(uri),
    ]);

    expect(connection.readyState).toBe(1);
    expect(reusedConnection).toBe(connection);

    await disconnectDatabase();
    expect(connection.readyState).toBe(0);
  } finally {
    await disconnectDatabase();
    await mongoServer.stop();
  }
});

test("wraps connection failures without exposing the connection URI", async () => {
  const uri = "mongodb://private-user:private-password@127.0.0.1:1/test_db";
  let connectionError: unknown;

  try {
    await connectDatabase(uri);
  } catch (error) {
    connectionError = error;
  }

  expect(connectionError).toBeInstanceOf(DatabaseConnectionError);
  expect(connectionError).toMatchObject({
    message:
      "MongoDB connection failed. Check MONGODB_URI and database network access.",
  });
  expect(String(connectionError)).not.toContain(uri);
  expect(String(connectionError)).not.toContain("private-password");
});
