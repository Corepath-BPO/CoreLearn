"use client";

import { useState, type CSSProperties } from "react";
import { useTenant } from "@corelearn/api-client";
import { BrandMark } from "@corelearn/ui/components/brand";
import { OrgInitials } from "@corelearn/ui/components/org-initials";
import { cn } from "@corelearn/ui/lib/utils";

import { measureLogo, rememberLogoShape, useLogoShape } from "@/lib/logo-shape";
import { useProductName } from "@/lib/use-product-name";

/**
 * The organisation's logo, wherever the product's mark otherwise goes.
 *
 * A plain `<img>`, not `next/image`. The source is an address an
 * administrator typed, and next/image would either refuse it — every remote
 * host has to be listed in `remotePatterns` — or proxy it through our own
 * server, which means fetching an arbitrary address on their behalf. Neither
 * is worth it for one small image that is already the size it needs to be.
 *
 * Sized by height with the width left free, because logos are every aspect
 * ratio there is: a square badge and a wide wordmark both have to sit in the
 * same 32px strip without either being squashed. The height goes through a
 * custom property rather than an inline style so a caller can override it
 * with a class — the certificate scales its mark in container units — and
 * tailwind-merge resolves the two in the caller's favour.
 */
export function TenantLogo({
  height = 32,
  className,
  decorative = false,
  square = false,
  measure = false,
}: {
  height?: number;
  className?: string;
  /**
   * Set where the organisation is already named in text beside the logo —
   * the sign-in heading, "Issued by" on a certificate. A logo is a picture of
   * a name, and announcing it next to the same name in words is a stutter, so
   * the default is off and the callers that need it say so.
   */
  decorative?: boolean;
  /**
   * Ask for the square mark first. Set by slots too narrow for a wordmark,
   * which fall back to shrinking the full logo when no mark has been given —
   * worse than one drawn for the size, better than nothing.
   */
  square?: boolean;
  /**
   * Record whether the logo is wide or square once it loads. Only for a slot
   * that leaves the width alone: one capped narrower than the logo would
   * report its own proportions instead. See lib/logo-shape.ts.
   */
  measure?: boolean;
}) {
  const tenant = useTenant();
  const logoUrl = (square ? tenant.data?.markUrl : null) ?? tenant.data?.logoUrl ?? null;
  // The product, not the entity. In a header this image *is* the identity of
  // the thing somebody is using, and naming it after the company behind it
  // would be the one element in that header disagreeing with the rest.
  const name = useProductName();

  // Keyed on the URL rather than a boolean, so changing the logo clears a
  // previous failure without needing an effect to reset it.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  // No skeleton while it loads: the product mark is a stable, correct thing
  // to show, and swapping a grey box for a logo is a worse flicker than
  // swapping one mark for another.
  if (logoUrl === null || brokenUrl === logoUrl) {
    return (
      <BrandMark
        size={height}
        className={className}
        {...(decorative ? {} : { label: name })}
      />
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element --
       next/image is the wrong tool here; the reasons are in the docblock. */
    <img
      src={logoUrl}
      alt={decorative ? "" : name}
      style={{ "--logo-height": `${String(height)}px` } as CSSProperties}
      className={cn("h-[var(--logo-height)] w-auto max-w-44 object-contain", className)}
      onLoad={(event) => {
        if (measure) rememberLogoShape(logoUrl, measureLogo(event.currentTarget));
      }}
      onError={() => {
        // A logo that 404s should not leave a broken-image icon in the header
        // of every screen. The product mark takes over silently; an
        // administrator finds out on the settings screen, where it is fixable.
        setBrokenUrl(logoUrl);
      }}
    />
  );
}

/**
 * The identity block in a shell header.
 *
 * Three states, and the sign-in screen steps down the same three in the same
 * order: the organisation's logo, its initials beside its name, then ours.
 *
 * A wide logo stands alone, because a wordmark already spells out the name and
 * setting the two side by side reads as a mistake. A square one is a symbol —
 * at this height any words in it are too small to read — so the name sits
 * beside it, where the initials would otherwise be. Our mark only appears
 * before the tenant has loaded, the one moment when whose product this is has
 * not been established yet.
 */
export function TenantWordmark({
  height = 32,
  showName = true,
  nameClassName,
}: {
  height?: number;
  showName?: boolean;
  nameClassName?: string;
}) {
  const tenant = useTenant();
  const logoUrl = tenant.data?.logoUrl ?? null;
  const hasMark = tenant.data?.markUrl != null;
  const hasLogo = hasMark || logoUrl !== null;
  const name = useProductName();
  // Only the full logo can be wide. A small logo is square by intent, and
  // the settings screen says so when somebody gives it one that is not.
  const wide = useLogoShape(logoUrl) === "wide";

  if (hasLogo && !showName) {
    // The collapsed admin rail is 64px wide. With a square mark it gets one
    // drawn for the size; without, the full logo capped to fit, which is a
    // wordmark small enough to be a texture. Either beats showing our mark
    // inside somebody else's product.
    return <TenantLogo height={hasMark ? 28 : 24} className="max-w-10" square />;
  }

  if (hasLogo) {
    // Named when it stands alone: in a header the logo is then the only thing
    // that says whose product this is, so it carries the name for anyone who
    // cannot see it, and the link around it takes that as its own. Beside the
    // name in words it is decorative, or the name is read out twice.
    //
    // Until a logo has loaded once its shape is unknown, so the name shows:
    // never wrong, only sometimes redundant. The minimum width keeps the name
    // from shifting across when a square logo arrives.
    return (
      <>
        <TenantLogo
          height={height}
          square={logoUrl === null}
          measure={logoUrl !== null}
          decorative={!wide}
          className="min-w-[var(--logo-height)]"
        />
        {wide ? null : <span className={cn("font-display", nameClassName)}>{name}</span>}
      </>
    );
  }

  if (!tenant.data) {
    return (
      <>
        <BrandMark size={height} {...(showName ? {} : { label: name })} />
        {showName ? (
          <span className={cn("font-display", nameClassName)}>{name}</span>
        ) : null}
      </>
    );
  }

  return (
    <>
      <OrgInitials name={name} size={height} className="text-sm" />
      {showName ? (
        <span className={cn("font-display", nameClassName)}>{name}</span>
      ) : (
        <span className="sr-only">{name}</span>
      )}
    </>
  );
}
