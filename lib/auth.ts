import {
  createHmac,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { db, type Tx } from "./db";
import {
  users,
  profiles,
  sessions,
  tokens,
  carts,
  limits,
  memory,
  rate,
} from "./schema";
import { destination, profile, evalProfile, type Profile } from "./types";
import { check, Fault } from "./policy";

export function secret() {
  return randomBytes(32).toString("base64url");
}
export function digest(input: string) {
  const key = process.env.SESSION_SECRET;
  check(
    key && key.length >= 32,
    "SETUP",
    "Set SESSION_SECRET to at least 32 random characters.",
    503,
  );
  return createHmac("sha256", key).update(input).digest("hex");
}
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, out) => (err ? reject(err) : resolve(out)),
    ),
  );
}
export async function createUser(
  tx: Tx,
  email: string,
  data: Profile,
  password?: string,
) {
  const [user] = await tx
    .insert(users)
    .values({ email, password })
    .onConflictDoNothing()
    .returning();
  check(user, "REGISTER", "Unable to register with these details.", 409);
  const uid = user.id;
  await tx.insert(profiles).values({ uid, data });
  await tx.insert(carts).values({ uid });
  await tx.insert(limits).values({ uid });
  await tx.insert(memory).values({ uid });
  return uid;
}
export async function issue(
  tx: Tx | typeof db,
  uid: string,
  kind = "personal",
  scope?: string,
) {
  const token = secret();
  await tx
    .insert(tokens)
    .values({
      uid,
      kind,
      scope,
      hash: digest(token),
      expires: new Date(
        Date.now() +
          (kind === "agent" ? 120000 : kind === "eval" ? 86400000 : 2592000000),
      ),
    });
  return token;
}
export async function evaluate(body: unknown) {
  const p = evalProfile.parse(body);
  return db.transaction(async (tx) =>
    issue(
      tx,
      await createUser(
        tx,
        randomUUID() + "@eval.invalid",
        destination({ ...p, name: "Evaluator", address: "" }),
      ),
      "eval",
    ),
  );
}
const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((e) => e.toLowerCase()),
  password: z.string().min(10).max(200),
});
const cookie = "twiggy_session";
const sessionOptions = {
  httpOnly: true,
  secure: process.env.APP_URL?.startsWith("https:") ?? true,
  sameSite: "lax" as const,
  path: "/",
};
export async function account(action: string, req: NextRequest, body: unknown) {
  const result = NextResponse.json({ ok: true });
  if (action === "logout") {
    await db
      .delete(sessions)
      .where(eq(sessions.hash, digest(req.cookies.get(cookie)?.value ?? "")));
    result.cookies.set(cookie, "", { ...sessionOptions, maxAge: 0 });
    return result;
  }
  const { email, password } = credentials.parse(body);
  let uid: string;
  if (action === "signup") {
    const p = profile.parse(
      z.object({ profile: z.unknown() }).parse(body).profile,
    );
    const salt = secret(),
      hash = salt + "." + (await derive(password, salt)).toString("hex");
    uid = await db.transaction((tx) =>
      createUser(tx, email, destination(p), hash),
    );
  } else {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    const [salt, hash] = user?.password?.split(".") ?? [
      secret(),
      "00".repeat(64),
    ];
    const ok = timingSafeEqual(
      await derive(password, salt),
      Buffer.from(hash, "hex"),
    );
    check(user?.password && ok, "LOGIN", "Check your email and password.", 401);
    uid = user.id;
  }
  const token = secret(),
    maxAge = 604800;
  await db
    .insert(sessions)
    .values({
      uid,
      hash: digest(token),
      expires: new Date(Date.now() + maxAge * 1000),
    });
  result.cookies.set(cookie, token, { ...sessionOptions, maxAge });
  return result;
}
export async function session(req: NextRequest) {
  const [row] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.hash, digest(req.cookies.get(cookie)?.value ?? "")),
        gt(sessions.expires, new Date()),
      ),
    );
  check(row, "AUTH", "Please sign in.", 401);
  return row.uid;
}
export async function bearer(req: Request) {
  const raw = req.headers
    .get("authorization")
    ?.match(/^Bearer ([\w-]{43})$/i)?.[1];
  check(raw, "AUTH", "Bearer token required.", 401);
  const [row] = await db
    .select()
    .from(tokens)
    .where(and(eq(tokens.hash, digest(raw)), gt(tokens.expires, new Date())));
  check(row, "AUTH", "Invalid or expired token.", 401);
  return row;
}
export function origin(req: Request, required = true) {
  const origin = req.headers.get("origin");
  if (required || origin)
    check(
      origin &&
        process.env.APP_URL &&
        origin === new URL(process.env.APP_URL).origin,
      "ORIGIN",
      "Untrusted origin.",
      403,
    );
}
export async function throttle(
  req: Request,
  kind: string,
  max: number,
  uid?: string,
) {
  const ip = process.env.VERCEL
    ? (req.headers.get("x-vercel-forwarded-for") ??
      req.headers.get("x-real-ip"))
    : "local";
  const key = digest(kind + ":" + (uid ?? ip)),
    until = new Date(Date.now() + 60000);
  const [r] = await db
    .insert(rate)
    .values({ key, hits: 1, until })
    .onConflictDoUpdate({
      target: rate.key,
      set: {
        hits: sql`case when ${rate.until}<now() then 1 else ${rate.hits}+1 end`,
        until: sql`case when ${rate.until}<now() then now()+interval '60 seconds' else ${rate.until} end`,
      },
    })
    .returning();
  check(r.hits <= max, "THROTTLED", "Please wait a minute.", 429);
}
export async function bodyOf(req: Request, max = 16384) {
  check(
    req.headers.get("content-type")?.split(";")[0].trim() ===
      "application/json",
    "CONTENT",
    "Expected JSON.",
    415,
  );
  const reader = req.body?.getReader();
  check(reader, "BODY", "Missing JSON.");
  let size = 0;
  const parts = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new Fault("SIZE", "Request too large.", 413);
    }
    parts.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(parts).toString()) as unknown;
  } catch {
    throw new Fault("BODY", "Invalid JSON.");
  }
}
export function problem(e: unknown) {
  if (e instanceof Fault) return e;
  if (e instanceof z.ZodError)
    return new Fault(
      "INPUT",
      e.issues
        .slice(0, 3)
        .map((i) => i.path.join(".") + " " + i.message)
        .join(", "),
    );
  console.error(
    "Unexpected server error",
    e instanceof Error ? e.name : "unknown",
  );
  return new Fault(
    "SERVER",
    "Service temporarily unavailable. Please retry.",
    500,
  );
}
export function failure(e: unknown) {
  const f = problem(e);
  return Response.json(
    { code: f.code, error: f.message, details: f.details },
    {
      status: f.status,
      headers: {
        "Cache-Control": "no-store",
        ...(f.status === 401 ? { "WWW-Authenticate": "Bearer" } : {}),
      },
    },
  );
}
