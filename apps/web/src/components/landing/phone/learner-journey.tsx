"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  Bell,
  BookOpen,
  Certificate,
  Check,
  Clock,
  DownloadSimple,
  House,
  LinkSimple,
  Play,
  UserCircle,
} from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import type { PhosphorIcon } from "@corelearn/ui/lib/icon";

import { linear, ramp, springAt, useTimelineFrame } from "./timeline";

/**
 * A learner's phone, acting out the three "problem" beats from the page:
 *
 *   0–89     Time, not percentages     "68% complete" turns into "12 min left"
 *   90–179   One obvious next thing    a grid of twelve equal tiles becomes one loud card
 *   180–269  Something to show for it  a certificate and its check link, then a
 *                                      reminder that arrives before it lapses
 *
 * Everything is a function of the frame number and nothing else — no CSS
 * transitions, no timers — so scrolling backwards plays it backwards. Frame 0
 * already looks finished, because it is what people see before they scroll.
 *
 * Laid out in pixels on a 360 × 740 screen and scaled as a whole to fit
 * (see scrubbed-phone.tsx). Inline styles because nearly every value is
 * computed per frame; the colours are still the theme's tokens.
 */

export const JOURNEY = { durationInFrames: 270, width: 360, height: 740 } as const;

/** A settled, readable frame near the end of each beat, for reduced motion. */
export const BEAT_REST_FRAMES = [80, 170, 262] as const;

const LEARNER = "Ana Reyes";
const COURSE = "Fire safety basics";

const C = {
  page: "var(--background)",
  ink: "var(--foreground)",
  muted: "var(--muted-foreground)",
  card: "var(--card)",
  line: "var(--border)",
  green: "var(--primary)",
  onGreen: "var(--primary-foreground)",
  greenText: "var(--primary-strong)",
  greenSoft: "var(--primary-soft)",
  onGreenSoft: "var(--primary-soft-foreground)",
  reward: "var(--reward)",
  onReward: "var(--reward-foreground)",
  warningSoft: "var(--warning-soft)",
  warning: "var(--warning-foreground)",
} as const;

const DISPLAY = "var(--font-display)";

/** A shadow tinted with the foreground, as the theme's elevation tokens are. */
function shade(alpha: number): string {
  return `rgb(26 32 20 / ${alpha.toFixed(3)})`;
}

function tint(percent: number): string {
  return `color-mix(in oklab, var(--primary) ${percent.toFixed(1)}%, transparent)`;
}

/** The content column every beat shares. */
const AREA = { x: 20, y: 176, w: 320 };

export function LearnerJourney() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        background: C.page,
        color: C.ink,
        fontFamily: "var(--font-sans)",
      }}
    >
      <StatusBar />
      <AppHeader />
      <div style={{ position: "absolute", left: 20, top: 102 }}>
        <div
          style={{
            fontFamily: DISPLAY,
            fontSize: 24,
            fontWeight: 500,
            letterSpacing: -0.4,
          }}
        >
          Morning, {LEARNER.split(" ")[0]}
        </div>
        <div style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>
          Here’s where you are.
        </div>
      </div>
      <BeatOne />
      <AlsoDue />
      <BeatTwo />
      <BeatThree />
      <CertificateActions />
      <TabBar />
      <Reminder />
    </div>
  );
}

/* ───────────────────────── chrome ───────────────────────── */

function StatusBar() {
  return (
    <div
      style={{
        position: "absolute",
        inset: "0 0 auto 0",
        height: 44,
        padding: "0 26px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        fontSize: 15,
        fontWeight: 600,
      }}
    >
      <span>9:41</span>
      <span style={{ display: "flex", gap: 5, alignItems: "center" }}>
        {[6, 9, 12].map((height) => (
          <span
            key={height}
            style={{ width: 3, height, borderRadius: 1, background: C.ink }}
          />
        ))}
        <span
          style={{
            marginLeft: 6,
            width: 22,
            height: 11,
            borderRadius: 3,
            border: `1.5px solid ${C.ink}`,
            padding: 1,
          }}
        >
          <span
            style={{
              display: "block",
              width: "75%",
              height: "100%",
              borderRadius: 1,
              background: C.ink,
            }}
          />
        </span>
      </span>
    </div>
  );
}

