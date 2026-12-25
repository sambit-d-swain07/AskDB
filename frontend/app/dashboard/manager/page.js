"use client";

import RoleShell from "@/components/RoleShell";

const MANAGER_ROLES = ["manager"];

export default function ManagerDashboardPage() {
  return (
    <RoleShell allowedRoles={MANAGER_ROLES} title="Manager Dashboard">
      {(user) => (
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-medium">Welcome, {user.name}</h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            You have manager access to all business views (catalog, stock, sales,
            monthly revenue, customer sales, and business terms).
          </p>
          <p className="mt-3 text-xs text-zinc-500">
            Query assistant UI will be added in a future phase.
          </p>
        </div>
      )}
    </RoleShell>
  );
}
