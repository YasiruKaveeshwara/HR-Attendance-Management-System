import { Skeleton } from "./ui/skeleton";

interface LoadingStateProps {
  label?: string;
  rows?: number;
}

export function LoadingState({
  label = "Loading...",
  rows = 3,
}: LoadingStateProps) {
  return (
    <div
      className="space-y-3 rounded-lg border border-border bg-surface p-4"
      role="status"
      aria-label={label}
    >
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton
          key={index}
          className={index === 0 ? "h-5 w-1/3" : "h-10 w-full"}
        />
      ))}
    </div>
  );
}
