import { comparePassword, hashPassword } from "../utils/password.js";
import { signAuthToken, type AuthTokenOptions } from "../utils/token.js";
import { AppError } from "../errors/app-error.js";
import { ERROR_CODES } from "../errors/error-codes.js";
import { UserModel } from "../models/user.js";
import type { LoginInput } from "../schemas/auth.js";

export interface AuthServiceOptions {
  token: AuthTokenOptions;
}

export interface SafeLoginUser {
  id: string;
  employeeCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: "ADMIN" | "EMPLOYEE";
  isActive: boolean;
  mustChangePassword: boolean;
}

export interface LoginResult {
  token: string;
  user: SafeLoginUser;
}

export interface PasswordChangeResult {
  id: string;
  role: "ADMIN" | "EMPLOYEE";
  isActive: boolean;
  mustChangePassword: false;
  fullName: string;
  email: string;
  employeeCode?: string;
  department?: string;
  designation?: string;
}

export const loginUser = async (
  input: LoginInput,
  options: AuthServiceOptions,
): Promise<LoginResult> => {
  // Selecting the hash explicitly keeps it excluded from ordinary user queries.
  const user = await UserModel.findOne({ email: input.email })
    .select(
      "+passwordHash _id employeeCode fullName email phone department designation role isActive mustChangePassword",
    )
    .lean();

  if (user === null || user.isActive !== true) {
    throw new AppError(
      401,
      ERROR_CODES.invalidCredentials,
      "Email or password is incorrect.",
    );
  }

  const passwordMatches = await comparePassword(
    input.password,
    user.passwordHash,
  );
  if (!passwordMatches) {
    throw new AppError(
      401,
      ERROR_CODES.invalidCredentials,
      "Email or password is incorrect.",
    );
  }

  const token = signAuthToken(String(user._id), user.role, options.token);

  return {
    token,
    user: {
      id: String(user._id),
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      department: user.department,
      designation: user.designation,
      role: user.role,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
    },
  };
};

export const changePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string,
  bcryptRounds: number,
): Promise<PasswordChangeResult> => {
  const user = await UserModel.findById(userId).select(
    "+passwordHash _id employeeCode fullName email phone department designation role isActive mustChangePassword",
  );

  if (user === null || user.isActive !== true) {
    throw new AppError(
      401,
      ERROR_CODES.unauthorized,
      "Authentication is required.",
    );
  }

  const currentMatches = await comparePassword(
    currentPassword,
    user.passwordHash,
  );
  if (!currentMatches) {
    throw new AppError(
      401,
      ERROR_CODES.invalidCredentials,
      "The current password is incorrect.",
    );
  }

  const samePassword = await comparePassword(newPassword, user.passwordHash);
  if (samePassword) {
    throw new AppError(
      400,
      ERROR_CODES.passwordNotChanged,
      "The new password must be different from the current password.",
    );
  }

  // Hash once at the confirmed boundary and clear the temporary-password state atomically.
  user.passwordHash = await hashPassword(newPassword, bcryptRounds);
  user.mustChangePassword = false;
  await user.save();

  return {
    id: String(user._id),
    employeeCode: user.employeeCode,
    fullName: user.fullName,
    email: user.email,
    department: user.department,
    designation: user.designation,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: false,
  };
};
