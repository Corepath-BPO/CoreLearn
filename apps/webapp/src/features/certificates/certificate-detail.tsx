"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  Check,
  LinkSimple,
  Printer,
  ShareNetwork,
} from "@phosphor-icons/react/dist/ssr";
import { useCertificate, useTenant } from "@corelearn/api-client";

import { Button } from "@corelearn/ui/components/button";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { formatLongDate } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";
import { CertificateSheet } from "@/features/certificates/certificate-sheet";
import { ExpiryBadge } from "@/features/certificates/my-certificates";

/**
 * Copies the public verification link.
 *
 * The clipboard API needs a user gesture and a secure context, and it throws
 * rather than returning false when it does not have them — so the link is also
 * on the page as selectable text, and this is the convenience rather than the
 * mechanism.
 */
function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <Button
      variant="outline"
      onClick={() => {
        void navigator.clipboard
          .writeText(url)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => {
              setCopied(false);
            }, 2000);
          })
          .catch(() => {
            setCopied(false);
          });
      }}
    >
      {copied ? (
        <Check weight={ICON_WEIGHT} aria-hidden />
      ) : (
        <LinkSimple weight={ICON_WEIGHT} aria-hidden />
      )}
      {copied ? "Link copied" : "Copy the check link"}
    </Button>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="aspect-[297/210] w-full rounded-card" />
      <Skeleton className="h-11 w-64" />
    </div>
  );
}

/**
 * One certificate, ready to print or share.
 *
 * "Download" would need a PDF renderer that does not exist yet, so the button
 * says what it actually does: it opens the browser's print dialog, where "Save
 * as PDF" is one of the destinations. A print stylesheet in globals.css drops
 * the app chrome so the sheet comes out alone.
 */
export function CertificateDetail({ certificateId }: { certificateId: string }) {
  const certificate = useCertificate(certificateId);
  const tenant = useTenant();

  if (certificate.isPending) return <DetailSkeleton />;

  if (certificate.error || !certificate.data) {
    return (
      <HomeError
        error={certificate.error ?? new Error("That certificate is not here.")}
        onRetry={() => void certificate.refetch()}
        title="This certificate could not load"
      />
    );
  }

  const data = certificate.data;
  const verifyPath = `/verify/${data.verificationCode}`;
  const verifyUrl =
    typeof window === "undefined"
      ? verifyPath
      : new URL(verifyPath, window.location.origin).toString();

  return (
    <>
      <PageHeader
        title={data.title}
        description={`Issued ${formatLongDate(new Date(data.issuedAt))}`}
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3 print:hidden">
            <Link href="/certificates">
              <ArrowLeft weight={ICON_WEIGHT} />
              All certificates
            </Link>
          </Button>
        }
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              onClick={() => {
                window.print();
              }}
            >
              <Printer weight={ICON_WEIGHT} aria-hidden />
              Print or save as PDF
            </Button>
            <CopyLinkButton url={verifyUrl} />
          </div>
        }
        below={
          <div className="print:hidden">
            <ExpiryBadge certificate={data} />
          </div>
        }
      />

      <CertificateSheet
        certificate={data}
        organizationName={tenant.data?.name ?? ""}
        className="print:border-0"
      />

      <section
        aria-labelledby="verification"
        className="mt-8 max-w-reading rounded-card border border-border bg-card p-5 print:hidden"
      >
        <h2 id="verification" className="flex items-center gap-2 font-medium">
          <ShareNetwork size={18} weight={ICON_WEIGHT} aria-hidden />
          Anyone can check this is real
        </h2>
        <p className="pt-2 text-pretty text-muted-foreground">
          Send this link to an employer or an auditor. It shows the name, the course
          and the dates, and nothing else about you.
        </p>
        <p className="pt-3 font-mono text-sm break-all">
          <Link href={verifyPath as never} className="underline underline-offset-4">
            {verifyUrl}
          </Link>
        </p>
      </section>
    </>
  );
}
