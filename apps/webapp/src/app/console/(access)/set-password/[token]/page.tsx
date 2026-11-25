import type { Metadata } from "next";

import { ConsoleSetPassword } from "@/features/console/console-auth";

export const metadata: Metadata = {
  title: "Choose a password",
  // The token is in the address: keep it out of any Referer header.
  referrer: "no-referrer",
};

export default async function ConsoleSetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ConsoleSetPassword token={token} />;
}
