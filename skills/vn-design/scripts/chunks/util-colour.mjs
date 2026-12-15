// src/util/colour.ts
var HEX6 = /^#[0-9A-Fa-f]{6}$/;
var HEX8 = /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;
var isHex = (v, alpha = false) => typeof v === "string" && (alpha ? HEX8 : HEX6).test(v);

export {
  isHex
};
