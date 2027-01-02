"use client";

import { useParams } from "next/navigation";
import { EmployeeEditPage } from "../../../../../../features/employees/employee-edit-page";

export default function EmployeeEditRoute() {
  const { employeeId } = useParams<{ employeeId: string }>();

  return <EmployeeEditPage employeeId={employeeId} />;
}
