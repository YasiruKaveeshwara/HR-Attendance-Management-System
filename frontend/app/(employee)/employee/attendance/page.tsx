import { EmptyState } from "../../../../components/empty-state";
import { PageHeader } from "../../../../components/page-header";

export default function EmployeeAttendancePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        description="Review your current work session and daily attendance."
        title="Attendance"
      />
      <EmptyState
        description="Check-in, check-out, and today's session details will be added in the attendance workflow."
        title="Attendance tools are coming next"
      />
    </div>
  );
}
