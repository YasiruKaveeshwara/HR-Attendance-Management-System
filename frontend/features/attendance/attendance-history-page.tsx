"use client";

import { useState } from "react";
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
import type { AttendanceHistoryItem } from "./attendance-api";
import { useAttendanceHistory } from "./use-attendance-history";

const PAGE_SIZE = 20;

const formatDuration = (durationMs: number): string => {
  const totalMinutes = Math.floor(durationMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
};

const formatUtcDateTime = (dateTime: string): string =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(dateTime));

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "Attendance history could not be loaded. Please try again.";

function HistoryRow({ session }: { session: AttendanceHistoryItem }) {
  return (
    <TableRow>
      <TableCell>{formatUtcDateTime(session.checkInAt)}</TableCell>
      <TableCell>
        {session.checkOutAt
          ? formatUtcDateTime(session.checkOutAt)
          : "Not checked out"}
      </TableCell>
      <TableCell>
        {session.status === "COMPLETED"
          ? formatDuration(session.durationMs)
          : "In progress"}
      </TableCell>
      <TableCell>
        <StatusBadge
          label={session.status === "COMPLETED" ? "Completed" : "In progress"}
          status={session.status === "COMPLETED" ? "completed" : "in-progress"}
        />
      </TableCell>
    </TableRow>
  );
}

export function AttendanceHistoryPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [appliedFrom, setAppliedFrom] = useState<string | undefined>();
  const [appliedTo, setAppliedTo] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const rangeError =
    from && to && from > to
      ? "The from date must be on or before the to date."
      : "";

  const historyQuery = useAttendanceHistory({
    page,
    limit: PAGE_SIZE,
    from: appliedFrom,
    to: appliedTo,
  });

  const applyFilters = () => {
    if (rangeError) return;
    setPage(1);
    setAppliedFrom(from || undefined);
    setAppliedTo(to || undefined);
  };

  const clearFilters = () => {
    setFrom("");
    setTo("");
    setAppliedFrom(undefined);
    setAppliedTo(undefined);
    setPage(1);
  };

  const data = historyQuery.data;
  const totalPages = data?.pagination.totalPages ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        description="Review your previous check-in and check-out sessions."
        title="Attendance history"
      />

      <section
        aria-label="Attendance history filters"
        className="grid gap-4 rounded-xl border border-border bg-surface p-4 shadow-card sm:grid-cols-[1fr_1fr_auto]"
      >
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="history-from">
            From date
          </label>
          <Input
            id="history-from"
            onChange={(event) => setFrom(event.currentTarget.value)}
            type="date"
            value={from}
          />
        </div>
        <div className="space-y-2">
          <label className="text-sm font-medium" htmlFor="history-to">
            To date
          </label>
          <Input
            id="history-to"
            onChange={(event) => setTo(event.currentTarget.value)}
            type="date"
            value={to}
          />
        </div>
        <div className="flex items-end gap-2">
          <Button
            disabled={Boolean(rangeError)}
            onClick={applyFilters}
            type="button"
          >
            Apply
          </Button>
          <Button onClick={clearFilters} type="button" variant="outline">
            Clear
          </Button>
        </div>
        {rangeError && (
          <p className="text-sm text-destructive sm:col-span-3">{rangeError}</p>
        )}
      </section>

      {historyQuery.isPending && (
        <LoadingState label="Loading attendance history" rows={5} />
      )}

      {historyQuery.isError && (
        <ErrorState
          description={getErrorMessage(historyQuery.error)}
          onRetry={() => void historyQuery.refetch()}
          title="Could not load attendance history"
        />
      )}

      {data && data.sessions.length === 0 && (
        <EmptyState
          description="No attendance sessions match the selected date range."
          title="No attendance history found"
        />
      )}

      {data && data.sessions.length > 0 && (
        <section
          aria-label="Attendance history results"
          className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
        >
          <Table aria-label="Personal attendance history">
            <TableCaption>
              Showing page {data.pagination.page} of{" "}
              {data.pagination.totalPages} from {data.pagination.total} sessions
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
              {data.sessions.map((session) => (
                <HistoryRow key={session.id} session={session} />
              ))}
            </TableBody>
          </Table>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <Button
                disabled={data.pagination.page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                size="sm"
                variant="outline"
              >
                Previous page
              </Button>
              <p aria-live="polite" className="text-sm text-secondary-text">
                Page {data.pagination.page} of {totalPages}
              </p>
              <Button
                disabled={data.pagination.page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                size="sm"
                variant="outline"
              >
                Next page
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
