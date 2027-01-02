export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    session: () => ["auth", "session"] as const,
  },
  employees: {
    all: ["employees"] as const,
    lists: () => ["employees", "list"] as const,
    list: (filters: {
      search?: string;
      status?: "active" | "inactive" | "all";
      page: number;
      limit: number;
    }) => ["employees", "list", filters] as const,
    details: () => ["employees", "detail"] as const,
    detail: (employeeId: string) =>
      ["employees", "detail", employeeId] as const,
  },
  attendance: {
    all: ["attendance"] as const,
    today: () => ["attendance", "today"] as const,
    history: (filters: {
      page: number;
      limit: number;
      from?: string;
      to?: string;
    }) => ["attendance", "history", filters] as const,
  },
  reports: {
    all: ["reports"] as const,
    monthly: (employeeId: string, month: string) =>
      ["reports", "monthly", employeeId, month] as const,
  },
} as const;
