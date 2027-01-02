import { Badge } from "./ui/badge";

export type StatusBadgeKind =
  | "active"
  | "inactive"
  | "completed"
  | "in-progress"
  | "success"
  | "warning"
  | "danger";

const statusStyles: Record<StatusBadgeKind, string> = {
  active: "bg-success/10 text-success border-success/20",
  inactive: "bg-muted text-secondary-text border-border",
  completed: "bg-success/10 text-success border-success/20",
  "in-progress": "bg-warning/10 text-warning border-warning/20",
  success: "bg-success/10 text-success border-success/20",
  warning: "bg-warning/10 text-warning border-warning/20",
  danger: "bg-danger/10 text-danger border-danger/20",
};

interface StatusBadgeProps {
  status: StatusBadgeKind;
  label: string;
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={statusStyles[status]}
      aria-label={`Status: ${label}`}
    >
      {label}
    </Badge>
  );
}