function AppHeader() {
  return (
    <div
      style={{
        position: "absolute",
        left: 20,
        right: 20,
        top: 52,
        height: 36,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <span
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 15,
          fontWeight: 600,
        }}
      >
        <BrandMark size={20} /> CoreLearn
      </span>
      <span
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          background: C.greenSoft,
          color: C.onGreenSoft,
          display: "grid",
          placeItems: "center",
          fontSize: 12,
          fontWeight: 600,
        }}
      >
        {initialsOf(LEARNER)}
      </span>
    </div>
  );
}

const card: CSSProperties = {
  position: "absolute",
  background: C.card,
  border: `1px solid ${C.line}`,
  borderRadius: 18,
  boxShadow: `0 12px 30px -18px ${shade(0.35)}`,
};

function Chip({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.3,
        color: C.onGreenSoft,
        background: C.greenSoft,
        borderRadius: 999,
        padding: "4px 9px",
      }}
    >
      {children}
    </span>
  );
}

/* ───────────────────── beat 1: time, not percentages ───────────────────── */

function BeatOne() {
  const f = useTimelineFrame();
  if (f > 110) return null;

  const exit = ramp(f, 90, 106);
  const swapOut = ramp(f, 30, 44);
  const swapIn = ramp(f, 36, 52);
  const glow = ramp(f, 46, 60) * (1 - ramp(f, 70, 88));

  return (
    <div
      style={{
        ...card,
        left: AREA.x,
        top: AREA.y,
        width: AREA.w,
        padding: 20,
        opacity: 1 - exit,
        transform: `translateY(${String(-40 * exit)}px) scale(${String(1 - 0.04 * exit)})`,
      }}
    >
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}
      >
        <Chip>IN PROGRESS</Chip>
        <span style={{ fontSize: 12, color: C.muted }}>Lesson 3 of 5</span>
      </div>
      <div style={{ fontFamily: DISPLAY, fontSize: 20, fontWeight: 500, marginTop: 14 }}>
        {COURSE}
      </div>

      <div
        style={{ position: "relative", height: 64, marginTop: 14, overflow: "hidden" }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            opacity: 1 - swapOut,
            transform: `translateY(${String(-56 * swapOut)}px)`,
          }}
        >
          <span
            style={{
              fontFamily: DISPLAY,
              fontSize: 46,
              fontWeight: 500,
              letterSpacing: -1.5,
            }}
          >
            68%
          </span>
          <span style={{ fontSize: 15, color: C.muted }}>complete</span>
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            opacity: swapIn,
            transform: `translateY(${String(56 * (1 - swapIn))}px)`,
          }}
        >
          <span
            style={{
              fontFamily: DISPLAY,
              fontSize: 46,
              fontWeight: 500,
              letterSpacing: -1.5,
              color: C.greenText,
            }}
          >
            12 min
          </span>
          <span style={{ fontSize: 15, color: C.muted }}>left</span>
        </div>
      </div>

      <div
        style={{
          height: 8,
          borderRadius: 4,
          background: C.line,
          marginTop: 10,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "68%",
            height: "100%",
            borderRadius: 4,
            background: C.green,
            boxShadow: `0 0 ${String(14 * glow)}px ${String(3 * glow)}px ${tint(55 * glow)}`,
          }}
        />
      </div>

      <div
        style={{
          position: "relative",
          height: 20,
          marginTop: 14,
          fontSize: 13,
          color: C.muted,
        }}
      >
        <span style={{ position: "absolute", opacity: 1 - swapOut }}>
          Some maths required.
        </span>
        <span
          style={{
            position: "absolute",
            opacity: swapIn,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <Clock size={14} weight="bold" color={C.greenText} /> About one coffee break.
        </span>
      </div>
    </div>
  );
}

