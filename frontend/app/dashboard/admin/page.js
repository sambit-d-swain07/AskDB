"use client";

import Link from "next/link";
import RoleShell from "@/components/RoleShell";

const ADMIN_ROLES = ["admin"];

export default function AdminDashboardPage() {
  return (
    <RoleShell allowedRoles={ADMIN_ROLES} title="Admin Dashboard">
      {(user) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">Signed in as</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              {user.name} ({user.email})
            </p>
            <p className="mt-1 text-xs uppercase tracking-wide text-zinc-500">
              Role: {user.role}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-base font-medium">User Management</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              View accounts and create new admin, manager, or employee users.
            </p>
            <Link
              href="/admin/users"
              className="mt-4 inline-block rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              Manage Users
            </Link>
          </div>
        </div>
      )}
    </RoleShell>
  );
}
