import { describe, expect, test } from "@jest/globals";
import {
  comparePassword,
  generateTemporaryPassword,
  hashPassword,
  MAX_BCRYPT_PASSWORD_BYTES,
  PasswordValueError,
  TEMPORARY_PASSWORD_LENGTH,
} from "../utils/password.js";

describe("password utilities", () => {
  test("hashes and compares a valid password", async () => {
    const password = "A-valid-password!";
    const passwordHash = await hashPassword(password, 10);

    expect(passwordHash).toMatch(/^\$2[aby]\$/);
    await expect(comparePassword(password, passwordHash)).resolves.toBe(true);
  });

  test("rejects a wrong password", async () => {
    const passwordHash = await hashPassword("Correct-password", 10);

    await expect(
      comparePassword("Incorrect-password", passwordHash),
    ).resolves.toBe(false);
  });

  test("rejects empty passwords and values beyond bcrypt's byte boundary", async () => {
    await expect(hashPassword("", 10)).rejects.toBeInstanceOf(
      PasswordValueError,
    );
    await expect(
      hashPassword("x".repeat(MAX_BCRYPT_PASSWORD_BYTES + 1), 10),
    ).rejects.toBeInstanceOf(PasswordValueError);
  });

  test("counts UTF-8 bytes rather than JavaScript characters", async () => {
    const password = "界".repeat(25);

    await expect(hashPassword(password, 10)).rejects.toBeInstanceOf(
      PasswordValueError,
    );
  });

  test("validates bcrypt work factor boundaries", async () => {
    await expect(hashPassword("Valid-password", 9)).rejects.toBeInstanceOf(
      PasswordValueError,
    );
    await expect(hashPassword("Valid-password", 17)).rejects.toBeInstanceOf(
      PasswordValueError,
    );
  });

  test("generates readable temporary passwords of the configured length", () => {
    const password = generateTemporaryPassword();

    expect(password).toHaveLength(TEMPORARY_PASSWORD_LENGTH);
    expect(password).toMatch(
      /^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789]+$/,
    );
  });

  test("supports an explicit temporary password length and rejects invalid lengths", () => {
    expect(generateTemporaryPassword(24)).toHaveLength(24);
    expect(() => generateTemporaryPassword(15)).toThrow(PasswordValueError);
    expect(() => generateTemporaryPassword(65)).toThrow(PasswordValueError);
  });
});
