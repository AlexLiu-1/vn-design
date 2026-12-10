import type { StepList } from "../flows/steps.js";
import type { Inputs, LoadedPack } from "../pack/load.js";
import type { Json } from "../pack/types.js";
import type { Facts, Mode, Stage } from "../sequence/types.js";

/** One building block in a recipe: its name, the name its result is stored under, and its arguments. */
export interface BlockCall {
  block: string;
  as?: string;
  /** Run the block only in this mode (a slicing pack); without it the block runs in both. */
  when_mode?: Mode;
  [arg: string]: unknown;
}

/** A fact path, or one that counts only in a mode (a slicing pack): "image" or { "path": "clip", "when_mode": "per-clip" }. */
export type FactPath = string | { path: string; when_mode: Mode };

export interface StageRecipe {
  /** Fact paths that must exist before the stage can be built. */
  requires: FactPath[];
  /** Fact paths the agent records after the stage (revision is always added). */
  record: FactPath[];
  blocks: BlockCall[];
}

/** The manifest's build block: a pack's recipe. Pure data, interpreted by vn-design's blocks. */
export interface BuildRecipe {
  name: string;
  params: Json;
  expect?: Json;
  stages: Partial<Record<Stage, StageRecipe>>;
}

export type ArgType =
  | "number"
  | "integer"
  | "string"
  | "boolean"
  | "number[]"
  | "string[]"
  | "object"
  | "array"
  | "any";

export interface ArgSpec {
  type: ArgType;
  required?: boolean;
  /** Required unless the block is called with `optional: true` (a list the facts may not have, such as one kind of callout). */
  requiredUnlessOptional?: boolean;
  nullable?: boolean;
  min?: number;
  max?: number;
  positive?: boolean;
  enum?: readonly (string | number)[];
  /** The block checks the length of this list itself (it may be longer than the usual list limit). */
  ownLimit?: boolean;
  /** The value must be an $input or $asset reference: a pack names files only as $input or $asset. */
  fromInput?: boolean;
  /** For a list of objects: fields of each object that must be $input references. */
  itemInputs?: readonly string[];
}

/** What a block sees while it runs. */
export interface BlockContext {
  pack: LoadedPack;
  inputs: Inputs;
  facts: Facts;
  stage: Stage;
  mode: Mode;
  steps: StepList;
  notes: string[];
  /** Position of the block for messages, e.g. build.stages.rough[2]. */
  where: string;
  /** The block's "as" name: the step saveAs for output blocks. */
  as?: string;
}

export interface BlockSpec {
  name: string;
  kind: "compute" | "output";
  args: Record<string, ArgSpec>;
  needsAs?: boolean;
  run(args: Record<string, unknown>, ctx: BlockContext): unknown;
}
