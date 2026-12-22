"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Compass,
  Package,
  SlidersHorizontal,
  Cable,
  Menu,
  ShoppingBasket,
  MapPin,
  LogOut,
  X,
  MessageCircle,
  Check,
  TriangleAlert,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { type Profile } from "@/lib/types";
import { type Ticket, type Cart, type Receipt } from "@/lib/policy";
import { Button } from "./ui/button";
import { api, Brand } from "./common";
import { Basket, Browse, CopyText, Purchases, type Act } from "./store";
import { Settings, Connection } from "./settings";
import { Chat } from "./chat";

type Me = { profile: Profile; email: string; ai: boolean };
type State = { cart: Cart; orders: Receipt[] };
type DialogName = "menu" | "cart" | "preview" | "share" | "";
function Guest() {
  const [name, set] = useState(""),
    [result, feedback] = useState(""),
    [invite, code] = useState("");
  useEffect(() => code(location.hash.slice(1)), []);
  const add: Act = async (_, body) => {
    try {
      const { total } = await api<{ total: number }>("group", {
        invite,
        name,
        ...body,
        quantity: undefined,
      });
      feedback("Added · Shared total ₹" + total);
    } catch (e) {
      feedback((e as Error).message);
    }
  };
  return (
    <main className="guest stack">
      <Brand />
      <label>
        Participant name
        <input
          value={name}
          onChange={(e) => set(e.target.value)}
          maxLength={24}
        />
      </label>
      <b role="status">{result}</b>
      {invite && <Browse guest={invite} act={add} />}
    </main>
  );
}
const nav = [
  { url: "restaurants", title: "Explore", Icon: Compass },
  { url: "orders", title: "Orders", Icon: Package },
  { url: "profile", title: "Preferences", Icon: SlidersHorizontal },
  { url: "connect", title: "MCP connection", Icon: Cable },
];
export default function Workspace({ page, id }: { page: string; id?: string }) {
  const router = useRouter();
  const [me, user] = useState<Me>(),
    [state, set] = useState<State>(),
    [history, chats] = useState<{ id: string; title: string }[]>([]),
    [modal, open] = useState<DialogName>(""),
    [ticket, review] = useState<Ticket>(),
    [high, ack] = useState(false),
    [busy, wait] = useState(false),
    [err, notify] = useState(""),
    [link, share] = useState(""),
    [report, stats] = useState<{
      metrics: Record<string, unknown>;
      retries?: { ids: number[]; previousSuccessRate: number | null }[];
      model: string;
      date: string;
      results: { id: number; pass: boolean; reason: string }[];
    }>();
  const refresh = useCallback(async () => {
    try {
      const [info, cart, orders, list] = await Promise.all([
        api<Me>("profile"),
        api<Cart>("cart"),
        api<{ orders: Receipt[] }>("orders"),
        api<typeof history>("chats"),
      ]);
      user(info);
      set({ cart, ...orders });
      chats(list);
    } catch (e) {
      notify((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (page === "join") return;
    void refresh();
    if (page === "evaluation")
      fetch("/reports/eval-results.json")
        .then((r) => (r.ok ? r.json() : undefined))
        .then(stats)
        .catch(() => {});
    let poll: ReturnType<typeof setInterval> | undefined;
    const events = new EventSource("/api/stream");
    events.onmessage = (e) => {
      clearInterval(poll);
      poll = undefined;
      set(JSON.parse(e.data));
    };
    events.onerror = () => {
      poll ??= setInterval(refresh, 12000);
    };
    return () => {
      events.close();
      clearInterval(poll);
    };
  }, [page, refresh]);
  if (page === "join") return <Guest />;
  function dismiss(next: DialogName = "") {
    if (modal === "preview" && ticket)
      void api("orders/dismiss", {
        confirmation_id: ticket.confirmation_id,
      }).catch((e) => notify(e.message));
    open(next);
    notify("");
  }
  function show(t: Ticket) {
    ack(false);
    review(t);
    open("preview");
  }
  const act: Act = async (path, body = {}) => {
    if (busy) return;
    notify("");
    wait(true);
    try {
      if (path === "orders/preview") show(await api<Ticket>(path, body));
      else if (path === "orders/place") {
        const result = await api<{ needs_ack?: boolean }>(path, body);
        if (result.needs_ack) {
          ack(true);
          return;
        }
        router.replace("/orders");
      } else {
        await api(path, body);
        if (path === "profile" || path === "budget") location.reload();
        if (path === "logout") router.replace("/");
        if (path === "cart/add") notify("Added to your cart");
        if (path === "cart/clear") share("");
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      if (!["logout", "orders/place"].includes(path)) await refresh();
      wait(false);
    }
  };
  async function invite(revoke = false) {
    try {
      const result = await api<{ invite: string }>("group", { revoke });
      if (revoke) {
        share("");
        open("");
      } else share(location.origin + "/join#" + result.invite);
    } catch (e) {
      notify((e as Error).message);
    }
  }
  if (!me || !state)
    return (
      <main className="guest stack">
        <Brand />
        {err || <div className="skeleton" />}
      </main>
    );
  const { profile: p } = me,
    { cart, orders } = state;
  const rail = (
    <div className="rail">
      <Brand />
      <Button asChild>
        <Link prefetch={false} href="/chat">
          <Plus size={18} />
          New chat
        </Link>
      </Button>
      <nav>
        {nav.slice(0, 2).map(({ url, title, Icon }) => (
          <Link
            prefetch={false}
            className={page === url ? "active" : ""}
            key={url}
            href={"/" + url}
          >
            <Icon />
            {title}
          </Link>
        ))}
      </nav>
      <small>Recent chats</small>
      <div className="recent">
        {!history.length && <p>Your chats will appear here.</p>}
        {history.map((c) => (
          <Link prefetch={false} key={c.id} href={"/chat/" + c.id}>
            <MessageCircle />
            <span>{c.title}</span>
          </Link>
        ))}
      </div>
      <nav>
        {nav.slice(2).map(({ url, title, Icon }) => (
          <Link
            prefetch={false}
            className={page === url ? "active" : ""}
            key={url}
            href={"/" + url}
          >
            <Icon />
            {title}
          </Link>
        ))}
      </nav>
      <div className="person">
        <Link prefetch={false} href="/profile">
          <span>{p.name[0].toUpperCase()}</span>
          {p.name.slice(0, 15)}
        </Link>
        <button aria-label="Sign out" onClick={() => act("logout")}>
          <LogOut size={17} />
        </button>
      </div>
    </div>
  );
  const basket = (
    <Basket
      cart={cart}
      act={act}
      preview={() => act("orders/preview")}
      share={() => open("share")}
    />
  );
  const notice = err && (
    <button className="notice" role="status" onClick={() => notify("")}>
      {err}
      <X size={16} />
    </button>
  );
  return (
    <main className="workspace">
      <aside>{rail}</aside>
      <section className="center">
        <header>
          <button
            className="mobnav"
            aria-label="Navigation"
            onClick={() => open("menu")}
          >
            <Menu />
          </button>
          <strong>
            {nav.find((n) => n.url === page)?.title ??
              (page === "chat"
                ? "Genie chat"
                : page === "menu"
                  ? "Menu"
                  : "Evaluation")}
          </strong>
          <Link prefetch={false} href="/profile">
            <MapPin size={16} />
            {p.city}
          </Link>
          <button
            aria-label="Open cart"
            className="mobcart"
            onClick={() => open("cart")}
          >
            <ShoppingBasket size={21} />
            {cart.items.length}
          </button>
        </header>
        {page === "chat" ? (
          <Chat
            ai={me.ai}
            name={p.name}
            id={id}
            preview={show}
            act={act}
            refresh={refresh}
          />
        ) : (
          <div className="content">
            {page === "restaurants" || page === "menu" ? (
              <Browse act={act} id={id} />
            ) : page === "orders" ? (
              <Purchases orders={orders} act={act} />
            ) : page === "profile" ? (
              <Settings p={p} email={me.email} act={act} />
            ) : page === "connect" ? (
              <Connection />
            ) : (
              <div className="stack">
                <h2>Agent evaluation</h2>
                {report ? (
                  <>
                    <p>
                      {report.date} · {report.model}
                    </p>
                    {!!report.retries?.length && (
                      <p>
                        Latest attempt per scenario across{" "}
                        {report.retries.length + 1} runs. First run success{" "}
                        {report.retries[0].previousSuccessRate === null
                          ? "unavailable"
                          : (
                              100 * report.retries[0].previousSuccessRate
                            ).toFixed(1) + "%"}
                        .
                      </p>
                    )}
                    {Object.entries(report.metrics).map(([k, v]) => (
                      <div className="spread card" key={k}>
                        {k}
                        <b>{String(v ?? "Unavailable")}</b>
                      </div>
                    ))}
                    <h3>Failures</h3>
                    {report.results
                      .filter((r) => r.pass === false)
                      .map((r) => (
                        <p key={r.id}>
                          #{r.id} · {r.reason}
                        </p>
                      ))}
                  </>
                ) : (
                  <p>
                    No live model report yet. Run npm run eval with provider
                    credentials.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
      <aside>{basket}</aside>
      {!modal && notice}
      <Dialog.Root
        open={!!modal}
        onOpenChange={(v) => {
          if (!v) dismiss();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="modal stack" aria-describedby={undefined}>
            <Dialog.Title className="sr-only">Order controls</Dialog.Title>
            <Dialog.Close className="close" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
            {modal === "menu" && rail}
            {modal === "cart" && basket}
            {modal === "share" && (
              <>
                <h2>Group order</h2>
                <p>
                  Anyone with the link can add eligible items to this kitchen’s
                  cart for one hour. Only you can check out.
                </p>
                {link && <CopyText value={link} />}
                <Button onClick={() => invite()}>
                  {link ? "Replace link" : "Create invite link"}
                </Button>
                <button onClick={() => invite(true)}>Revoke link</button>
              </>
            )}
            {modal === "preview" && ticket && (
              <>
                <h2>{high ? "Approve high value" : "Review your order"}</h2>
                <b>{ticket.cart.items[0].restaurant.name}</b>
                {ticket.cart.items.map((i) => (
                  <p className="spread" key={i.id + i.participant}>
                    {i.quantity} × {i.name} {i.participant}
                    <b>₹{i.line_total}</b>
                  </p>
                ))}
                <p>
                  {ticket.cart.destination.address || "Approximate city centre"}
                  , {ticket.cart.destination.city} · ~{ticket.cart.eta_minutes}{" "}
                  min
                </p>
                <h3>₹{ticket.cart.total} total · Free delivery</h3>
                <small>
                  Preview valid until{" "}
                  {new Date(ticket.expires_at).toLocaleTimeString()}
                </small>
                <p className="green">
                  <Check size={15} /> Dietary checks passed
                </p>
                {ticket.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
                {high && (
                  <b>
                    <TriangleAlert /> Please approve this amount separately.
                  </b>
                )}
                <Button
                  disabled={busy || ticket.cart.version !== cart.version}
                  onClick={() =>
                    act("orders/place", {
                      confirmation_id: ticket.confirmation_id,
                      acknowledge_high_value: high,
                    })
                  }
                >
                  {high ? "Approve ₹" + ticket.cart.total : "Confirm order"}
                </Button>
                <div className="spread">
                  <button onClick={() => dismiss("cart")}>Edit cart</button>
                  <button onClick={() => dismiss()}>Cancel</button>
                </div>
              </>
            )}
            {notice}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </main>
  );
}
