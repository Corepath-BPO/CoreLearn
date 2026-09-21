import type { ReactNode } from "react";

import { TenantMark } from "@/components/auth/tenant-mark";

/**
 * The signed-out frame.
 *
 * No shell, no navigation — there is nowhere to navigate to yet. The tenant
 * mark appears on every screen here so people can tell at a glance they are
 * signing in to the right organization.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <TenantMark />
        <div className="mt-8 rounded-hero border border-border bg-card p-6 shadow-raised sm:p-8">
          {children}
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Having trouble? Ask your organization&rsquo;s CoreLearn admin.
        </p>
      </div>
    </div>
  );
}
