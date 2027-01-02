import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EmptyState } from "../components/empty-state";
import { ErrorState } from "../components/error-state";
import { LoadingState } from "../components/loading-state";
import { PageHeader } from "../components/page-header";
import { StatusBadge } from "../components/status-badge";

describe("shared UI states", () => {
  it("renders a page header with title and description", () => {
    const markup = renderToStaticMarkup(
      <PageHeader title="Employees" description="Manage employee accounts" />,
    );

    expect(markup).toContain("<h1");
    expect(markup).toContain("Employees");
    expect(markup).toContain("Manage employee accounts");
  });

  it("renders loading and empty states", () => {
    const loading = renderToStaticMarkup(
      <LoadingState label="Loading employees" rows={2} />,
    );
    const empty = renderToStaticMarkup(
      <EmptyState
        title="No employees"
        description="Create your first employee"
      />,
    );

    expect(loading).toContain('role="status"');
    expect(loading).toContain("Loading employees");
    expect(empty).toContain("No employees");
  });

  it("renders an accessible error state with retry", () => {
    const retry = vi.fn();
    const markup = renderToStaticMarkup(
      <ErrorState
        title="Could not load"
        description="Try the request again"
        onRetry={retry}
      />,
    );

    expect(markup).toContain('role="alert"');
    expect(markup).toContain("Could not load");
    expect(markup).toContain("Retry");
  });

  it("renders status text without relying on colour alone", () => {
    const markup = renderToStaticMarkup(
      <StatusBadge status="in-progress" label="In progress" />,
    );

    expect(markup).toContain("In progress");
    expect(markup).toContain("Status: In progress");
  });
});
