import { apiRequest } from "../../lib/api";

export type EmployeeStatusFilter = "active" | "inactive" | "all";

export interface EmployeeListFilters {
  search: string;
  status: EmployeeStatusFilter;
  page: number;
  limit: number;
}

export interface EmployeeListItem {
  id: string;
  employeeCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: "EMPLOYEE";
  isActive: boolean;
  mustChangePassword: boolean;
}

export interface EmployeeListResult {
  employees: EmployeeListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export const listEmployees = (
  filters: EmployeeListFilters,
): Promise<EmployeeListResult> => {
  const searchParams = new URLSearchParams({
    status: filters.status,
    page: String(filters.page),
    limit: String(filters.limit),
  });
  if (filters.search.length > 0) {
    searchParams.set("search", filters.search);
  }

  return apiRequest(`/admin/employees?${searchParams.toString()}`);
};
