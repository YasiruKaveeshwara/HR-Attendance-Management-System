import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <section
      className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center"
      aria-label={title}
    >
      <h2 className="text-base font-semibold text-main-text">{title}</h2>
      {description ? (
        <p className="mt-2 max-w-md text-sm text-secondary-text">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </section>
  );
}
