export type Json = Record<string, unknown>;

export const SPEC_VERSION = "2.1";
/** Spec versions vn-design accepts: only the current one, no compatibility with older packs. */
export const SUPPORTED_SPEC_VERSIONS = ["2.1"] as const;
export const KNOWN_KINDS = ["video-style", "courseware", "clip-slicing", "effects", "cover"] as const;
export type PackKind = (typeof KNOWN_KINDS)[number];
/** Folders a kind needs besides the core ones. */
export const KIND_DIRS: Partial<Record<PackKind, string>> = { courseware: "pages", "clip-slicing": "selection" };
export const RIGHTS = ["reference-only", "reusable"] as const;
/** Input types whose values are media file paths. */
export const MEDIA_INPUT_TYPES = ["image", "video", "audio", "subtitles"] as const;
/** Every input type a manifest may declare: text, a colour (#RRGGBB), a JSON file and the media files. */
export const INPUT_TYPES = ["text", "colour", "json", ...MEDIA_INPUT_TYPES] as const;
/** The platforms a pack names an oldest VN version for (`vn.min_version`). */
export const VN_PLATFORMS = ["windows", "macos"] as const;
export const VN_LISTS = ["pro_required", "credit_steps", "uploads_user_media"] as const;
export const REQUIRED_DOCS = ["README.md", "style-card.md", "prompts.md", "manifest.json", "source/source.json"];

export type RuleId =
  | "manifest.missing"
  | "manifest.invalid_json"
  | "manifest.not_object"
  | "docs.missing"
  | "assets.not_list"
  | "spec.unsupported_version"
  | "asset.no_path"
  | "asset.outside_pack"
  | "asset.missing_file"
  | "asset.rights_unset"
  | "asset.reference_only_in_reusable"
  | "asset.module_unknown"
  | "generation.count"
  | "generation.disabled"
  | "kind.invalid"
  | "kind.unknown"
  | "kind.folder_missing"
  | "vn.missing"
  | "vn.min_version"
  | "vn.verified_on"
  | "vn.list"
  | "inputs.not_list"
  | "inputs.item"
  | "inputs.type"
  | "cawcut.enabled"
  | "cawcut.references"
  | "tokens.folder_missing"
  | "inputs.constraints"
  | "vn.pro_fallback"
  | "tokens.file"
  | "tokens.source"
  | "tokens.card_mismatch"
  | "tokens.theme"
  | "tokens.palette"
  | "checklist.invalid"
  | "feasibility.invalid"
  | "unrecovered.invalid"
  | "example.invalid"
  | "verification.invalid"
  | "verification.missing"
  | "coverage.missing"
  | "coverage.invalid"
  | "coverage.gaps"
  | "svg.audit"
  | "build.invalid"
  | "rules.invalid"
  | "public.reference_only"
  | "public.manifest_private_ids"
  | "public.asset_private_id"
  | "public.cawcut_ref_private_id"
  | "public.local_json"
  | "public.signed_url"
  | "public.user_path"
  | "public.non_english"
  | "public.source_path";

export interface Problem {
  rule: RuleId;
  message: string;
}

export interface PackSummary {
  kind: unknown;
  assets: number;
  forGeneration: string[];
  reusableFiles: number;
}

export interface CheckResult {
  ok: boolean;
  specVersion: string;
  problems: Problem[];
  /** Not failures: missing optional files and other advice. */
  warnings: Problem[];
  summary: PackSummary | null;
  /** Top-level folders with no files; informational, not a problem. */
  emptyFolders: string[];
}

/** A plain JSON object (not null, not an array). */
export function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Whether `v` is one of the strings in `list`. */
export const includes = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);
/** Whether `v` is a string with something in it. */
export const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
