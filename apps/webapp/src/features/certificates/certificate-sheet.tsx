"use client";

import type { CSSProperties } from "react";
import {
  DEFAULT_CERTIFICATE_DESIGN,
  type Certificate,
  type CertificateDesign,
  type CertificateNameFont,
} from "@corelearn/contracts";

import { TenantLogo } from "@/components/tenant-logo";
import { DARK_SURFACES, LIGHT_SURFACES } from "@corelearn/ui/lib/brand";
import { relativeLuminance } from "@corelearn/ui/lib/color";
import { formatLongDate } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

/** What a sheet needs to say. A real certificate, or the designer's sample. */
export type CertificateSheetContent = Pick<
  Certificate,
  "learnerName" | "title" | "issuedAt" | "verificationCode" | "design"
>;

/** Each face, with a fallback that keeps the look if it has not loaded. */
export const FONT_STACKS: Record<CertificateNameFont, string> = {
  brand: "var(--font-display)",
  serif: "var(--font-cert-serif), Georgia, serif",
  garamond: "var(--font-cert-garamond), Garamond, Georgia, serif",
  engraved: "var(--font-cert-engraved), 'Times New Roman', serif",
  geometric: "var(--font-cert-geometric), ui-sans-serif, system-ui, sans-serif",
  typewriter: "var(--font-cert-typewriter), 'Courier New', monospace",
  script: "var(--font-cert-script), cursive",
  handwriting: "var(--font-cert-handwriting), cursive",
};

/** The script hands have small letters for their size, so they are set larger. */
const NAME_SCALE: Partial<Record<CertificateNameFont, number>> = {
  script: 1.3,
  handwriting: 1.1,
};

/** Written out whole, so the stylesheet has each one. */
const LOGO_HEIGHTS: Record<CertificateDesign["logoSize"], string> = {
  small: "h-[calc(3.5*var(--u))]",
  medium: "h-[calc(5*var(--u))]",
  large: "h-[calc(7.5*var(--u))]",
};

/** Faces that read as italic already, or have no italic worth using. */
const NO_ITALIC = new Set<CertificateNameFont>([
  "engraved",
  "typewriter",
  "script",
  "handwriting",
  "geometric",
]);

/**
 * Ink for a paper: the dark theme's near-black on a light one, the light
 * theme's near-white on a dark one — so a chosen background can never leave
 * the type unreadable. Quieter text is the ink let partly into the paper.
 */
function inkFor(paper: string): { ink: string; muted: string } {
  // The WCAG midpoint the brand palette uses to decide the same question.
  const ink =
    relativeLuminance(paper) > 0.18 ? DARK_SURFACES.background : LIGHT_SURFACES.card;
  return { ink, muted: `color-mix(in oklab, ${ink} 68%, ${paper})` };
}