/** Under beat 1: everything else on the list, also in minutes rather than percentages. */
function AlsoDue() {
  const f = useTimelineFrame();
  if (f > 112) return null;

  const exit = ramp(f, 92, 108);
  const rows = [
    { name: "Manual handling", meta: "18 min · due Fri" },
    { name: "Data protection", meta: "9 min · due 31 Oct" },
  ];

  return (
    <div
      style={{
        position: "absolute",
        left: AREA.x,
        top: 446,
        width: AREA.w,
        opacity: 1 - exit,
        transform: `translateY(${String(-30 * exit)}px)`,
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: 1,
          color: C.muted,
          marginBottom: 8,
        }}
      >
        ALSO THIS MONTH
      </div>
      {rows.map((row) => (
        <div
          key={row.name}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "12px 0",
            borderTop: `1px solid ${C.line}`,
            fontSize: 14,
          }}
        >
          <span>{row.name}</span>
          <span style={{ fontSize: 12, color: C.muted }}>{row.meta}</span>
        </div>
      ))}
    </div>
  );
}

/* ─────────────── beat 2: twelve tiles become one next thing ─────────────── */

const COLUMNS = 3;
const TILE_W = (AREA.w - 2 * 10) / COLUMNS;
const TILE_H = 64;
const CHOSEN = 4;
const TARGET = { x: AREA.x, y: AREA.y, w: AREA.w, h: 262 };

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function BeatTwo() {
  const f = useTimelineFrame();
  if (f < 92 || f > 200) return null;

  const morph = ramp(f, 124, 148);
  const exit = ramp(f, 180, 196);
  const content = ramp(f, 140, 154);
  const pulse = 1 + 0.04 * (linear(f, 158, 166) - linear(f, 166, 174));

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        opacity: 1 - exit,
        transform: `translateY(${String(-40 * exit)}px)`,
      }}
    >
      {Array.from({ length: 12 }, (_, i) => {
        const column = i % COLUMNS;
        const row = Math.floor(i / COLUMNS);
        const x = AREA.x + column * (TILE_W + 10);
        const y = AREA.y + row * (TILE_H + 10);
        const enter = springAt(f - 96 - i, { damping: 18, stiffness: 160 });

        if (i !== CHOSEN) {
          const distance =
            Math.abs(column - (CHOSEN % COLUMNS)) +
            Math.abs(row - Math.floor(CHOSEN / COLUMNS));
          const gone = ramp(f, 120 + distance * 2, 132 + distance * 2);
          return (
            <div
              key={i}
              style={{
                ...card,
                boxShadow: "none",
                borderRadius: 12,
                left: x,
                top: y,
                width: TILE_W,
                height: TILE_H,
                padding: 10,
                opacity: enter * (1 - gone),
                transform: `scale(${String((0.85 + 0.15 * enter) * (1 - 0.15 * gone))})`,
              }}
            >
              <div style={{ fontSize: 11, color: C.muted }}>Module {i + 1}</div>
              <div
                style={{
                  height: 4,
                  width: 36,
                  borderRadius: 2,
                  background: C.line,
                  marginTop: 10,
                }}
              />
            </div>
          );
        }

        // The chosen tile grows into the "Up next" card.
        return (
          <div
            key={i}
            style={{
              ...card,
              left: mix(x, TARGET.x, morph),
              top: mix(y, TARGET.y, morph),
              width: mix(TILE_W, TARGET.w, morph),
              height: mix(TILE_H, TARGET.h, morph),
              borderRadius: mix(12, 18, morph),
              borderColor: morph > 0.5 ? C.green : C.line,
              boxShadow: `0 ${String(16 * morph)}px ${String(36 * morph)}px -18px ${shade(0.45 * morph)}`,
              opacity: enter,
              transform: `scale(${String(0.85 + 0.15 * enter)})`,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 10,
                top: 10,
                fontSize: 11,
                color: C.muted,
                opacity: 1 - ramp(f, 122, 130),
              }}
            >
              Module {i + 1}
            </div>
            <div
              style={{
                position: "absolute",
                inset: 20,
                opacity: content,
                transform: `translateY(${String(12 * (1 - content))}px)`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <Chip>UP NEXT</Chip>
                <span style={{ fontSize: 12, color: C.muted }}>Lesson 4 of 5</span>
              </div>
              <div
                style={{
                  fontFamily: DISPLAY,
                  fontSize: 26,
                  fontWeight: 500,
                  letterSpacing: -0.5,
                  marginTop: 16,
                }}
              >
                Spotting hazards
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13,
                  color: C.muted,
                  marginTop: 8,
                }}
              >
                <Clock size={14} weight="bold" /> 6 min · video and 3 questions
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 52,
                  borderRadius: 12,
                  background: C.green,
                  color: C.onGreen,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  fontSize: 16,
                  fontWeight: 600,
                  transform: `scale(${String(pulse)})`,
                }}
              >
                <Play size={16} weight="fill" /> Continue
              </div>
            </div>
          </div>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: AREA.x + 4,
          top: TARGET.y + TARGET.h + 18,
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 13,
          color: C.muted,
          opacity: ramp(f, 150, 162),
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: 3, background: C.line }} />
        Then: Lesson 5 · Fire drills · 4 min
      </div>
    </div>
  );
}

