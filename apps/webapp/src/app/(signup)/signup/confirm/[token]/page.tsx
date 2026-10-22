import type { Metadata } from "next";

import { ConfirmSignup } from "@/components/auth/confirm-signup";

export const metadata: Metadata = {
  title: "Creating your organisation",
};

export default async function ConfirmSignupPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ConfirmSignup token={token} />;
}
