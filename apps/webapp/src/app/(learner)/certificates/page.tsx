import type { Metadata } from "next";

import { MyCertificates } from "@/features/certificates/my-certificates";

export const metadata: Metadata = {
  title: "Certificates",
  description: "Everything you have earned, and what is expiring.",
};

export default function CertificatesPage() {
  return <MyCertificates />;
}
