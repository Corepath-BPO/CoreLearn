import type { ReactNode } from "react";

import { BrandMark } from "@corelearn/ui/components/brand";

/**
 * The frame for creating an organisation.
 *
 * The product's own mark, not an organisation's: the person here is not
 * signing in to anybody's learning platform yet, they are making their own.
 * Under the sign-in frame they would see whichever organisation the address
 * happened to resolve to.
 */
export default function SignupLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center gap-3 text-center">
          <BrandMark size={48} />
          <h1 className="font-display text-2xl">CoreLearn</h1>
          <p className="text-sm text-muted-foreground">Training people actually finish</p>
        </div>
        <div className="mt-8 rounded-hero border border-border bg-card p-6 shadow-raised sm:p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
