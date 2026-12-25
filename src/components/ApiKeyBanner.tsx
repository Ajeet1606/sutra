"use client";

import { KeyRound, X } from "lucide-react";
import { useEffect, useState } from "react";

export function ApiKeyBanner() {
  const [missing, setMissing] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/status")
      .then((res) => res.json())
      .then((data: { configured?: boolean }) => {
        if (active && data.configured === false) {
          setMissing(true);
        }
      })
      .catch(() => {
        // Silent if offline
      });
    return () => {
      active = false;
    };
  }, []);

  if (!missing || dismissed) return null;

  return (
    <div
      role="status"
      className="rounded-card bg-surface-subtle border border-outline px-lg py-md flex items-start justify-between gap-md"
    >
      <div className="flex items-start gap-sm">
        <KeyRound className="w-4 h-4 text-on-surface-subtle shrink-0 mt-0.5" strokeWidth={1.75} />
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-mono-xs uppercase text-on-surface-subtle">
            SARVAM_API_KEY NOT SET
          </span>
          <p className="font-body text-body-sm text-on-surface-muted text-pretty">
            Add <code className="font-mono text-mono-xs text-on-surface">SARVAM_API_KEY</code> to{" "}
            <code className="font-mono text-mono-xs text-on-surface">.env.local</code> and restart
            the server to enable Dictate, Document AI, Prism, Ask Notes, and Bulbul Brief.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss API key notice"
        className="inline-flex items-center justify-center w-7 h-7 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-outline transition-colors duration-state-change"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
