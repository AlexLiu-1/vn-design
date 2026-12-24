import {
  readFacts
} from "../chunks/flows.mjs";
import "../chunks/sequence-facts.mjs";
import "../chunks/recipe-output.mjs";
import "../chunks/svg-files.mjs";
import {
  isRefArg
} from "../chunks/sequence-invariants.mjs";
import "../chunks/svg-audit.mjs";
import "../chunks/util-spans.mjs";
import "../chunks/pack-load.mjs";
import "../chunks/palette-map.mjs";
import "../chunks/svg-root.mjs";
import "../chunks/text-faces.mjs";
import "../chunks/flows-geometry.mjs";
import "../chunks/cli-files.mjs";
import "../chunks/text-chars.mjs";
import "../chunks/util-colour.mjs";
import "../chunks/util-round.mjs";
import {
  isObject
} from "../chunks/pack-types.mjs";
import {
  readJson
} from "../chunks/pack-files.mjs";
import {
  parseCommandArgs
} from "../chunks/cli-args.mjs";
import {
  UsageError,
  registerCommand
} from "../chunks/cli-main.mjs";

// src/session/commands.ts
import path from "node:path";

// src/session/classify.ts
var PRO = {
  action: "ask_user",
  say: "The resource needs VN Pro: use the pack's free fallback or a free one with a similar description, or tell the user they can subscribe in VN."
};
var TABLE = {
  pro_required: PRO,
  ok: { action: "proceed", say: "Done: go on with the next step using the revision this result returned." },
  revision_conflict: {
    action: "resync_retry",
    say: "The user changed the project: call get_project_changes with your last revision, tell the user what changed, then retry with the new revision."
  },
  timeout: {
    action: "read_then_decide",
    say: "The outcome is unknown: read the project (get_project or get_items) to see whether the edit happened before retrying; VN has no request ids."
  },
  unknown: {
    action: "read_then_decide",
    say: "The outcome is unknown: read the project to see whether the edit happened before retrying."
  },
  credits_confirmation_required: {
    action: "ask_user",
    say: "Tell the user the required credits (and what remains); retry with maxCredits only after they agree."
  },
  insufficient_credits: {
    action: "ask_user",
    say: "Ask whether they want to buy credits or VN Pro (open_purchase_page only if they agree); offer a free route."
  },
  sign_in_required: {
    action: "ask_user",
    say: "Ask whether they want to sign in to VN; open_sign_in_page only if they agree, then retry once get_workspace shows signedIn."
  },
  editor_busy: {
    action: "ask_user",
    say: "VN shows another project or a dialog: ask the user before retrying; never close a dialog for them."
  },
  file_not_accessible: {
    action: "ask_user",
    say: "Ask the user to fix the file permission or close the program that locks the file, then retry."
  },
  project_limit_reached: {
    action: "ask_user",
    say: "The free plan's project limit is reached: tell the user; never delete projects to make room."
  },
  running: {
    action: "poll_job",
    say: "The job is still running: call get_job with its jobId and waitSeconds until it completes or fails; never repeat the original call."
  },
  queued: {
    action: "poll_job",
    say: "The job is queued: call get_job with its jobId and waitSeconds until it completes or fails; never repeat the original call."
  },
  project_busy: { action: "wait", say: "The project is exporting: wait for the export job to finish, then retry." },
  transition_too_long: {
    action: "retry_or_pick",
    say: "The transition is longer than the clips allow: retry with details.maxDurationSec or less (or leave the duration out); tell the user if maxDurationSec is 0."
  },
  resource_download_failed: {
    action: "retry_or_pick",
    say: "VN could not download the resource: check the network and retry, or pick another resource."
  },
  job_not_found: {
    action: "read_then_decide",
    say: "The job is gone (VN restarted, or it finished long ago): it may have finished; read the item's status or the output file before starting it again."
  },
  model_download_failed: {
    action: "ask_user",
    say: "The speech model did not download: if the user chose the engine, ask (retry, whisper_base, or cancel); otherwise switch to whisper_base and say so. Never switch only because it is slow."
  },
  no_speech_detected: {
    action: "ask_user",
    say: "No speech was found: say so and suggest checking the file (music or silence is not an error)."
  },
  no_subject_detected: { action: "ask_user", say: "No subject was found: say so and suggest checking the file." },
  no_audio_track: { action: "ask_user", say: "The file has no sound: say so and suggest checking the file." }
};
var INVALID_EDIT = {
  pro_required: PRO,
  keyframed: {
    action: "retry_or_pick",
    say: "The item has keyframes, so the value can differ over time: change it per keyframe with set_keyframes (for adjust, ask the user: the whole clip with overwriteKeyframes true, or the current keyframe)."
  },
  no_mask: { action: "retry_or_pick", say: "Add the mask with set_mask first, then keyframe it." },
  no_blur: { action: "retry_or_pick", say: "Add the blur with set_clip_appearance first, then keyframe it." },
  tail_custom_only: {
    action: "ask_user",
    say: "After the last clip only ai:custom with a prompt generates (credits): offer that, or leave the end without a transition."
  },
  protected_filter: {
    action: "ask_user",
    say: "The clip's filter is a shared, protected one: VN offers only exposure and temperature for it. Tell the user, or remove the filter first if they agree."
  },
  no_audio: {
    action: "ask_user",
    say: "Nothing in the chosen caption sources has sound VN can recognise: tell the user what details.skipped says for each item."
  }
};
var STOP = {
  action: "stop",
  say: "Read details, adjust the request, and tell the user if it cannot be done; do not retry it unchanged."
};
function classifyResult(r) {
  if (r.code === "invalid_edit") return r.reason && INVALID_EDIT[r.reason] || STOP;
  return TABLE[r.code] ?? STOP;
}

