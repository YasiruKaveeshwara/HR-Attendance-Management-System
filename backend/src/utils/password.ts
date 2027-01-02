import { randomInt } from "node:crypto";
import bcrypt from "bcrypt";

export const MAX_BCRYPT_PASSWORD_BYTES = 72;
export const TEMPORARY_PASSWORD_LENGTH = 16;

const TEMPORARY_PASSWORD_CHARACTERS =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export class PasswordValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PasswordValueError";
  }
}

const assertPasswordByteLength = (password: string): void => {
  if (password.length === 0) {
    throw new PasswordValueError("Password must not be empty.");
  }

  // bcrypt limits its input to 72 bytes; reject larger values instead of allowing silent truncation.
  if (Buffer.byteLength(password, "utf8") > MAX_BCRYPT_PASSWORD_BYTES) {
    throw new PasswordValueError(
      `Password must not exceed ${MAX_BCRYPT_PASSWORD_BYTES} bytes.`,
    );
  }
};

const assertWorkFactor = (rounds: number): void => {
  if (!Number.isInteger(rounds) || rounds < 10 || rounds > 16) {
    throw new PasswordValueError(
      "Bcrypt work factor must be an integer from 10 through 16.",
    );
  }
};

export const hashPassword = async (
  password: string,
  rounds: number,
): Promise<string> => {
  assertPasswordByteLength(password);
  assertWorkFactor(rounds);
  return bcrypt.hash(password, rounds);
};

export const comparePassword = async (
  password: string,
  passwordHash: string,
): Promise<boolean> => {
  assertPasswordByteLength(password);
  return bcrypt.compare(password, passwordHash);
};

export const generateTemporaryPassword = (
  length = TEMPORARY_PASSWORD_LENGTH,
): string => {
  if (!Number.isInteger(length) || length < 16 || length > 64) {
    throw new PasswordValueError(
      "Temporary password length must be an integer from 16 through 64.",
    );
  }

  // randomInt avoids modulo bias and keeps temporary passwords shareable without ambiguous characters.
  return Array.from(
    { length },
    () =>
      TEMPORARY_PASSWORD_CHARACTERS[
        randomInt(TEMPORARY_PASSWORD_CHARACTERS.length)
      ],
  ).join("");
};
