import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import { seedAdmin } from "../../scripts/seed-admin.js";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { UserModel } from "../models/user.js";

describe("administrator seed command", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("creates once and safely reports an existing administrator on repeat", async () => {
    const options = {
      mongodbUri: mongoServer.getUri("seed_admin_test"),
      name: "  Seed Administrator  ",
      email: " ADMIN@EXAMPLE.COM ",
      password: "Seed-admin-password-123",
      bcryptRounds: 10,
    };

    const first = await seedAdmin(options);
    await connectDatabase(options.mongodbUri);
    const user = await UserModel.findById(first.id).select("+passwordHash");

    expect(first.status).toBe("created");
    expect(user).not.toBeNull();
    expect(user?.fullName).toBe("Seed Administrator");
    expect(user?.email).toBe("admin@example.com");
    expect(user?.role).toBe("ADMIN");
    expect(user?.isActive).toBe(true);
    expect(user?.mustChangePassword).toBe(false);
    expect(user?.passwordHash).not.toBe(options.password);
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$/);

    const passwordHashBefore = user?.passwordHash;
    const second = await seedAdmin({
      ...options,
      password: "A-different-password-that-must-not-overwrite",
    });
    await connectDatabase(options.mongodbUri);
    const unchanged = await UserModel.findById(second.id).select(
      "+passwordHash",
    );

    expect(second.status).toBe("existing");
    expect(second.id).toBe(first.id);
    expect(unchanged?.passwordHash).toBe(passwordHashBefore);
  });
});
