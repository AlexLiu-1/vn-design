// src/pack/types.ts
var SPEC_VERSION = "2.1";
var SUPPORTED_SPEC_VERSIONS = ["2.1"];
var KNOWN_KINDS = ["video-style", "courseware", "clip-slicing", "effects", "cover"];
var KIND_DIRS = { courseware: "pages", "clip-slicing": "selection" };
var RIGHTS = ["reference-only", "reusable"];
var MEDIA_INPUT_TYPES = ["image", "video", "audio", "subtitles"];
var INPUT_TYPES = ["text", "colour", "json", ...MEDIA_INPUT_TYPES];
var VN_PLATFORMS = ["windows", "macos"];
var VN_LISTS = ["pro_required", "credit_steps", "uploads_user_media"];
var REQUIRED_DOCS = ["README.md", "style-card.md", "prompts.md", "manifest.json", "source/source.json"];
function isObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
var includes = (list, v) => typeof v === "string" && list.includes(v);
var nonEmpty = (v) => typeof v === "string" && v.trim() !== "";

export {
  SPEC_VERSION,
  SUPPORTED_SPEC_VERSIONS,
  KNOWN_KINDS,
  KIND_DIRS,
  RIGHTS,
  MEDIA_INPUT_TYPES,
  INPUT_TYPES,
  VN_PLATFORMS,
  VN_LISTS,
  REQUIRED_DOCS,
  isObject,
  includes,
  nonEmpty
};
