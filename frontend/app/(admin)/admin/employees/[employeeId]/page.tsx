"use client";

import { useParams } from "next/navigation";
import { EmployeeProfilePage } from "../../../../../features/employees/employee-profile-page";

export default function EmployeeProfileRoute() {
  const { employeeId } = useParams<{ employeeId: string }>();

  return <EmployeeProfilePage employeeId={employeeId} />;
}
