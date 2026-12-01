/** A small JSON-schema checker for VN's tool input schemas (types, enums, ranges, required, additionalProperties, items). */
type Schema = Record<string, unknown>;

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

/** Replace {$ref, index} and {$fact} placeholders by a string, as the agent does when it runs a step. */
export function resolveRefs(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(resolveRefs);
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.$fact === "string") return `fact:${o.$fact}`;
    if (typeof o.$ref === "string") return `id:${o.$ref}${o.index === undefined ? "" : `#${String(o.index)}`}`;
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, resolveRefs(x)]));
  }
  return v;
}

/** The problems of a value against a schema, each with its path; empty when it conforms. */
export function validate(value: unknown, schema: Schema, at = "$"): string[] {
  const out: string[] = [];
  const type = schema.type as string | undefined;
  const actual = typeOf(value);
  if (type !== undefined) {
    const ok = type === actual || (type === "number" && actual === "integer");
    if (!ok) return [`${at}: expected ${type}, got ${actual}`];
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    out.push(`${at}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum)
      out.push(`${at}: ${value} < minimum ${schema.minimum}`);
    if (typeof schema.maximum === "number" && value > schema.maximum)
      out.push(`${at}: ${value} > maximum ${schema.maximum}`);
    if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum) {
      out.push(`${at}: ${value} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    }
  }
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) out.push(`${at}: too short`);
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) out.push(`${at}: too long`);
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems)
      out.push(`${at}: fewer than ${schema.minItems} items`);
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems)
      out.push(`${at}: more than ${schema.maxItems} items`);
    if (schema.items && typeof schema.items === "object") {
      for (const [i, x] of value.entries()) out.push(...validate(x, schema.items as Schema, `${at}[${i}]`));
    }
  }
  if (actual === "object") {
    const o = value as Record<string, unknown>;
    const props = (schema.properties ?? {}) as Record<string, Schema>;
    for (const k of (schema.required ?? []) as string[]) if (o[k] === undefined) out.push(`${at}.${k}: required`);
    for (const [k, x] of Object.entries(o)) {
      const sub = props[k];
      if (sub) out.push(...validate(x, sub, `${at}.${k}`));
      else if (schema.additionalProperties === false) out.push(`${at}.${k}: not a property of this schema`);
    }
  }
  return out;
}
