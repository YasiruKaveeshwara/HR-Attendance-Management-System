import { randomBytes } from "node:crypto";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { UserModel } from "../models/user.js";
import { AttendanceSessionModel } from "../models/attendance-session.js";
import type { CreateEmployeeInput } from "../schemas/employee.js";
import type {
  ListEmployeesInput,
  UpdateEmployeeInput,
} from "../schemas/employee.js";
import { generateTemporaryPassword, hashPassword } from "../utils/password.js";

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

export interface EmployeeListItem {
  id: string;
  employeeCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: "EMPLOYEE";
  isActive: boolean;
  mustChangePassword: boolean;
}

export interface EmployeeListResult {
  employees: EmployeeListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface EmployeeProfile {
  id: string;
  employeeCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: "EMPLOYEE";
  isActive: boolean;
  mustChangePassword: boolean;
}

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

      if (
        typeof error === "object" &&
        error !== null &&
        "keyPattern" in error
      ) {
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

export const listEmployees = async (
  input: ListEmployeesInput,
): Promise<EmployeeListResult> => {
  const filter: Record<string, unknown> = { role: "EMPLOYEE" };

  if (input.status !== "all") {
    filter.isActive = input.status === "active";
  }
  if (input.search !== undefined && input.search.length > 0) {
    filter.fullName = {
      $regex: escapeRegex(input.search),
      $options: "i",
    };
  }

  const skip = (input.page - 1) * input.limit;
  const [employees, total] = await Promise.all([
    UserModel.find(filter)
      .select(
        "_id employeeCode fullName email phone department designation role isActive mustChangePassword",
      )
      .sort({ fullName: 1, _id: 1 })
      .skip(skip)
      .limit(input.limit)
      .lean(),
    UserModel.countDocuments(filter),
  ]);

  return {
    employees: employees.map((employee) => ({
      id: String(employee._id),
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      department: employee.department,
      designation: employee.designation,
      role: "EMPLOYEE",
      isActive: employee.isActive,
      mustChangePassword: employee.mustChangePassword,
    })),
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit),
    },
  };
};

export const getEmployeeProfile = async (
  employeeId: string,
): Promise<EmployeeProfile> => {
  const employee = await UserModel.findOne({
    _id: employeeId,
    role: "EMPLOYEE",
  })
    .select(
      "_id employeeCode fullName email phone department designation role isActive mustChangePassword",
    )
    .lean();

  if (employee === null) {
    throw new AppError(404, ERROR_CODES.notFound, "Employee was not found.");
  }

  return {
    id: String(employee._id),
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    email: employee.email,
    phone: employee.phone,
    department: employee.department,
    designation: employee.designation,
    role: "EMPLOYEE",
    isActive: employee.isActive,
    mustChangePassword: employee.mustChangePassword,
  };
};

export const updateEmployee = async (
  employeeId: string,
  input: UpdateEmployeeInput,
): Promise<EmployeeProfile> => {
  if (input.email !== undefined) {
    const duplicate = await UserModel.findOne({
      _id: { $ne: employeeId },
      email: input.email,
    })
      .select("_id")
      .lean();
    if (duplicate !== null) {
      throw new AppError(
        409,
        ERROR_CODES.conflict,
        "An account with this email already exists.",
      );
    }
  }

  try {
    const employee = await UserModel.findOneAndUpdate(
      { _id: employeeId, role: "EMPLOYEE" },
      { $set: input },
      { returnDocument: "after", runValidators: true },
    )
      .select(
        "_id employeeCode fullName email phone department designation role isActive mustChangePassword",
      )
      .lean();

    if (employee === null) {
      throw new AppError(404, ERROR_CODES.notFound, "Employee was not found.");
    }

    return {
      id: String(employee._id),
      employeeCode: employee.employeeCode,
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      department: employee.department,
      designation: employee.designation,
      role: "EMPLOYEE",
      isActive: employee.isActive,
      mustChangePassword: employee.mustChangePassword,
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        ERROR_CODES.conflict,
        "An account with this email already exists.",
      );
    }
    throw error;
  }
};

export const deactivateEmployee = async (
  employeeId: string,
): Promise<EmployeeProfile> => {
  const employee = await UserModel.findOne({
    _id: employeeId,
    role: "EMPLOYEE",
  }).select(
    "_id employeeCode fullName email phone department designation role isActive mustChangePassword",
  );

  if (employee === null) {
    throw new AppError(404, ERROR_CODES.notFound, "Employee was not found.");
  }

  if (employee.isActive) {
    // A session without checkout is active and prevents account deactivation.
    const activeSession = await AttendanceSessionModel.exists({
      employee: employeeId,
      checkOutAt: { $exists: false },
    });
    if (activeSession !== null) {
      throw new AppError(
        409,
        ERROR_CODES.conflict,
        "The employee must check out before deactivation.",
      );
    }

    employee.isActive = false;
    await employee.save();
  }

  return {
    id: String(employee._id),
    employeeCode: employee.employeeCode,
    fullName: employee.fullName,
    email: employee.email,
    phone: employee.phone,
    department: employee.department,
    designation: employee.designation,
    role: "EMPLOYEE",
    isActive: employee.isActive,
    mustChangePassword: employee.mustChangePassword,
  };
};
