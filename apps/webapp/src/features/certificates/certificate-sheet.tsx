"use client";

import type { Certificate } from "@corelearn/contracts";

import { TenantLogo } from "@/components/tenant-logo";
import { formatLongDate } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

/**
 * The certificate as a document.
 *
 * Laid out in a fixed 297×210 aspect box — landscape A4 — so that what is on
 * screen is what comes out of the printer, and so the type keeps its
 * proportions when the box is a thumbnail in a list. Sizes are in `cqw` units
 * against a container query for the same reason: one layout, any width.
 *
 * The admin certificate designer in a later milestone drives these positions
 * from a template; until it exists, this is the standard layout every
 * certificate uses.
 */
export function CertificateSheet({
  certificate,
  organizationName,
  decorative = false,
  className,
}: {
  certificate: Certificate;
  organizationName: string;
  /**
   * True in a list, where the sheet is a thumbnail sitting next to a caption
   * that already says the title, the date and the expiry. Hiding it from
   * assistive tech there stops every card being read out twice, and stops the
   * type that is too small to read at thumbnail size from mattering.
   */
  decorative?: boolean;
  className?: string;
}) {
  const issued = new Date(certificate.issuedAt);

  return (
    <div
      aria-hidden={decorative || undefined}
      className={cn(
        "@container aspect-[297/210] w-full overflow-hidden rounded-card border border-border bg-card",
        className,
      )}
    >
      <div className="relative flex size-full flex-col items-center justify-center px-[8cqw] text-center">
        {/* A quiet brand frame rather than a border-everything certificate. */}
        <div
          aria-hidden
          className="absolute inset-[3cqw] rounded-card border border-primary/30"
        />
        <div
          aria-hidden
          className="absolute inset-x-[3cqw] top-[3cqw] h-[1.2cqw] rounded-t-card bg-primary"
        />

        <div className="relative flex flex-col items-center gap-[1.2cqw]">
          {/* The organisation's, not ours: a certificate is the one thing
              here that leaves the product and gets printed or forwarded. */}
          <TenantLogo height={44} className="h-[5cqw]" decorative />

          <p className="pt-[2cqw] text-[1.8cqw] tracking-[0.3em] text-muted-foreground uppercase">
            Certificate of completion
          </p>

          <p className="text-[1.9cqw] text-muted-foreground">This certifies that</p>
          <p className="font-display text-[5.4cqw] leading-tight text-balance">
            {certificate.learnerName}
          </p>

          <p className="text-[1.9cqw] text-muted-foreground">has completed</p>
          <p className="font-display text-[3.4cqw] leading-tight text-balance text-primary-strong">
            {certificate.title}
          </p>

          <dl className="flex flex-wrap items-baseline justify-center gap-x-[4cqw] gap-y-[1cqw] pt-[3cqw] text-[1.6cqw]">
            <div>
              <dt className="text-muted-foreground">Issued</dt>
              <dd className="font-medium">{formatLongDate(issued)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Issued by</dt>
              <dd className="font-medium">{organizationName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Verification code</dt>
              <dd className="font-mono font-medium tracking-wide">
                {certificate.verificationCode}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
