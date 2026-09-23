// @vitest-environment node
import { describe, expect, it } from "vitest";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed } from "./seed";

/**
 * The engagement screens are mostly filters over the same data, which is
 * exactly where a control that looks like it works and does not can hide. The
 * leaderboard shipped that way: scope and period were accepted and ignored.
 */

function client() {
  return new MockApiClient(
    new MockConfigStore({
      persona: "LEARNER",
      latency: "fast",
      failNextRequest: false,
      emptyMode: false,
    }),
  );
}

const store = buildSeed();

describe("leaderboard", () => {
  it("narrows to the viewer's own groups", async () => {
    const api = client();
    const everyone = await api.gamification.leaderboard("ORGANIZATION", "ALL_TIME");
    const team = await api.gamification.leaderboard("GROUP", "ALL_TIME");

    expect(team.entries.length).toBeGreaterThan(0);
    expect(
      team.entries.length,
      "a team board the size of the whole org is not a team board",
    ).toBeLessThan(everyone.entries.length);

    const orgIds = new Set(everyone.entries.map((entry) => entry.user.id));
    for (const entry of team.entries) {
      expect(orgIds.has(entry.user.id), entry.user.email).toBe(true);
    }
  });

  it("counts only the points earned inside the period", async () => {
    const api = client();
    const week = await api.gamification.leaderboard("ORGANIZATION", "WEEK");
    const allTime = await api.gamification.leaderboard("ORGANIZATION", "ALL_TIME");

    const weekTotal = week.entries.reduce((sum, entry) => sum + entry.points, 0);
    const allTimeTotal = allTime.entries.reduce((sum, entry) => sum + entry.points, 0);
    expect(weekTotal).toBeLessThan(allTimeTotal);

    const allTimeFor = new Map(allTime.entries.map((e) => [e.user.id, e.points]));
    for (const entry of week.entries) {
      const lifetime = allTimeFor.get(entry.user.id);
      if (lifetime === undefined) continue;
      expect(entry.points, entry.user.email).toBeLessThanOrEqual(lifetime);
    }
  });

  it("ranks from one, in descending order, with nobody on zero", async () => {
    const api = client();
    const board = await api.gamification.leaderboard("ORGANIZATION", "ALL_TIME");

    expect(board.entries[0]?.rank).toBe(1);
    board.entries.forEach((entry, index) => {
      expect(entry.rank).toBe(index + 1);
      expect(entry.points).toBeGreaterThan(0);
      const next = board.entries[index + 1];
      if (next) expect(entry.points).toBeGreaterThanOrEqual(next.points);
    });
  });

  it("leaves people who opted out off the board entirely", async () => {
    const api = client();
    const board = await api.gamification.leaderboard("ORGANIZATION", "ALL_TIME");

    const optedOut = new Set(
      store.users.filter((u) => !u.preferences.leaderboardOptIn).map((u) => u.id),
    );
    expect(optedOut.size, "somebody opted out in the seed").toBeGreaterThan(0);

    for (const entry of board.entries) {
      expect(optedOut.has(entry.user.id), entry.user.email).toBe(false);
    }
  });
});

describe("preferences", () => {
  it("puts the viewer on the board once they opt in", async () => {
    const api = client();
    const before = await api.gamification.leaderboard("ORGANIZATION", "ALL_TIME");
    expect(before.viewerOptedIn).toBe(false);
    expect(before.viewerRank).toBeNull();

    const me = await api.auth.me();
    await api.me.updatePreferences({ ...me.user.preferences, leaderboardOptIn: true });

    const after = await api.gamification.leaderboard("ORGANIZATION", "ALL_TIME");
    expect(after.viewerOptedIn).toBe(true);
    expect(after.viewerRank).not.toBeNull();
    expect(after.entries.some((entry) => entry.isViewer)).toBe(true);
  });

  it("keeps the rest of the preferences when one changes", async () => {
    const api = client();
    const me = await api.auth.me();
    const updated = await api.me.updatePreferences({
      ...me.user.preferences,
      reduceMotion: !me.user.preferences.reduceMotion,
    });

    expect(updated.preferences.reduceMotion).toBe(!me.user.preferences.reduceMotion);
    expect(updated.preferences.notifications).toEqual(me.user.preferences.notifications);
  });
});

describe("notes", () => {
  it("updates and removes a note, and keeps its context", async () => {
    const api = client();
    const before = await api.notes.list();
    expect(before.length).toBeGreaterThan(0);

    const first = before[0];
    if (!first) return;

    const edited = await api.notes.update(first.id, "Rewritten.");
    expect(edited.body).toBe("Rewritten.");
    expect(edited.unitId, "editing must not move the note").toBe(first.unitId);

    const listed = await api.notes.list();
    expect(listed.find((note) => note.id === first.id)?.body).toBe("Rewritten.");
    expect(listed.find((note) => note.id === first.id)?.courseTitle).toBe(
      first.courseTitle,
    );

    await api.notes.remove(first.id);
    const after = await api.notes.list();
    expect(after.some((note) => note.id === first.id)).toBe(false);
    expect(after.length).toBe(before.length - 1);
  });
});
