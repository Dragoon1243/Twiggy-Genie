import Link from "next/link";
import { type FormEvent } from "react";
import { allergens, cities, diets, type Profile } from "@/lib/types";
export function Mark({ size = 40 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 52 52" fill="none">
      <path d="M4 24Q26 29 48 24Q45 45 26 46Q7 45 4 24" fill="#fa5a1c" />
      <path
        d="M11 19Q26 24 41 19"
        stroke="#fa5a1c"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M17 32q2 4 5 0m8 0q2 4 5 0"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M25 0Q26 10 35 10Q26 11 25 19Q24 11 15 10Q24 9 25 0M39 4Q39 9 44 10Q39 11 39 16Q38 11 34 10Q38 9 39 4"
        fill="#fa5a1c"
      />
    </svg>
  );
}
export function Brand() {
  return (
    <Link prefetch={false} className="brand" href="/">
      <Mark />
      Twiggy<span>Genie</span>
    </Link>
  );
}
export async function api<T = unknown>(
  path: string,
  body?: object,
): Promise<T> {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const data = await res.json();
  if (!res.ok) {
    if (res.status === 401 && path !== "login")
      window.location.replace("/login");
    throw new Error(data.error ?? "Please retry");
  }
  return data;
}
export function formProfile(e: FormEvent<HTMLFormElement>) {
  const f = new FormData(e.currentTarget);
  const num = (k: string) => (f.get(k) ? Number(f.get(k)) : undefined);
  return {
    name: f.get("name"),
    city: f.get("city"),
    diet: f.get("diet"),
    allergens: f.getAll("allergens"),
    budget: num("budget"),
    address: f.get("address") ?? "",
    lat: num("lat"),
    lng: num("lng"),
  };
}
export function Fields({ p }: { p?: Profile }) {
  return (
    <>
      <label>
        Name
        <input
          required
          maxLength={60}
          name="name"
          defaultValue={p?.name}
          placeholder="Your name"
        />
      </label>
      <div className="pair">
        <label>
          City
          <select
            name="city"
            defaultValue={p?.city}
            onChange={(e) => {
              for (const k of ["lat", "lng", "address"]) {
                const input = e.target.form?.elements.namedItem(
                  k,
                ) as HTMLInputElement;
                if (input) input.value = "";
              }
            }}
          >
            {cities.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Diet
          <select name="diet" defaultValue={p?.diet}>
            {diets.map((d, i) => (
              <option key={d} value={d}>
                {["Vegetarian", "Jain", "Eggetarian", "Non-vegetarian"][i]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>Allergens to avoid</legend>
        <div className="chips">
          {allergens.map((a) => (
            <label key={a}>
              <input
                type="checkbox"
                name="allergens"
                value={a}
                defaultChecked={p?.allergens.includes(a)}
              />
              {a.replace("_", " ")}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Default budget (₹)
        <input
          name="budget"
          type="number"
          min={1}
          max={100000}
          defaultValue={p?.budget}
          placeholder="Optional"
        />
      </label>
      {p && (
        <>
          <label>
            Delivery address
            <input
              name="address"
              maxLength={240}
              defaultValue={p.address}
              placeholder="Optional · city centre by default"
            />
          </label>
          <div className="pair">
            {(["lat", "lng"] as const).map((k, i) => (
              <label key={k}>
                {i ? "Longitude" : "Latitude"}
                <input name={k} type="number" step="any" defaultValue={p[k]} />
              </label>
            ))}
          </div>
          <small>
            ETA uses these coordinates. Clear both to use the approximate city
            centre.
          </small>
        </>
      )}
    </>
  );
}
