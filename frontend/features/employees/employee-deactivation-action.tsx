"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { ApiError } from "../../lib/api";
import type { EmployeeProfile } from "./employee-api";
import { useDeactivateEmployee } from "./use-deactivate-employee";

const getDeactivationErrorMessage = (error: Error): string =>
  error instanceof ApiError && error.status === 409
    ? "This employee has an active attendance session. They must check out before the account can be deactivated."
    : error instanceof ApiError
      ? error.message
      : "Unable to deactivate this employee. Please try again.";

export function EmployeeDeactivationAction({
  employee,
}: {
  employee: EmployeeProfile;
}) {
  const [open, setOpen] = useState(false);
  const mutation = useDeactivateEmployee();

  const changeOpen = (nextOpen: boolean) => {
    if (!nextOpen && mutation.isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) mutation.reset();
  };

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        type="button"
        variant="destructive"
      >
        Deactivate employee
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent showCloseButton={!mutation.isPending}>
          <DialogHeader>
            <DialogTitle>Deactivate employee account?</DialogTitle>
            <DialogDescription>
              This disables <strong>{employee.fullName}</strong>&apos;s account
              and prevents sign-in. Their attendance history will be retained.
            </DialogDescription>
          </DialogHeader>

          {mutation.isError && (
            <Alert variant="destructive">
              <AlertDescription>
                {getDeactivationErrorMessage(mutation.error)}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button
              disabled={mutation.isPending}
              onClick={() => changeOpen(false)}
              type="button"
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              disabled={mutation.isPending}
              onClick={() => {
                mutation.mutate(employee.id, {
                  onSuccess: () => changeOpen(false),
                });
              }}
              type="button"
              variant="destructive"
            >
              {mutation.isPending
                ? "Deactivating..."
                : "Confirm deactivation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
