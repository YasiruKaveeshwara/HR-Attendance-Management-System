import { comparePassword } from "../utils/password.js";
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
