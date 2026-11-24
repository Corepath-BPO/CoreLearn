import * as THREE from "three";

import { BRAND_MARK_DOTS } from "@corelearn/ui/components/brand";

/*
 * The shapes the landing page's particles take, one per chapter of the story.
 *
 *   0 mark     the CoreLearn mark, built from thousands of points
 *   1 drift    twelve dim progress rings, each abandoned partway round
 *   2 path     one glowing path, pulling them together, ending in gold
 *   3 rings    three rings, one per step of how it works
 *   4 field    a wide field of points for the features to stand on
 *   5 seal     a gold seal, for the certificate
 *   6 finale   the mark again, whole
 *
 * Every formation has the same number of points in the same order, so the
 * scene can morph any one into the next by mixing positions. Each is built
 * once, from a seeded generator, so the page looks the same on every visit.
 */

export const STAGE_COUNT = 7;

export type Layout = "wide" | "narrow";

export type Formation = { positions: Float32Array; colors: Float32Array };

/** A small seeded generator (mulberry32), so formations are identical every load. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEAF = new THREE.Color(BRAND_MARK_DOTS[0]?.fill ?? "green");
const GOLD = new THREE.Color(BRAND_MARK_DOTS.at(-1)?.fill ?? "gold");
/** Leaf green drained toward grey: the colour of something left unfinished. */
const MIST = new THREE.Color().setRGB(0.5, 0.56, 0.47, THREE.SRGBColorSpace);
const DEEP = new THREE.Color().setRGB(0.2, 0.36, 0.12, THREE.SRGBColorSpace);

class Builder {
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  private index = 0;

  constructor(readonly count: number) {
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
  }

  get full(): boolean {
    return this.index >= this.count;
  }

  push(x: number, y: number, z: number, color: THREE.Color, brightness: number) {
    if (this.full) return;
    const at = this.index * 3;
    this.positions[at] = x;
    this.positions[at + 1] = y;
    this.positions[at + 2] = z;
    this.colors[at] = color.r * brightness;
    this.colors[at + 1] = color.g * brightness;
    this.colors[at + 2] = color.b * brightness;
    this.index++;
  }
}

function unit(random: () => number): THREE.Vector3 {
  const z = random() * 2 - 1;
  const angle = random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, z);
}

/*
 * The mark's six dots sit on a circle of radius 32 around (52.6, 52.2) in its
 * 100-unit box; this is the C in scene units, at the brand kit's exact angles.
 */
const PATH_RADIUS = 1.35;
const MARK_DOTS = BRAND_MARK_DOTS.map((dot) => ({
  x: ((dot.cx - 52.6) / 32) * PATH_RADIUS,
  y: (-(dot.cy - 52.2) / 32) * PATH_RADIUS,
  r: (dot.r / 32) * PATH_RADIUS,
  color: new THREE.Color(dot.fill),
}));
/** The first dot sits at -50° and the C sweeps 260° clockwise to the gold one. */
const MARK_FROM = (-50 * Math.PI) / 180;
const MARK_SWEEP = (260 * Math.PI) / 180;

function mark(
  out: Builder,
  count: number,
  random: () => number,
  place: { x: number; y: number; z: number; scale: number },
) {
  const trail = Math.floor(count * 0.1);
  const weights = MARK_DOTS.map((dot) => dot.r * dot.r);
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  for (let i = 0; i < count - trail; i++) {
    let pick = random() * total;
    let dot = MARK_DOTS[0];
    for (let d = 0; d < MARK_DOTS.length; d++) {
      pick -= weights[d] ?? 0;
      if (pick <= 0) {
        dot = MARK_DOTS[d];
        break;
      }
    }
    if (!dot) continue;
    const direction = unit(random);
    // Most points on the surface, so each dot reads as a sphere rather than a cloud.
    const depth = random() < 0.72 ? 0.9 + random() * 0.1 : Math.cbrt(random());
    const radius = dot.r * depth;
    out.push(
      place.x + (dot.x + direction.x * radius) * place.scale,
      place.y + (dot.y + direction.y * radius) * place.scale,
      place.z + direction.z * radius * place.scale,
      dot.color,
      0.75 + random() * 0.45,
    );
  }

  // A faint trail along the C, so the dots read as one path.
  for (let i = 0; i < trail; i++) {
    const angle = MARK_FROM - random() * MARK_SWEEP;
    const wobble = (random() - 0.5) * 0.08;
    out.push(
      place.x + Math.cos(angle) * (PATH_RADIUS + wobble) * place.scale,
      place.y + Math.sin(angle) * (PATH_RADIUS + wobble) * place.scale,
      place.z + (random() - 0.5) * 0.1 * place.scale,
      LEAF,
      0.32,
    );
  }
}

