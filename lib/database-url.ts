// Only convert documented Neon endpoint hostnames. Never rewrite custom proxies.
export function migrationURL(connection: string) {
  const url = new URL(connection);
  if (!/^ep-[a-z0-9-]+-pooler\.[a-z0-9.-]+\.neon\.tech$/i.test(url.hostname)) {
    return connection;
  }
  url.hostname = url.hostname.replace(/-pooler\./, ".");
  return url.toString();
}
