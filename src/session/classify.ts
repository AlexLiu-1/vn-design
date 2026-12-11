export type NextAction =
  | "proceed"
  | "resync_retry"
  | "read_then_decide"
  | "ask_user"
  | "wait"
  | "poll_job"
  | "retry_or_pick"
  | "stop";

export interface Classification {
  action: NextAction;
  /** One sentence for the agent on what to do next. */
  say: string;
}

/** VN Pro is needed: VN gives it as a code of its own or as an invalid_edit reason. */
const PRO: Classification = {
  action: "ask_user",
  say: "The resource needs VN Pro: use the pack's free fallback or a free one with a similar description, or tell the user they can subscribe in VN.",
};

/** From VN's MCP error table: what each result means for the next step. */
const TABLE: Record<string, Classification> = {
  pro_required: PRO,
  ok: { action: "proceed", say: "Done: go on with the next step using the revision this result returned." },
  revision_conflict: {
    action: "resync_retry",
    say: "The user changed the project: call get_project_changes with your last revision, tell the user what changed, then retry with the new revision.",
  },
  timeout: {
    action: "read_then_decide",
    say: "The outcome is unknown: read the project (get_project or get_items) to see whether the edit happened before retrying; VN has no request ids.",
  },
  unknown: {
    action: "read_then_decide",
    say: "The outcome is unknown: read the project to see whether the edit happened before retrying.",
  },
  credits_confirmation_required: {
    action: "ask_user",
    say: "Tell the user the required credits (and what remains); retry with maxCredits only after they agree.",
  },
  insufficient_credits: {
    action: "ask_user",
    say: "Ask whether they want to buy credits or VN Pro (open_purchase_page only if they agree); offer a free route.",
  },
  sign_in_required: {
    action: "ask_user",
    say: "Ask whether they want to sign in to VN; open_sign_in_page only if they agree, then retry once get_workspace shows signedIn.",
  },
  editor_busy: {
    action: "ask_user",
    say: "VN shows another project or a dialog: ask the user before retrying; never close a dialog for them.",
  },
  file_not_accessible: {
    action: "ask_user",
    say: "Ask the user to fix the file permission or close the program that locks the file, then retry.",
  },
  project_limit_reached: {
    action: "ask_user",
    say: "The free plan's project limit is reached: tell the user; never delete projects to make room.",
  },
  running: {
    action: "poll_job",
    say: "The job is still running: call get_job with its jobId and waitSeconds until it completes or fails; never repeat the original call.",
  },
  queued: {
    action: "poll_job",
    say: "The job is queued: call get_job with its jobId and waitSeconds until it completes or fails; never repeat the original call.",
  },
  project_busy: { action: "wait", say: "The project is exporting: wait for the export job to finish, then retry." },
  transition_too_long: {
    action: "retry_or_pick",
    say: "The transition is longer than the clips allow: retry with details.maxDurationSec or less (or leave the duration out); tell the user if maxDurationSec is 0.",
  },
  resource_download_failed: {
    action: "retry_or_pick",
    say: "VN could not download the resource: check the network and retry, or pick another resource.",
  },
  job_not_found: {
    action: "read_then_decide",
    say: "The job is gone (VN restarted, or it finished long ago): it may have finished; read the item's status or the output file before starting it again.",
  },
  model_download_failed: {
    action: "ask_user",
    say: "The speech model did not download: if the user chose the engine, ask (retry, whisper_base, or cancel); otherwise switch to whisper_base and say so. Never switch only because it is slow.",
  },
  no_speech_detected: {
    action: "ask_user",
    say: "No speech was found: say so and suggest checking the file (music or silence is not an error).",
  },
  no_subject_detected: { action: "ask_user", say: "No subject was found: say so and suggest checking the file." },
  no_audio_track: { action: "ask_user", say: "The file has no sound: say so and suggest checking the file." },
};

/** What each invalid_edit reason means (VN's error table); a reason not here gets the general stop. */
const INVALID_EDIT: Record<string, Classification> = {
  pro_required: PRO,
  keyframed: {
    action: "retry_or_pick",
    say: "The item has keyframes, so the value can differ over time: change it per keyframe with set_keyframes (for adjust, ask the user: the whole clip with overwriteKeyframes true, or the current keyframe).",
  },
  no_mask: { action: "retry_or_pick", say: "Add the mask with set_mask first, then keyframe it." },
  no_blur: { action: "retry_or_pick", say: "Add the blur with set_clip_appearance first, then keyframe it." },
  tail_custom_only: {
    action: "ask_user",
    say: "After the last clip only ai:custom with a prompt generates (credits): offer that, or leave the end without a transition.",
  },
  protected_filter: {
    action: "ask_user",
    say: "The clip's filter is a shared, protected one: VN offers only exposure and temperature for it. Tell the user, or remove the filter first if they agree.",
  },
  no_audio: {
    action: "ask_user",
    say: "Nothing in the chosen caption sources has sound VN can recognise: tell the user what details.skipped says for each item.",
  },
};

const STOP: Classification = {
  action: "stop",
  say: "Read details, adjust the request, and tell the user if it cannot be done; do not retry it unchanged.",
};

/** What to do after a VN MCP call returned `code` (and, for invalid_edit, `reason`). */
export function classifyResult(r: { tool: string; code: string; reason?: string }): Classification {
  if (r.code === "invalid_edit") return (r.reason && INVALID_EDIT[r.reason]) || STOP;
  return TABLE[r.code] ?? STOP;
}
