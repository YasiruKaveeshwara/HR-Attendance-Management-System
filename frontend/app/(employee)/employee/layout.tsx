import type { ReactNode } from "react";
import { RoleGuard } from "../../../features/auth/role-guard";

export default function EmployeeLayout({ children }: { children: ReactNode }) {
  return <RoleGuard role="EMPLOYEE">{children}</RoleGuard>;
}
