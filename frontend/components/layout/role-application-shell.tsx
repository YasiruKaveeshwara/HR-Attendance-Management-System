"use client";

import {
  BarChart3,
  CalendarCheck2,
  ChevronDown,
  Clock3,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Alert, AlertDescription } from "../ui/alert";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { useLogout } from "../../hooks/use-session";
import type { AuthenticatedUser, UserRole } from "../../lib/auth-api";

interface NavigationItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}

const navigationItems: Record<UserRole, NavigationItem[]> = {
  ADMIN: [
    {
      href: "/admin/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
    },
    { href: "/admin/employees", label: "Employees", icon: Users },
    { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  ],
  EMPLOYEE: [
    {
      href: "/employee/attendance",
      label: "Attendance",
      icon: CalendarCheck2,
    },
    {
      href: "/employee/history",
      label: "Attendance history",
      icon: Clock3,
    },
  ],
};

const getInitials = (fullName: string): string =>
  fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 1))
    .join("")
    .toUpperCase() || "U";

const getRoleLabel = (role: UserRole): string =>
  role === "ADMIN" ? "Administrator" : "Employee";

interface RoleApplicationShellProps {
  role: UserRole;
  user: AuthenticatedUser;
  children: ReactNode;
}

export function RoleApplicationShell({
  role,
  user,
  children,
}: RoleApplicationShellProps) {
  const pathname = usePathname();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const logoutMutation = useLogout();
  const homeHref =
    role === "ADMIN" ? "/admin/dashboard" : "/employee/attendance";

  const handleLogout = async () => {
    setLogoutError(false);
    try {
      await logoutMutation.mutateAsync();
    } catch {
      setLogoutError(true);
    }
  };

  return (
    <div className="min-h-screen bg-app-background">
      <header className="sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-border bg-surface px-4 sm:px-6">
        <Button
          aria-controls="application-navigation"
          aria-expanded={mobileNavigationOpen}
          aria-label={
            mobileNavigationOpen ? "Close navigation" : "Open navigation"
          }
          className="md:hidden"
          onClick={() => setMobileNavigationOpen((isOpen) => !isOpen)}
          size="icon"
          variant="ghost"
        >
          {mobileNavigationOpen ? <X /> : <Menu />}
        </Button>
        <Link
          className="flex min-w-0 items-center gap-2 font-semibold text-main-text"
          href={homeHref}
          onClick={() => setMobileNavigationOpen(false)}
        >
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground"
          >
            LT
          </span>
          <span className="truncate">
            LessTaxi <span className="font-normal text-secondary-text">HR</span>
          </span>
        </Link>
        <span className="hidden rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground sm:inline-flex">
          {getRoleLabel(role)}
        </span>
        <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Account menu for ${user.fullName}`}
              className="flex min-w-0 items-center gap-2 rounded-lg p-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground"
              >
                {getInitials(user.fullName)}
              </span>
              <span className="hidden max-w-36 truncate text-sm font-medium text-main-text sm:block">
                {user.fullName}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="hidden size-4 sm:block"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel>
                  <p className="font-medium text-main-text">{user.fullName}</p>
                  <p className="font-normal text-secondary-text">
                    {user.email}
                  </p>
                  <p className="font-normal text-secondary-text">
                    {getRoleLabel(role)}
                  </p>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={logoutMutation.isPending}
                onClick={() => void handleLogout()}
              >
                <LogOut aria-hidden="true" />
                {logoutMutation.isPending ? "Signing out..." : "Sign out"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="mx-auto flex max-w-screen-2xl flex-col md:flex-row">
        <aside
          className={`${mobileNavigationOpen ? "block" : "hidden"} border-b border-border bg-surface md:sticky md:top-16 md:block md:h-[calc(100vh-4rem)] md:w-64 md:shrink-0 md:border-b-0 md:border-r`}
        >
          <nav
            aria-label={
              role === "ADMIN"
                ? "Administrator navigation"
                : "Employee navigation"
            }
            className="space-y-1 p-3"
            id="application-navigation"
          >
            {navigationItems[role].map(({ href, label, icon: Icon }) => {
              const isActive =
                pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-secondary-text hover:bg-muted hover:text-main-text"
                  }`}
                  href={href}
                  key={href}
                  onClick={() => setMobileNavigationOpen(false)}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          {logoutError && (
            <Alert className="mb-5" variant="destructive">
              <AlertDescription>
                We could not sign you out. Please try again.
              </AlertDescription>
            </Alert>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
