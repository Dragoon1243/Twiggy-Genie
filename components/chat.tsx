import { catalogueNotice, unsupportedAssurance } from "@/lib/allergy-language";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Mic,
  Volume2,
  Check,
  TriangleAlert,
  LoaderCircle,
} from "lucide-react";
import type { Packet } from "@/lib/agent";
import type { Ticket, Option } from "@/lib/policy";
import type { EventData } from "@/lib/schema";
import { api, Mark } from "./common";
import { DishCard, Food, type Act } from "./store";
import { Button } from "./ui/button";
import { motion, useReducedMotion } from "motion/react";
type Message = { role: string; content: string; events: EventData[] };
type Recognition = {
  lang: string;
  start: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
export function Chat({
  id,
  ai,
  name,
  preview,
  act,
  refresh,
}: {
  id?: string;
  ai: boolean;
  name: string;
  preview: (t: Ticket) => void;
  act: Act;
  refresh: () => void;
}) {
  const router = useRouter();
  const [cid, setCid] = useState(id),
    [text, setText] = useState(""),
    [rows, setRows] = useState<Message[]>([]),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [listening, listen] = useState(false),
    [lang, language] = useState("en-IN"),
    [hour, time] = useState(12);
  const reduceMotion = useReducedMotion();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (id)
      api<Message[]>("chats?id=" + id)
        .then((messages) =>
          setRows(
            messages.map((m) =>
              m.role === "assistant" && unsupportedAssurance(m.content)
                ? { ...m, content: catalogueNotice }
                : m,
            ),
          ),
        )
        .catch((e) => warn(e.message));
    time(
      Number(
        new Date().toLocaleString("en-GB", {
          hour: "2-digit",
          timeZone: "Asia/Kolkata",
          hourCycle: "h23",
        }),
      ),
    );
  }, [id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [rows]);
  function voice() {
    const w = window as unknown as Record<string, new () => Recognition>;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR)
      return warn(
        "Speech input is unavailable here. Type your request instead.",
      );
    try {
      const r = new SR();
      r.lang = lang;
      r.onresult = (e) => {
        setText(e.results[0][0].transcript);
        warn("Review your transcript before sending.");
      };
      r.onerror = () =>
        warn("Microphone unavailable. Check permissions or type instead.");
      r.onend = () => listen(false);
      r.start();
      listen(true);
    } catch {
      warn("Could not start speech input.");
    }
  }
  async function send() {
    if (!text.trim() || busy || !ai) return;
    setBusy(true);
    warn("");
    const next: Message[] = [
      ...rows,
      { role: "user", content: text, events: [] },
    ];
    let content = "";
    const events: EventData[] = [];
    setRows(next);
    setText("");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cid, text }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const packet = JSON.parse(line) as Packet;
          if (packet.cid) {
            setCid(packet.cid);
            history.replaceState(null, "", "/chat/" + packet.cid);
          }
          if (packet.reset || packet.fallback) content = "";
          if (packet.text) content += packet.text;
          if (packet.preview) preview(packet.preview);
          if (packet.event) events.push(packet.event);
          if (packet.error) warn(content === packet.error ? "" : packet.error);
          setRows([
            ...next,
            { role: "assistant", content, events: [...events] },
          ]);
        }
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      setBusy(false);
      refresh();
    }
  }
  const meal =
    hour < 11
      ? "breakfast"
      : hour < 16
        ? "lunch"
        : hour < 19
          ? "snack"
          : "dinner";
  const options =
    hour < 11
      ? ["South Indian", "North Indian", "Biryani", "Chinese"]
      : ["Biryani", "North Indian", "South Indian", "Chinese"];
  return (
    <div className="chat">
      <div className="scroll">
        {!rows.length ? (
          <motion.section
            className="hello"
            initial={reduceMotion ? false : { opacity: 0.94, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Mark size={76} />
            <h2>Hi, {name.split(" ")[0]}!</h2>
            <h2>
              What are you <em>craving?</em>
            </h2>
            <p>Tell me your budget, tastes or dietary needs.</p>
            <div className="suggestions">
              {options.map((c, i) => (
                <button
                  key={c}
                  onClick={() => {
                    if (ai) setText("Show me " + c + " options for " + meal);
                    else
                      router.push(
                        "/restaurants?cuisine=" + encodeURIComponent(c),
                      );
                  }}
                >
                  <Food cuisine={c} />
                  <span>
                    {i === 0 ? "For " + meal : c}
                    <ArrowUpRight size={14} />
                  </span>
                </button>
              ))}
            </div>
            {ai && (
              <div className="prompts">
                {[
                  "Spicy under ₹300",
                  "Show Jain options",
                  "Order my usual",
                ].map((t) => (
                  <button key={t} onClick={() => setText(t)}>
                    {t}
                  </button>
                ))}
              </div>
            )}
          </motion.section>
        ) : (
          <div className="messages stack">
            {rows.map((m, i) => (
              <div className={m.role} key={i}>
                {m.role === "assistant" && <Mark size={32} />}
                {m.events?.map((e, k) => (
                  <div key={k}>
                    <details className="trace">
                      <summary>
                        <span className="trace-arrow" aria-hidden>
                          ›
                        </span>
                        {e.ok ? (
                          <Check size={15} />
                        ) : (
                          <TriangleAlert size={15} />
                        )}
                        {e.name} · {e.ms} ms · {e.ok ? "Complete" : "Failed"}
                      </summary>
                      <pre>{JSON.stringify(e.result, null, 2)}</pre>
                    </details>
                    {e.result.budget_conflict !== undefined && (
                      <p>
                        {String(
                          (e.result.budget_conflict as { message: string })
                            .message,
                        )}
                      </p>
                    )}
                    {e.ok &&
                      [
                        "get_menu",
                        "search_restaurants",
                        "get_user_preferences",
                      ].includes(e.name) && (
                        <div className="gridlist">
                          {(
                            (e.result.usual ??
                              e.result.dishes ??
                              []) as Option[]
                          )
                            .filter((d) => d.eligible)
                            .slice(0, 2)
                            .map((d) => (
                              <DishCard key={d.id} d={d} act={act} />
                            ))}
                        </div>
                      )}
                  </div>
                ))}
                <p>
                  {m.role === "assistant"
                    ? m.content
                        .split(/(\*\*[^*\n]+\*\*)/g)
                        .map((part, index) =>
                          part.startsWith("**") &&
                          part.endsWith("**") &&
                          part.length > 4 ? (
                            <strong key={index}>{part.slice(2, -2)}</strong>
                          ) : (
                            part
                          ),
                        )
                    : m.content}
                </p>
                {m.role === "assistant" &&
                  m.events?.some(
                    (e) =>
                      e.ok &&
                      ["search_restaurants", "get_menu"].includes(e.name),
                  ) && <small>{catalogueNotice}</small>}
                {m.role === "assistant" && m.content && (
                  <button
                    aria-label="Read aloud"
                    onClick={() => {
                      if (!window.speechSynthesis)
                        return warn("Speech output unavailable.");
                      const u = new SpeechSynthesisUtterance(m.content);
                      u.lang = lang;
                      speechSynthesis.cancel();
                      speechSynthesis.speak(u);
                    }}
                  >
                    <Volume2 size={16} />
                  </button>
                )}
              </div>
            ))}
            {busy && <LoaderCircle className="animate-spin" />}
            <div ref={end} />
          </div>
        )}
      </div>
      <div className="composer">
        {error && <p role="alert">{error}</p>}
        {ai ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              aria-label="Message Genie"
              placeholder="Ask Genie for a meal…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1500}
            />
            <select
              aria-label="Voice language"
              value={lang}
              onChange={(e) => language(e.target.value)}
            >
              <option value="en-IN">EN</option>
              <option value="hi-IN">HI</option>
            </select>
            <button
              type="button"
              aria-label="Dictate"
              disabled={listening}
              onClick={voice}
            >
              <Mic color={listening ? "red" : "currentColor"} size={20} />
            </button>
            <Button aria-label="Send" disabled={busy || !text.trim()}>
              <ArrowUp />
            </Button>
          </form>
        ) : (
          <div className="setup">
            <b>Live chat needs setup</b>
            <p>
              Configure the server model and API key to chat. You can still
              browse menus and place simulated orders.
            </p>
            <Link prefetch={false} href="/restaurants">
              Browse menus →
            </Link>
          </div>
        )}
        <small>Simulated orders only · You confirm every checkout</small>
      </div>
    </div>
  );
}
