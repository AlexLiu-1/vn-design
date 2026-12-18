#!/usr/bin/env node
// Writes the agent-run SVGs into <pack>/reusable/svg. Usage: node tools/make-agent-run-svgs.mjs <pack dir>
import { writeFileSync } from "node:fs";
const dir = `${process.argv[2]}/reusable/svg`;
const w = (name, body, reason = "undrawable", vb = "0 0 24 24") =>
  writeFileSync(`${dir}/${name}`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" data-vn-reason="${reason}">${body}</svg>\n`);
const stroke = 'fill="none" stroke="#63635E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
// Lucide-style icons, as the library's agent-run draws them.
const icons = {
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  file: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
};
for (const [k, v] of Object.entries(icons)) w(`ar-icon-${k}.svg`, `<g ${stroke}>${v}</g>`, "group");
// Status marks: an accent arc turning on a grey track (0.28 of the circle, once every 12 frames) from t0, then from t1 a grey
// ring whose tick draws in (frames 3 to 10). Every overlay of the scene starts at 0 s, so the times live in the file.
const status = (name, t0, t1) =>
  w(
    name,
    `<g visibility="hidden"><set attributeName="visibility" to="visible" begin="${t0}s" dur="${(t1 - t0).toFixed(3)}s"/><circle cx="12" cy="12" r="10" fill="none" stroke="#E3E3DF" stroke-width="2"/><circle cx="12" cy="12" r="10" fill="none" stroke="#2563EB" stroke-width="2" stroke-linecap="round" stroke-dasharray="17.59 62.83"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.4s" repeatCount="indefinite"/></circle></g>` +
      `<g visibility="hidden"><set attributeName="visibility" to="visible" begin="${t1}s" dur="1000s" fill="freeze"/><circle cx="12" cy="12" r="10" fill="none" stroke="#63635E" stroke-width="2"/><path d="m9 12 2 2 4-4" fill="none" stroke="#63635E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="8.49" stroke-dashoffset="8.49"><animate attributeName="stroke-dashoffset" from="8.49" to="0" begin="${(t1 + 0.1).toFixed(3)}s" dur="0.233s" fill="freeze"/></path></g>`,
    "per-frame",
  );
// The four tool rows and the header, at the library's frames (tools 73-87, 92-115, 120-132, 137-169; run 16-294).
const TOOLS = [
  [2.433, 2.9],
  [3.067, 3.833],
  [4.0, 4.4],
  [4.567, 5.633],
];
const RUN = [0.533, 9.8];
for (const [i, [t0, t1]] of TOOLS.entries()) status(`ar-status-${i + 1}.svg`, t0, t1);
status("ar-status-head.svg", RUN[0], RUN[1]);
// The tools box outline, one file for each number of rows.
for (const [i, h] of [42, 83, 124, 199].entries()) {
  w(`ar-tools-${i + 1}.svg`, `<rect x="0.75" y="0.75" width="734.5" height="${h - 1.5}" rx="12" fill="none" stroke="#E7E7E3" stroke-width="1.5"/>`, "undrawable", `0 0 736 ${h}`);
}
w(
  "ar-code-box.svg",
  '<rect x="2.75" y="2.75" width="734.5" height="140.5" rx="10" fill="#F8F8F6" stroke="#E7E7E3" stroke-width="1.5"/><rect x="3" y="36" width="734" height="1" fill="#EDEDEA"/>',
  "group",
  "0 0 740 146",
);
// The header clock: the library counts the run's real seconds, 0.1 s a frame (compression 3), from frame 16 to 294.
const rows = [];
const frames = 294 - 16;
for (let f = 0; f <= frames; f++) {
  const v = Math.min(27.7, f * 0.1);
  const last = f === frames;
  rows.push(
    `<text x="80" y="28" text-anchor="end">${v.toFixed(1)}s<set attributeName="visibility" to="visible" begin="${(RUN[0] + f / 30).toFixed(3)}s" dur="${last ? "1000" : (1 / 30).toFixed(4)}s"${last ? ' fill="freeze"' : ""}/></text>`,
  );
}
w("ar-timer.svg", `<g font-family="Inter" font-size="26" fill="#63635E" visibility="hidden">${rows.join("")}</g>`, "per-frame", "0 0 80 40");
console.log("written", Object.keys(icons).length + 11, "files");
