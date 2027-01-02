"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { useForm } from "react-hook-form";
import { Copy } from "lucide-react";
import { ApiError } from "../../lib/api";
import { PageHeader } from "../../components/page-header";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { useCreateEmployee } from "./use-employee-list";
import type { CreatedEmployee } from "./employee-api";
import {
  employeeCreateSchema,
  type EmployeeCreateFormValues,
  type EmployeeCreatePayload,
} from "./employee-create-schema";

const defaultValues: EmployeeCreateFormValues = {
  fullName: "",
  email: "",
  phone: "",
  department: "",
  designation: "",
};

const getCreateErrorMessage = (error: unknown): string =>
  error instanceof ApiError
    ? error.message
    : "Unable to create the employee account. Please try again.";

function EmployeeField({
  error,
  id,
  label,
  ...inputProps
}: {
  error?: string;
  id: string;
  label: string;
} & Omit<
  ComponentProps<typeof Input>,
  "id" | "aria-invalid" | "aria-describedby"
>) {
  const errorId = `${id}-error`;

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-foreground" htmlFor={id}>
        {label}
      </label>
      <Input
        {...inputProps}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        id={id}
      />
      {error && (
        <p className="text-sm text-destructive" id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}

function OneTimeCredentialDialog({
  employee,
  onClose,
}: {
  employee: CreatedEmployee;
  onClose: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const copyCredentials = async () => {
    try {
      await navigator.clipboard.writeText(
        [
          `Employee ID: ${employee.employeeCode}`,
          `Email: ${employee.email}`,
          `Temporary password: ${employee.temporaryPassword}`,
        ].join("\n"),
      );
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Employee account created</DialogTitle>
          <DialogDescription>
            This password is shown only once. Share these credentials securely
            with the employee; after closing this dialog, they cannot be
            retrieved again.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 rounded-lg border border-border bg-surface p-4">
          <div>
            <dt className="text-xs font-medium text-secondary-text">
              Employee ID
            </dt>
            <dd className="font-mono text-sm text-main-text">
              {employee.employeeCode}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-secondary-text">Email</dt>
            <dd className="break-all text-sm text-main-text">
              {employee.email}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-secondary-text">
              Temporary password
            </dt>
            <dd className="break-all font-mono text-sm text-main-text">
              {employee.temporaryPassword}
            </dd>
          </div>
        </dl>
        <p aria-live="polite" className="min-h-5 text-sm text-secondary-text">
          {copyStatus === "copied" && "Credentials copied to clipboard."}
          {copyStatus === "failed" &&
            "Could not copy credentials. You can select and copy them manually."}
        </p>
        <DialogFooter>
          <Button onClick={copyCredentials} type="button" variant="outline">
            <Copy aria-hidden="true" />
            Copy credentials
          </Button>
          <Button onClick={onClose} type="button">
            Close credentials
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EmployeeCreateForm() {
  const createMutation = useCreateEmployee();
  const [createdEmployee, setCreatedEmployee] =
    useState<CreatedEmployee | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    clearErrors,
    setError,
    formState: { errors },
  } = useForm<EmployeeCreateFormValues, undefined, EmployeeCreatePayload>({
    resolver: zodResolver(employeeCreateSchema),
    defaultValues,
  });

  const onSubmit = async (values: EmployeeCreatePayload) => {
    clearErrors("root.server");

    try {
      const employee = await createMutation.mutateAsync(values);
      setCreatedEmployee(employee);
      createMutation.reset();
      reset(defaultValues);
    } catch (error) {
      setError("root.server", {
        type: "server",
        message: getCreateErrorMessage(error),
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          createdEmployee === null ? (
            <Link
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              href="/admin/employees"
            >
              Back to employees
            </Link>
          ) : undefined
        }
        description="Create an employee account. A temporary password will be generated automatically."
        title="Add employee"
      />

      {createdEmployee !== null && (
        <OneTimeCredentialDialog
          employee={createdEmployee}
          onClose={() => {
            setCreatedEmployee(null);
            createMutation.reset();
          }}
        />
      )}

      <Card className="max-w-3xl border border-border shadow-card">
        <CardHeader>
          <CardTitle>Employee details</CardTitle>
          <CardDescription>
            The employee will be asked to change their temporary password at
            first sign-in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-5"
            noValidate
            onSubmit={handleSubmit(onSubmit)}
          >
            {errors.root?.server?.message && (
              <Alert variant="destructive">
                <AlertDescription>
                  {errors.root.server.message}
                </AlertDescription>
              </Alert>
            )}

            <fieldset
              className="grid gap-5 sm:grid-cols-2"
              disabled={createMutation.isPending}
            >
              <EmployeeField
                {...register("fullName")}
                autoComplete="name"
                error={errors.fullName?.message}
                id="employee-full-name"
                label="Full name"
              />
              <EmployeeField
                {...register("email")}
                autoComplete="email"
                error={errors.email?.message}
                id="employee-email"
                label="Work email"
                type="email"
              />
              <EmployeeField
                {...register("phone")}
                autoComplete="tel"
                error={errors.phone?.message}
                id="employee-phone"
                label="Phone number (optional)"
                type="tel"
              />
              <EmployeeField
                {...register("department")}
                autoComplete="organization"
                error={errors.department?.message}
                id="employee-department"
                label="Department"
              />
              <EmployeeField
                {...register("designation")}
                autoComplete="organization-title"
                error={errors.designation?.message}
                id="employee-designation"
                label="Designation"
              />
            </fieldset>

            <Button
              className="h-10 w-full sm:w-auto"
              disabled={createMutation.isPending}
              type="submit"
            >
              {createMutation.isPending
                ? "Creating employee..."
                : "Create employee"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
