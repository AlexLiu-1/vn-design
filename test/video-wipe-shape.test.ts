import { describe, expect, it } from "vitest";
import { auditSvg } from "../src/svg/audit.js";
import { coverSvg } from "../src/video/cover-svg.js";
import type { Picture } from "../src/video/transitions.js";
import { dominantColour, presetDirection, usableShape, wipeShape } from "../src/video/wipe-shape.js";

const W = 96;
const H = 160;
const flat = (v: number): Picture => ({ width: W, height: H, gray: new Float32Array(W * H).fill(v) });
const A = flat(40);
const B = flat(200);

/** A frame between A and B: the new picture where `isNew(x, y)` holds. */
const frame = (isNew: (x: number, y: number) => boolean): Picture => {
  const gray = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) gray[y * W + x] = isNew(x, y) ? 200 : 40;
  return { width: W, height: H, gray };
};

/** Position along a direction in degrees, centred, in pixels. */
const proj = (x: number, y: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  return (x - W / 2) * Math.cos(r) + (y - H / 2) * Math.sin(r);
};

const fronts = [-60, -35, -10, 15, 40, 65];

describe("wipeShape", () => {
  it("reads a straight diagonal sweep and its angle", () => {
    const mids = fronts.map((f) => frame((x, y) => proj(x, y, 60) < f));
    const s = wipeShape(A, B, mids, "#e6e1dc");
    expect(s?.form).toBe("sweep");
    expect(s?.edge).toBe("straight");
    expect(Math.abs((((s?.angle ?? 0) - 60 + 540) % 360) - 180)).toBeLessThanOrEqual(15);
    expect(s?.steps).toHaveLength(6);
    expect((s?.steps[5]?.hi ?? 0) > (s?.steps[0]?.hi ?? 1)).toBe(true);
  });

  it("reads a band that grows to both sides, with a jagged edge", () => {
    const half = [6, 14, 26, 40, 56, 76];
    const mids = half.map((hw, i) =>
      frame((x, y) => {
        const wobble = Math.abs(((x + i * 3) % 24) - 12) - 6;
        return Math.abs(proj(x, y, 90) + wobble) < hw;
      }),
    );
    const s = wipeShape(A, B, mids, "#e6e1dc");
    expect(s?.form).toBe("band");
    expect(s?.edge).toBe("jagged");
    expect((s?.jag ?? 0) > 0.012).toBe(true);
  });

  it("reads steps of a block grid that fills from one corner", () => {
    const cols = 8;
    const rows = 16;
    const rank = (x: number, y: number) =>
      (Math.floor((x * cols) / W) + 0.5) / cols + (Math.floor((y * rows) / H) + 0.5) / rows;
    const mids = [0.3, 0.6, 0.9, 1.2, 1.5, 1.8].map((t) => frame((x, y) => rank(x, y) < t));
    const s = wipeShape(A, B, mids, "#12120f");
    expect(s?.form).toBe("sweep");
    expect(s?.edge).toBe("stairs");
    expect(s?.block).toEqual({ cols: 8, rows: 16 });
  });

  it("gives up on a disc and on a change that has no front", () => {
    const disc = [10, 22, 34, 46, 58, 70].map((r) => frame((x, y) => Math.hypot(x - W / 2, y - H / 2) < r));
    expect(wipeShape(A, B, disc, "#000000")).toBeNull();
    const noise = [1, 2, 3, 4].map((k) => frame((x, y) => (x * 7 + y * 13 + k) % 5 < 2));
    expect(wipeShape(A, B, noise, "#000000")).toBeNull();
    expect(wipeShape(A, B, [frame(() => true)], "#000000")).toBeNull();
    const ragged = [8, 16, 24, 32].map((k, i) => frame((x, y) => y < k * 3 + ((x * 31 + i * 17) % 97) * 2));
    expect(wipeShape(A, B, ragged, "#000000")).toBeNull();
  });
});

describe("dominantColour", () => {
  it("is the most common colour, averaged over its group", () => {
    const px = new Uint8Array([...Array(30).fill([248, 75, 31]).flat(), ...Array(10).fill([10, 10, 10]).flat()]);
    expect(dominantColour(px)).toBe("#f84b1f");
  });
});

