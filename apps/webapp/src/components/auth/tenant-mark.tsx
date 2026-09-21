"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys, useApiClient } from "@corelearn/api-client";

import { Skeleton } from "@corelearn/ui/components/skeleton";
import { BrandMark } from "@corelearn/ui/components/brand";

/**
 * The organization's mark on every auth screen.
 *
 * Loaded rather than hardcoded: on a tenanted deployment this is the only
 * signal that you are signing in to the right place. Falls back to the
 * CoreLearn mark while it loads, so the screen never appears blank.
 */
export function TenantMark() {
  const api = useApiClient();
  const tenant = useQuery({
    queryKey: queryKeys.settings.tenant(),
    queryFn: () => api.settings.tenant(),
    staleTime: 10 * 60_000,
  });

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {tenant.data ? (
        <span
          aria-hidden
          className="flex size-12 items-center justify-center rounded-hero bg-primary font-display text-lg font-semibold text-primary-foreground"
        >
          {tenant.data.name.slice(0, 2).toUpperCase()}
        </span>
      ) : (
        <BrandMark size={48} />
      )}

      {tenant.isPending ? (
        <Skeleton className="h-6 w-40" />
      ) : (
        <h1 className="font-display text-2xl">{tenant.data?.name ?? "CoreLearn"}</h1>
      )}

      <p className="text-sm text-muted-foreground">Learning at work</p>
    </div>
  );
}
