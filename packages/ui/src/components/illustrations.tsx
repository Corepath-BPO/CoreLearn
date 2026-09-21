import { cn } from "@corelearn/ui/lib/utils";

export type SpotIllustrationProps = {
  size?: number;
  className?: string;
};

/**
 * Spot illustrations for empty states and celebrations.
 *
 * One family, one construction: a soft `--primary-soft` disc, shapes drawn in
 * `--primary-strong` at a single 1.5px stroke weight, and at most one
 * `--reward` accent to mark the moments that are rewards. Mixing illustration
 * styles is the fastest way to make a product look assembled rather than
 * designed, so these deliberately share every parameter.
 *
 * All of them take their colour from tokens, so they follow the theme.
 */

function Frame({
  size = 96,
  className,
  children,
}: SpotIllustrationProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <circle cx="48" cy="48" r="48" className="fill-primary-soft" />
      <g
        className="stroke-primary-strong"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        {children}
      </g>
    </svg>
  );
}

/** Nothing assigned yet — an empty shelf rather than a sad face. */
export function NoCoursesIllustration(props: SpotIllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="26" y="30" width="20" height="38" rx="2" />
      <rect x="50" y="38" width="20" height="30" rx="2" />
      <path d="M26 44h20M50 50h20" />
      <path d="M22 68h52" />
    </Frame>
  );
}

/** Search or filter returned nothing. */
export function NoResultsIllustration(props: SpotIllustrationProps) {
  return (
    <Frame {...props}>
      <circle cx="44" cy="44" r="15" />
      <path d="M55 55l12 12" />
      <path d="M38 44h12" />
    </Frame>
  );
}

/** All caught up — inbox zero, nothing to grade, no overdue learners. */
export function AllCaughtUpIllustration(props: SpotIllustrationProps) {
  return (
    <Frame {...props}>
      <path d="M30 48l12 12 24-24" />
      <circle cx="48" cy="48" r="26" strokeDasharray="4 6" />
    </Frame>
  );
}

/** A certificate earned. Carries the single reward accent. */
export function CertificateIllustration(props: SpotIllustrationProps) {
  const { size = 96, className } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <circle cx="48" cy="48" r="48" className="fill-primary-soft" />
      <g
        className="stroke-primary-strong"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <rect x="26" y="24" width="44" height="34" rx="3" />
        <path d="M34 34h28M34 42h20" />
      </g>
      <g className="stroke-reward" strokeWidth="1.5" strokeLinecap="round" fill="none">
        <circle cx="48" cy="64" r="8" className="fill-reward" />
        <path d="M44 70l-3 10 7-4 7 4-3-10" />
      </g>
    </svg>
  );
}

/** Course finished. The celebration moment's illustration. */
export function CourseCompleteIllustration(props: SpotIllustrationProps) {
  const { size = 96, className } = props;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <circle cx="48" cy="48" r="48" className="fill-primary-soft" />
      <g
        className="stroke-primary-strong"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M32 40h32v16a16 16 0 0 1-32 0z" />
        <path d="M32 44h-6a6 6 0 0 0 6 6M64 44h6a6 6 0 0 1-6 6" />
        <path d="M48 72v8M38 80h20" />
      </g>
      <g className="stroke-reward" strokeWidth="1.5" strokeLinecap="round" fill="none">
        <path d="M40 26l2 6M56 26l-2 6M48 22v7" />
      </g>
    </svg>
  );
}

/** No notes yet. */
export function NoNotesIllustration(props: SpotIllustrationProps) {
  return (
    <Frame {...props}>
      <rect x="30" y="26" width="36" height="44" rx="3" />
      <path d="M38 38h20M38 47h20M38 56h12" />
    </Frame>
  );
}

/** Something went wrong. Not apologetic, just clear. */
export function ErrorIllustration({ size = 96, className }: SpotIllustrationProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={cn("shrink-0", className)}
      aria-hidden
    >
      <circle cx="48" cy="48" r="48" className="fill-muted" />
      <g
        className="stroke-muted-foreground"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M48 26l22 40H26z" />
        <path d="M48 42v12" />
        <circle cx="48" cy="60" r="1.5" className="fill-muted-foreground" />
      </g>
    </svg>
  );
}