/* ─────────────── beat 3: a certificate, and a reminder before it lapses ─────────────── */

function BeatThree() {
  const f = useTimelineFrame();
  if (f < 182) return null;

  const enter = springAt(f - 184, { damping: 20, stiffness: 120 });
  const seal = springAt(f - 208, { damping: 9, stiffness: 180 });
  const linkFlash = ramp(f, 214, 222) * (1 - ramp(f, 236, 250));

  return (
    <div
      style={{
        ...card,
        left: AREA.x,
        top: AREA.y,
        width: AREA.w,
        padding: 22,
        opacity: ramp(f, 184, 194),
        transform: `translateY(${String(140 * (1 - enter))}px)`,
        borderColor: C.green,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <BrandMark size={18} />
        <span
          style={{ fontSize: 11, fontWeight: 600, letterSpacing: 1.2, color: C.muted }}
        >
          CERTIFICATE OF COMPLETION
        </span>
      </div>
      <div
        style={{
          fontFamily: DISPLAY,
          fontSize: 22,
          fontWeight: 500,
          letterSpacing: -0.4,
          marginTop: 18,
        }}
      >
        {COURSE}
      </div>
      <div style={{ fontSize: 12, color: C.muted, marginTop: 14 }}>Awarded to</div>
      <div style={{ fontSize: 18, fontWeight: 500, marginTop: 2 }}>{LEARNER}</div>
      <div style={{ display: "flex", gap: 22, marginTop: 16, fontSize: 12 }}>
        <div>
          <div style={{ color: C.muted }}>Issued</div>
          <div style={{ marginTop: 2, fontWeight: 500 }}>14 Oct 2026</div>
        </div>
        <div>
          <div style={{ color: C.muted }}>Valid to</div>
          <div style={{ marginTop: 2, fontWeight: 500 }}>14 Oct 2027</div>
        </div>
      </div>
      <div style={{ height: 1, background: C.line, margin: "18px 0 14px" }} />
      <div
        style={{
          fontSize: 13,
          fontWeight: 500,
          color: C.greenText,
          background: tint(16 * linkFlash),
          borderRadius: 6,
          padding: "3px 6px",
          margin: "0 -6px",
          display: "inline-block",
        }}
      >
        corelearn.example/v/7F3K2Q
      </div>
      <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
        Anyone with the link can check it.
      </div>

      {/* Gold, because this is the one thing on the screen the learner earned. */}
      <div
        style={{
          position: "absolute",
          right: 18,
          top: 54,
          width: 54,
          height: 54,
          borderRadius: 27,
          background: C.reward,
          color: C.onReward,
          display: "grid",
          placeItems: "center",
          boxShadow: `0 8px 18px -8px ${shade(0.5)}`,
          transform: `scale(${String(seal)}) rotate(${String(-25 * (1 - seal))}deg)`,
        }}
      >
        <Check size={28} weight="bold" />
      </div>
    </div>
  );
}

function CertificateActions() {
  const f = useTimelineFrame();
  if (f < 210) return null;

  const enter = ramp(f, 214, 228);
  const actions: { icon: PhosphorIcon; label: string }[] = [
    { icon: LinkSimple, label: "Copy link" },
    { icon: DownloadSimple, label: "Download PDF" },
  ];

  return (
    <div
      style={{
        position: "absolute",
        left: AREA.x,
        // 14px under the certificate, which is 314px tall in the display face.
        top: AREA.y + 314 + 14,
        width: AREA.w,
        display: "flex",
        gap: 10,
        opacity: enter,
        transform: `translateY(${String(16 * (1 - enter))}px)`,
      }}
    >
      {actions.map(({ icon: Icon, label }) => (
        <div
          key={label}
          style={{
            flex: 1,
            height: 44,
            borderRadius: 12,
            border: `1px solid ${C.line}`,
            background: C.card,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <Icon size={15} weight="bold" /> {label}
        </div>
      ))}
    </div>
  );
}

function Reminder() {
  const f = useTimelineFrame();
  if (f < 226) return null;

  const drop = springAt(f - 228, { damping: 16, stiffness: 140 });

  return (
    <div
      style={{
        ...card,
        left: 14,
        right: 14,
        top: 48,
        padding: "12px 14px",
        display: "flex",
        gap: 12,
        alignItems: "center",
        borderRadius: 16,
        boxShadow: `0 18px 40px -16px ${shade(0.45)}`,
        transform: `translateY(${String(-120 * (1 - drop))}px)`,
      }}
    >
      <span
        style={{
          flex: "0 0 auto",
          width: 34,
          height: 34,
          borderRadius: 10,
          background: C.warningSoft,
          color: C.warning,
          display: "grid",
          placeItems: "center",
        }}
      >
        <Bell size={17} weight="bold" />
      </span>
      <span style={{ fontSize: 12, lineHeight: 1.35 }}>
        <span
          style={{
            display: "flex",
            justifyContent: "space-between",
            color: C.muted,
            fontSize: 11,
          }}
        >
          <span>CoreLearn</span>
          <span>Sep 2027</span>
        </span>
        <span style={{ display: "block", fontWeight: 600, marginTop: 1 }}>
          {COURSE} renews in 30 days
        </span>
        <span style={{ display: "block", color: C.muted }}>
          15-min refresher ready. No gap in cover.
        </span>
      </span>
    </div>
  );
}

const TABS: { icon: PhosphorIcon; label: string }[] = [
  { icon: House, label: "Home" },
  { icon: BookOpen, label: "Courses" },
  { icon: Certificate, label: "Certificates" },
  { icon: UserCircle, label: "Me" },
];

/** The app's tab bar. The current tab slides from Home to Certificates as beat 3 starts. */
function TabBar() {
  const f = useTimelineFrame();
  const toCertificates = ramp(f, 180, 194);
  const lit = [1 - toCertificates, 0, toCertificates, 0];
  const slot = AREA.w / TABS.length;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        height: 80,
        borderTop: `1px solid ${C.line}`,
        background: `color-mix(in oklab, ${C.card} 96%, transparent)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: -1,
          left: AREA.x + slot * 2 * toCertificates + slot / 2 - 14,
          width: 28,
          height: 2,
          borderRadius: 1,
          background: C.green,
        }}
      />
      <div style={{ display: "flex", padding: `8px ${String(AREA.x)}px 0` }}>
        {TABS.map(({ icon: Icon, label }, i) => (
          <div
            key={label}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 4,
              color: `color-mix(in oklab, ${C.muted}, ${C.greenText} ${((lit[i] ?? 0) * 100).toFixed(1)}%)`,
            }}
          >
            <Icon size={20} weight="bold" />
            <span style={{ fontSize: 10, fontWeight: 500 }}>{label}</span>
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 8,
          left: "50%",
          width: 120,
          height: 5,
          marginLeft: -60,
          borderRadius: 3,
          background: C.ink,
        }}
      />
    </div>
  );
}

function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
