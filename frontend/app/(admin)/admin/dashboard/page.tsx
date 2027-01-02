import { PageHeader } from "../../../../components/page-header";

export default function AdminDashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        description="Manage employee accounts and review attendance reports."
        title="Administrator dashboard"
      />
      <section
        aria-labelledby="admin-dashboard-overview"
        className="rounded-xl border border-border bg-surface p-5 shadow-card sm:p-6"
      >
        <h2
          className="text-lg font-semibold text-main-text"
          id="admin-dashboard-overview"
        >
          Welcome to your workspace
        </h2>
        <p className="mt-2 text-sm text-secondary-text">
          Use the navigation to manage employee accounts and review attendance.
        </p>
      </section>
    </div>
  );
}
