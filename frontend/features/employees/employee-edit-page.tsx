"use client";

import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { PageHeader } from "../../components/page-header";
import { ApiError } from "../../lib/api";
import { EmployeeEditForm } from "./employee-edit-form";
import { useEmployeeProfile } from "./use-employee-profile";

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "The employee details could not be loaded. Please try again.";

export function EmployeeEditPage({ employeeId }: { employeeId: string }) {
  const employeeQuery = useEmployeeProfile(employeeId);
  const isNotFound =
    employeeQuery.error instanceof ApiError &&
    employeeQuery.error.status === 404;

  if (employeeQuery.isPending) {
    return <LoadingState label="Loading employee details" rows={6} />;
  }

  if (employeeQuery.isError && isNotFound) {
    return (
      <div className="space-y-6">
        <PageHeader title="Edit employee" />
        <EmptyState
          description="The employee may have been removed or the profile link may be incorrect."
          title="Employee not found"
        />
      </div>
    );
  }

  if (employeeQuery.isError) {
    return (
      <div className="space-y-6">
        <PageHeader title="Edit employee" />
        <ErrorState
          description={getErrorMessage(employeeQuery.error)}
          onRetry={() => void employeeQuery.refetch()}
          title="Could not load employee details"
        />
      </div>
    );
  }

  return <EmployeeEditForm employee={employeeQuery.data} />;
}
