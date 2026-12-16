"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StaffLogo } from "@/components/ui/Logo";
import { cn } from "@/lib/cn";
import { staffSignOutAction } from "@/modules/staff-auth/actions";
import type { Workspace } from "@/modules/staff-auth/landing";
import { Dialog } from "./Dialog";
import { Avatar, Note } from "./ui";

type Props = {
  user: { id: string; name: string; role: string };
  permissions: string[];
  /** Only the workspaces this person may open. */
  workspaces: Workspace[];
  /** Shown in the profile, for accounts with a rule worth stating. */
  note?: string;
  children: ReactNode;
};

export function Shell({ user, permissions, workspaces, note, children }: Props) {
  const path = usePathname();
  const [profile, setProfile] = useState(false);
  // The reports share their dates, so moving between them keeps the ones chosen.
  const search = useSearchParams();
  const dates = new URLSearchParams([...search].filter(([key]) => ["days", "from", "to"].includes(key))).toString();
  const address = (href: string) => (dates && href.startsWith("/internal/analytics") && path.startsWith("/internal/analytics") ? `${href}?${dates}` : href);
  // One tab's address can sit inside another's, so the longest match is the open one.
  const current = workspaces
    .flatMap((w) => w.tabs)
    .filter((t) => path.startsWith(t.href))
    .sort((a, b) => b.href.length - a.href.length)[0];

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="relative shrink-0 bg-sage px-4 py-4 lg:w-64 lg:pb-28">
        <StaffLogo className="mx-auto h-auto w-48" />
        {workspaces.map((workspace) => (
          <div key={workspace.title}>
            <p className="mt-3 border-t border-gold px-2 pb-2 pt-5 font-serif text-sm uppercase tracking-widest text-madder">{workspace.title}</p>
            <nav aria-label={workspace.title}>
              <ul className="flex flex-col gap-1">
                {workspace.tabs.map((tab) => (
                  <li key={tab.href}>
                    <Link
                      href={address(tab.href)}
                      aria-current={tab === current ? "page" : undefined}
                      className={cn(
                        "type-label flex min-h-14 items-center gap-4 rounded-control border-l-4 px-3 font-semibold no-underline",
                        tab === current ? "border-madder bg-ivory text-madder" : "border-transparent text-peacock hover:bg-ivory",
                      )}
                    >
                      <Icon name={tab.icon} />
                      {tab.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        ))}
        <div aria-hidden="true" className="staff-weave absolute inset-x-0 bottom-8 hidden h-12 lg:block" />
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex min-h-19 flex-wrap items-center justify-between gap-3 border-b border-parchment px-4 sm:px-8">
          <p className="type-label">
            <span className="text-muted">Administration / </span>
            <span className="font-semibold">{current?.label}</span>
          </p>
          <button type="button" aria-haspopup="dialog" onClick={() => setProfile(true)} className="flex min-h-14 items-center gap-3 rounded-control px-2 text-left hover:bg-sage">
            <Avatar name={user.name} />
            <span className="type-label">
              <span className="block font-semibold">{user.name}</span>
              <span className="block text-muted">{user.role}</span>
            </span>
            <Icon name="chevron" width="18" height="18" />
          </button>
        </header>
        <main id="main" className="px-4 py-8 sm:px-8 lg:px-12">
          {children}
        </main>
      </div>

      {profile ? (
        <Dialog title={user.name} onClose={() => setProfile(false)}>
          <p className="type-label text-muted">
            {user.role} · Staff ID {user.id}
          </p>
          {note ? <Note>{note}</Note> : null}
          <h3 className="font-semibold">Your permissions</h3>
          <ul className="type-label list-disc pl-5">
            {permissions.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <form action={staffSignOutAction}>
            <Button type="submit" variant="secondary">
              Sign out
            </Button>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}