// src/session/overlap.ts
function resolve(ref, facts) {
  if (ref.$ref === "project") return facts.projectId;
  return facts.items?.[ref.$ref]?.[ref.index ?? 0];
}
function itemIdsOf(step, facts) {
  const refs = [...step.targets, ...isRefArg(step.args.itemId) ? [step.args.itemId] : []];
  return [...new Set(refs.map((r) => resolve(r, facts)).filter((id) => id !== void 0))];
}
function overlapRemaining(opts) {
  const start = opts.sequence.steps.findIndex((s) => s.id === opts.fromStepId);
  if (start < 0) throw new UsageError(`no step ${opts.fromStepId} in the sequence`);
  const changed = new Set(opts.changedItemIds);
  const result = { proceed: [], skip: [], replan: false };
  for (const step of opts.sequence.steps.slice(start)) {
    const hit = itemIdsOf(step, opts.facts).filter((id) => changed.has(id));
    if (hit.length) {
      result.skip.push({ stepId: step.id, itemIds: hit });
      continue;
    }
    result.proceed.push(step.id);
    if (step.rebase === "bound" && changed.size > 0) result.replan = true;
  }
  if (opts.incomplete) result.replan = true;
  return result;
}

// src/session/commands.ts
var classify = async (args) => {
  const { values } = parseCommandArgs(
    args,
    { tool: { type: "string" }, code: { type: "string" }, reason: { type: "string" } },
    0
  );
  if (typeof values.tool !== "string" || typeof values.code !== "string")
    throw new UsageError("--tool and --code are required");
  const r = classifyResult({ tool: values.tool, code: values.code, reason: values.reason });
  return { exit: 0, result: r, text: `${r.action}: ${r.say}` };
};
var overlap = async (args, io) => {
  const { values } = parseCommandArgs(
    args,
    {
      sequence: { type: "string" },
      facts: { type: "string" },
      from: { type: "string" },
      changed: { type: "string" },
      incomplete: { type: "boolean", default: false }
    },
    0
  );
  if (typeof values.sequence !== "string" || typeof values.from !== "string") {
    throw new UsageError("--sequence <file> and --from <step id> are required");
  }
  const file = path.resolve(io.cwd, values.sequence);
  const seq = await readJson(file);
  if (!isObject(seq) || !Array.isArray(seq.steps)) throw new UsageError(`not a sequence file: ${file}`);
  const facts = await readFacts(typeof values.facts === "string" ? path.resolve(io.cwd, values.facts) : void 0);
  const changed = typeof values.changed === "string" ? values.changed.split(",").map((s) => s.trim()).filter(Boolean) : [];
  const r = overlapRemaining({
    sequence: seq,
    fromStepId: values.from,
    facts,
    changedItemIds: changed,
    incomplete: values.incomplete === true
  });
  const text = [
    `proceed: ${r.proceed.join(", ") || "-"}`,
    ...r.skip.map((s) => `skip ${s.stepId}: the user changed ${s.itemIds.join(", ")}`),
    r.replan ? "replan: regenerate this stage with build, the structure changed" : ""
  ].filter(Boolean).join("\n");
  return { exit: 0, result: r, text };
};
registerCommand("session classify", classify);
registerCommand("session overlap", overlap);
