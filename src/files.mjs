import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** Reads a JSON file. A damaged one is set aside instead of being overwritten, so its content can still be recovered. */
export function readJsonFile(path, empty, valid = () => true) {
  if (!existsSync(path)) return empty;
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    if (!valid(parsed)) throw new Error("shape");
    return parsed;
  } catch {
    renameSync(path, `${path}.damaged-${Date.now()}`);
    return empty;
  }
}

/** Replaces the file in one step, so a crash leaves either the old content or the new one. */
export function writeJsonFile(path, data, options = {}) {
  mkdirSync(dirname(path), { recursive: true });
  const draft = `${path}.tmp`;
  writeFileSync(draft, JSON.stringify(data), options);
  renameSync(draft, path);
}
