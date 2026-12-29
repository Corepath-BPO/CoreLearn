"use client";

import Link from "next/link";
import { Warning } from "@phosphor-icons/react/dist/ssr";
import { useMyCertificates, useTenant } from "@corelearn/api-client";
import { isRenewed, type Certificate } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { CertificateIllustration } from "@corelearn/ui/components/illustrations";
import { daysUntil, formatLongDate, formatShortDate } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { HomeError } from "@/features/home/home-error";
import { CertificateSheet } from "@/features/certificates/certificate-sheet";

/** Certificates go stale quietly, so the list says so loudly. */
export function expiryState(certificate: Certificate, now = new Date()) {
  if (certificate.expiresAt === null) return { kind: "forever" as const, days: 0 };
  const days = daysUntil(new Date(certificate.expiresAt), now);
  if (days < 0) return { kind: "expired" as const, days };
  if (days <= 30) return { kind: "expiring" as const, days };
  return { kind: "valid" as const, days };
}

export function ExpiryBadge({
  certificate,
  renewed = false,
}: {
  certificate: Certificate;
  /** A newer one has taken its place, so its expiry is nothing to warn about. */
  renewed?: boolean;
}) {
  if (renewed) return <Badge variant="outline">Renewed</Badge>;

  const state = expiryState(certificate);

  switch (state.kind) {
    case "expired":
      return (
        <Badge variant="destructive">
          <Warning weight={ICON_WEIGHT} aria-hidden />
          Expired
        </Badge>
      );
    case "expiring":
      return (
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-foreground">
          <Warning size={12} weight={ICON_WEIGHT} aria-hidden />
          {state.days === 0
            ? "Expires today"
            : state.days === 1
              ? "Expires tomorrow"
              : `Expires in ${String(state.days)} days`}
        </span>
      );
    case "forever":
      return <Badge variant="outline">No expiry</Badge>;
    case "valid":
      return (
        <Badge variant="outline">
          Valid to {formatShortDate(new Date(certificate.expiresAt ?? ""))}
        </Badge>
      );
  }
}

function CertificatesSkeleton() {
  return (
    <div className="grid gap-6 sm:grid-cols-2" aria-busy>
      {[0, 1, 2, 3].map((card) => (
        <div key={card} className="space-y-3">
          <Skeleton className="aspect-[297/210] w-full rounded-card" />
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}

/**
 * Everything you have earned.
 *
 * Expired and expiring certificates float to the top: a certificate you
 * already hold is only interesting when it is about to stop counting, and on
 * a compliance course that is the whole point of the screen. One that has been
 * renewed goes last instead: there is nothing left to do about it.
 */
export function MyCertificates() {
  const certificates = useMyCertificates();
  const tenant = useTenant();

  if (certificates.isPending) {
    return (
      <>
        <PageHeader
          title="Certificates"
          description="Everything you have earned, and what is expiring."
        />
        <CertificatesSkeleton />
      </>
    );
  }

  if (certificates.error) {
    return (
      <>
        <PageHeader title="Certificates" />
        <HomeError
          error={certificates.error}
          onRetry={() => void certificates.refetch()}
          title="Your certificates could not load"
        />
      </>
    );
  }

  const items = certificates.data ?? [];
  const RANK = { expired: 0, expiring: 1, valid: 2, forever: 3 } as const;
  const rank = (certificate: Certificate) =>
    isRenewed(certificate, items) ? 4 : RANK[expiryState(certificate).kind];
  const sorted = [...items].sort((a, b) => {
    const byState = rank(a) - rank(b);
    if (byState !== 0) return byState;
    return new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime();
  });

  return (
    <>
      <PageHeader
        title="Certificates"
        description="Everything you have earned, and what is expiring."
      />

      {sorted.length === 0 ? (
        <EmptyState
          illustration={<CertificateIllustration />}
          title="No certificates yet"
          body="Finish a course that awards one and it will appear here, ready to share or print."
          action={
            <Button asChild>
              <Link href="/learning">See what you are working on</Link>
            </Button>
          }
          secondaryAction={
            <Button variant="outline" asChild>
              <Link href="/catalog">Browse the catalog</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2">
          {sorted.map((certificate) => (
            <li key={certificate.id}>
              <Link
                href={`/certificates/${certificate.id}` as never}
                className="group block rounded-card outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <CertificateSheet
                  decorative
                  certificate={certificate}
                  organizationName={tenant.data?.name ?? ""}
                  className="transition-shadow duration-200 group-hover:shadow-overlay"
                />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3">
                  <p className="font-medium group-hover:underline">{certificate.title}</p>
                  <ExpiryBadge
                    certificate={certificate}
                    renewed={isRenewed(certificate, items)}
                  />
                </div>
                <p className="pt-0.5 text-sm text-muted-foreground">
                  Issued {formatLongDate(new Date(certificate.issuedAt))}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
