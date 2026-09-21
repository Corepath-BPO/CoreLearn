import type { Metadata } from "next";

import { CertificateDetail } from "@/features/certificates/certificate-detail";

export const metadata: Metadata = {
  title: "Certificate",
  description: "A single certificate, ready to print or share.",
};

export default async function CertificatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CertificateDetail certificateId={id} />;
}
