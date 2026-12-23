import { test, expect } from "@playwright/test";
test("theme follows the system, persists overrides and preserves readable text", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  const theme = page.getByLabel("Theme", { exact: true });
  const surface = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await expect(theme).toHaveValue("system");
  await expect(page.locator(".platter img")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".platter img")
        .evaluate((i: HTMLImageElement) => i.naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(page.getByRole("link", { name: /MCP docs/ })).toHaveAttribute(
    "href",
    /#remote-mcp$/,
  );
  const dark = await surface();
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect.poll(surface).not.toBe(dark);
  const light = await surface();
  await theme.focus();
  await page.keyboard.press("End");
  await expect(theme).toHaveValue("dark");
  await page.reload();
  await expect(theme).toHaveValue("dark");
  await expect.poll(surface).toBe(dark);
  for (const path of ["/", "/login", "/signup", "/evaluation"]) {
    if (path !== "/") await page.goto(path);
    await expect(theme).toHaveValue("dark");
    for (const choice of ["light", "dark"]) {
      await theme.selectOption(choice);
      await expect.poll(surface).toBe(choice === "light" ? light : dark);
      const { overflow, low, animated } = await page.evaluate(() => {
        const rgb = (s: string) => s.match(/[0-9.]+/g)?.map(Number) ?? [];
        function luminance(s: string) {
          return rgb(s)
            .slice(0, 3)
            .reduce((sum, c, i) => {
              const t = c / 255;
              return (
                sum +
                [0.2126, 0.7152, 0.0722][i] *
                  (t <= 0.04045
                    ? t / 12.92
                    : Math.pow((t + 0.055) / 1.055, 2.4))
              );
            }, 0);
        }
        const low: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("body *")) {
          if (
            !el.getClientRects().length ||
            !Array.from(el.childNodes).some(
              (t) => t.nodeType === 3 && t.textContent?.trim(),
            )
          )
            continue;
          const style = getComputedStyle(el);
          if (style.opacity === "0") continue;
          let p: Element | null = el;
          while (p && rgb(getComputedStyle(p).backgroundColor)[3] === 0)
            p = p.parentElement;
          if (!p) continue;
          const a = luminance(style.color),
            b = luminance(getComputedStyle(p).backgroundColor);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const min =
            parseFloat(style.fontSize) >=
            (Number(style.fontWeight) >= 700 ? 18.67 : 24)
              ? 3
              : 4.5;
          if (ratio < min)
            low.push(
              el.tagName +
                " " +
                el.innerText.slice(0, 30) +
                " " +
                ratio.toFixed(2),
            );
        }
        return {
          low,
          overflow: document.documentElement.scrollWidth > innerWidth,
          animated: document.getAnimations().length,
        };
      });
      expect(low, path + " " + choice).toEqual([]);
      expect(overflow).toBe(false);
      expect(animated).toBe(0);
    }
  }
  await theme.selectOption("system");
  await expect.poll(surface).toBe(light);
});
