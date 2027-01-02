import { afterAll, afterEach, beforeAll, describe, expect, test } from "@jest/globals";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { UserModel } from "../models/user.js";

const adminData = {
  fullName: "  System Administrator  ",
  email: " ADMIN@EXAMPLE.COM ",
  passwordHash: "hashed-admin-password",
  role: "ADMIN" as const,
};

const employeeData = {
  employeeCode: "EMP-A123",
  fullName: "  Alex Employee  ",
  email: "ALEX@EXAMPLE.COM",
  phone: "+94771234567",
  department: " Engineering ",
  designation: " Software Engineer ",
  passwordHash: "hashed-employee-password",
  role: "EMPLOYEE" as const,
  mustChangePassword: true,
};

describe("User model", () => {
  let mongoServer: MongoMemoryServer;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDatabase(mongoServer.getUri("user_model_test"));
    await UserModel.init();
  });

  afterEach(async () => {
    await UserModel.deleteMany({});
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoServer.stop();
  });

  test("creates an administrator without employee-only fields", async () => {
    const user = await UserModel.create(adminData);

    expect(user.role).toBe("ADMIN");
    expect(user.employeeCode).toBeUndefined();
    expect(user.department).toBeUndefined();
    expect(user.designation).toBeUndefined();
    expect(user.isActive).toBe(true);
    expect(user.mustChangePassword).toBe(false);
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user.updatedAt).toBeInstanceOf(Date);
  });

  test("requires employee profile fields for employee accounts", async () => {
    const employee = await UserModel.create(employeeData);
    const incompleteEmployee = new UserModel({
      fullName: "Missing profile",
      email: "missing@example.com",
      passwordHash: "hashed-password",
      role: "EMPLOYEE",
    });

    expect(employee.employeeCode).toBe("EMP-A123");
    await expect(incompleteEmployee.validate()).rejects.toMatchObject({
      name: "ValidationError",
    });
  });

  test("does not allow employee-only profile fields on administrators", async () => {
    const administrator = new UserModel({
      ...adminData,
      employeeCode: "EMP-ADMIN",
      department: "Engineering",
      designation: "Administrator",
    });

    await expect(administrator.validate()).rejects.toMatchObject({
      name: "ValidationError",
    });
  });

  test("rejects roles outside the supported enum", async () => {
    const user = new UserModel(adminData);
    user.set("role", "MANAGER");

    await expect(user.validate()).rejects.toMatchObject({
      name: "ValidationError",
    });
  });

  test("trims names and normalizes email", async () => {
    const user = await UserModel.create(adminData);

    expect(user.fullName).toBe("System Administrator");
    expect(user.email).toBe("admin@example.com");
  });

  test("does not expose password hashes in default queries or serialization", async () => {
    const user = await UserModel.create(adminData);
    const queriedUser = await UserModel.findById(user._id);
    const explicitlySelectedUser = await UserModel.findById(user._id).select(
      "+passwordHash",
    );

    expect(queriedUser?.passwordHash).toBeUndefined();
    expect(JSON.stringify(explicitlySelectedUser)).not.toContain(
      "hashed-admin-password",
    );
    expect(JSON.stringify(explicitlySelectedUser?.toObject())).not.toContain(
      "passwordHash",
    );
  });

  test("enforces unique normalized emails", async () => {
    await UserModel.create(adminData);

    await expect(
      UserModel.create({
        ...adminData,
        fullName: "Second Administrator",
        email: "admin@example.com",
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  test("enforces unique employee codes without restricting administrators", async () => {
    await UserModel.create(adminData);
    await UserModel.create({
      ...adminData,
      fullName: "Another Administrator",
      email: "another-admin@example.com",
    });
    await UserModel.create(employeeData);

    await expect(
      UserModel.create({
        ...employeeData,
        fullName: "Another Employee",
        email: "another-employee@example.com",
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });
});
