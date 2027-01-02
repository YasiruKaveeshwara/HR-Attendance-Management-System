"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { useChangePassword, useSession } from "../../hooks/use-session";
import { ApiError } from "../../lib/api";
import { queryKeys } from "../../lib/query-keys";
import { getPostLoginDestination } from "./login-destination";
import {
  passwordChangeFormSchema,
  type PasswordChangeFormValues,
  type PasswordChangePayload,
} from "./password-change-schema";

const getPasswordChangeErrorMessage = (error: unknown): string =>
  error instanceof ApiError
    ? error.message
    : "Unable to update your password right now. Please try again.";

function PasswordChangeForm() {
  const queryClient = useQueryClient();
  const changePasswordMutation = useChangePassword();
  const {
    register,
    handleSubmit,
    clearErrors,
    setError,
    formState: { errors },
  } = useForm<PasswordChangeFormValues, undefined, PasswordChangePayload>({
    resolver: zodResolver(passwordChangeFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onSubmit = async (values: PasswordChangePayload) => {
    clearErrors("root.server");
    const passwords = {
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    };

    try {
      await changePasswordMutation.mutateAsync(passwords);
    } catch (error) {
      if (error instanceof ApiError && error.code === "UNAUTHORIZED") {
        const sessionKey = queryKeys.auth.session();
        queryClient.setQueryData(sessionKey, null);
        await queryClient.invalidateQueries({
          queryKey: sessionKey,
          refetchType: "none",
        });
        return;
      }

      setError("root.server", {
        type: "server",
        message: getPasswordChangeErrorMessage(error),
      });
    }
  };

  return (
    <Card className="w-full max-w-lg border border-border shadow-card">
      <CardHeader className="items-center gap-3 pb-5 text-center">
        <div
          aria-hidden="true"
          className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"
        >
          <LockKeyhole className="size-5" />
        </div>
        <div className="space-y-1">
          <CardTitle className="text-2xl font-semibold">
            <h1>Change your password</h1>
          </CardTitle>
          <CardDescription>
            Set a new password before continuing to your account.
          </CardDescription>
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
              <AlertDescription>{errors.root.server.message}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <label
              className="text-sm font-medium text-foreground"
              htmlFor="current-password"
            >
              Current password
            </label>
            <Input
              {...register("currentPassword")}
              autoComplete="current-password"
              aria-describedby={
                errors.currentPassword ? "current-password-error" : undefined
              }
              aria-invalid={Boolean(errors.currentPassword)}
              disabled={changePasswordMutation.isPending}
              id="current-password"
              type="password"
            />
            {errors.currentPassword && (
              <p
                className="text-sm text-destructive"
                id="current-password-error"
              >
                {errors.currentPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              className="text-sm font-medium text-foreground"
              htmlFor="new-password"
            >
              New password
            </label>
            <Input
              {...register("newPassword")}
              autoComplete="new-password"
              aria-describedby={
                errors.newPassword ? "new-password-error" : undefined
              }
              aria-invalid={Boolean(errors.newPassword)}
              disabled={changePasswordMutation.isPending}
              id="new-password"
              type="password"
            />
            {errors.newPassword && (
              <p className="text-sm text-destructive" id="new-password-error">
                {errors.newPassword.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label
              className="text-sm font-medium text-foreground"
              htmlFor="confirm-password"
            >
              Confirm new password
            </label>
            <Input
              {...register("confirmPassword")}
              autoComplete="new-password"
              aria-describedby={
                errors.confirmPassword ? "confirm-password-error" : undefined
              }
              aria-invalid={Boolean(errors.confirmPassword)}
              disabled={changePasswordMutation.isPending}
              id="confirm-password"
              type="password"
            />
            {errors.confirmPassword && (
              <p
                className="text-sm text-destructive"
                id="confirm-password-error"
              >
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <Button
            className="h-10 w-full"
            disabled={changePasswordMutation.isPending}
            type="submit"
          >
            {changePasswordMutation.isPending
              ? "Updating password..."
              : "Change password"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function PasswordChangePage() {
  const router = useRouter();
  const session = useSession();
  const user = session.status === "authenticated" ? session.user : null;

  useEffect(() => {
    if (session.status === "unauthenticated") {
      router.replace("/login");
    } else if (user !== null && !user.mustChangePassword) {
      router.replace(getPostLoginDestination(user));
    }
  }, [router, session.status, user]);

  if (session.status === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-app-background px-4 py-10">
        <div className="w-full max-w-lg">
          <ErrorState
            description="We could not verify your session. Try again or sign in again."
            onRetry={session.retry}
            title="Unable to verify your account"
          />
        </div>
      </main>
    );
  }

  if (
    session.status === "loading" ||
    session.status === "unauthenticated" ||
    (user !== null && !user.mustChangePassword)
  ) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-app-background px-4 py-10">
        <div className="w-full max-w-lg">
          <LoadingState label="Checking your account" rows={1} />
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-app-background px-4 py-10">
      <PasswordChangeForm />
    </main>
  );
}
