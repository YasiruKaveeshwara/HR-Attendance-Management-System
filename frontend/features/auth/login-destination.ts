import type { AuthenticatedUser } from "../../lib/auth-api";

export const getPostLoginDestination = (user: AuthenticatedUser): string => {
  if (user.mustChangePassword) {
    return "/change-password";
  }

  return user.role === "ADMIN" ? "/admin/dashboard" : "/employee/attendance";
};
