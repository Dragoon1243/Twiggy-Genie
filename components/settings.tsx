import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import { type z } from "zod";
import { type Profile } from "@/lib/types";
import { type preferences } from "@/lib/spec";
import { Button } from "./ui/button";
import { api, Fields, formProfile } from "./common";
import { CopyText, DishCard, type Act } from "./store";
export function Settings({
  p,
  email,
  act,
}: {
  p: Profile;
  email: string;
  act: Act;
}) {
  const [prefs, set] = useState<z.infer<typeof preferences>>(),
    [err, error] = useState("");
  function reload() {
    api<z.infer<typeof preferences>>("preferences")
      .then(set)
      .catch((e) => error(e.message));
  }
  useEffect(reload, []);
  async function memory(choice: string) {
    try {
      await api("memory", { choice });
      reload();
    } catch (e) {
      error((e as Error).message);
    }
  }
  return (
    <div className="stack settings">
      <h2>Preferences</h2>
      <small>{email}</small>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void act("profile", formProfile(e));
        }}
      >
        <Fields p={p} />
        <Button>Save preferences</Button>
      </form>
      <h3>Authorize a new spending cap</h3>
      <p>
        Replace the current request cap. This will also raise your default if
        it’s lower.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void act("budget", {
            budget: Number(new FormData(e.currentTarget).get("amount")),
            acknowledge: true,
          });
        }}
      >
        <input
          name="amount"
          aria-label="Approved amount"
          type="number"
          min={1}
          max={100000}
          required
          placeholder="Approved amount ₹"
        />
        <label>
          <input type="checkbox" required /> I approve replacing my existing cap
        </label>
        <Button variant="secondary">Authorize budget</Button>
      </form>
      <h3>Preference memory</h3>
      {err && <p role="alert">{err}</p>}
      {prefs && (
        <>
          <p>
            {prefs.enabled
              ? "Learning from your simulated orders."
              : "Memory is off."}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              onClick={() => memory(prefs.enabled ? "disable" : "enable")}
            >
              {prefs.enabled ? "Disable" : "Enable"}
            </Button>
            <Button variant="secondary" onClick={() => memory("clear")}>
              Clear memory
            </Button>
          </div>
          {prefs.average !== null && (
            <>
              <p>Average spend ₹{prefs.average}</p>
              {(["restaurants", "dishes", "cuisines", "spice"] as const).map(
                (key) => (
                  <p key={key} className="capitalize">
                    {key} ·{" "}
                    {prefs[key]
                      .map((t) => t.name + " (" + t.count + ")")
                      .join(", ")}
                  </p>
                ),
              )}
              <h3>Your usual</h3>
              {prefs.usual.map((d) => (
                <DishCard key={d.id} d={d} act={act} />
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
export function Connection() {
  const [tokens, set] = useState<{ id: string; expires: string }[]>([]),
    [token, show] = useState(""),
    [err, error] = useState(""),
    [url, setUrl] = useState("");
  const load = useCallback(() => {
    api<{ id: string; expires: string }[]>("tokens")
      .then(set)
      .catch((e) => error(e.message));
  }, []);
  useEffect(() => {
    load();
    setUrl(location.origin + "/mcp");
  }, [load]);
  async function update(revoke?: string) {
    try {
      const data = await api<{ token?: string }>("tokens", { revoke });
      show(data.token ?? "");
      load();
    } catch (e) {
      error((e as Error).message);
    }
  }
  return (
    <div className="stack settings">
      <h2>Connect with MCP</h2>
      <p>
        Use Streamable HTTP with a bearer token. A connected client can read
        your cart and place simulated orders. Only connect clients you trust.
      </p>
      <CopyText value={url} />
      <Button onClick={() => update()}>Generate token</Button>
      {token && (
        <>
          <p>Copy now. This secret won’t appear again.</p>
          <CopyText value={token} />
        </>
      )}
      {err && <p role="alert">{err}</p>}
      {tokens.map((t) => (
        <div className="spread card" key={t.id}>
          <p>
            {t.id.slice(0, 8)} · Expires{" "}
            {new Date(t.expires).toLocaleDateString()}
          </p>
          <button onClick={() => update(t.id)}>Revoke</button>
        </div>
      ))}
      <Link prefetch={false} href="/evaluation">
        Evaluation dashboard →
      </Link>
    </div>
  );
}