describe("coverSvg", () => {
  const opts = { width: 720, height: 1280, fps: 30 };
  it("draws a sweep as one path that changes every frame, ending on a full cover", () => {
    const mids = fronts.map((f) => frame((x, y) => proj(x, y, 60) < f));
    const shape = wipeShape(A, B, mids, "#e6e1dc");
    const svg = coverSvg(shape as NonNullable<typeof shape>, opts);
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 720 1280"/);
    expect(svg).toContain('calcMode="discrete"');
    expect(svg).toContain('fill="#e6e1dc"');
    const values = /values="([^"]+)"/.exec(svg)?.[1]?.split(";") ?? [];
    expect(values).toHaveLength(7);
    expect(/keyTimes="([^"]+)"/.exec(svg)?.[1]?.split(";")[0]).toBe("0");
    expect(auditSvg(svg).problems).toEqual([]);
  });

  it("draws steps as blocks that turn on one after another and start hidden", () => {
    const cols = 8;
    const rows = 16;
    const rank = (x: number, y: number) =>
      (Math.floor((x * cols) / W) + 0.5) / cols + (Math.floor((y * rows) / H) + 0.5) / rows;
    const mids = [0.3, 0.6, 0.9, 1.2, 1.5, 1.8].map((t) => frame((x, y) => rank(x, y) < t));
    const shape = wipeShape(A, B, mids, "#12120f") as NonNullable<ReturnType<typeof wipeShape>>;
    const svg = coverSvg(shape, opts);
    expect(svg.match(/<rect /g)).toHaveLength(8 * 16);
    expect(svg.match(/visibility="hidden"/g)).toHaveLength(8 * 16);
    const begins = new Set([...svg.matchAll(/begin="([\d.]+)s"/g)].map((m) => m[1]));
    expect(begins.size).toBeGreaterThanOrEqual(5);
    expect(auditSvg(svg).problems).toEqual([]);
  });

  it("keeps the far side of a jagged sweep outside the picture so that no strip is left uncovered", () => {
    const shape = {
      form: "sweep" as const,
      angle: 45,
      edge: "jagged" as const,
      jag: 0.06,
      steps: [
        { lo: -1, hi: -0.5 },
        { lo: -1, hi: 0 },
        { lo: -1, hi: 0.5 },
      ],
      color: "#e6e1dc",
      fit: 0.9,
    };
    const svg = coverSvg(shape, opts);
    const frames = (/values="([^"]+)"/.exec(svg)?.[1] ?? "").split(";");
    const half = (Math.abs(720 * Math.cos(Math.PI / 4)) + Math.abs(1280 * Math.sin(Math.PI / 4))) / 2;
    for (const d of frames.slice(0, 3)) {
      const pts = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
      const along = pts.map(([x, y]) => ((x - 360) * Math.cos(Math.PI / 4) + (y - 640) * Math.sin(Math.PI / 4)) / half);
      expect(Math.min(...along)).toBeLessThan(-1.2);
    }
  });
});

describe("using a measured shape", () => {
  const base = {
    form: "sweep" as const,
    angle: 0,
    edge: "straight" as const,
    jag: 0,
    steps: [],
    color: "#000000",
    fit: 0.88,
  };

  it("trusts a change that was not read at all only at a higher fit than one already known to be a wipe", () => {
    expect(usableShape(base, false)).toBe(true);
    expect(usableShape(base, true)).toBe(false);
    expect(usableShape({ ...base, fit: 0.94 }, true)).toBe(true);
  });

  it("names the direction of a straight sweep along an axis, and nothing else", () => {
    expect(presetDirection({ ...base, angle: 0 })).toBe("right");
    expect(presetDirection({ ...base, angle: 90 })).toBe("down");
    expect(presetDirection({ ...base, angle: 180 })).toBe("left");
    expect(presetDirection({ ...base, angle: 270 })).toBe("up");
    expect(presetDirection({ ...base, angle: 30 })).toBeNull();
    expect(presetDirection({ ...base, angle: 0, edge: "jagged" })).toBeNull();
    expect(presetDirection({ ...base, angle: 0, form: "band" })).toBeNull();
  });
});

describe("coverSvg with bars", () => {
  it("draws the cover inside the bars and leaves them uncovered", () => {
    const shape = {
      form: "sweep" as const,
      angle: 90,
      edge: "straight" as const,
      jag: 0,
      steps: [{ lo: -1, hi: 0 }],
      color: "#e6e1dc",
      fit: 0.9,
    };
    const svg = coverSvg(shape, {
      width: 720,
      height: 1280,
      fps: 30,
      inset: { top: 0.1, bottom: 0.1, left: 0, right: 0 },
    });
    expect(svg).toContain('viewBox="0 0 720 1280"');
    expect(svg).toContain("translate(0 128)");
    expect(coverSvg(shape, { width: 720, height: 1280, fps: 30 })).not.toContain("translate(");
  });
});
