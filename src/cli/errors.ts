/** A problem with how the command was called or with its input files. Exits with code 2. */
export class UsageError extends Error {
  override name = "UsageError";
}
