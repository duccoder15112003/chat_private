// SPDX-License-Identifier: MIT
import type * as React from "react";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface AuthCardProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export function AuthCard({
  title,
  description,
  children,
  footer,
  className,
}: AuthCardProps) {
  return (
    <section
      aria-labelledby="auth-card-title"
      className={cn(
        "w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-8",
        className,
      )}
    >
      <div className="mb-6 flex flex-col items-center text-center">
        <div
          className="mb-3 flex size-12 items-center justify-center rounded-xl bg-primary text-on-primary shadow-xs"
          aria-hidden="true"
        >
          <ShieldCheck className="size-6" strokeWidth={2} />
        </div>
        <p className="text-xs font-semibold tracking-wide text-primary">Chat Private</p>
        <h1
          id="auth-card-title"
          className="mt-1 text-2xl font-bold tracking-tight text-foreground"
        >
          {title}
        </h1>
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>

      {children}

      {footer ? (
        <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          {footer}
        </div>
      ) : null}
    </section>
  );
}
