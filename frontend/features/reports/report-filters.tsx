"use client";

import { useState } from "react";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { PageHeader } from "../../components/page-header";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { ApiError } from "../../lib/api";
import { useEmployeeList } from "../employees/use-employee-list";

const isValidMonth = (month: string): boolean =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && Number(month.slice(0, 4)) >= 1;

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "Employees could not be loaded. Please try again.";

export function ReportFilters({
  onSelectionChange,
}: {
  onSelectionChange?: (selection: {
    employeeId: string;
    month: string;
  }) => void;
}) {
  const [employeeId, setEmployeeId] = useState("");
  const [month, setMonth] = useState("");
  const [validationError, setValidationError] = useState("");
  const employeeQuery = useEmployeeList({
    search: "",
    status: "all",
    page: 1,
    limit: 100,
  });

  const applySelection = () => {
    if (!employeeId) {
      setValidationError("Select an employee.");
      return;
    }
    if (!isValidMonth(month)) {
      setValidationError("Select a valid month.");
      return;
    }

    setValidationError("");
    onSelectionChange?.({ employeeId, month });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        description="Choose an employee and month for the attendance report."
        title="Attendance reports"
      />

      {employeeQuery.isPending && (
        <LoadingState label="Loading report employees" rows={3} />
      )}

      {employeeQuery.isError && (
        <ErrorState
          description={getErrorMessage(employeeQuery.error)}
          onRetry={() => void employeeQuery.refetch()}
          title="Could not load employees"
        />
      )}

      {employeeQuery.data && (
        <section
          aria-label="Attendance report filters"
          className="grid gap-4 rounded-xl border border-border bg-surface p-4 shadow-card sm:grid-cols-[1fr_1fr_auto]"
        >
          <div className="space-y-2">
            <label
              className="text-sm font-medium text-foreground"
              htmlFor="report-employee"
            >
              Employee
            </label>
            <select
              className="h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              id="report-employee"
              onChange={(event) => {
                setEmployeeId(event.currentTarget.value);
                setValidationError("");
              }}
              value={employeeId}
            >
              <option value="">Select an employee</option>
              {employeeQuery.data.employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.fullName}
                  {employee.employeeCode ? ` (${employee.employeeCode})` : ""}
                  {employee.isActive ? "" : " - Inactive"}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label
              className="text-sm font-medium text-foreground"
              htmlFor="report-month"
            >
              Month
            </label>
            <Input
              id="report-month"
              onChange={(event) => {
                setMonth(event.currentTarget.value);
                setValidationError("");
              }}
              type="month"
              value={month}
            />
          </div>

          <div className="flex items-end">
            <Button
              className="h-10 w-full sm:w-auto"
              onClick={applySelection}
              type="button"
            >
              View report
            </Button>
          </div>

          {validationError && (
            <p
              aria-live="polite"
              className="text-sm text-destructive sm:col-span-3"
            >
              {validationError}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
