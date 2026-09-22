import type { Metadata } from "next";

import { AdminCertificates } from "@/features/admin/delivery/admin-certificates";

export const metadata: Metadata = {
  title: "Certificates",
  description: "Everything the organisation has issued, and what is lapsing.",
};

export default function AdminCertificatesPage() {
  return <AdminCertificates />;
}
