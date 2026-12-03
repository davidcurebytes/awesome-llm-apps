"use client";

import { signIn, signOut, useSession } from "next-auth/react";

interface MeGoogle {
  client_configured: boolean;
  connected: boolean;
  connection_stored?: boolean;
  can_send: boolean;
  email: string | null;
  env_live_fallback?: boolean;
}

interface AuthBarProps {
  google?: MeGoogle | null;
  connectedBanner?: boolean;
}

export function AuthBar({ google, connectedBanner }: AuthBarProps) {
  const { data: session, status } = useSession();
  const loading = status === "loading";

  return (
    <div className="border-b border-[var(--line)] bg-[var(--panel)]/60 px-6 py-3">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[var(--muted)]">
          {loading ? (
            "Checking account…"
          ) : session?.user ? (
            <>
              Signed in as{" "}
              <span className="font-medium text-[var(--ink)]">
                {session.user.email || session.user.name}
              </span>
              {google?.connection_stored ? (
                <span className="text-[var(--accent)]">
                  {" "}
                  · Gmail connected
                  {google.can_send ? " (send on)" : " (read-only — reconnect for send)"}
                </span>
              ) : google?.env_live_fallback ? (
                <span> · Live via env token</span>
              ) : (
                <span> · Demo until you connect Gmail</span>
              )}
            </>
          ) : (
            <>Demo mode — sign in to persist decisions and connect Gmail</>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connectedBanner && (
            <span className="text-xs text-[var(--accent)]" role="status">
              Google connected
            </span>
          )}
          {!session?.user && !loading && (
            <button
              type="button"
              className={btn(true)}
              onClick={() => void signIn("google")}
            >
              Sign in with Google
            </button>
          )}
          {session?.user && !google?.connection_stored && google?.client_configured && (
            <a className={btn(true)} href="/api/auth/google">
              Connect Gmail + Calendar
            </a>
          )}
          {session?.user && google?.connection_stored && !google.can_send && (
            <a className={btn(false)} href="/api/auth/google">
              Reconnect for send
            </a>
          )}
          {session?.user && (
            <button
              type="button"
              className={btn(false)}
              onClick={() => void signOut({ callbackUrl: "/" })}
            >
              Sign out
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function btn(primary: boolean): string {
  return [
    "rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition",
    primary
      ? "bg-[var(--accent)] text-[var(--accent-ink)]"
      : "border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--surface)]",
  ].join(" ");
}
