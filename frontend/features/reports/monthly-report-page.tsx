"use client";

import { useState } from "react";
import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { ApiError } from "../../lib/api";
import { StatusBadge } from "../../components/status-badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import { ReportFilters } from "./report-filters";
import {
  useMonthlyReport,
  type MonthlyReportSelection,
} from "./use-monthly-report";

const formatDuration = (durationMs: number): string => {
  const totalMinutes = Math.floor(durationMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
};

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "The monthly report could not be loaded. Please try again.";

const formatUtcDateTime = (dateTime: string): string =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(dateTime));

export function MonthlyReportPage() {
  const [selection, setSelection] = useState<MonthlyReportSelection | null>(
    null,
  );
  const reportQuery = useMonthlyReport(selection);

  return (
    <div className="space-y-6">
      <ReportFilters onSelectionChange={setSelection} />

      {selection && reportQuery.isPending && (
        <LoadingState label="Loading monthly attendance report" rows={4} />
      )}

      {selection && reportQuery.isError && (
        <ErrorState
          description={getErrorMessage(reportQuery.error)}
          onRetry={() => void reportQuery.refetch()}
          title="Could not load monthly report"
        />
      )}

      {selection && reportQuery.data && reportQuery.data.days.length === 0 && (
        <EmptyState
          description="No attendance sessions were recorded for the selected employee and month."
          title="No report data found"
        />
      )}

      {selection && reportQuery.data && reportQuery.data.days.length > 0 && (
        <section aria-label="Monthly attendance report" className="space-y-4">
          <div className="rounded-xl border border-border bg-surface p-4 shadow-card">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <h2 className="text-lg font-semibold text-main-text">
                {reportQuery.data.employee.fullName}
              </h2>
              <StatusBadge
                label={
                  reportQuery.data.employee.isActive ? "Active" : "Inactive"
                }
                status={
                  reportQuery.data.employee.isActive ? "active" : "inactive"
                }
              />
            </div>
            <p className="mt-1 text-sm text-secondary-text">
              {reportQuery.data.employee.employeeCode ?? "No employee code"} ·{" "}
              {reportQuery.data.month}
            </p>
            <p className="mt-3 text-sm text-main-text">
              Monthly completed time:{" "}
              <strong>{formatDuration(reportQuery.data.monthlyTotalMs)}</strong>
            </p>
            <p className="mt-1 text-xs text-secondary-text">
              Report timezone: {reportQuery.data.timezone}
            </p>
          </div>

          {reportQuery.data.days.map((day) => (
            <section
              aria-label={`Attendance for ${day.date}`}
              className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
              key={day.date}
            >
              <div className="flex flex-col gap-1 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="font-medium text-main-text">{day.date}</h3>
                <p className="text-sm text-secondary-text">
                  Daily completed time:{" "}
                  <strong className="text-main-text">
                    {formatDuration(day.completedTotalMs)}
                  </strong>
                </p>
              </div>
              <Table
                aria-label={`Sessions for ${day.date}`}
                className="min-w-[640px]"
              >
                <TableCaption>
                  Completed and active attendance sessions for {day.date}
                </TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Check-in</TableHead>
                    <TableHead scope="col">Check-out</TableHead>
                    <TableHead scope="col">Duration</TableHead>
                    <TableHead scope="col">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {day.sessions.map((session) => (
                    <TableRow key={session.id}>
                      <TableCell>
                        {formatUtcDateTime(session.checkInAt)}
                      </TableCell>
                      <TableCell>
                        {session.checkOutAt
                          ? formatUtcDateTime(session.checkOutAt)
                          : "In progress"}
                      </TableCell>
                      <TableCell>
                        {session.durationMs === null
                          ? "In progress"
                          : formatDuration(session.durationMs)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          label={
                            session.status === "COMPLETED"
                              ? "Completed"
                              : "In progress"
                          }
                          status={
                            session.status === "COMPLETED"
                              ? "completed"
                              : "in-progress"
                          }
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
          ))}
        </section>
      )}
    </div>
  );
}