/**
 * The certificate as a document.
 *
 * Laid out in a fixed A4 aspect box — landscape or portrait — so that what is
 * on screen is what comes out of the printer, and so the type keeps its
 * proportions when the box is a thumbnail in a list. Every size is a multiple
 * of `--u`, which is a hundredth of the sheet's width in landscape and a little
 * more in portrait, so a portrait sheet prints its type at much the same size.
 *
 * How it looks and what it says around the learner's name and the course come
 * from its template's design — see CertificateDesign and DECISIONS 198, 205.
 * The template designer renders this same component as its preview, so what
 * an administrator sees there is exactly what a learner gets.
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
  const portrait = design.orientation === "portrait";

  /*
   * The paper and its ink. With no paper chosen, the sheet follows the app's
   * light or dark theme as before.
   */
  const paper =
    design.backgroundColor === null
      ? {
          paper: "var(--card)",
          ink: "var(--foreground)",
          muted: "var(--muted-foreground)",
        }
      : { paper: design.backgroundColor, ...inkFor(design.backgroundColor) };

  /*
   * The accent drives the frame, the rules, the seal and the course title.
   * Rules take it as it is; text mixes it with the ink, so a pale accent on a
   * light sheet, or a dark one on a dark sheet, still reads.
   */
  const accent = design.accentColor ?? "var(--primary)";
  const sheetStyle = {
    "--u": portrait ? "1.35cqw" : "1cqw",
    "--cert-paper": paper.paper,
    "--cert-ink": paper.ink,
    "--cert-muted": paper.muted,
    "--cert-accent": accent,
    "--cert-accent-text":
      design.accentColor === null && design.backgroundColor === null
        ? "var(--primary-strong)"
        : `color-mix(in oklab, ${accent} 70%, ${paper.ink})`,
    "--cert-title-font": FONT_STACKS[design.titleFont],
    "--cert-name-font": FONT_STACKS[design.nameFont],
    ...patternStyle(design.pattern),
  } as CSSProperties;

  const nameScale = NAME_SCALE[design.nameFont] ?? 1;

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
      style={sheetStyle}
      data-orientation={design.orientation}
      className={cn(
        "@container w-full overflow-hidden rounded-card border border-border bg-[var(--cert-paper)] text-[var(--cert-ink)]",
        portrait ? "aspect-[210/297]" : "aspect-[297/210]",
        className,
      )}
    >
      <div
        className={cn(
          "relative flex size-full flex-col justify-center",
          minimal
            ? "items-start pr-[calc(8*var(--u))] pl-[calc(12*var(--u))] text-left"
            : "items-center px-[calc(9*var(--u))] text-center",
        )}
      >
        {design.pattern !== "none" ? (
          <div
            aria-hidden
            className="absolute inset-0 [background-image:var(--cert-pattern)] [background-size:var(--cert-pattern-size)]"
          />
        ) : null}

        <Watermark mark={design.watermark} organizationName={organizationName} />

        <Frame style={design.style} />

        <div
          className={cn(
            "relative flex w-full flex-col gap-[calc(1.1*var(--u))]",
            minimal ? "items-start" : "items-center",
          )}
        >
          {/* The organisation's, not ours: a certificate is the one thing
              here that leaves the product and gets printed or forwarded. */}
          {design.showLogo ? (
            <TenantLogo
              height={44}
              className={cn("mb-[calc(1.5*var(--u))]", LOGO_HEIGHTS[design.logoSize])}
              decorative
            />
          ) : null}

          <p
            className={cn(
              "[font-family:var(--cert-title-font)] text-[calc(1.8*var(--u))] text-[var(--cert-muted)] uppercase",
              design.style === "classic" ? "tracking-[0.4em]" : "tracking-[0.3em]",
            )}
          >
            {design.heading}
          </p>

          {design.intro ? (
            <p className="pt-[calc(0.8*var(--u))] text-[calc(1.9*var(--u))] text-[var(--cert-muted)]">
              {design.intro}
            </p>
          ) : null}
          <p
            className={cn(
              "[font-family:var(--cert-name-font)] leading-tight text-balance",
              design.style === "classic" && !NO_ITALIC.has(design.nameFont) && "italic",
            )}
            style={{ fontSize: `calc(${String(5.4 * nameScale)} * var(--u))` }}
          >
            {certificate.learnerName}
          </p>

          {design.style === "classic" ? <Ornament /> : null}

          {design.completion ? (
            <p className="text-[calc(1.9*var(--u))] text-[var(--cert-muted)]">
              {design.completion}
            </p>
          ) : null}
          <p className="[font-family:var(--cert-title-font)] text-[calc(3.4*var(--u))] leading-tight text-balance text-[var(--cert-accent-text)]">
            {certificate.title}
          </p>

          {design.closing ? (
            <p
              className={cn(
                "max-w-[calc(70*var(--u))] pt-[calc(0.6*var(--u))] text-[calc(1.6*var(--u))] text-pretty text-[var(--cert-muted)]",
                !minimal && "mx-auto",
              )}
            >
              {design.closing}
            </p>
          ) : null}

          {design.signatories.length > 0 ? (
            <div
              className={cn(
                "flex w-full flex-wrap gap-x-[calc(8*var(--u))] gap-y-[calc(2*var(--u))] pt-[calc(3.4*var(--u))]",
                minimal ? "justify-start" : "justify-center",
              )}
            >
              {design.signatories.map((signatory, index) => (
                <div
                  // Two at most, and they have no ids of their own.
                  key={index}
                  className={cn(
                    "w-[calc(22*var(--u))]",
                    minimal ? "text-left" : "text-center",
                  )}
                >
                  <p className="truncate [font-family:var(--cert-name-font)] text-[calc(2.2*var(--u))] italic">
                    {signatory.name}
                  </p>
                  <div
                    aria-hidden
                    className="mt-[calc(0.6*var(--u))] h-px w-full bg-[var(--cert-ink)] opacity-40"
                  />
                  {signatory.role ? (
                    <p className="truncate pt-[calc(0.6*var(--u))] text-[calc(1.4*var(--u))] text-[var(--cert-muted)]">
                      {signatory.role}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <dl
            className={cn(
              "flex flex-wrap items-baseline gap-x-[calc(4*var(--u))] gap-y-[calc(1*var(--u))] text-[calc(1.5*var(--u))]",
              minimal ? "justify-start" : "justify-center",
              design.signatories.length > 0
                ? "pt-[calc(2.4*var(--u))]"
                : "pt-[calc(3*var(--u))]",
            )}
          >
            {details.map((detail) => (
              <div key={detail.label}>
                <dt className="text-[var(--cert-muted)]">{detail.label}</dt>
                <dd
                  className={cn("font-medium", detail.mono && "font-mono tracking-wide")}
                >
                  {detail.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {design.showSeal ? <Seal /> : null}
      </div>
    </div>
  );
}

/**
 * Words or the logo across the paper, behind the type. One large mark in the
 * middle, or the same mark tiled over a field twice the sheet's size and
 * turned as a whole, so the rows run at the chosen angle to the edges.
 */
function Watermark({
  mark,
  organizationName,
}: {
  mark: CertificateDesign["watermark"];
  organizationName: string;
}) {
  if (mark.kind === "none") return null;

  const item =
    mark.kind === "logo" ? (
      <span
        className="block shrink-0"
        style={{ height: `calc(${String(mark.size * 2)} * var(--u))` }}
      >
        <TenantLogo height={88} decorative className="h-full w-auto" />
      </span>
    ) : (
      <span
        className="shrink-0 [font-family:var(--cert-title-font)] font-semibold tracking-[0.12em] whitespace-nowrap uppercase"
        style={{ fontSize: `calc(${String(mark.size)} * var(--u))`, lineHeight: 1 }}
      >
        {mark.text || organizationName}
      </span>
    );

  const style = {
    opacity: mark.opacity / 100,
    color: mark.color === "accent" ? "var(--cert-accent)" : "var(--cert-ink)",
  };
  // Anticlockwise from level, as people describe a slant; CSS turns clockwise.
  const turn = `rotate(${String(-mark.angle)}deg)`;

  if (mark.layout === "single") {
    // Centred on the sheet by its own middle, so a long word turned upright
    // stays centred rather than being laid out flat first and then turned.
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={style}
      >
        <div
          className="absolute top-1/2 left-1/2"
          style={{ transform: `translate(-50%, -50%) ${turn}` }}
        >
          {item}
        </div>
      </div>
    );
  }

  // Enough copies to cover the turned field at the smallest size, no more.
  const copies = Math.min(240, Math.ceil(2400 / mark.size));
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={style}
    >
      <div
        className="absolute -inset-1/2 flex flex-wrap content-center items-center justify-center"
        style={{
          transform: turn,
          gap: `calc(${String(mark.size)} * var(--u)) calc(${String(mark.size * 1.6)} * var(--u))`,
        }}
      >
        {Array.from({ length: copies }, (_, index) => (
          <span key={index} className="contents">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The faint texture behind a certificate, in the accent colour. */
function patternStyle(pattern: CertificateDesign["pattern"]): Record<string, string> {
  const ink = "color-mix(in oklab, var(--cert-accent) 14%, transparent)";
  switch (pattern) {
    case "dots":
      return {
        "--cert-pattern": `radial-gradient(circle, ${ink} calc(0.22 * var(--u)), transparent calc(0.26 * var(--u)))`,
        "--cert-pattern-size": "calc(2.4 * var(--u)) calc(2.4 * var(--u))",
      };
    case "lines":
      return {
        "--cert-pattern": `repeating-linear-gradient(135deg, ${ink} 0 calc(0.12 * var(--u)), transparent calc(0.12 * var(--u)) calc(1.4 * var(--u)))`,
        "--cert-pattern-size": "auto",
      };
    case "grid":
      return {
        "--cert-pattern": `linear-gradient(${ink} calc(0.08 * var(--u)), transparent calc(0.08 * var(--u))), linear-gradient(90deg, ${ink} calc(0.08 * var(--u)), transparent calc(0.08 * var(--u)))`,
        "--cert-pattern-size": "calc(3 * var(--u)) calc(3 * var(--u))",
      };
    default:
      return {};
  }
}

/** The decoration behind the type, which is most of what tells the styles apart. */
function Frame({ style }: { style: CertificateDesign["style"] }) {
  switch (style) {
    case "classic":
      return (
        <>
          <div
            aria-hidden
            className="absolute inset-[calc(2.6*var(--u))] rounded-[calc(0.6*var(--u))] border-[calc(0.35*var(--u))] border-[var(--cert-accent)]"
          />
          <div
            aria-hidden
            className="absolute inset-[calc(3.8*var(--u))] rounded-[calc(0.3*var(--u))] border border-[var(--cert-accent)] opacity-60"
          />
        </>
      );
    case "minimal":
      return (
        <div
          aria-hidden
          className="absolute top-[calc(8*var(--u))] bottom-[calc(8*var(--u))] left-[calc(6*var(--u))] w-[calc(0.8*var(--u))] rounded-full bg-[var(--cert-accent)]"
        />
      );
    default:
      /* A quiet brand frame rather than a border-everything certificate. */
      return (
        <>
          <div
            aria-hidden
            className="absolute inset-[calc(3*var(--u))] rounded-card border border-[var(--cert-accent)] opacity-30"
          />
          <div
            aria-hidden
            className="absolute inset-x-[calc(3*var(--u))] top-[calc(3*var(--u))] h-[calc(1.2*var(--u))] rounded-t-card bg-[var(--cert-accent)]"
          />
        </>
      );
  }
}

/** A short rule with a diamond in it, under the name on a classic certificate. */
function Ornament() {
  return (
    <div
      aria-hidden
      className="flex items-center gap-[calc(1*var(--u))] py-[calc(0.4*var(--u))]"
    >
      <span className="h-px w-[calc(8*var(--u))] bg-[var(--cert-accent)] opacity-70" />
      <span className="size-[calc(0.9*var(--u))] rotate-45 bg-[var(--cert-accent)]" />
      <span className="h-px w-[calc(8*var(--u))] bg-[var(--cert-accent)] opacity-70" />
    </div>
  );
}

/**
 * A rosette in the accent colour, low in the right-hand corner: the stamp that
 * says somebody official means it. Drawn rather than an image, so it takes the
 * template's colour and prints sharp at any size.
 */
function Seal() {
  const points = 24;
  const bumps = Array.from({ length: points * 2 }, (_, index) => {
    const angle = (Math.PI * index) / points;
    const radius = index % 2 === 0 ? 50 : 45;
    return `${(50 + radius * Math.sin(angle)).toFixed(2)},${(50 - radius * Math.cos(angle)).toFixed(2)}`;
  }).join(" ");

  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      className="absolute right-[calc(7*var(--u))] bottom-[calc(6*var(--u))] size-[calc(10*var(--u))]"
    >
      <polygon points={bumps} fill="var(--cert-accent)" />
      <circle
        cx="50"
        cy="50"
        r="36"
        fill="none"
        stroke="var(--cert-paper)"
        strokeWidth="2"
      />
      <circle
        cx="50"
        cy="50"
        r="31"
        fill="none"
        stroke="var(--cert-paper)"
        strokeWidth="0.8"
      />
      <path
        d="M50 33 L54.5 45 L67 45.5 L57 53 L60.8 65.5 L50 58.2 L39.2 65.5 L43 53 L33 45.5 L45.5 45 Z"
        fill="var(--cert-paper)"
      />
    </svg>
  );
}
