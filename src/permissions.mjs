import { BoardError } from "./shared.mjs";

/** Whoever opens the page inside Regenic. The desktop hands the page a secret, so this is the owner of the data on this machine. */
export const LOCAL = Object.freeze({ kind: "local" });

const REFUSED = {
  records: "这个链接只能看汇总数字，不能查看明细",
  export: "这个链接只能看汇总数字，不能导出",
  edit: "这个链接只能查看，不能修改",
};

/**
 * The one place that decides who may do what. Drawing, opening records, exporting and saving all ask here.
 * `action` is `view`, `records`, `export` or `edit`. A read-only link sees its own board, and its records only when the owner said so.
 */
export function allow(access, action, boardId) {
  if (access?.kind === "local") return;
  if (access?.kind !== "share") throw new BoardError("还没有接入团队身份，只能查询本机数据", 403, "permission_unavailable");
  if (boardId != null && boardId !== access.board_id) throw new BoardError("这个链接看不到这个仪表盘", 403, "forbidden");
  if (action === "view" || (["records", "export"].includes(action) && access.records)) return;
  throw new BoardError(REFUSED[action] ?? "没有权限", 403, "forbidden");
}

/** What a page may offer, worked out with the same checks. */
export function abilities(access) {
  const can = (action) => {
    try {
      allow(access, action);
      return true;
    } catch {
      return false;
    }
  };
  return { edit: can("edit"), records: can("records"), export: can("export") };
}
