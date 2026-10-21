import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@corelearn/ui/components/skeleton";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Set a new password",
  description: "Choose a new password for your account.",
};

export default function ResetPasswordPage() {
  return (
    // The form reads `?token=` with useSearchParams, which needs a boundary.
    // (It used to be what kept the route static; since M17 every page renders
    // per request for its CSP nonce, and the boundary still lets the shell
    // stream before the form.)
    <Suspense
      fallback={
        <div className="space-y-4" aria-busy>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
