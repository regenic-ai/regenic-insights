import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readJsonFile, writeJsonFile } from "./files.mjs";
import { BoardError } from "./shared.mjs";

const MAX_SHARES = 100;
const hashOf = (token) => createHash("sha256").update(token).digest();
const shown = ({ hash: _hash, ...share }) => share;

/**
 * Read-only links. The link itself is shown once and never stored: the file only keeps its hash,
 * so a copy of the data folder does not open anything.
 */
export function openShares(path) {
  let data = readJsonFile(path, { shares: [] }, (parsed) => Array.isArray(parsed.shares));
  const write = (next) => {
    writeJsonFile(path, next, { mode: 0o600 });
    data = next;
  };
  const commit = (shares) => write({ ...data, shares });
  const get = (id) => {
    const share = data.shares.find((item) => item.id === id);
    if (!share) throw new BoardError("这个链接已经撤销", 404, "share_not_found");
    return share;
  };
  return {
    /** Links keep their address between starts, so the port they were given is remembered. */
    get port() {
      return Number.isInteger(data.port) ? data.port : 0;
    },
    keepPort(port) {
      if (data.port !== port) write({ ...data, port });
    },
    get size() {
      return data.shares.length;
    },
    list: (boardId) => data.shares.filter((share) => share.board_id === boardId).map(shown),
    get: (id) => shown(get(id)),
    create(boardId, { records = false, note = "" } = {}) {
      if (typeof records !== "boolean" || typeof note !== "string" || note.trim().length > 40) throw new BoardError("链接的设置不合法");
      if (data.shares.length >= MAX_SHARES) throw new BoardError(`最多保留 ${MAX_SHARES} 个链接，请先撤销不用的`);
      const token = randomBytes(32).toString("base64url");
      const share = { id: `share_${randomBytes(6).toString("hex")}`, board_id: boardId, records, ...(note.trim() ? { note: note.trim() } : {}), created_at: new Date().toISOString(), hash: hashOf(token).toString("hex") };
      commit([...data.shares, share]);
      return { share: shown(share), token };
    },
    update(id, { records }) {
      if (typeof records !== "boolean") throw new BoardError("链接的设置不合法");
      const share = { ...get(id), records };
      commit(data.shares.map((item) => (item.id === id ? share : item)));
      return shown(share);
    },
    revoke(id) {
      const share = get(id);
      commit(data.shares.filter((item) => item.id !== id));
      return shown(share);
    },
    revokeBoard(boardId) {
      if (data.shares.some((share) => share.board_id === boardId)) commit(data.shares.filter((share) => share.board_id !== boardId));
    },
    /** The share a link stands for, or null once it is revoked. */
    find(token) {
      if (typeof token !== "string" || token.length > 100) return null;
      const wanted = hashOf(token);
      const share = data.shares.find((item) => timingSafeEqual(Buffer.from(item.hash, "hex"), wanted));
      return share ? shown(share) : null;
    },
  };
}
