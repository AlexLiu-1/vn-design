import { UsageError } from "../../cli/errors.js";
import { PROJECT } from "../../flows/steps.js";
import {
  checkParams,
  checkTimeline,
  num,
  objectOf,
  RIG_PARAMS,
  type RigParamName,
  type RigTimeline,
} from "../../sequence/rig-timeline.js";
import { round2, round4 } from "../../util/round.js";
import type { BlockSpec } from "../types.js";
import { VN_COLORS } from "../vn.js";
import { MAX_FRAMES, MIN_GAP } from "./keyframes.js";
import { addOverlays, checkFrame, colorOf, item, requireItems, round3 } from "./shared.js";

/** The last keyframe of an item sits this long before its end. */
const END_MARGIN = 0.03;

type Params = Record<RigParamName, number>;
type Pair = [number, number];
interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** A file of the rig and the rectangle it is shown in. */
interface Part {
  path: string;
  frame: Frame;
}
/** A part that shifts when the head tilts: where its centre is (px of the canvas) and how far a tilt shifts it. */
interface Mover {
  center: Pair;
  amp: number;
}
interface Rig {
  canvas: Pair;
  pivot: Pair;
  params: Partial<Params>;
  hairBack: Part;
  body: Part;
  head: Part & Mover;
  face: { frame: Frame } & Mover & { expressions: Record<string, string> };
  headwear: Record<string, Part & { rot: number; amp: number }>;
  background?: string;
}
type Timeline = Omit<RigTimeline, "params"> & { params: Params };
interface Keyframe {
  atSec: number;
  [value: string]: unknown;
}
/** An item of the rig in the order it is added to the project, with its place and its keyframes. */
interface Layer {
  path: string;
  atSec: number;
  durationSec: number;
  frame: Frame;
  keyframes: Keyframe[];
}

const coord = (v: unknown, at: string) => num(v, at, -1e6, 1e6);
const pairOf = (v: unknown, at: string): Pair => {
  if (!Array.isArray(v) || v.length !== 2) throw new UsageError(`${at}: must be [x, y]`);
  return [coord(v[0], `${at}[0]`), coord(v[1], `${at}[1]`)];
};
const pathOf = (v: unknown, at: string): string => {
  if (typeof v !== "string" || v === "") throw new UsageError(`${at}: must be a file (an $asset reference)`);
  return v;
};
const partOf = (v: unknown, at: string): Part => {
  const o = objectOf(v, at);
  checkFrame(o.frame, at);
  return { path: pathOf(o.path, `${at}.path`), frame: o.frame as Frame };
};
const moverOf = (o: Record<string, unknown>, at: string): Mover => ({
  center: pairOf(o.center_px, `${at}.center_px`),
  amp: coord(o.amp_px, `${at}.amp_px`),
});

/** The rig of a pack: where each layer sits, how far it shifts when the head tilts, and the files of the faces and the headwear. */
function rigOf(value: unknown, at: string): Rig {
  const o = objectOf(value, at);
  const canvas = o.canvas === undefined ? ([1920, 1080] as Pair) : pairOf(o.canvas, `${at}.canvas`);
  if (canvas[0] <= 0 || canvas[1] <= 0) throw new UsageError(`${at}.canvas: needs a width and a height above 0`);
  const headIn = objectOf(o.head, `${at}.head`);
  const faceIn = objectOf(o.face, `${at}.face`);
  checkFrame(faceIn.frame, `${at}.face`);
  const expressions = objectOf(faceIn.expressions, `${at}.face.expressions`);
  const headwearIn = objectOf(o.headwear, `${at}.headwear`);
  if (o.background !== undefined) colorOf(o.background, `${at}.background`, { names: VN_COLORS });
  return {
    canvas,
    pivot: pairOf(o.pivot_px, `${at}.pivot_px`),
    params: checkParams(o.params, `${at}.params`),
    hairBack: partOf(o.hair_back, `${at}.hair_back`),
    body: partOf(o.body, `${at}.body`),
    head: { ...partOf(headIn, `${at}.head`), ...moverOf(headIn, `${at}.head`) },
    face: {
      frame: faceIn.frame as Frame,
      ...moverOf(faceIn, `${at}.face`),
      expressions: Object.fromEntries(
        Object.entries(expressions).map(([code, p]) => [code, pathOf(p, `${at}.face.expressions.${code}`)]),
      ),
    },
    headwear: Object.fromEntries(
      Object.entries(headwearIn).map(([key, v]) => {
        const h = objectOf(v, `${at}.headwear.${key}`);
        return [
          key,
          {
            ...partOf(h, `${at}.headwear.${key}`),
            rot: num(h.rot, `${at}.headwear.${key}.rot`, -360, 360),
            amp: coord(h.amp_px, `${at}.headwear.${key}.amp_px`),
          },
        ];
      }),
    ),
    ...(o.background === undefined ? {} : { background: o.background as string }),
  };
}

