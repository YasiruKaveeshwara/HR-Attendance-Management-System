"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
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
import { ApiError } from "../../lib/api";
import { useLogin } from "../../hooks/use-session";
import {
  loginFormSchema,
  type LoginFormValues,
  type LoginPayload,
} from "./login-form-schema";
import { getPostLoginDestination } from "./login-destination";

const getLoginErrorMessage = (error: unknown): string =>
  error instanceof ApiError
    ? error.message
    : "Unable to sign in right now. Please try again.";

export function LoginForm() {
  const router = useRouter();
  const loginMutation = useLogin();
  const {
    register,
    handleSubmit,
    clearErrors,
    setError,
    formState: { errors },
  } = useForm<LoginFormValues, undefined, LoginPayload>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginPayload) => {
    clearErrors("root.server");

    try {
      const user = await loginMutation.mutateAsync(values);
      router.replace(getPostLoginDestination(user));
    } catch (error) {
      setError("root.server", {
        type: "server",
        message: getLoginErrorMessage(error),
      });
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-app-background px-4 py-10">
      <Card className="w-full max-w-md border border-border shadow-card">
        <CardHeader className="items-center gap-3 pb-5 text-center">
          <div
            aria-hidden="true"
            className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm"
          >
            <LockKeyhole className="size-5" />
          </div>
          <div className="space-y-1">
            <CardTitle className="text-2xl font-semibold">
              Sign in to your account
            </CardTitle>
            <CardDescription>
              Use your work account to access HR &amp; Attendance.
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
                <AlertDescription>
                  {errors.root.server.message}
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <label
                className="text-sm font-medium text-foreground"
                htmlFor="email"
              >
                Work email
              </label>
              <Input
                {...register("email")}
                autoComplete="username"
                aria-describedby={errors.email ? "email-error" : undefined}
                aria-invalid={Boolean(errors.email)}
                autoCapitalize="none"
                id="email"
                placeholder="name@company.com"
                type="email"
              />
              {errors.email && (
                <p className="text-sm text-destructive" id="email-error">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label
                className="text-sm font-medium text-foreground"
                htmlFor="password"
              >
                Password
              </label>
              <Input
                {...register("password")}
                autoComplete="current-password"
                aria-describedby={
                  errors.password ? "password-error" : undefined
                }
                aria-invalid={Boolean(errors.password)}
                id="password"
                placeholder="Enter your password"
                type="password"
              />
              {errors.password && (
                <p className="text-sm text-destructive" id="password-error">
                  {errors.password.message}
                </p>
              )}
            </div>

            <Button
              className="h-10 w-full"
              disabled={loginMutation.isPending}
              type="submit"
            >
              {loginMutation.isPending && (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              )}
              {loginMutation.isPending ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
