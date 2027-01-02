"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ErrorState } from "../../components/error-state";
import { LoadingState } from "../../components/loading-state";
import { RoleApplicationShell } from "../../components/layout/role-application-shell";
import { useSession } from "../../hooks/use-session";
import type { UserRole } from "../../lib/auth-api";
import { getRoleRedirectDestination } from "./role-policy";

interface RoleGuardProps {
  role: UserRole;
  children: ReactNode;
}

export function RoleGuard({ role, children }: RoleGuardProps) {
  const router = useRouter();
  const session = useSession();
  const user = session.status === "authenticated" ? session.user : null;
  const redirectDestination =
    user === null ? null : getRoleRedirectDestination(user, role);

  useEffect(() => {
    if (session.status === "unauthenticated") {
      router.replace("/login");
    } else if (redirectDestination !== null) {
      router.replace(redirectDestination);
    }
  }, [redirectDestination, router, session.status]);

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
    user === null ||
    redirectDestination !== null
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
    <RoleApplicationShell role={role} user={user}>
      {children}
    </RoleApplicationShell>
  );
}
