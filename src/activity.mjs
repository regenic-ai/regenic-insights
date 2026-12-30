import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

/** What was done to a board that its owner may want to look up later. Lines are only ever added. */
export function openActivity(path) {
  return {
    add(action, board, detail = {}) {
      mkdirSync(dirname(path), { recursive: true });
      appendFileSync(path, `${JSON.stringify({ at: new Date().toISOString(), action, board_id: board.id, board_title: board.title ?? "", ...detail })}\n`);
    },
    list(boardId, limit = 50) {
      if (!existsSync(path)) return [];
      return readFileSync(path, "utf8").split("\n").flatMap((line) => {
        try {
          const item = JSON.parse(line);
          return item.board_id === boardId ? [item] : [];
        } catch {
          // A line cut short by a crash is skipped; the others still say what happened.
          return [];
        }
      }).slice(-limit).reverse();
    },
  };
}
