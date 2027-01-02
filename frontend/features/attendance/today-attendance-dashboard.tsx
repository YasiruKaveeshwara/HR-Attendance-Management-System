"use client";

import { useEffect, useState } from "react";
import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { PageHeader } from "../../components/page-header";
import { StatusBadge } from "../../components/status-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { ApiError } from "../../lib/api";
import { CheckInAction } from "./check-in-action";
import { CheckOutAction } from "./check-out-action";
import type { TodayAttendanceSession } from "./attendance-api";
import { useTodayAttendance } from "./use-today-attendance";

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

const formatElapsedTime = (elapsedMs: number): string => {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
};

const getErrorMessage = (error: Error): string =>
  error instanceof ApiError
    ? error.message
    : "Today's attendance could not be loaded. Please try again.";

function SessionTime({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm font-medium text-secondary-text">{label}</dt>
      <dd className="text-sm text-main-text">{formatUtcDateTime(value)}</dd>
    </div>
  );
}

function CompletedSessionCard({
  session,
  index,
}: {
  session: TodayAttendanceSession;
  index: number;
}) {
  return (
    <Card className="border border-border shadow-card">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-base">Session {index + 1}</CardTitle>
          <CardDescription>Completed</CardDescription>
        </div>
        <StatusBadge label="Completed" status="completed" />
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-3">
          <SessionTime label="Check-in" value={session.checkInAt} />
          {session.checkOutAt && (
            <SessionTime label="Check-out" value={session.checkOutAt} />
          )}
          <div className="space-y-1">
            <dt className="text-sm font-medium text-secondary-text">
              Session duration
            </dt>
            <dd className="text-sm text-main-text">
              {formatDuration(session.durationMs)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function ActiveSessionCard({ session }: { session: TodayAttendanceSession }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const updateNow = () => setNow(Date.now());
    updateNow();
    const intervalId = window.setInterval(updateNow, 1000);

    return () => window.clearInterval(intervalId);
  }, [session.id]);

  const elapsedMs = now - new Date(session.checkInAt).getTime();

  return (
    <Card className="border border-primary/30 bg-primary/5 shadow-card">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-base">Current session</CardTitle>
          <CardDescription>Check-in recorded</CardDescription>
        </div>
        <StatusBadge label="In progress" status="in-progress" />
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2">
          <SessionTime label="Check-in" value={session.checkInAt} />
          <div className="space-y-1">
            <dt className="text-sm font-medium text-secondary-text">
              Elapsed time
            </dt>
            <dd
              aria-label="Elapsed session time"
              className="font-mono text-lg font-semibold text-main-text"
              role="timer"
            >
              {formatElapsedTime(elapsedMs)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

export function TodayAttendanceDashboard() {
  const attendanceQuery = useTodayAttendance();

  return (
    <div className="space-y-6">
      <PageHeader
        description="Review your attendance activity for the organization's work date."
        title="Attendance"
      />

      {attendanceQuery.isPending && (
        <LoadingState label="Loading today's attendance" rows={4} />
      )}

      {attendanceQuery.isError && (
        <ErrorState
          description={getErrorMessage(attendanceQuery.error)}
          onRetry={() => void attendanceQuery.refetch()}
          title="Could not load today's attendance"
        />
      )}

      {attendanceQuery.data && (
        <>
          <section
            aria-label="Daily attendance summary"
            className="grid gap-4 sm:grid-cols-2"
          >
            <Card className="border border-border shadow-card">
              <CardHeader>
                <CardDescription>Organization work date</CardDescription>
                <CardTitle>{attendanceQuery.data.date}</CardTitle>
              </CardHeader>
            </Card>
            <Card className="border border-border shadow-card">
              <CardHeader>
                <CardDescription>Completed time today</CardDescription>
                <CardTitle>
                  {formatDuration(attendanceQuery.data.completedTotalMs)}
                </CardTitle>
              </CardHeader>
            </Card>
          </section>

          <p className="text-sm text-secondary-text">
            Check-in and check-out times are displayed in UTC.
          </p>

          <CheckInAction
            canCheckIn={attendanceQuery.data.activeSession === null}
          />

          {attendanceQuery.data.activeSession && (
            <ActiveSessionCard session={attendanceQuery.data.activeSession} />
          )}
          <CheckOutAction
            active={attendanceQuery.data.activeSession !== null}
          />

          {attendanceQuery.data.completedSessions.length > 0 ? (
            <section aria-label="Completed sessions" className="space-y-4">
              <h2 className="text-lg font-semibold text-main-text">
                Completed sessions
              </h2>
              {attendanceQuery.data.completedSessions.map((session, index) => (
                <CompletedSessionCard
                  index={index}
                  key={session.id}
                  session={session}
                />
              ))}
            </section>
          ) : !attendanceQuery.data.activeSession ? (
            <EmptyState
              description="No check-in activity has been recorded for this work date."
              title="No attendance sessions today"
            />
          ) : (
            <p className="text-sm text-secondary-text">
              No completed sessions yet.
            </p>
          )}
        </>
      )}
    </div>
  );
}
