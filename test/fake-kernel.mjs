import { createServer } from "node:http";

/** Enough of the kernel for this extension to start: one snapshot, then a feed that stays quiet. `gate` holds the snapshot back. */
export async function startKernel({ changes, sources = [], gate = Promise.resolve() }) {
  const waiting = new Set();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const send = (body) => response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (url.pathname.endsWith("/feed/snapshot")) {
      await gate;
      send({ epoch: "e1", changes, next: "0", has_more: false });
    } else if (url.pathname.endsWith("/feed/wait")) {
      const timer = setTimeout(() => {
        waiting.delete(timer);
        send({ epoch: "e1", changes: [], next: "0", has_more: false });
      }, 5000);
      waiting.add(timer);
    } else if (url.pathname.endsWith("/feed")) send({ epoch: "e1", changes: [], next: "0", has_more: false });
    else if (url.pathname.endsWith("/sources")) send({ sources });
    else response.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      for (const timer of waiting) clearTimeout(timer);
      server.closeAllConnections();
      server.close();
    },
  };
}

export const change = (kind, id, record, at = "2026-12-01T00:00:00.000Z") => ({ seq: "0", kind, op: "upsert", record_id: id, at, record });
