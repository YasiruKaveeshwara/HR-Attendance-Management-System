"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, type ComponentProps } from "react";
import { useForm } from "react-hook-form";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { PageHeader } from "../../components/page-header";
import { StatusBadge } from "../../components/status-badge";
import { ApiError } from "../../lib/api";
import type { EmployeeProfile, UpdateEmployeeInput } from "./employee-api";
import {
  employeeCreateSchema,
  type EmployeeCreatePayload,
  type EmployeeCreateFormValues,
} from "./employee-create-schema";
import { useUpdateEmployee } from "./use-update-employee";

const getDefaultValues = (
  employee: EmployeeProfile,
): EmployeeCreateFormValues => ({
  fullName: employee.fullName,
  email: employee.email,
  phone: employee.phone ?? "",
  department: employee.department ?? "",
  designation: employee.designation ?? "",
});

const getUpdateErrorMessage = (error: unknown): string =>
  error instanceof ApiError
    ? error.message
    : "Unable to update the employee. Please try again.";

function EmployeeEditField({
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

const getChangedFields = (
  values: EmployeeCreatePayload,
  employee: EmployeeProfile,
): UpdateEmployeeInput => {
  const changes: UpdateEmployeeInput = {};
  const phone = values.phone ?? "";

  if (values.fullName !== employee.fullName) changes.fullName = values.fullName;
  if (values.email !== employee.email) changes.email = values.email;
  if (phone !== (employee.phone ?? "") && phone.length > 0) {
    changes.phone = phone;
  }
  if (values.department !== (employee.department ?? "")) {
    changes.department = values.department;
  }
  if (values.designation !== (employee.designation ?? "")) {
    changes.designation = values.designation;
  }

  return changes;
};

export function EmployeeEditForm({ employee }: { employee: EmployeeProfile }) {
  const updateMutation = useUpdateEmployee();
  const [saved, setSaved] = useState(false);
  const defaultValues = getDefaultValues(employee);
  const {
    register,
    handleSubmit,
    reset,
    clearErrors,
    setError,
    formState: { errors, isDirty },
  } = useForm<
    EmployeeCreateFormValues,
    undefined,
    EmployeeCreatePayload
  >({
    resolver: zodResolver(employeeCreateSchema),
    defaultValues,
  });

  const onSubmit = async (values: EmployeeCreatePayload) => {
    clearErrors("root.server");
    setSaved(false);

    if (employee.phone && !values.phone) {
      setError("phone", {
        type: "validate",
        message: "Enter a replacement phone number; an existing number cannot be cleared.",
      });
      return;
    }

    const changes = getChangedFields(values, employee);
    if (Object.keys(changes).length === 0) {
      reset(defaultValues);
      setSaved(true);
      return;
    }

    try {
      await updateMutation.mutateAsync({
        employeeId: employee.id,
        input: changes,
      });
      const updatedValues = {
        ...values,
        phone: values.phone ?? "",
      };
      reset(updatedValues);
      setSaved(true);
    } catch (error) {
      setError("root.server", {
        type: "server",
        message: getUpdateErrorMessage(error),
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Link
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            href={`/admin/employees/${encodeURIComponent(employee.id)}`}
          >
            Cancel
          </Link>
        }
        description="Update contact and employment details. Employee ID and account security settings cannot be changed here."
        title="Edit employee"
      />

      {saved && (
        <Alert className="border-success/30 bg-success/5">
          <AlertTitle>Employee details updated</AlertTitle>
          <AlertDescription>
            The profile and employee directory have been refreshed.
          </AlertDescription>
        </Alert>
      )}

      <Card className="max-w-3xl border border-border shadow-card">
        <CardHeader>
          <CardTitle>{employee.fullName}</CardTitle>
          <div className="flex flex-wrap items-center gap-3 text-sm text-secondary-text">
            <p>
              <span>Employee ID: </span>
              <span className="font-mono text-main-text">
                {employee.employeeCode ?? "Not provided"}
              </span>
            </p>
            <StatusBadge
              label={employee.isActive ? "Active" : "Inactive"}
              status={employee.isActive ? "active" : "inactive"}
            />
          </div>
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
              disabled={updateMutation.isPending}
            >
              <EmployeeEditField
                {...register("fullName")}
                autoComplete="name"
                error={errors.fullName?.message}
                id="employee-edit-full-name"
                label="Full name"
              />
              <EmployeeEditField
                {...register("email")}
                autoComplete="email"
                error={errors.email?.message}
                id="employee-edit-email"
                label="Work email"
                type="email"
              />
              <EmployeeEditField
                {...register("phone")}
                autoComplete="tel"
                error={errors.phone?.message}
                id="employee-edit-phone"
                label="Phone number (optional)"
                type="tel"
              />
              <EmployeeEditField
                {...register("department")}
                autoComplete="organization"
                error={errors.department?.message}
                id="employee-edit-department"
                label="Department"
              />
              <EmployeeEditField
                {...register("designation")}
                autoComplete="organization-title"
                error={errors.designation?.message}
                id="employee-edit-designation"
                label="Designation"
              />
            </fieldset>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                className="h-10 w-full sm:w-auto"
                disabled={!isDirty || updateMutation.isPending}
                type="submit"
              >
                {updateMutation.isPending ? "Saving changes..." : "Save changes"}
              </Button>
              <Button
                className="h-10 w-full sm:w-auto"
                disabled={!isDirty || updateMutation.isPending}
                onClick={() => {
                  reset(defaultValues);
                  clearErrors();
                  setSaved(false);
                }}
                type="button"
                variant="outline"
              >
                Reset changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
