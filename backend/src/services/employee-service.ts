import { randomBytes } from "node:crypto";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { UserModel } from "../models/user.js";
import type { CreateEmployeeInput } from "../schemas/employee.js";
import {
  generateTemporaryPassword,
  hashPassword,
} from "../utils/password.js";

export interface CreateEmployeeOptions {
  bcryptRounds: number;
  codeCollisionAttempts?: number;
}

export interface CreatedEmployee {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone?: string;
  department: string;
  designation: string;
  role: "EMPLOYEE";
  isActive: true;
  mustChangePassword: true;
  temporaryPassword: string;
}

const generateEmployeeCode = (): string =>
  `EMP-${randomBytes(3).toString("hex").toUpperCase()}`;

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

export const createEmployee = async (
  input: CreateEmployeeInput,
  options: CreateEmployeeOptions,
): Promise<CreatedEmployee> => {
  const existing = await UserModel.findOne({ email: input.email })
    .select("_id")
    .lean();
  if (existing !== null) {
    throw new AppError(
      409,
      ERROR_CODES.conflict,
      "An account with this email already exists.",
    );
  }

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(
    temporaryPassword,
    options.bcryptRounds,
  );
  const collisionAttempts = options.codeCollisionAttempts ?? 5;

  // Retry only employee-code collisions; email collisions remain a conflict.
  for (let attempt = 0; attempt < collisionAttempts; attempt += 1) {
    const employeeCode = generateEmployeeCode();
    try {
      const employee = await UserModel.create({
        employeeCode,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        department: input.department,
        designation: input.designation,
        passwordHash,
        role: "EMPLOYEE",
        isActive: true,
        mustChangePassword: true,
      });

      return {
        id: String(employee._id),
        employeeCode: employee.employeeCode ?? employeeCode,
        fullName: employee.fullName,
        email: employee.email,
        phone: employee.phone,
        department: employee.department ?? input.department,
        designation: employee.designation ?? input.designation,
        role: "EMPLOYEE",
        isActive: true,
        mustChangePassword: true,
        temporaryPassword,
      };
    } catch (error) {
      if (!isDuplicateKeyError(error)) {
        throw error;
      }

      if (typeof error === "object" && error !== null && "keyPattern" in error) {
        const keyPattern = error.keyPattern;
        if (
          typeof keyPattern === "object" &&
          keyPattern !== null &&
          "email" in keyPattern
        ) {
          throw new AppError(
            409,
            ERROR_CODES.conflict,
            "An account with this email already exists.",
          );
        }
      }
    }
  }

  throw new AppError(
    409,
    ERROR_CODES.conflict,
    "A unique employee code could not be generated.",
  );
};
