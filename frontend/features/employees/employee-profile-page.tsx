"use client";

import Link from "next/link";
import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { PageHeader } from "../../components/page-header";
import { StatusBadge } from "../../components/status-badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { ApiError } from "../../lib/api";
import { EmployeeDeactivationAction } from "./employee-deactivation-action";
import { useEmployeeProfile } from "./use-employee-profile";

const getOptionalValue = (value: string | undefined): string =>
  value && value.length > 0 ? value : "Not provided";

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "The employee profile could not be loaded. Please try again.";

export function EmployeeProfilePage({ employeeId }: { employeeId: string }) {
  const employeeQuery = useEmployeeProfile(employeeId);
  const employee = employeeQuery.data;
  const isNotFound =
    employeeQuery.error instanceof ApiError &&
    employeeQuery.error.status === 404;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <div className="flex gap-4">
            {employee && (
              <>
                <Link
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                  href={`/admin/employees/${encodeURIComponent(employee.id)}/edit`}
                >
                  Edit employee
                </Link>
                {employee.isActive && (
                  <EmployeeDeactivationAction employee={employee} />
                )}
              </>
            )}
            <Link
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              href="/admin/employees"
            >
              Back to employees
            </Link>
          </div>
        }
        description="Review the employee's contact and employment details."
        title="Employee profile"
      />

      {employeeQuery.isPending && (
        <LoadingState label="Loading employee profile" rows={6} />
      )}

      {employeeQuery.isError && isNotFound && (
        <EmptyState
          action={
            <Link
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              href="/admin/employees"
            >
              Return to employees
            </Link>
          }
          description="The employee may have been removed or the profile link may be incorrect."
          title="Employee not found"
        />
      )}

      {employeeQuery.isError && !isNotFound && (
        <ErrorState
          description={getErrorMessage(employeeQuery.error)}
          onRetry={() => void employeeQuery.refetch()}
          title="Could not load employee profile"
        />
      )}

      {employee && (
        <Card className="max-w-3xl border border-border shadow-card">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>{employee.fullName}</CardTitle>
            </div>
            <StatusBadge
              label={employee.isActive ? "Active" : "Inactive"}
              status={employee.isActive ? "active" : "inactive"}
            />
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-sm font-medium text-secondary-text">
                  Employee ID
                </dt>
                <dd className="text-sm text-main-text">
                  {getOptionalValue(employee.employeeCode)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-sm font-medium text-secondary-text">
                  Email
                </dt>
                <dd className="break-all text-sm text-main-text">
                  {employee.email}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-sm font-medium text-secondary-text">
                  Phone
                </dt>
                <dd className="text-sm text-main-text">
                  {getOptionalValue(employee.phone)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-sm font-medium text-secondary-text">
                  Department
                </dt>
                <dd className="text-sm text-main-text">
                  {getOptionalValue(employee.department)}
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-sm font-medium text-secondary-text">
                  Designation
                </dt>
                <dd className="text-sm text-main-text">
                  {getOptionalValue(employee.designation)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
