"use client";

import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { ApiError } from "../../lib/api";
import { useCheckIn } from "./use-check-in";

const getCheckInErrorMessage = (error: Error): string =>
  error instanceof ApiError && error.status === 409
    ? "An active attendance session already exists. Today's attendance has been refreshed."
    : error instanceof ApiError
      ? error.message
      : "Unable to check in. Please try again.";

export function CheckInAction({ canCheckIn }: { canCheckIn: boolean }) {
  const checkInMutation = useCheckIn();

  if (!canCheckIn && !checkInMutation.isSuccess && !checkInMutation.isError) {
    return null;
  }

  return (
    <div className="space-y-3">
      {canCheckIn && (
        <Button
          className="h-10 w-full sm:w-auto"
          disabled={checkInMutation.isPending}
          onClick={() => checkInMutation.mutate()}
          type="button"
        >
          {checkInMutation.isPending ? "Checking in..." : "Check in"}
        </Button>
      )}
      {checkInMutation.isSuccess && (
        <Alert className="border-success/30 bg-success/5">
          <AlertDescription>
            Check-in recorded. Today&apos;s attendance has been refreshed.
          </AlertDescription>
        </Alert>
      )}
      {checkInMutation.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {getCheckInErrorMessage(checkInMutation.error)}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
