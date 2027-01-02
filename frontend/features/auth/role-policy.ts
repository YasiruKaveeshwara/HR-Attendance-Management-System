import type { AuthenticatedUser, UserRole } from "../../lib/auth-api";
import { getPostLoginDestination } from "./login-destination";

export const getRoleRedirectDestination = (
  user: AuthenticatedUser,
  requiredRole: UserRole,
): string | null => {
  if (user.mustChangePassword) {
    return "/change-password";
  }
  if (user.role !== requiredRole) {
    return getPostLoginDestination(user);
  }
  return null;
};
