import { NextRequest } from "next/server";
import { z } from "zod";
import {
  origin,
  session,
  bodyOf,
  throttle,
  failure,
  problem,
} from "@/lib/auth";
import { runAgent, provider, type Packet } from "@/lib/agent";
export const maxDuration = 60;
export async function POST(req: NextRequest) {
  try {
    origin(req);
    const uid = await session(req);
    await throttle(req, "chat", 12, uid);
    const { text, cid } = z
      .strictObject({
        text: z.string().trim().min(1).max(1500),
        cid: z.uuid().optional(),
      })
      .parse(await bodyOf(req, 7000));
    provider();
    const stream = new ReadableStream({
      async start(ctrl) {
        const send = (p: Packet) => {
          if (!req.signal.aborted)
            ctrl.enqueue(new TextEncoder().encode(JSON.stringify(p) + "\n"));
        };
        try {
          await runAgent(uid, text, cid, send, req.signal);
        } catch (e) {
          send({ error: problem(e).message });
        } finally {
          if (!req.signal.aborted) ctrl.close();
        }
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store, no-transform",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
