"use client";

import { useState } from "react";
import { PencilSimple, Plus, Trash } from "@phosphor-icons/react/dist/ssr";
import {
  useBadges,
  useLevels,
  useRemoveBadge,
  useSaveBadge,
  useTenant,
  useUpdateTenant,
} from "@corelearn/api-client";
import { toId, type Badge as BadgeRecord, type BadgeIconKey } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatCount } from "@corelearn/ui/lib/format";

import { BADGE_ICONS } from "@/features/achievements/badge-icons";

const ICON_KEYS: BadgeIconKey[] = [
  "rocket",
  "medal",
  "fire",
  "certificate",
  "target",
  "lightning",
  "crown",
  "handshake",
];

const ICON_LABELS: Record<BadgeIconKey, string> = {
  rocket: "Rocket",
  medal: "Medal",
  fire: "Flame",
  certificate: "Certificate",
  target: "Target",
  lightning: "Lightning",
  crown: "Crown",
  handshake: "Handshake",
};

/** Creating or editing one badge. */
function BadgeDialog({
  badge,
  open,
  onOpenChange,
}: {
  badge: BadgeRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const saveBadge = useSaveBadge();
  const [form, setForm] = useState({
    name: badge?.name ?? "",
    description: badge?.description ?? "",
    criteria: badge?.criteria ?? "",
    iconKey: badge?.iconKey ?? "medal",
  });

  const canSubmit =
    form.name.trim().length > 0 &&
    form.description.trim().length > 0 &&
    form.criteria.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{badge ? "Edit badge" : "New badge"}</DialogTitle>
          <DialogDescription>
            Criteria are shown on the locked badge, so a learner can see what earns it.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            saveBadge.mutate(
              {
                badgeId: badge ? toId(badge.id) : null,
                name: form.name.trim(),
                description: form.description.trim(),
                criteria: form.criteria.trim(),
                iconKey: form.iconKey,
              },
              {
                onSuccess: () => {
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <div>
            <Label htmlFor="badge-name">Name</Label>
            <Input
              id="badge-name"
              value={form.name}
              className="mt-2"
              placeholder="Fast starter"
              onChange={(event) => {
                setForm({ ...form, name: event.target.value });
              }}
            />
          </div>

          <div>
            <Label htmlFor="badge-description">Description</Label>
            <Input
              id="badge-description"
              value={form.description}
              className="mt-2"
              placeholder="Finished your first course inside a week."
              onChange={(event) => {
                setForm({ ...form, description: event.target.value });
              }}
            />
          </div>

          <div>
            <Label htmlFor="badge-criteria">What earns it</Label>
            <Textarea
              id="badge-criteria"
              rows={2}
              value={form.criteria}
              className="mt-2"
              placeholder="Finish a course within 7 days of being enrolled"
              onChange={(event) => {
                setForm({ ...form, criteria: event.target.value });
              }}
            />
            <p className="pt-1.5 text-sm text-muted-foreground">
              Written for the learner. Awarding is a phase 2 rule engine — for now this is
              the promise, not the trigger.
            </p>
          </div>

          <div className="max-w-48">
            <Label htmlFor="badge-icon">Icon</Label>
            <Select
              value={form.iconKey}
              onValueChange={(value) => {
                setForm({ ...form, iconKey: value as BadgeIconKey });
              }}
            >
              <SelectTrigger id="badge-icon" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ICON_KEYS.map((key) => {
                  const Icon = BADGE_ICONS[key];
                  return (
                    <SelectItem key={key} value={key}>
                      <Icon weight={ICON_WEIGHT} aria-hidden />
                      {ICON_LABELS[key]}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {saveBadge.error ? (
            <p role="alert" className="text-sm text-destructive">
              {saveBadge.error.message}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit || saveBadge.isPending}>
              {saveBadge.isPending ? "Saving…" : badge ? "Save changes" : "Create badge"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Gamification configuration.
 *
 * The master switch is first, and turning it off is honest about what it
 * does — the badges stay, they just stop being shown. Levels are read-only:
 * they are fixed in phase 1 and an editable table that discards its edits is
 * worse than a table that says it is fixed.
 */
export function AdminGamification() {
  const badges = useBadges();
  const levels = useLevels();
  const tenant = useTenant();
  const updateTenant = useUpdateTenant();
  const removeBadge = useRemoveBadge();

  const [editing, setEditing] = useState<BadgeRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState<BadgeRecord | null>(null);

  const settings = tenant.data?.settings;

  return (
    <>
      <PageHeader
        title="Gamification"
        description="Points, levels and badges — and whether any of it is shown."
        actions={
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            New badge
          </Button>
        }
      />

      <div className="space-y-8 pt-6">
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="rounded-card border border-border bg-card p-6">
            <h2 className="pb-2 font-medium">What learners see</h2>
            {settings ? (
              <>
                <SettingToggle
                  id="gamification-enabled"
                  label="Points, levels and badges"
                  description="Turning this off hides all of it. Nothing is deleted, and points keep accruing underneath."
                  checked={settings.gamificationEnabled}
                  disabled={updateTenant.isPending}
                  onChange={(next) => {
                    updateTenant.mutate({
                      settings: { ...settings, gamificationEnabled: next },
                    });
                  }}
                />
                <SettingToggle
                  id="leaderboards-enabled"
                  label="Leaderboards"
                  description="People can still opt out individually. This removes the board for everyone."
                  checked={settings.leaderboardsEnabled}
                  disabled={updateTenant.isPending || !settings.gamificationEnabled}
                  onChange={(next) => {
                    updateTenant.mutate({
                      settings: { ...settings, leaderboardsEnabled: next },
                    });
                  }}
                />
              </>
            ) : (
              <Skeleton className="h-24 w-full" />
            )}
          </section>

          <section className="rounded-card border border-border bg-card p-6">
            <h2 className="pb-1 font-medium">Levels</h2>
            <p className="pb-4 text-sm text-pretty text-muted-foreground">
              Everybody climbs the same levels as they earn points. These are set for
              every organisation and cannot be changed here yet.
            </p>
            <ol className="divide-y divide-border">
              {(levels.data ?? []).map((level) => (
                <li
                  key={level.number}
                  className="flex items-baseline justify-between gap-4 py-2.5"
                >
                  <span className="font-medium">
                    {level.number}. {level.name}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {level.pointsRequired === 0
                      ? "From the start"
                      : `${formatCount(level.pointsRequired)} points`}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <section>
          <h2 className="pb-4 font-display text-xl">Badges</h2>

          {badges.isPending ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
              {[0, 1, 2].map((card) => (
                <Skeleton key={card} className="h-40 w-full rounded-card" />
              ))}
            </div>
          ) : (badges.data ?? []).length === 0 ? (
            <EmptyState
              size="sm"
              className="rounded-card border border-dashed border-border"
              illustration={<NoCoursesIllustration size={72} />}
              title="No badges yet"
              body="A badge is a named thing worth doing. Finishing quickly, a perfect quiz, a six-week streak."
              action={
                <Button
                  onClick={() => {
                    setCreating(true);
                  }}
                >
                  <Plus weight={ICON_WEIGHT} aria-hidden />
                  Create the first badge
                </Button>
              }
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {(badges.data ?? []).map((badge) => (
                <li
                  key={badge.id}
                  className="flex flex-col rounded-card border border-border bg-card p-5 text-center"
                >
                  {/* Not BadgeMedal: it captions itself "Earned" or "Locked",
                      and neither is true of a badge you are configuring. */}
                  <span
                    aria-hidden
                    className="mx-auto flex size-16 items-center justify-center rounded-full bg-reward text-reward-foreground"
                  >
                    {(() => {
                      const Icon = BADGE_ICONS[badge.iconKey];
                      return <Icon size={28} weight="fill" />;
                    })()}
                  </span>
                  <p className="pt-3 font-medium">{badge.name}</p>
                  <p className="pt-1 text-sm text-pretty text-muted-foreground">
                    {badge.description}
                  </p>
                  <p className="pt-2 text-xs text-pretty text-muted-foreground">
                    {badge.criteria}
                  </p>

                  <div className="flex flex-wrap justify-center gap-2 pt-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(badge);
                      }}
                    >
                      <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setConfirmingDelete(badge);
                      }}
                    >
                      <Trash weight={ICON_WEIGHT} aria-hidden />
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {confirmingDelete ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-card border border-destructive/40 bg-destructive/5 p-4">
              <p className="min-w-0 flex-1 text-pretty">
                Delete &ldquo;{confirmingDelete.name}&rdquo;? Anyone who earned it loses
                it — a medal with nothing behind it is worse than no medal.
              </p>
              <Button
                variant="destructive"
                disabled={removeBadge.isPending}
                onClick={() => {
                  removeBadge.mutate(confirmingDelete.id, {
                    onSuccess: () => {
                      setConfirmingDelete(null);
                    },
                  });
                }}
              >
                {removeBadge.isPending ? "Deleting…" : "Yes, delete it"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setConfirmingDelete(null);
                }}
              >
                Keep it
              </Button>
            </div>
          ) : null}
        </section>

        {updateTenant.error ? (
          <p role="alert" className="text-sm text-destructive">
            {updateTenant.error.message}
          </p>
        ) : null}
      </div>

      {creating ? <BadgeDialog badge={null} open onOpenChange={setCreating} /> : null}

      {editing ? (
        <BadgeDialog
          key={editing.id}
          badge={editing}
          open
          onOpenChange={(next) => {
            if (!next) setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}
