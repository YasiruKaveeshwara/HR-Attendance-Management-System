"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { ErrorState } from "../../../components/error-state";
import { LoadingState } from "../../../components/loading-state";
import { useSession } from "../../../hooks/use-session";
import { LoginForm } from "../../../features/auth/login-form";
import { getPostLoginDestination } from "../../../features/auth/login-destination";

export default function LoginPage() {
  const router = useRouter();
  const session = useSession();
  const user = session.status === "authenticated" ? session.user : null;

  useEffect(() => {
    if (user !== null) {
      router.replace(getPostLoginDestination(user));
    }
  }, [router, user]);

  if (session.status === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-app-background px-4 py-10">
        <div className="w-full max-w-lg">
          <ErrorState
            description="We could not verify your session. Try again."
            onRetry={session.retry}
            title="Unable to verify your account"
          />
        </div>
      </main>
    );
  }

  if (session.status === "unauthenticated") {
    return <LoginForm />;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-app-background px-4 py-10">
      <div className="w-full max-w-lg">
        <LoadingState label="Checking your account" rows={1} />
      </div>
    </main>
  );
}
