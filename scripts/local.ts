import EmbeddedPostgres from "embedded-postgres";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import dotenv from "dotenv";
async function main() {
  mkdirSync(".local", { recursive: true });
  const file = ".local/utf8.env";
  if (!existsSync(file))
    writeFileSync(
      file,
      "DATABASE_URL=postgresql://postgres:" +
        randomBytes(24).toString("hex") +
        "@127.0.0.1:55439/postgres\nSESSION_SECRET=" +
        randomBytes(32).toString("hex") +
        "\nAPP_URL=http://localhost:3100\nLLM_API_KEY=\n",
      { mode: 0o600 },
    );
  const url = new URL(dotenv.parse(readFileSync(file)).DATABASE_URL);
  const server = new EmbeddedPostgres({
    databaseDir: resolve(".local/utf8"),
    port: 55439,
    user: "postgres",
    password: url.password,
    persistent: true,
    initdbFlags: ["--encoding=UTF8"],
    postgresFlags: ["-h", "127.0.0.1"],
    authMethod: "scram-sha-256",
  });
  if (!existsSync(".local/utf8/PG_VERSION")) await server.initialise();
  await server.start();
  console.log("Local PostgreSQL ready on port 55439");
  process.on("SIGINT", async () => {
    await server.stop();
    process.exit();
  });
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
