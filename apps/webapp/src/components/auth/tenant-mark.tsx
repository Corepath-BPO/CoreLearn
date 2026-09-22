"use client";

import { useTenant } from "@corelearn/api-client";

import { Skeleton } from "@corelearn/ui/components/skeleton";
import { BrandMark } from "@corelearn/ui/components/brand";
import { OrgInitials } from "@corelearn/ui/components/org-initials";

import { TenantLogo } from "@/components/tenant-logo";
import { useProductName } from "@/lib/use-product-name";

/**
 * The organization's mark on every auth screen.
 *
 * Loaded rather than hardcoded: on a tenanted deployment this is the only
 * signal that you are signing in to the right place. Falls back to the
 * CoreLearn mark while it loads, so the screen never appears blank.
 *
 * Three steps down, in order of how much they tell you: the organisation's
 * own logo, the product's initials, then our mark. Initials rather than the
 * product mark once the name is known, because "NA" at least belongs to the
 * thing you think you are signing in to.
 */
export function TenantMark() {
  const tenant = useTenant();
  const hasLogo = tenant.data?.logoUrl != null;
  // The product, not the entity: somebody signing in has been told to go to
  // the Academy, and the company behind it is not what they are checking for.
  const productName = useProductName();

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {hasLogo ? (
        <TenantLogo height={48} className="max-w-60" decorative />
      ) : tenant.data ? (
        <OrgInitials name={productName} size={48} className="rounded-hero text-lg" />
      ) : (
        <BrandMark size={48} />
      )}

      {tenant.isPending ? (
        <Skeleton className="h-6 w-40" />
      ) : (
        <h1 className="font-display text-2xl">{productName}</h1>
      )}

      <p className="text-sm text-muted-foreground">Learning at work</p>
    </div>
  );
}