/** The timeline (facts.timeline, or the pack's own), checked against the rig: every expression and piece of headwear must exist. */
function timelineOf(value: unknown, rig: Rig, at: string): Timeline {
  const shape = checkTimeline(value, at);
  const known = (code: string, where: string): void => {
    if (!Object.hasOwn(rig.face.expressions, code)) {
      throw new UsageError(`${where}: not an expression of the rig (${Object.keys(rig.face.expressions).join(", ")})`);
    }
  };
  known(shape.intro.expr, `${at}.intro.expr`);
  for (const [i, e] of shape.effects.entries()) {
    known(e.react, `${at}.effects[${i}].react`);
    known(e.hold, `${at}.effects[${i}].hold`);
    for (const [k, h] of e.hats.entries()) {
      if (!Object.hasOwn(rig.headwear, h)) {
        throw new UsageError(
          `${at}.effects[${i}].hats[${k}]: not headwear of the rig (${Object.keys(rig.headwear).join(", ")})`,
        );
      }
    }
  }
  const params = Object.fromEntries(
    (Object.keys(RIG_PARAMS) as RigParamName[]).map((k) => [
      k,
      shape.params[k] ?? rig.params[k] ?? RIG_PARAMS[k].default,
    ]),
  ) as Params;
  return { ...shape, params };
}

/**
 * Where a layer sits when the head is tilted by `th` degrees about the neck: it turns about the pivot and is shifted
 * sideways by amp x th / 8 px (a fake turn of the head), as fractions of the canvas, and `rot0` is its own resting turn.
 */
function pose(rig: Rig, center: Pair, amp: number, th: number, rot0 = 0, dy = 0) {
  const r = (th * Math.PI) / 180;
  const vx = center[0] + (amp * th) / 8 - rig.pivot[0];
  const vy = center[1] + dy - rig.pivot[1];
  const nx = rig.pivot[0] + vx * Math.cos(r) - vy * Math.sin(r);
  const ny = rig.pivot[1] + vx * Math.sin(r) + vy * Math.cos(r);
  return { x: round4(nx / rig.canvas[0]), y: round4(ny / rig.canvas[1]), rotation: round2(th + rot0) };
}

const frame = (t: number, p: Record<string, unknown>, easing?: string): Keyframe => ({
  atSec: round2(t),
  ...p,
  ...(easing ? { easing } : {}),
});

/** The keyframes in time order: a time that repeats is written once, and two that are too close are refused. */
function inOrder(frames: Keyframe[], at: string): Keyframe[] {
  const out: Keyframe[] = [];
  for (const f of frames) {
    const before = out[out.length - 1];
    if (before && f.atSec === before.atSec) continue;
    if (before && f.atSec - before.atSec <= MIN_GAP) {
      throw new UsageError(
        `${at}: keyframes at ${before.atSec} s and ${f.atSec} s are too close (VN wants more than ${MIN_GAP} s between them): lengthen the effect`,
      );
    }
    out.push(f);
  }
  return out;
}

/** The items of the rig in the order each group is added: the character, the faces, then the headwear. */
interface Layers {
  character: Layer[];
  faces: Layer[];
  hats: Layer[];
}

