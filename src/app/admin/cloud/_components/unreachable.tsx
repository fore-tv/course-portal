"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, KeyRound, TriangleAlert, RotateCw, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CloudFailure } from "@/lib/cloud/types";

const copy: Record<
  CloudFailure["kind"],
  { title: string; body: string; icon: typeof CloudOff }
> = {
  unreachable: {
    title: "Can't reach forebox cloud — is the tunnel running?",
    body: "The dashboard talks to the droplet over an SSH tunnel. Start it in a terminal and leave it open.",
    icon: CloudOff,
  },
  unconfigured: {
    title: "forebox cloud isn't configured yet",
    body: "The clips API needs an ops key before it will answer.",
    icon: KeyRound,
  },
  unauthorized: {
    title: "forebox cloud rejected the ops key",
    body: "CLIPS_OPS_KEY must match OPS_API_KEY on the droplet.",
    icon: KeyRound,
  },
  not_found: {
    title: "That isn't here",
    body: "The clips API didn't recognise this request.",
    icon: TriangleAlert,
  },
  error: {
    title: "forebox cloud returned an error",
    body: "The tunnel is up, but the clips API answered with something unexpected.",
    icon: TriangleAlert,
  },
};

export function Unreachable({
  error,
  tunnelCommand,
  demo,
  onRetry,
}: {
  error: CloudFailure;
  tunnelCommand: string;
  demo: boolean;
  /** Defaults to re-rendering the server component. */
  onRetry?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const c = copy[error.kind];
  const Icon = c.icon;

  const commandBlock = (
    <div className="group relative mt-3 rounded-lg bg-zinc-950 p-3 pr-12 font-mono text-[13px] leading-relaxed text-emerald-300">
      <span className="select-none text-zinc-500">$ </span>
      {tunnelCommand}
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(tunnelCommand);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-2 rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
        aria-label="Copy command"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 p-8">
      <div className="max-w-xl text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
          <Icon className="h-7 w-7 text-muted-foreground" />
        </div>
        <h2 className="text-lg font-bold tracking-tight">{c.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{c.body}</p>

        <div className="mt-4 text-left">
          {error.kind === "unreachable" &&
            (demo ? (
              <details className="rounded-lg border border-border p-3 text-sm">
                <summary className="cursor-pointer text-muted-foreground">
                  Show the fix
                </summary>
                {commandBlock}
              </details>
            ) : (
              commandBlock
            ))}
          {error.kind !== "unreachable" && (
            <p className="rounded-lg bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
              {error.message}
            </p>
          )}
        </div>

        <Button
          variant="outline"
          className="mt-5"
          disabled={pending}
          onClick={() =>
            onRetry ? onRetry() : startTransition(() => router.refresh())
          }
        >
          <RotateCw className={pending ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          Try again
        </Button>
      </div>
    </div>
  );
}
