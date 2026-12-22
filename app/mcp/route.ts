import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { bearer, bodyOf, origin, failure, problem } from "@/lib/auth";
import { commerce } from "@/lib/commerce";
import { inputs, outputs, descriptions, type Action } from "@/lib/spec";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    origin(req, false);
    const account = await bearer(req);
    const body = await bodyOf(req, 65536);
    const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    for (const name of Object.keys(inputs) as Action[]) {
      if (account.kind === "agent" && !account.scope?.split(",").includes(name))
        continue;
      server.registerTool(
        name,
        {
          description: descriptions[name],
          inputSchema: inputs[name],
          outputSchema: outputs[name],
        },
        async (args: unknown) => {
          try {
            const result = await commerce(
              account.uid,
              name,
              args,
              account.kind === "agent" ? "web" : "external",
            );
            return {
              content: [
                { type: "text" as const, text: JSON.stringify(result) },
              ],
              structuredContent: { ...result },
            };
          } catch (e) {
            const f = problem(e);
            const error = {
              code: f.code,
              message: f.message,
              details: f.details,
            };
            return {
              isError: true,
              content: [{ type: "text" as const, text: JSON.stringify(error) }],
              _meta: { error },
            };
          }
        },
      );
    }
    await server.connect(transport);
    const headers = new Headers(req.headers);
    headers.set("accept", "application/json, text/event-stream");
    return await transport.handleRequest(
      new Request(req.url, { method: "POST", headers }),
      { parsedBody: body },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function GET(req: Request) {
  try {
    origin(req, false);
    await bearer(req);
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  } catch (e) {
    return failure(e);
  }
}
export const DELETE = GET;
