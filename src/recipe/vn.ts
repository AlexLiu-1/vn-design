// Values VN accepts, from its MCP tool definitions (Windows 0.6.4).

/** VN's aspect ratio menu (Windows 0.6.4); circle is not available on Windows. */
export const VN_ASPECT_RATIOS = [
  "9:16",
  "1:1",
  "16:9",
  "4:5",
  "2:3",
  "3:4",
  "4:3",
  "3:2",
  "21:9",
  "42:9",
  "1.85:1",
  "2.35:1",
  "2:1",
  "1:2",
  "18:39",
];
/** The ratios set_aspect_ratio takes: the menu plus `original` (the first clip's own ratio). */
export const VN_CANVAS_RATIOS = ["original", ...VN_ASPECT_RATIOS];
/** VN's named colors for color blocks. */
export const VN_COLORS = [
  "clear",
  "white",
  "black",
  "green",
  "red",
  "navy",
  "sky-blue",
  "purple",
  "yellow",
  "sage-green",
];
/** VN's caption style ids (set_caption_style, import_srt captionStyle): the 34 of its resource catalog (VN 0.7). */
export const VN_CAPTION_STYLES = [
  "default",
  "shadow",
  "classic",
  "black_fill",
  "yellow_fill",
  "purple_fill",
  "active_word",
  "active_word_zoom",
  "word_by_word",
  "popping_words",
  "popping_lines",
  "expanding_lines",
  "typewriter",
  "typewriter_classic",
  "yellow_bg_reveal",
  "hollow_outline",
  "word_slide_up",
  "word_scale_down",
  "shuffle_letters",
  "active_line_yellow",
  "active_line_green",
  "typewriter_cursor",
  "active_word_pink",
  "active_word_cyan",
  "widen_letter_spacing",
  "word_bg_black",
  "word_bg_pink",
  "word_bg_blue_gradient",
  "word_bg_pink_gradient",
  "word_bg_purple_lines",
  "word_bg_yellow",
  "word_bg_purple_pill",
  "word_fade_glow",
  "typewriter_bg",
];
/** Zoom options of set_clip_zoom (none removes the zoom). */
export const VN_ZOOMS = ["none", "zoom-out", "zoom-in", "move-right", "move-left", "move-down", "move-up"];
/** Preset speed curves of set_clip_speed. */
export const VN_SPEED_CURVES = ["montage", "hero-time", "bullet-time", "jump-cut", "fast-in", "fast-out"];
/** Background kinds of set_background (an image background takes a picture file). */
export const VN_BACKGROUND_TYPES = ["color", "gradient", "blur", "image"];
/** Mask shapes of set_mask (none removes the mask; custom draws an outline and needs VN Pro). */
export const VN_MASK_SHAPES = [
  "none",
  "linear",
  "mirror",
  "circle",
  "rectangle",
  "heart",
  "star",
  "triangle",
  "triangle2",
  "pentagon",
  "octagon",
  "octagram",
  "hexagram",
  "flower",
  "cloud",
  "drop",
  "bookmark",
  "vase",
  "arch",
  "flower2",
  "star12",
  "burst",
  "star4",
  "cookie",
  "hourglass",
  "custom",
];
export const VN_MOSAIC_STYLES = ["square", "triangle", "hexagon", "blur", "glass"];
export const VN_MOSAIC_SHAPES = ["square", "circle", "ellipse", "triangle"];
export const VN_MAGNIFIER_SHAPES = ["round", "square", "rounded-square", "style-1", "style-2"];
/** The magnifier shapes that have no border (a border on them is refused). */
export const VN_BORDERLESS_MAGNIFIERS = ["style-1", "style-2"];
/** Ranges of the mosaic strength, the magnifier zoom and the magnifier border width. */
export const VN_MOSAIC_STRENGTH = { min: 0, max: 100 };
export const VN_MAGNIFIER_ZOOM = { min: 1, max: 5 };
export const VN_MAGNIFIER_BORDER_WIDTH = { min: 0, max: 200 };

/**
 * VN's 14 default text styles (`search_resources` kind `text_style`; add_text's `textStyleId`). The time and
 * date styles show the shooting date of the clip under them, and title-subtitle is made of several texts: none of the three takes content.
 */
export const VN_TEXT_STYLES = [
  "title-subtitle",
  "video-title",
  "underline",
  "cutout",
  "frame",
  "film",
  "bubble-left",
  "bubble-right",
  "time-horizontal",
  "time-vertical",
  "date-vertical",
  "date-horizontal",
  "location-horizontal",
  "location-vertical",
] as const;
export type VnTextStyle = (typeof VN_TEXT_STYLES)[number];

/** The text styles that take no content: the date and time ones bake the date, title-subtitle takes its texts afterwards (update_text textIndex). */
const TEXT_STYLES_WITHOUT_CONTENT: readonly VnTextStyle[] = [
  "title-subtitle",
  "time-horizontal",
  "time-vertical",
  "date-vertical",
  "date-horizontal",
];

/** True for a text style that takes no content (the compiler keeps the list above inside VN_TEXT_STYLES). */
export const textStyleTakesNoContent = (id: string): boolean =>
  (TEXT_STYLES_WITHOUT_CONTENT as readonly string[]).includes(id);

/** VN's blend modes of an overlay or a text (none is normal). */
export const VN_BLEND_MODES = [
  "none",
  "darken",
  "multiply",
  "color-burn",
  "lighten",
  "screen",
  "color-dodge",
  "overlay",
  "soft-light",
  "hard-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
];
