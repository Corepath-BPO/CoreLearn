import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@corelearn/ui/components/button";

import { HelpContact } from "@/components/auth/help-contact";
import { MissingAddress } from "@/components/missing-address";
import { TenantMark } from "@/components/auth/tenant-mark";

export const metadata: Metadata = {
  title: "Page not found",
  description: "There is no page at this address.",
};

/**
 * Any address nothing answers to, and anything that calls `notFound()`.
 *
 * In the signed-out frame — the organisation's mark over one card — because
 * it has to make sense to somebody signed in and to somebody who is not, and
 * the one thing both need is a way back. Next's own page was a black screen
 * reading "404 | This page could not be found." with nowhere to go.
 * DECISIONS 253.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <TenantMark />
        <div className="mt-8 space-y-5 rounded-hero border border-border bg-card p-6 shadow-raised sm:p-8">
          <div>
            <h2 className="font-display text-xl">This page isn&rsquo;t here</h2>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              <MissingAddress /> The address may be mistyped, or the page may have moved.
            </p>
          </div>
          <Button className="w-full" asChild>
            <Link href="/">Go to the home page</Link>
          </Button>
        </div>
        <HelpContact />
      </div>
    </div>
  );
}
