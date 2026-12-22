import { NextRequest } from "next/server";
import { session, failure } from "@/lib/auth";
import { commerce } from "@/lib/commerce";
import { setTimeout as sleep } from "node:timers/promises";
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  try {
    const uid = await session(req);
    let stopped = false;
    const stream = new ReadableStream({
      async start(controller) {
        let last = "";
        try {
          for (let i = 0; i < 9 && !stopped && !req.signal.aborted; i++) {
            const state = JSON.stringify({
              cart: await commerce(uid, "view_cart", {}),
              ...(await commerce(uid, "get_order_history", {})),
            });
            if (stopped) break;
            controller.enqueue(
              new TextEncoder().encode(
                state === last
                  ? ": alive\n\n"
                  : "retry: 3000\ndata: " + state + "\n\n",
              ),
            );
            last = state;
            await sleep(5000, undefined, { signal: req.signal });
          }
        } finally {
          if (!stopped) controller.close();
        }
      },
      cancel() {
        stopped = true;
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (e) {
    return failure(e);
  }
}
