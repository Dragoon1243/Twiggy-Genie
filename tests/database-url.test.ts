import { expect, it } from "vitest";
import { migrationURL } from "../lib/database-url";

it("uses a direct Neon endpoint for migrations without changing TLS or database", () => {
  const uri =
    "postgresql://ep-example-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require";
  expect(migrationURL(uri)).toBe(uri.replace("-pooler.", "."));
});
it("preserves local, custom and direct database hosts", () => {
  for (const uri of [
    "postgresql://127.0.0.1:55439/postgres",
    "postgresql://ep-sample-pooler.localhost/db",
    "postgresql://ep-sample.us-east-1.aws.neon.tech/db",
  ]) {
    expect(migrationURL(uri)).toBe(uri);
  }
});
