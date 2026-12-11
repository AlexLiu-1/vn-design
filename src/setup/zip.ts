import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import { listFiles } from "../pack/files.js";

/** A fixed time (2026-01-01 00:00) so that the same folder gives the same zip. */
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function u32(n: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}

/** A zip of a folder, with every file under `prefix/` (the form Claude Desktop takes a skill in), written to `out`. */
export async function zipFolder(dir: string, prefix: string, out: string): Promise<{ files: number; bytes: number }> {
  const files = await listFiles(dir);
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const data = await readFile(f.abs);
    const packed = deflateRawSync(data);
    const deflated = packed.length < data.length;
    const body = deflated ? packed : data;
    const name = Buffer.from(`${prefix}/${f.rel}`, "utf8");
    const crc = crc32(data);
    const flags = 0x0800; // the names are UTF-8
    const method = deflated ? 8 : 0;
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(flags),
      u16(method),
      u16(DOS_TIME),
      u16(DOS_DATE),
      u32(crc),
      u32(body.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      name,
    ]);
    parts.push(local, body);
    central.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(20),
        u16(20),
        u16(flags),
        u16(method),
        u16(DOS_TIME),
        u16(DOS_DATE),
        u32(crc),
        u32(body.length),
        u32(data.length),
        u16(name.length),
        u16(0),
        u16(0),
        u16(0),
        u16(0),
        u32(0),
        u32(offset),
        name,
      ]),
    );
    offset += local.length + body.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralBuf.length),
    u32(offset),
    u16(0),
  ]);
  const all = Buffer.concat([...parts, centralBuf, end]);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, all);
  return { files: files.length, bytes: all.length };
}
