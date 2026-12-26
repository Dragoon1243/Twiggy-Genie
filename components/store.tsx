import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Star,
  Plus,
  Clock3,
  Search,
  Check,
  Minus,
  ShoppingBasket,
  ShieldCheck,
  Trash2,
  ChevronRight,
  Users,
  Copy,
} from "lucide-react";
import { type Cart, type Option, type Receipt } from "@/lib/policy";
import type { z } from "zod";
import type { matches } from "@/lib/spec";
import { Button } from "./ui/button";
import { api, Mark } from "./common";

export type Act = (path: string, body?: object) => Promise<void>;
export function Food({ cuisine }: { cuisine: string }) {
  const index = ["Biryani", "North Indian", "South Indian", "Chinese"].indexOf(
    cuisine,
  );
  return index >= 0 ? (
    <div aria-hidden className={"food f" + index} />
  ) : (
    <div className="food placeholder">
      <Mark />
    </div>
  );
}
export function DishCard({ d, act }: { d: Option; act: Act }) {
  return (
    <article className="dish">
      <Link prefetch={false} href={"/menu/" + d.restaurant_id}>
        {d.restaurant.name} <ChevronRight size={14} />
      </Link>
      <h3>
        <i className={"dot " + d.veg_type} />
        {d.name}
      </h3>
      <div className="meta">
        <Star size={14} fill="#f6ac3f" color="#f6ac3f" />
        {d.rating}
        <Clock3 size={14} />~{d.eta_minutes} min · Spice {d.spice_level}/5
      </div>
      <small>
        {d.veg_type}
        {d.jain_friendly ? " · Jain friendly" : ""} ·{" "}
        {d.allergens.length
          ? "Listed allergens · " + d.allergens.join(", ")
          : "No allergens listed"}
      </small>
      <div className="spread">
        <b>₹{d.price}</b>
        {d.eligible ? (
          <Button
            variant="secondary"
            onClick={() =>
              act("cart/add", { dish_id: d.id, quantity: d.quantity })
            }
          >
            <Plus size={15} />
            Add{d.quantity > 1 ? " × " + d.quantity : ""}
          </Button>
        ) : (
          <small>{d.reasons.join(", ")}</small>
        )}
      </div>
    </article>
  );
}
export function Browse({
  id,
  act,
  guest,
}: {
  id?: string;
  act: Act;
  guest?: string;
}) {
  const [q, setQ] = useState(""),
    [sort, setSort] = useState("rating"),
    [found, setFound] = useState<z.infer<typeof matches>>(),
    [error, setError] = useState(""),
    [cuisine, setCuisine] = useState(""),
    [max, setMax] = useState("");
  useEffect(() => {
    let active = true;
    if (!id && !guest && !cuisine && location.search) {
      const initial = new URLSearchParams(location.search).get("cuisine");
      if (initial) {
        setCuisine(initial);
        window.history.replaceState(null, "", "/restaurants");
        return;
      }
    }
    const timer = setTimeout(() => {
      api<z.infer<typeof matches>>(
        guest ? "group" : id ? "menu" : "restaurants",
        guest
          ? { invite: guest }
          : {
              restaurant_id: id,
              query: q,
              sort,
              limit: 500,
              cuisine: cuisine || undefined,
              max_price: max ? +max : undefined,
            },
      )
        .then((r) => {
          if (active) {
            setFound(r);
            setError("");
          }
        })
        .catch((e) => setError(e.message));
    }, 200);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [id, q, sort, cuisine, max, guest]);
  const restaurants = found?.restaurants ?? [];
  return (
    <div className="stack">
      <h2>
        {guest
          ? "Join the table"
          : id
            ? restaurants[0]?.name
            : "Explore restaurants"}
      </h2>
      {guest ? (
        <p>
          Choose a dish for the shared cart. The host reviews and places the
          order.
        </p>
      ) : (
        <div className="filters">
          <label>
            <Search size={17} />
            <input
              aria-label="Search dishes"
              type="search"
              placeholder="Dish or restaurant"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          {!id && (
            <select
              aria-label="Cuisine"
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
            >
              <option value="">All cuisines</option>
              {[
                "South Indian",
                "Biryani",
                "Chinese",
                "North Indian",
                "Desserts",
                "Street Food",
                "Healthy",
                "Seafood",
              ].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="rating">Top rated</option>
            <option value="price">Lowest price</option>
            <option value="eta">Fastest</option>
          </select>
          <input
            aria-label="Maximum price"
            type="number"
            min="1"
            placeholder="Max ₹"
            value={max}
            onChange={(e) => setMax(e.target.value)}
          />
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : !found ? (
        <div className="skeleton" />
      ) : !found.count ? (
        <p>No matches. Try a different dish or check your current limits.</p>
      ) : (
        <>
          {!guest && !id && !q && (
            <div className="gridlist">
              {restaurants.map((r) => (
                <Link
                  prefetch={false}
                  className="kitchen"
                  key={r.id}
                  href={"/menu/" + r.id}
                >
                  <Food cuisine={r.cuisine} />
                  <div>
                    <h3>{r.name}</h3>
                    <small>
                      {r.cuisine} · ★ {r.rating}
                    </small>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              ))}
            </div>
          )}
          <p className="muted">
            {found.count} dishes · Estimates use catalogue preparation times
          </p>
          <div className="gridlist">
            {found.dishes.slice(0, id || guest ? 25 : 20).map((d) => (
              <DishCard d={d} act={act} key={d.id} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
export function Basket({
  cart,
  act,
  preview,
  share,
}: {
  cart: Cart;
  act: Act;
  preview: () => void;
  share: () => void;
}) {
  const count = cart.items.reduce((n, i) => n + i.quantity, 0);
  return (
    <div className="basket stack">
      <h3>
        <ShoppingBasket size={21} /> Your cart <span>{count}</span>
      </h3>
      {!count ? (
        <div className="empty">
          <ShoppingBasket size={62} strokeWidth={1.2} />
          <h3>Nothing in here yet</h3>
          <p>Add a dish from a menu or ask Genie for ideas.</p>
          <Link prefetch={false} href="/restaurants">
            Explore restaurants →
          </Link>
        </div>
      ) : (
        <>
          <div>
            <b>{cart.items[0].restaurant.name}</b>
            <small>One restaurant per cart</small>
          </div>
          {cart.items.map((d) => {
            const change = (n: number) =>
              act(n ? "cart/update" : "cart/remove", {
                dish_id: d.id,
                participant: d.participant,
                quantity: n || undefined,
              });
            return (
              <article key={d.id + d.participant}>
                <div className="spread">
                  <b>{d.name}</b>
                  <strong>₹{d.line_total}</strong>
                </div>
                <small>
                  {d.participant || "You"} · {d.veg_type} · ₹{d.price} each
                </small>
                <div className="counter">
                  <button
                    aria-label="Decrease"
                    onClick={() => change(d.quantity - 1)}
                  >
                    <Minus size={14} />
                  </button>
                  <span
                    key={d.quantity}
                    className="quantity"
                    aria-live="polite"
                  >
                    {d.quantity}
                  </span>
                  <button
                    aria-label="Increase"
                    onClick={() => change(d.quantity + 1)}
                  >
                    <Plus size={14} />
                  </button>
                  <button aria-label="Remove" onClick={() => change(0)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            );
          })}
          <div className="summary">
            <div className="spread">
              Delivery estimate<b>~{cart.eta_minutes} min</b>
            </div>
            <div className="spread">
              Delivery fee<b>₹0</b>
            </div>
            <div className="spread">
              Total<b>₹{cart.total}</b>
            </div>
          </div>
          <Button disabled={!cart.safe} onClick={preview}>
            Review order <ChevronRight size={18} />
          </Button>
          <div className="spread">
            <button onClick={share}>
              <Users size={16} /> Group order
            </button>
            <button onClick={() => act("cart/clear")}>Clear cart</button>
          </div>
        </>
      )}
      <div className={"guard " + (cart.safe ? "" : "unsafe")}>
        <b>
          <ShieldCheck size={17} />
          {cart.safe ? "Dietary checks on" : cart.checks.join(" · ")}
        </b>
        <p>
          {[
            cart.constraints.diet,
            ...(cart.constraints.allergens?.map(
              (v) => "exclude listed " + v.replaceAll("_", " "),
            ) ?? []),
            cart.constraints.budget
              ? "₹" + cart.constraints.budget + " cap"
              : "",
            cart.constraints.max_spice !== undefined
              ? "Spice ≤ " + cart.constraints.max_spice
              : "",
            cart.constraints.max_price !== undefined
              ? "≤ ₹" + cart.constraints.max_price + " each"
              : "",
            cart.constraints.max_eta
              ? cart.constraints.max_eta + " min limit"
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <small>
          Menu labels cannot guarantee absence. Cross-contact is unknown.
        </small>
      </div>
      {!count && (
        <button onClick={() => act("cart/clear")}>Reset request limits</button>
      )}
    </div>
  );
}
export function Purchases({ orders, act }: { orders: Receipt[]; act: Act }) {
  return (
    <div className="stack">
      <h2>Orders</h2>
      {!orders.length && (
        <p>
          Your simulated orders will appear here.{" "}
          <Link prefetch={false} href="/restaurants">
            Browse restaurants
          </Link>
        </p>
      )}
      {orders.map((o) => (
        <article className="card stack" key={o.order_id}>
          <div className="spread">
            <h3>{o.cart.items[0].restaurant.name}</h3>
            <b>₹{o.cart.total}</b>
          </div>
          <small>
            {new Date(o.created).toLocaleString()} · {o.order_id}
          </small>
          <p>
            {o.cart.items.map((i) => i.quantity + " × " + i.name).join(", ")}
          </p>
          <b className="green status-step" key={o.status} aria-live="polite">
            <Check size={17} />
            {o.status.replaceAll("_", " ")}
          </b>
          <details>
            <summary>Timeline</summary>
            {o.timeline.map((t) => (
              <p key={t.status}>
                {t.status.replaceAll("_", " ")} ·{" "}
                {new Date(t.at).toLocaleTimeString()}
              </p>
            ))}
          </details>
          {["PLACED", "ACCEPTED"].includes(o.status) && (
            <Button
              variant="secondary"
              onClick={() => act("orders/cancel", { order_id: o.order_id })}
            >
              Cancel order
            </Button>
          )}
        </article>
      ))}
    </div>
  );
}
export function CopyText({ value }: { value: string }) {
  const [label, setLabel] = useState("Copy");
  return (
    <div className="copy">
      <input
        readOnly
        aria-label="Copy value"
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button
        onClick={() =>
          navigator.clipboard
            .writeText(value)
            .then(() => setLabel("Copied"))
            .catch(() => setLabel("Select manually"))
        }
      >
        <Copy size={15} />
        {label}
      </button>
    </div>
  );
}
