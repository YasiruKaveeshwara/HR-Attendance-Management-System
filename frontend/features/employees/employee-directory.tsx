"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { PageHeader } from "../../components/page-header";
import { StatusBadge } from "../../components/status-badge";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import { ApiError } from "../../lib/api";
import { useEmployeeList } from "./use-employee-list";
import type { EmployeeStatusFilter } from "./employee-api";

const PAGE_SIZE = 20;

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "The employee list could not be loaded. Please try again.";

const getOptionalValue = (value: string | undefined): string =>
  value && value.length > 0 ? value : "Not provided";

const isEmployeeStatusFilter = (value: string): value is EmployeeStatusFilter =>
  value === "active" || value === "inactive" || value === "all";

export function EmployeeDirectory() {
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [status, setStatus] = useState<EmployeeStatusFilter>("all");
  const [page, setPage] = useState(1);
  const employeeQuery = useEmployeeList({
    search: submittedSearch,
    status,
    page,
    limit: PAGE_SIZE,
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const nextSearch = search.trim();
      setPage(1);
      setSubmittedSearch(nextSearch);
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [search]);

  const employeeData = employeeQuery.data;
  const totalPages = employeeData?.pagination.totalPages ?? 0;
  const firstItem =
    employeeData && employeeData.pagination.total > 0
      ? (employeeData.pagination.page - 1) * employeeData.pagination.limit + 1
      : 0;
  const lastItem =
    employeeData && employeeData.pagination.total > 0
      ? Math.min(
          employeeData.pagination.page * employeeData.pagination.limit,
          employeeData.pagination.total,
        )
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Link
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href="/admin/employees/new"
          >
            Add employee
          </Link>
        }
        description="Search and review employee accounts."
        title="Employees"
      />

      <section
        aria-label="Employee filters"
        className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-card sm:flex-row sm:items-end"
      >
        <div className="min-w-0 flex-1 space-y-2">
          <label
            className="text-sm font-medium text-foreground"
            htmlFor="employee-search"
          >
            Search by name
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="Search employees"
              autoComplete="off"
              className="pl-9"
              id="employee-search"
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Search employee names"
              type="search"
              value={search}
            />
          </div>
        </div>
        <div className="w-full space-y-2 sm:w-48">
          <label
            className="text-sm font-medium text-foreground"
            htmlFor="employee-status"
          >
            Employment status
          </label>
          <select
            className="h-10 w-full rounded-lg border border-input bg-surface px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            id="employee-status"
            onChange={(event) => {
              const nextStatus = event.currentTarget.value;
              if (isEmployeeStatusFilter(nextStatus)) {
                setPage(1);
                setStatus(nextStatus);
              }
            }}
            value={status}
          >
            <option value="all">All employees</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </section>

      {employeeQuery.isPending && (
        <LoadingState label="Loading employees" rows={4} />
      )}

      {employeeQuery.isError && !employeeData && (
        <ErrorState
          description={getErrorMessage(employeeQuery.error)}
          onRetry={() => void employeeQuery.refetch()}
          title="Could not load employees"
        />
      )}

      {employeeQuery.isError && employeeData && (
        <ErrorState
          description={getErrorMessage(employeeQuery.error)}
          onRetry={() => void employeeQuery.refetch()}
          title="Could not refresh employees"
        />
      )}

      {employeeData && employeeData.employees.length === 0 && (
        <EmptyState
          description={
            submittedSearch.length > 0
              ? "Try a different name or change the employment status filter."
              : "Employee accounts will appear here after they are created."
          }
          title={
            submittedSearch.length > 0
              ? "No employees match your search"
              : "No employees found"
          }
        />
      )}

      {employeeData && employeeData.employees.length > 0 && (
        <section
          aria-label="Employee results"
          className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
        >
          <Table aria-label="Employee directory">
            <TableCaption>
              Showing {firstItem}-{lastItem} of {employeeData.pagination.total}{" "}
              employees
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Name</TableHead>
                <TableHead scope="col">Employee ID</TableHead>
                <TableHead scope="col">Email</TableHead>
                <TableHead scope="col">Department</TableHead>
                <TableHead scope="col">Designation</TableHead>
                <TableHead scope="col">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employeeData.employees.map((employee) => (
                <TableRow key={employee.id}>
                  <TableCell className="font-medium text-main-text">
                    <Link
                      className="text-primary underline-offset-4 hover:underline"
                      href={`/admin/employees/${encodeURIComponent(employee.id)}`}
                    >
                      {employee.fullName}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {getOptionalValue(employee.employeeCode)}
                  </TableCell>
                  <TableCell>{employee.email}</TableCell>
                  <TableCell>{getOptionalValue(employee.department)}</TableCell>
                  <TableCell>
                    {getOptionalValue(employee.designation)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      label={employee.isActive ? "Active" : "Inactive"}
                      status={employee.isActive ? "active" : "inactive"}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {totalPages > 1 && (
            <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p
                aria-live="polite"
                className="text-sm text-secondary-text"
                role="status"
              >
                Page {employeeData.pagination.page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  disabled={employeeData.pagination.page <= 1}
                  onClick={() =>
                    setPage((currentPage) => Math.max(1, currentPage - 1))
                  }
                  size="sm"
                  variant="outline"
                >
                  Previous page
                </Button>
                <Button
                  disabled={employeeData.pagination.page >= totalPages}
                  onClick={() => setPage((currentPage) => currentPage + 1)}
                  size="sm"
                  variant="outline"
                >
                  Next page
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
