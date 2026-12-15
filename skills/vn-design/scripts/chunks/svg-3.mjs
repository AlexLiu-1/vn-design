// src/svg/root.ts
function svgRoot(width, height, reason, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" data-vn-reason="${reason}">${inner}</svg>`;
}

export {
  svgRoot
};
