"use client";

import { useState } from "react";
import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { ApiError } from "../../lib/api";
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
        <section
          aria-label="Monthly attendance report"
          className="rounded-xl border border-border bg-surface p-4 shadow-card"
        >
          <h2 className="text-lg font-semibold text-main-text">
            {reportQuery.data.employee.fullName}
          </h2>
          <p className="mt-1 text-sm text-secondary-text">
            {reportQuery.data.employee.employeeCode ?? "No employee code"} ·{" "}
            {reportQuery.data.month}
          </p>
          <p className="mt-3 text-sm text-main-text">
            Monthly completed time:{" "}
            <strong>{formatDuration(reportQuery.data.monthlyTotalMs)}</strong>
          </p>
        </section>
      )}
    </div>
  );
}
