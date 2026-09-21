import type { Metadata } from "next";

import { VerificationResult } from "@/features/certificates/verification-result";

export const metadata: Metadata = {
  title: "Certificate check",
  description: "Confirm that a CoreLearn certificate is genuine.",
  // A verification link is meant to be pasted to one person, not indexed.
  robots: { index: false, follow: false },
};

export default async function VerifyPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <VerificationResult code={decodeURIComponent(code)} />;
}
