"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export function roleHome(role) {
  if (role === "admin") return "/dashboard/admin";
  if (role === "manager") return "/dashboard/manager";
  return "/dashboard/employee";
}

function BrandMark() {
  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white text-[#050505] shadow-sm">
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7c0-1.66 3.58-3 8-3s8 1.34 8 3-3.58 3-8 3-8-1.34-8-3Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3M4 7v10c0 1.66 3.58 3 8 3s8-1.34 8-3V7" />
      </svg>
    </span>
  );
}

function groupHistory(items, nowMs) {
  if (!nowMs) return { Today: items, "7 Days Ago": [], Earlier: [] };
  const oneDay = 24 * 60 * 60 * 1000;
  const sevenDays = 7 * oneDay;
  const groups = { Today: [], "7 Days Ago": [], Earlier: [] };

  for (const item of items) {
    const ts = new Date(item.created_at).getTime();
    const age = nowMs - ts;
    if (age < oneDay) groups.Today.push(item);
    else if (age < sevenDays) groups["7 Days Ago"].push(item);
    else groups.Earlier.push(item);
  }
  return groups;
}

function NavIcon({ name }) {
  const props = {
    className: "h-4 w-4 shrink-0",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
  };
  if (name === "home") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z" />
      </svg>
    );
  }
  if (name === "ask") {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m14.5 9.5-2 5-3-1 2-5 3 1Z" />
      </svg>
    );
  }
  if (name === "history") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v5l3 2" />
      </svg>
    );
  }
  if (name === "users") {
    return (
      <svg {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1m11-11a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm8 11v-1a4 4 0 0 0-3-3.87m-2-10.13a3 3 0 0 1 0 5.8" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h10M4 18h14" />
    </svg>
  );
}

export default function RoleShell({
  allowedRoles,
  title,
  onNewChat,
  fullBleed = false,
  children,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recent, setRecent] = useState([]);
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return null;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!active || !data) return;
        if (allowedRoles && !allowedRoles.includes(data.role)) {
          router.replace(roleHome(data.role));
          return;
        }
        setUser(data);
        setLoading(false);

        fetch("/api/history?limit=25", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : []))
          .then((rows) => {
            if (active && Array.isArray(rows)) setRecent(rows);
          })
          .catch(() => {});
      })
      .catch(() => {
        if (active) router.replace("/login");
      });

    return () => {
      active = false;
    };
  }, [allowedRoles, router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    router.replace("/login");
  }

  function handleNewChat() {
    setDrawerOpen(false);
    if (onNewChat) onNewChat();
    else router.push("/chat");
  }

  const filteredRecent = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? recent.filter((item) => item.question.toLowerCase().includes(q))
      : recent;
    return groupHistory(list.slice(0, 20), nowMs);
  }, [recent, search, nowMs]);

  if (loading || !user) {
    return (
      <main className="flex h-screen items-center justify-center bg-[#050505] font-mono text-xs uppercase tracking-widest text-white/50">
        Checking session...
      </main>
    );
  }

  const initials = (user.name || user.email || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const navItems = [
    { href: "/chat", label: "Ask", icon: "ask" },
    { href: roleHome(user.role), label: "Home", icon: "home" },
    { href: "/history", label: "History", icon: "history" },
    ...(user.role === "admin"
      ? [
          { href: "/admin/users", label: "Users", icon: "users" },
          { href: "/admin/terms", label: "Terms", icon: "terms" },
        ]
      : []),
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#09090b] px-3.5 py-4 text-white">
      {/* Fixed top section of sidebar */}
      <div className="shrink-0">
        <div className="flex items-center justify-between px-1.5">
          <Link
            href="/chat"
            className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-white"
          >
            <BrandMark />
            <span>AskDB</span>
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-md p-1 text-white/50 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 px-0.5">
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#111114] px-3 py-2 text-xs text-white/50">
            <svg className="h-3.5 w-3.5 shrink-0 text-white/40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full bg-transparent text-xs text-white outline-none placeholder:text-white/35"
            />
            <span className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-[#e0e0e0]">
              ⌘K
            </span>
          </div>
        </div>

        <nav className="mt-4 space-y-0.5">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                  active
                    ? "bg-white/10 text-white"
                    : "text-white/55 hover:bg-white/5 hover:text-white"
                }`}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Independently scrollable history section */}
      <div className="askdb-scroll mt-5 min-h-0 flex-1 overflow-y-auto px-1">
        {Object.entries(filteredRecent).map(([group, rows]) =>
          rows.length === 0 ? null : (
            <div key={group} className="mb-4">
              <p className="px-2 font-mono text-[10px] uppercase tracking-wider text-white/35">
                {group}
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {rows.map((row) => (
                  <li key={row.id}>
                    <Link
                      href={`/chat?history=${row.id}`}
                      onClick={() => setDrawerOpen(false)}
                      className="block truncate rounded-lg px-2 py-1.5 text-xs text-white/60 transition-colors hover:bg-white/5 hover:text-white"
                      title={row.question}
                    >
                      {row.question}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>

      {/* Fixed bottom profile footer of sidebar */}
      <div className="mt-3 shrink-0 rounded-2xl border border-white/10 bg-[#111114] p-2.5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-semibold text-[#e0e0e0]">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="truncate text-[11px] text-white/45">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="rounded-lg border border-white/10 px-2 py-1 font-mono text-[10px] uppercase text-white/60 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
          >
            Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#050505] text-white">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden h-screen w-64 shrink-0 border-r border-white/10 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-white/10 bg-[#09090b] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column: fixed header + independently scrolling content */}
      <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden bg-[#050505]">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#050505]/95 px-4 py-3 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-white/10 px-2 py-1 text-sm text-white/70 hover:bg-white/10 lg:hidden"
              aria-label="Open menu"
            >
              ☰
            </button>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#111114] px-3 py-1.5 text-xs font-medium text-[#e0e0e0]">
              <span className="h-2 w-2 rounded-full bg-[#e0e0e0]" />
              <span>AskDB Certified SQL</span>
              <span className="rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] uppercase text-white/70">
                {user.role}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#050505] transition-colors hover:bg-[#e0e0e0]"
            >
              <span>+</span>
              <span>New Chat</span>
            </button>
            <span
              className="hidden h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-xs font-semibold text-[#e0e0e0] sm:inline-flex"
              title={`${user.name} (${user.role})`}
            >
              {initials}
            </span>
          </div>
        </header>

        {fullBleed ? (
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {typeof children === "function" ? children(user) : children}
          </main>
        ) : (
          <main className="askdb-scroll min-h-0 flex-1 overflow-y-auto px-4 py-8 sm:px-8">
            <div className="mx-auto w-full max-w-6xl">
              {title && (
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                  {title}
                </h1>
              )}
              <div className={title ? "mt-6" : ""}>
                {typeof children === "function" ? children(user) : children}
              </div>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
