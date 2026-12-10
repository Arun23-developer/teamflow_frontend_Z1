"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated, isHydrated } = useAuth();

  useEffect(() => {
    if (isHydrated && isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isHydrated, isAuthenticated, router]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <BrandLogo href="/" />
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
            >
              Create account
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-14 sm:px-6 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              JWT Authentication · Role-Based Access Control
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Keep every team deliverable visible and on schedule.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              TeamFlow pairs a stateless Spring Boot 3 REST API with a focused
              workspace for planning, filtering, and advancing tasks across{" "}
              <span className="font-medium text-slate-900 dark:text-white">
                To Do
              </span>
              ,{" "}
              <span className="font-medium text-slate-900 dark:text-white">
                In Progress
              </span>
              , and{" "}
              <span className="font-medium text-slate-900 dark:text-white">
                Completed
              </span>{" "}
              stages.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={isHydrated && isAuthenticated ? "/dashboard" : "/login"}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
              >
                {isHydrated && isAuthenticated
                  ? "Open Workspace"
                  : "Sign in to Workspace"}
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
                    clipRule="evenodd"
                  />
                </svg>
              </Link>
              <Link
                href="/register"
                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Register new account
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Built-in Capabilities
              </h2>
              <ul className="mt-4 space-y-4 text-sm">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                    1
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Member &amp; Admin RBAC Views
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      Standard users manage their own tasks; admins inspect and
                      moderate tasks across the entire workspace.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                    2
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      List &amp; Board Workflows
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      Switch between a dense task list and a 3-column Kanban
                      board with live status updates.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                    3
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Server-Backed Search &amp; Filtering
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      Filter by status and query task titles and descriptions
                      directly through Spring Data JPA specifications.
                    </p>
                  </div>
                </li>
              </ul>

              <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  Seeded Demo Accounts
                </p>
                <div className="mt-2 space-y-1.5 font-mono text-slate-600 dark:text-slate-400">
                  <p>USER: user@zenonelabs.com / User@123</p>
                  <p>ADMIN: admin@zenonelabs.com / Admin@123</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
