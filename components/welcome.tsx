"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  ShieldCheck,
  Utensils,
  Clock3,
  MapPin,
} from "lucide-react";
import { Theme } from "./theme";
import Image from "next/image";
import { Button } from "./ui/button";
import { api, Brand, Fields, formProfile } from "./common";
export function Landing() {
  return (
    <main className="landing">
      <header className="wrap">
        <Brand />
        <nav>
          <Link prefetch={false} href="#how">
            How it works
          </Link>
          <Link prefetch={false} href="/login">
            Sign in
          </Link>
          <Theme />
          <Button asChild variant="dark">
            <Link prefetch={false} href="/signup">
              Get started <ArrowUpRight size={17} />
            </Link>
          </Button>
        </nav>
      </header>
      <div className="wrap hero">
        <section>
          <span className="eyebrow">
            <Sparkles size={16} /> Your AI food assistant
          </span>
          <h1>
            Your cravings,
            <br />
            <em>granted.</em>
          </h1>
          <p>
            Tell Genie what you’re in the mood for. Find a meal that fits your
            taste, budget and dietary needs.
          </p>
          <div className="actions">
            <Button asChild>
              <Link prefetch={false} href="/signup">
                Start ordering <ArrowRight size={19} />
              </Link>
            </Button>
            <Link prefetch={false} href="/login">
              Sign in
            </Link>
          </div>
          <div className="cityline">
            <MapPin size={16} /> Bengaluru, Mumbai, Delhi and 3 more cities
          </div>
          <div className="review-links">
            <Link prefetch={false} href="/evaluation">
              Evaluation results <ArrowUpRight size={15} />
            </Link>
            <a href="https://github.com/Dragoon1243/Twiggy-Genie#remote-mcp">
              MCP docs <ArrowUpRight size={15} />
            </a>
          </div>
        </section>
        <div className="platter">
          <div className="orbit" />
          <Image
            alt="Illustration of a bowl of biryani"
            src="/bowl.webp"
            width={1254}
            height={1254}
            sizes="(max-width:720px) 80vw, (max-width:1250px) 42vw, 532px"
            preload
          />
          <div className="bubble">Something spicy under ₹300?</div>
          <div className="stamp">
            <Sparkles size={27} />
            Ask
            <br />
            Genie
          </div>
        </div>
      </div>
      <section className="wrap steps" id="how">
        {[
          [Sparkles, "Tell Genie", "Start with a craving or a cuisine."],
          [
            Utensils,
            "Find your match",
            "Compare menu prices and estimated ETAs.",
          ],
          [
            ShieldCheck,
            "Review and confirm",
            "See your full total before you order.",
          ],
        ].map(([Icon, title, body]) => (
          <article key={String(title)}>
            <Icon />
            <div>
              <h3>{String(title)}</h3>
              <p>{String(body)}</p>
            </div>
          </article>
        ))}
      </section>
      <footer className="wrap">
        Simulated ordering only · No payments or deliveries
      </footer>
    </main>
  );
}
export function Auth({ signup }: { signup: boolean }) {
  const router = useRouter();
  const [ready, hydrate] = useState(false);
  useEffect(() => hydrate(true), []);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      await api(signup ? "signup" : "login", {
        email: f.get("email"),
        password: f.get("password"),
        profile: signup ? formProfile(e) : undefined,
      });
      router.replace("/chat");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <div>
        <div className="spread">
          <Brand />
          <Theme />
        </div>
        <form method="post" onSubmit={submit} className="stack">
          <h2>{signup ? "Make Genie yours" : "Welcome back"}</h2>
          <label>
            Email
            <input
              name="email"
              required
              autoComplete="email"
              type="email"
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              name="password"
              required
              type="password"
              minLength={10}
              maxLength={200}
              autoComplete={signup ? "new-password" : "current-password"}
              placeholder="At least 10 characters"
            />
          </label>
          {signup && <Fields />}
          {error && <p role="alert">{error}</p>}
          <Button disabled={busy || !ready}>
            {busy ? <Clock3 /> : signup ? "Create account" : "Sign in"}{" "}
            <ArrowRight size={17} />
          </Button>
          <p>
            {signup ? "Already have an account?" : "New here?"}{" "}
            <Link prefetch={false} href={signup ? "/login" : "/signup"}>
              {signup ? "Sign in" : "Sign up"}
            </Link>
          </p>
        </form>
      </div>
      <aside>
        <Image
          src="/bowl.webp"
          alt=""
          width={1254}
          height={1254}
          sizes="(max-width:720px) 1px, 36vw"
        />
        <h2>
          Good food.
          <br />
          <em>Your way.</em>
        </h2>
      </aside>
    </main>
  );
}
