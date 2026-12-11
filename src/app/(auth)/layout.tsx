// SPDX-License-Identifier: MIT
import type * as React from "react";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <main className="flex min-h-dvh w-full flex-col items-center justify-center bg-muted/40 px-4 py-8 sm:px-6">
      {children}
    </main>
  );
}
