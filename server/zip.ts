/** Packs a folder into a zip file, for the extension and overlay downloads. */
import fs from "node:fs";
import path from "node:path";
import { crc32, deflateRawSync } from "node:zlib";

/** 1 January 2026. A fixed date gives the same file for the same contents. */
const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/** `skip` names folders right inside `dir` to leave out. */
export function zipFolder(dir: string, top: string, skip: string[] = []): Buffer {
  const names = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((f) => !skip.includes(f.name))
    .flatMap((f) => (f.isDirectory() ? fs.readdirSync(path.join(dir, f.name), { recursive: true, withFileTypes: true }) : [f]))
    .filter((f) => f.isFile())
    .map((f) => path.relative(dir, path.join(f.parentPath, f.name)))
    .sort();
  const files: Buffer[] = [];
  const index: Buffer[] = [];
  let offset = 0;
  for (const file of names) {
    const data = fs.readFileSync(path.join(dir, file));
    const packed = deflateRawSync(data);
    const name = Buffer.from(`${top}/${file.replaceAll("\\", "/")}`);
    // The part both records share: version, flags (UTF-8 names), method, time, date, checksum, sizes, name length.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2);
    common.writeUInt16LE(8, 4);
    common.writeUInt16LE(DATE, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    files.push(Buffer.from("PK\x03\x04", "latin1"), common, name, packed);
    index.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), common, place.subarray(0, 14), name);
    offset += 30 + name.length + packed.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(names.length, 8);
  end.writeUInt16LE(names.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, list, end]);
}