/** Every item of the rig with its keyframes. */
function layersOf(rig: Rig, tl: Timeline, at: string): Layers {
  const { params: p, total } = tl;
  const last = total - END_MARGIN;
  const place = (m: Mover, th: number, rot0 = 0, dy = 0) => pose(rig, m.center, m.amp, th, rot0, dy);
  const headAt = (th: number) => place(rig.head, th);
  const faceAt = (th: number) => place(rig.face, th);
  const faceLayer = (code: string, from: number, to: number, keyframes: Keyframe[], where: string): Layer => ({
    path: rig.face.expressions[code] as string,
    atSec: round3(from),
    durationSec: round3(to - from),
    frame: rig.face.frame,
    keyframes: inOrder(keyframes, where),
  });
  const still = ({ path, frame }: Part): Layer => ({ path, frame, atSec: 0, durationSec: total, keyframes: [] });

  const head: Keyframe[] = [frame(0, headAt(0))];
  const faces = [
    faceLayer(
      tl.intro.expr,
      0,
      tl.intro.D,
      [frame(0, faceAt(0)), frame(tl.intro.D - END_MARGIN, faceAt(0), "cubic")],
      `${at}.intro`,
    ),
  ];
  const hats: Layer[] = [];
  let sign = p.start_sign >= 0 ? 1 : -1;
  for (const [i, e] of tl.effects.entries()) {
    const here = `${at}.effects[${i}]`;
    const t0 = e.t0;
    const w1 = t0 + p.react_share * e.D;
    const w2 = t0 + p.tilt_at * e.D;
    const end = Math.min(t0 + e.D, total, last);
    const th1 = -p.lean_deg * sign;
    const th2 = p.tilt_deg * sign;
    sign = -sign;
    // the head leans, tilts and is straight again; the held face and the headwear follow the same three beats
    const swing = [
      [w1, th1],
      [w2, th2],
      [end, 0],
    ] as const;
    if (i === 0) head.push(frame(t0, headAt(0), "cubic"));
    head.push(...swing.map(([t, th]) => frame(t, headAt(th), "cubic")));
    // the reaction face lasts until the held one starts: one switch, at once
    faces.push(
      faceLayer(
        e.react,
        t0,
        w1,
        [frame(t0, faceAt(0)), frame(w1 - END_MARGIN, faceAt(th1), "cubic")],
        `${here} (the reaction)`,
      ),
      faceLayer(
        e.hold,
        w1,
        t0 + e.D,
        [frame(w1, faceAt(th1)), ...swing.slice(1).map(([t, th]) => frame(t, faceAt(th), "cubic"))],
        `${here} (the held expression)`,
      ),
    );
    for (const key of e.hats) {
      const h = rig.headwear[key] as Rig["headwear"][string];
      const center: Pair = [
        (h.frame.x + h.frame.width / 2) * rig.canvas[0],
        (h.frame.y + h.frame.height / 2) * rig.canvas[1],
      ];
      const hatAt = (th: number, rot0 = h.rot, dy = 0) => place({ center, amp: h.amp }, th, rot0, dy);
      const shown = { opacity: 1, scale: 1 };
      hats.push({
        path: h.path,
        atSec: round3(t0),
        durationSec: round3(e.D),
        frame: h.frame,
        keyframes: inOrder(
          [
            frame(t0, { ...hatAt(0, h.rot + p.pop_rot_deg, p.pop_dy_px), opacity: 0, scale: 0.55 }),
            frame(t0 + p.pop_sec, { ...hatAt(0), ...shown }, "back-out"),
            ...swing.map(([t, th]) => frame(t, { ...hatAt(th), ...shown }, "cubic")),
          ],
          `${here} (${key})`,
        ),
      });
    }
  }
  head.push(frame(last, headAt(0), "cubic"));
  return {
    character: [
      still(rig.hairBack),
      still(rig.body),
      { ...still(rig.head), keyframes: inOrder(head, `${at} (the head)`) },
    ],
    faces,
    hats,
  };
}

const effectRigBlock: BlockSpec = {
  name: "effect_rig",
  kind: "output",
  args: {
    // add: the background clip and every item of the rig; move: the keyframes of the items the add part saved under `ref`
    part: { type: "string", required: true, enum: ["add", "move"] },
    ref: { type: "string" },
    // The layers, the faces, the headwear and where they sit (see the pack the block was made for).
    rig: { type: "object", required: true },
    // The effects of the video: the facts' `timeline`, or the pack's own when the facts have none.
    timeline: { type: "any" },
    fallback: { type: "object" },
  },
  run(a, ctx) {
    const at = `${ctx.where} effect_rig`;
    const rig = rigOf(a.rig, `${at}.rig`);
    const source = a.timeline ?? a.fallback;
    if (source === undefined) throw new UsageError(`${at}: give timeline (facts.timeline) or fallback`);
    const timeline = timelineOf(source, rig, `${at}.timeline`);
    const groups = layersOf(rig, timeline, `${at}.timeline`);
    if (a.part === "add") {
      if (!ctx.as) throw new UsageError(`${at}: part add needs "as" (the name its items are saved under)`);
      if (rig.background === undefined) throw new UsageError(`${at}.rig.background: needed with part add`);
      ctx.steps.add(
        "add_clips",
        { projectId: PROJECT, clips: [{ color: rig.background, durationSec: timeline.total }] },
        { saveAs: `${ctx.as}_main`, rebase: "bound" },
      );
      ctx.notes.push(
        "effect_rig: faces share one overlay row and the headwear the row above it; check the rows with get_project after the add: a face must be above the head and the headwear above the faces.",
      );
      // VN puts the overlays of one call on rows without looking at the ones that same call adds, so the character, the
      // faces and the headwear are three calls: each group then sees the rows the one before it took.
      for (const group of [groups.character, groups.faces, groups.hats]) {
        addOverlays(
          ctx,
          group.map(({ keyframes: _keyframes, ...overlay }) => ({ ...overlay, fit: "fit" })),
        );
      }
      return;
    }
    if (!a.ref) throw new UsageError(`${at}.ref: part move needs the name the add part saved the items under`);
    const ref = a.ref as string;
    const layers = [...groups.character, ...groups.faces, ...groups.hats];
    requireItems(ctx, ref, layers.length);
    for (const [k, l] of layers.entries()) {
      for (let i = 0; i < l.keyframes.length; i += MAX_FRAMES) {
        const target = item(ref, k);
        ctx.steps.add(
          "set_keyframes",
          { projectId: PROJECT, itemId: target, keyframes: l.keyframes.slice(i, i + MAX_FRAMES) },
          { targets: [target], rebase: "bound" },
        );
      }
    }
  },
};

export const RIG_BLOCKS: BlockSpec[] = [effectRigBlock];