/** Twelve progress rings, each left partway round: the grid of courses nobody finished. */
function drift(out: Builder, count: number, random: () => number, layout: Layout) {
  const columns = layout === "wide" ? 4 : 3;
  const rows = layout === "wide" ? 3 : 4;
  const spacingX = layout === "wide" ? 3.4 : 1.05;
  const spacingY = layout === "wide" ? 2.1 : 1.6;
  const ringRadius = layout === "wide" ? 0.42 : 0.3;
  const perRing = Math.floor(count / 12);

  for (let ring = 0; ring < 12; ring++) {
    const column = ring % columns;
    const row = Math.floor(ring / columns);
    const cx = (column - (columns - 1) / 2) * spacingX + (random() - 0.5) * 0.5;
    const cy = ((rows - 1) / 2 - row) * spacingY + (random() - 0.5) * 0.3;
    const cz = -1 - random() * 4.5;
    const done = 0.2 + random() * 0.55;
    const tilt = (random() - 0.5) * 0.9;

    for (let i = 0; i < perRing; i++) {
      const finished = random() < 0.72;
      const along = finished ? random() * done : done + random() * (1 - done);
      const angle = Math.PI / 2 - along * Math.PI * 2;
      const radius = ringRadius + (random() - 0.5) * 0.05;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      out.push(
        cx + x,
        cy + y * Math.cos(tilt),
        cz + y * Math.sin(tilt),
        finished ? MIST : DEEP,
        finished ? 0.6 + random() * 0.2 : 0.22,
      );
    }
  }
  for (let i = perRing * 12; i < count; i++) {
    out.push((random() - 0.5) * 10, (random() - 0.5) * 6, -3 - random() * 4, MIST, 0.15);
  }
}

const PATH_POINTS: Record<Layout, THREE.Vector3[]> = {
  wide: [
    new THREE.Vector3(-6.5, -3.4, 2),
    new THREE.Vector3(-3.2, -1.4, 0),
    new THREE.Vector3(-0.2, -0.9, -2.2),
    new THREE.Vector3(2.4, 0.6, -5),
    new THREE.Vector3(3, 2.4, -9),
    new THREE.Vector3(0.6, 3.8, -14),
  ],
  narrow: [
    new THREE.Vector3(-1.7, -4, 1),
    new THREE.Vector3(-0.4, -1.7, -1),
    new THREE.Vector3(0.9, 0.2, -3.5),
    new THREE.Vector3(0.1, 2.4, -7),
    new THREE.Vector3(-0.9, 4.4, -11),
  ],
};

/** One path, near at the bottom and receding into the distance, brightening as it goes and ending in gold. */
function path(out: Builder, count: number, random: () => number, layout: Layout) {
  const curve = new THREE.CatmullRomCurve3(PATH_POINTS[layout]);
  const milestones = [0.3, 0.58, 0.82];
  const knots = Math.floor(count * 0.05);

  for (let i = 0; i < count - knots * milestones.length; i++) {
    const t = random();
    const point = curve.getPointAt(t);
    const offset = unit(random).multiplyScalar((0.06 + random() * 0.14) * (1 - t * 0.4));
    const gold = t > 0.94;
    out.push(
      point.x + offset.x,
      point.y + offset.y,
      point.z + offset.z,
      gold ? GOLD : t < 0.15 ? DEEP : LEAF,
      gold ? 1.1 : 0.45 + t * 0.7,
    );
  }
  for (const at of milestones) {
    const centre = curve.getPointAt(at);
    for (let i = 0; i < knots; i++) {
      const offset = unit(random).multiplyScalar(0.2 + random() * 0.05);
      out.push(centre.x + offset.x, centre.y + offset.y, centre.z + offset.z, LEAF, 1.15);
    }
  }
}

/** Three rings, one per step: build, enrol, see who is on track. */
function rings(out: Builder, count: number, random: () => number, layout: Layout) {
  const centres =
    layout === "wide"
      ? [
          new THREE.Vector3(-3.5, 0.1, -1.5),
          new THREE.Vector3(0, 0.1, -1.5),
          new THREE.Vector3(3.5, 0.1, -1.5),
        ]
      : [
          new THREE.Vector3(0, 2.1, -1.5),
          new THREE.Vector3(0, 0, -1.5),
          new THREE.Vector3(0, -2.1, -1.5),
        ];
  const radius = layout === "wide" ? 1.1 : 0.72;
  const perRing = Math.floor(count / 3);

  centres.forEach((centre, index) => {
    const tilt = 1.1;
    const turn = (index - 1) * 0.45;
    for (let i = 0; i < perRing; i++) {
      const core = random() < 0.16;
      if (core) {
        const offset = unit(random).multiplyScalar(0.16 * Math.cbrt(random()));
        out.push(
          centre.x + offset.x,
          centre.y + offset.y,
          centre.z + offset.z,
          LEAF,
          1.2,
        );
        continue;
      }
      const angle = random() * Math.PI * 2;
      const r = radius + (random() - 0.5) * 0.09;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r * Math.cos(tilt);
      const z = Math.sin(angle) * r * Math.sin(tilt);
      out.push(
        centre.x + x * Math.cos(turn) + z * Math.sin(turn),
        centre.y + y,
        centre.z - x * Math.sin(turn) + z * Math.cos(turn),
        LEAF,
        0.55 + random() * 0.4,
      );
    }
  });
}

