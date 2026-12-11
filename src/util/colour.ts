const HEX6 = /^#[0-9A-Fa-f]{6}$/;
const HEX8 = /^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/;

/** Whether v is a colour as VN takes it: #RRGGBB, or with `alpha` also #RRGGBBAA. */
export const isHex = (v: unknown, alpha = false): v is string => typeof v === "string" && (alpha ? HEX8 : HEX6).test(v);
