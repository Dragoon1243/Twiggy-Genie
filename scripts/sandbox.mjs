import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import dotenv from "dotenv";
const env = {
  ...process.env,
  ...dotenv.parse(readFileSync(".local/utf8.env")),
  TEST_DATABASE: "true",
};
const job = process.argv[2] ?? "dev";
if (
  ![
    "dev",
    "start",
    "migrate",
    "seed",
    "test",
    "contract",
    "catalogue",
    "eval",
    "e2e",
  ].includes(job)
)
  throw Error("Choose a local application or test command");
const args = ["run", job, "--", ...process.argv.slice(3)];
if (["dev", "start"].includes(job)) args.push("-H", "127.0.0.1", "-p", "3100");
process.exitCode =
  spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
    stdio: "inherit",
    env,
  }).status ?? 1;
