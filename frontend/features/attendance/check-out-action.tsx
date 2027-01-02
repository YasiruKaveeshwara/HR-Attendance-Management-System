"use client";

import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { ApiError } from "../../lib/api";
import { useCheckOut } from "./use-check-out";

const formatDuration = (durationMs: number): string => {
  const totalMinutes = Math.floor(durationMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
};

const getCheckOutErrorMessage = (error: Error): string =>
  error instanceof ApiError && error.status === 409
    ? "No active attendance session exists. Today's attendance has been refreshed."
    : error instanceof ApiError
      ? error.message
      : "Unable to check out. Please try again.";

export function CheckOutAction({ active }: { active: boolean }) {
  const checkOutMutation = useCheckOut();

  if (!active && !checkOutMutation.isSuccess && !checkOutMutation.isError) {
    return null;
  }

  return (
    <div className="space-y-3">
      {active && (
        <Button
          className="h-10 w-full sm:w-auto"
          disabled={checkOutMutation.isPending}
          onClick={() => checkOutMutation.mutate()}
          type="button"
          variant="outline"
        >
          {checkOutMutation.isPending ? "Checking out..." : "Check out"}
        </Button>
      )}
      {checkOutMutation.isSuccess && (
        <Alert className="border-success/30 bg-success/5">
          <AlertDescription>
            Check-out recorded. Final session duration:{" "}
            {formatDuration(checkOutMutation.data.durationMs)}.
          </AlertDescription>
        </Alert>
      )}
      {checkOutMutation.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {getCheckOutErrorMessage(checkOutMutation.error)}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
