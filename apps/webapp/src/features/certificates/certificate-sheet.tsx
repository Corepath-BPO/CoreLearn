"use client";

import type { CSSProperties } from "react";
import {
  DEFAULT_CERTIFICATE_DESIGN,
  type Certificate,
  type CertificateDesign,
} from "@corelearn/contracts";

import { TenantLogo } from "@/components/tenant-logo";
import { formatLongDate } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

/** What a sheet needs to say. A real certificate, or the designer's sample. */
export type CertificateSheetContent = Pick<
  Certificate,
  "learnerName" | "title" | "issuedAt" | "verificationCode" | "design"
>;

/**
 * The certificate as a document.
 *
 * Laid out in a fixed 297×210 aspect box — landscape A4 — so that what is on
 * screen is what comes out of the printer, and so the type keeps its
 * proportions when the box is a thumbnail in a list. Sizes are in `cqw` units
 * against a container query for the same reason: one layout, any width.
 *
 * How it looks and what it says around the learner's name and the course come
 * from its template's design — see CertificateDesign and DECISIONS 198. The
 * template designer renders this same component as its preview, so what an
 * administrator sees there is exactly what a learner gets.
 */
export function CertificateSheet({
  certificate,
  organizationName,
  design: designOverride,
  decorative = false,
  className,
}: {
  certificate: CertificateSheetContent;
  organizationName: string;
  /** Overrides the certificate's own, for the designer's live preview. */
  design?: CertificateDesign;
  /**
   * True in a list, where the sheet is a thumbnail sitting next to a caption
   * that already says the title, the date and the expiry. Hiding it from
   * assistive tech there stops every card being read out twice, and stops the
   * type that is too small to read at thumbnail size from mattering.
   */
  decorative?: boolean;
  className?: string;
}) {
  const design = designOverride ?? certificate.design ?? DEFAULT_CERTIFICATE_DESIGN;
  const issued = new Date(certificate.issuedAt);
  const minimal = design.style === "minimal";

  /*
   * The accent drives the frame, the rules and the course title. Rules take it
   * as it is; text mixes it with the foreground, so a pale accent on a light
   * sheet, or a dark one in dark mode, still reads.
   */
  const accentStyle = {
    "--cert-accent": design.accentColor ?? "var(--primary)",
    "--cert-accent-text":
      design.accentColor === null
        ? "var(--primary-strong)"
        : `color-mix(in oklab, ${design.accentColor} 70%, var(--foreground))`,
  } as CSSProperties;

  const details = [
    { label: "Issued", value: formatLongDate(issued), mono: false },
    ...(design.showIssuer
      ? [{ label: "Issued by", value: organizationName, mono: false }]
      : []),
    ...(design.showVerificationCode
      ? [{ label: "Verification code", value: certificate.verificationCode, mono: true }]
      : []),
  ];

  return (
    <div
      aria-hidden={decorative || undefined}
      style={accentStyle}
      className={cn(
        "@container aspect-[297/210] w-full overflow-hidden rounded-card border border-border bg-card",
        className,
      )}
    >
      <div
        className={cn(
          "relative flex size-full flex-col justify-center",
          minimal
            ? "items-start pr-[8cqw] pl-[12cqw] text-left"
            : "items-center px-[9cqw] text-center",
        )}
      >
        <Frame style={design.style} />

        <div
          className={cn(
            "relative flex w-full flex-col gap-[1.1cqw]",
            minimal ? "items-start" : "items-center",
          )}
        >
          {/* The organisation's, not ours: a certificate is the one thing
              here that leaves the product and gets printed or forwarded. */}
          {design.showLogo ? (
            <TenantLogo height={44} className="mb-[1.5cqw] h-[5cqw]" decorative />
          ) : null}

          <p
            className={cn(
              "text-[1.8cqw] text-muted-foreground uppercase",
              design.style === "classic"
                ? "font-display tracking-[0.4em]"
                : "tracking-[0.3em]",
            )}
          >
            {design.heading}
          </p>

          {design.intro ? (
            <p className="pt-[0.8cqw] text-[1.9cqw] text-muted-foreground">
              {design.intro}
            </p>
          ) : null}
          <p
            className={cn(
              "font-display text-[5.4cqw] leading-tight text-balance",
              design.style === "classic" && "italic",
            )}
          >
            {certificate.learnerName}
          </p>

          {design.style === "classic" ? <Ornament /> : null}

          {design.completion ? (
            <p className="text-[1.9cqw] text-muted-foreground">{design.completion}</p>
          ) : null}
          <p className="font-display text-[3.4cqw] leading-tight text-balance text-[var(--cert-accent-text)]">
            {certificate.title}
          </p>

          {design.closing ? (
            <p
              className={cn(
                "max-w-[70cqw] pt-[0.6cqw] text-[1.6cqw] text-pretty text-muted-foreground",
                !minimal && "mx-auto",
              )}
            >
              {design.closing}
            </p>
          ) : null}

          {design.signatories.length > 0 ? (
            <div
              className={cn(
                "flex w-full flex-wrap gap-x-[8cqw] gap-y-[2cqw] pt-[3.4cqw]",
                minimal ? "justify-start" : "justify-center",
              )}
            >
              {design.signatories.map((signatory, index) => (
                <div
                  // Two at most, and they have no ids of their own.
                  key={index}
                  className={cn("w-[22cqw]", minimal ? "text-left" : "text-center")}
                >
                  <p className="truncate font-display text-[2.2cqw] italic">
                    {signatory.name}
                  </p>
                  <div aria-hidden className="mt-[0.6cqw] h-px w-full bg-foreground/40" />
                  {signatory.role ? (
                    <p className="truncate pt-[0.6cqw] text-[1.4cqw] text-muted-foreground">
                      {signatory.role}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <dl
            className={cn(
              "flex flex-wrap items-baseline gap-x-[4cqw] gap-y-[1cqw] text-[1.5cqw]",
              minimal ? "justify-start" : "justify-center",
              design.signatories.length > 0 ? "pt-[2.4cqw]" : "pt-[3cqw]",
            )}
          >
            {details.map((detail) => (
              <div key={detail.label}>
                <dt className="text-muted-foreground">{detail.label}</dt>
                <dd
                  className={cn("font-medium", detail.mono && "font-mono tracking-wide")}
                >
                  {detail.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}

/** The decoration behind the type, which is most of what tells the styles apart. */
function Frame({ style }: { style: CertificateDesign["style"] }) {
  switch (style) {
    case "classic":
      return (
        <>
          <div
            aria-hidden
            className="absolute inset-[2.6cqw] rounded-[0.6cqw] border-[0.35cqw] border-[var(--cert-accent)]"
          />
          <div
            aria-hidden
            className="absolute inset-[3.8cqw] rounded-[0.3cqw] border border-[var(--cert-accent)] opacity-60"
          />
        </>
      );
    case "minimal":
      return (
        <div
          aria-hidden
          className="absolute top-[8cqw] bottom-[8cqw] left-[6cqw] w-[0.8cqw] rounded-full bg-[var(--cert-accent)]"
        />
      );
    default:
      /* A quiet brand frame rather than a border-everything certificate. */
      return (
        <>
          <div
            aria-hidden
            className="absolute inset-[3cqw] rounded-card border border-[var(--cert-accent)] opacity-30"
          />
          <div
            aria-hidden
            className="absolute inset-x-[3cqw] top-[3cqw] h-[1.2cqw] rounded-t-card bg-[var(--cert-accent)]"
          />
        </>
      );
  }
}

/** A short rule with a diamond in it, under the name on a classic certificate. */
function Ornament() {
  return (
    <div aria-hidden className="flex items-center gap-[1cqw] py-[0.4cqw]">
      <span className="h-px w-[8cqw] bg-[var(--cert-accent)] opacity-70" />
      <span className="size-[0.9cqw] rotate-45 bg-[var(--cert-accent)]" />
      <span className="h-px w-[8cqw] bg-[var(--cert-accent)] opacity-70" />
    </div>
  );
}
