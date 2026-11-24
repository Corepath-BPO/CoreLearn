"use client";

import { useState } from "react";
import { DownloadSimple, Trash } from "@phosphor-icons/react/dist/ssr";
import { useDeleteOrganisation, useExportOrganisation } from "@corelearn/api-client";
import type { Tenant } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { SettingsSection } from "./section";

/** The owner's: take everything out, or close the organisation for good. */
export function DangerZone({ tenant }: { tenant: Tenant }) {
  const exportData = useExportOrganisation();
  const [deleting, setDeleting] = useState(false);

  return (
    <SettingsSection
      id="danger"
      title="Danger zone"
      tone="danger"
      description="Only you see this, as the owner."
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Export your data</p>
          <p className="max-w-reading pt-0.5 text-sm text-pretty text-muted-foreground">
            Everything about your people, groups, courses, enrolments, certificates and
            hand-ins, as one JSON file. Uploaded files are not included.
          </p>
          {exportData.error ? (
            <p role="alert" className="pt-1 text-sm text-destructive">
              {exportData.error.message}
            </p>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={exportData.isPending}
          onClick={() => {
            exportData.mutate(undefined, {
              onSuccess: ({ fileName, data }) => {
                const url = URL.createObjectURL(data);
                const link = document.createElement("a");
                link.href = url;
                link.download = fileName;
                link.click();
                setTimeout(() => {
                  URL.revokeObjectURL(url);
                }, 1000);
              },
            });
          }}
        >
          <DownloadSimple weight={ICON_WEIGHT} aria-hidden />
          {exportData.isPending ? "Preparing…" : "Download"}
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 border-t border-border pt-6">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Delete this organisation</p>
          <p className="max-w-reading pt-0.5 text-sm text-pretty text-muted-foreground">
            Removes {tenant.name} and everything in it — every person, course, record and
            file — for good. Nobody will be able to sign in at this address again. Export
            first if you might want any of it.
          </p>
        </div>
        <Button
          type="button"
          variant="destructive"
          onClick={() => {
            setDeleting(true);
          }}
        >
          <Trash weight={ICON_WEIGHT} aria-hidden />
          Delete organisation
        </Button>
      </div>

      {deleting ? (
        <DeleteDialog
          tenant={tenant}
          onClose={() => {
            setDeleting(false);
          }}
        />
      ) : null}
    </SettingsSection>
  );
}

function DeleteDialog({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const remove = useDeleteOrganisation();
  const [typed, setTyped] = useState("");
  const matches = typed.trim().toLowerCase() === tenant.slug;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !remove.isPending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {tenant.name}?</DialogTitle>
          <DialogDescription>
            This cannot be undone. Everybody is signed out, and everything is deleted.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!matches) return;
            remove.mutate(
              { confirmation: typed.trim() },
              {
                onSuccess: () => {
                  // This address has no organisation any more; the bare
                  // domain's sign-up page is the one place left to go. Another
                  // origin, so a full navigation rather than the router.
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                  window.location.assign(`${bareOrigin()}/signup`);
                },
              },
            );
          }}
        >
          <div>
            <Label htmlFor="delete-confirm">
              Type <span className="font-mono">{tenant.slug}</span> to confirm
            </Label>
            <Input
              id="delete-confirm"
              value={typed}
              autoComplete="off"
              className="mt-2 font-mono"
              onChange={(event) => {
                setTyped(event.target.value);
              }}
            />
          </div>

          {remove.error ? (
            <p role="alert" className="text-sm text-destructive">
              {remove.error.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={remove.isPending}
              onClick={onClose}
            >
              Keep it
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!matches || remove.isPending}
            >
              {remove.isPending ? "Deleting…" : "Delete everything"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** `https://acme.corelearn.app` → `https://corelearn.app`; `acme.localhost:3001` → `localhost:3001`. */
function bareOrigin(): string {
  const { protocol, hostname, port } = window.location;
  const labels = hostname.split(".");
  const hasSubdomain = hostname.endsWith(".localhost") || labels.length > 2;
  const bare = hasSubdomain ? labels.slice(1).join(".") : hostname;
  return `${protocol}//${bare}${port ? `:${port}` : ""}`;
}