/** A wide, level field of points; the scene sends waves across it. */
function field(out: Builder, count: number, random: () => number) {
  const columns = Math.ceil(Math.sqrt(count * 1.4));
  const rows = Math.ceil(count / columns);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const depth = row / Math.max(1, rows - 1);
      out.push(
        -11 + (22 * column) / Math.max(1, columns - 1) + (random() - 0.5) * 0.05,
        -2.3,
        3 - 17 * depth,
        depth < 0.5 ? LEAF : DEEP,
        0.25 + (1 - depth) * 0.55,
      );
    }
  }
}

/** A gold seal: a ring, a burst of rays, and a faint face. */
function seal(out: Builder, count: number, random: () => number, layout: Layout) {
  const centre =
    layout === "wide" ? new THREE.Vector3(0, 0.25, -2) : new THREE.Vector3(0, 0.7, -2);
  const radius = layout === "wide" ? 2.3 : 1.15;
  const rays = 36;

  for (let i = 0; i < count; i++) {
    const roll = random();
    if (roll < 0.55) {
      const angle = random() * Math.PI * 2;
      const r = radius + (random() - 0.5) * 0.12;
      out.push(
        centre.x + Math.cos(angle) * r,
        centre.y + Math.sin(angle) * r,
        centre.z + (random() - 0.5) * 0.12,
        GOLD,
        0.8 + random() * 0.4,
      );
    } else if (roll < 0.82) {
      const ray = Math.floor(random() * rays);
      const angle = (ray / rays) * Math.PI * 2 + (random() - 0.5) * 0.02;
      const r = radius * (1.12 + random() * 0.32);
      out.push(
        centre.x + Math.cos(angle) * r,
        centre.y + Math.sin(angle) * r,
        centre.z,
        GOLD,
        0.45 + random() * 0.3,
      );
    } else {
      const angle = random() * Math.PI * 2;
      const r = radius * 0.88 * Math.sqrt(random());
      out.push(
        centre.x + Math.cos(angle) * r,
        centre.y + Math.sin(angle) * r,
        centre.z - 0.2,
        GOLD,
        0.14,
      );
    }
  }
}

/**
 * Points that stay where they are in every formation: a quiet starfield, so
 * the space between shapes is never empty.
 */
function dust(count: number, random: () => number): Formation {
  const out = new Builder(count);
  for (let i = 0; i < count; i++) {
    out.push(
      (random() - 0.5) * 22,
      (random() - 0.5) * 12,
      -14 + random() * 15,
      random() < 0.9 ? MIST : LEAF,
      0.12 + random() * 0.22,
    );
  }
  return out;
}

const PLACES: Record<
  Layout,
  { hero: Parameters<typeof mark>[3]; finale: Parameters<typeof mark>[3] }
> = {
  wide: {
    hero: { x: 2.35, y: 0.05, z: 0, scale: 1 },
    finale: { x: 0, y: 1.1, z: -0.5, scale: 0.95 },
  },
  narrow: {
    hero: { x: 0, y: 1.35, z: 0, scale: 0.58 },
    finale: { x: 0, y: 0.95, z: 0, scale: 0.62 },
  },
};

/**
 * Four random numbers per point, fixed for its life: where it flies in from,
 * how big it is, when it sets off in a morph, how it twinkles.
 */
export function buildSeeds(count: number): Float32Array {
  const random = seeded(3);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  return seeds;
}

/** Every formation for one layout, each `count` points long. */
export function buildFormations(count: number, layout: Layout): Formation[] {
  const dustCount = Math.floor(count * 0.14);
  const shapeCount = count - dustCount;
  const stars = dust(dustCount, seeded(7));

  const shapes: ((out: Builder, random: () => number) => void)[] = [
    (out, random) => {
      mark(out, shapeCount, random, PLACES[layout].hero);
    },
    (out, random) => {
      drift(out, shapeCount, random, layout);
    },
    (out, random) => {
      path(out, shapeCount, random, layout);
    },
    (out, random) => {
      rings(out, shapeCount, random, layout);
    },
    (out, random) => {
      field(out, shapeCount, random);
    },
    (out, random) => {
      seal(out, shapeCount, random, layout);
    },
    (out, random) => {
      mark(out, shapeCount, random, PLACES[layout].finale);
    },
  ];

  return shapes.map((shape, index) => {
    const out = new Builder(count);
    const random = seeded(101 + index);
    shape(out, random);
    // Anything a shape left unplaced joins the dust rather than sitting at the origin.
    while (!out.full) {
      out.push(
        (random() - 0.5) * 18,
        (random() - 0.5) * 10,
        -6 - random() * 6,
        MIST,
        0.12,
      );
    }
    out.positions.set(stars.positions, shapeCount * 3);
    out.colors.set(stars.colors, shapeCount * 3);
    return { positions: out.positions, colors: out.colors };
  });
}
