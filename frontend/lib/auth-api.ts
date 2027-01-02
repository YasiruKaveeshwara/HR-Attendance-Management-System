import { apiRequest } from "./api";

export type UserRole = "ADMIN" | "EMPLOYEE";

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  fullName: string;
  email: string;
  employeeCode?: string;
  department?: string;
  designation?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface PasswordChangeInput {
  currentPassword: string;
  newPassword: string;
}

export const login = (input: LoginInput): Promise<AuthenticatedUser> =>
  apiRequest("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const changePassword = (
  input: PasswordChangeInput,
): Promise<AuthenticatedUser> =>
  apiRequest("/auth/change-password", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const logout = (): Promise<{ loggedOut: boolean }> =>
  apiRequest("/auth/logout", { method: "POST" });

export const getCurrentUser = (): Promise<AuthenticatedUser> =>
  apiRequest("/auth/me");
