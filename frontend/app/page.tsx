import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-5 px-6 text-center">
      <h1 className="text-3xl font-semibold">LessTaxi HR &amp; Attendance</h1>
      <p className="text-muted-foreground">
        Sign in with your work account to continue.
      </p>
      <Link
        className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        href="/login"
      >
        Sign in
      </Link>
    </main>
  );
}
