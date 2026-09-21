import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@corelearn/ui/components/skeleton";

import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Set a new password",
  description: "Choose a new password for your CoreLearn account.",
};

export default function ResetPasswordPage() {
  return (
    // useSearchParams needs a Suspense boundary to keep the route static.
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
