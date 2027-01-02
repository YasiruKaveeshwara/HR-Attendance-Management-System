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

export interface EmployeeProfile {
  id: string;
  employeeCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: "EMPLOYEE";
  isActive: boolean;
}

export interface CreateEmployeeInput {
  fullName: string;
  email: string;
  phone?: string;
  department: string;
  designation: string;
}

export interface CreatedEmployee extends EmployeeListItem {
  employeeCode: string;
  department: string;
  designation: string;
  temporaryPassword: string;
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

export const getEmployeeProfile = (
  employeeId: string,
): Promise<EmployeeProfile> =>
  apiRequest(`/admin/employees/${encodeURIComponent(employeeId)}`);

export const createEmployee = (
  input: CreateEmployeeInput,
): Promise<CreatedEmployee> =>
  apiRequest("/admin/employees", {
    method: "POST",
    body: JSON.stringify(input),
  });
