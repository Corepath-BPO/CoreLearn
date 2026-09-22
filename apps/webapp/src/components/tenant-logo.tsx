"use client";

import { useState, type CSSProperties } from "react";
import { useTenant } from "@corelearn/api-client";
import { BrandMark } from "@corelearn/ui/components/brand";
import { OrgInitials } from "@corelearn/ui/components/org-initials";
import { cn } from "@corelearn/ui/lib/utils";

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
 * A logo stands alone, because it almost always contains the organisation's
 * name and setting the two side by side reads as a mistake. Our mark only
 * appears before the tenant has loaded — the one moment when whose product
 * this is has not been established yet.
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
  const hasMark = tenant.data?.markUrl != null;
  const hasLogo = hasMark || tenant.data?.logoUrl != null;
  const name = useProductName();

  // Named rather than decorative: in a header the logo is the only thing that
  // says whose product this is, so it carries the name for anyone who cannot
  // see it. The link around it takes that as its own name.
  //
  // The collapsed admin rail is 64px wide, so a logo there is capped to fit
  // it. A wordmark ends up small, which is the honest outcome of storing one
  // logo and asking it to work at two very different sizes — better than
  // showing our mark inside somebody else's product.
  if (hasLogo) {
    // The collapsed admin rail is 64px wide. With a square mark it gets one
    // drawn for the size; without, the full logo capped to fit, which is a
    // wordmark small enough to be a texture. Either beats showing our mark
    // inside somebody else's product.
    return showName ? (
      <TenantLogo height={height} />
    ) : (
      <TenantLogo height={hasMark ? 28 : 24} className="max-w-10" square />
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
