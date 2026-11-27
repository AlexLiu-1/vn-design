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

/** From VN's MCP error table: what each result means for the next step. */
const TABLE: Record<string, Classification> = {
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
  pro_required: {
    action: "ask_user",
    say: "The resource needs VN Pro: use the pack's free fallback, or tell the user they can subscribe in VN.",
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
};

const STOP: Classification = {
  action: "stop",
  say: "Read details, adjust the request, and tell the user if it cannot be done; do not retry it unchanged.",
};

/** What to do after a VN MCP call returned `code` (and, for invalid_edit, `reason`). */
export function classifyResult(r: { tool: string; code: string; reason?: string }): Classification {
  if (r.code === "invalid_edit" && r.reason === "pro_required") return TABLE.pro_required as Classification;
  return TABLE[r.code] ?? STOP;
}
