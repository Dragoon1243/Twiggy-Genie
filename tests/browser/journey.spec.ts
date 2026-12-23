import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
for (const scheme of ["light", "dark"] as const)
  test(
    scheme + " signup to checkout, tracking, sign out and login",
    async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: scheme });
      const mobile = info.project.name === "mobile";
      const email = randomUUID() + "@example.invalid",
        password = randomUUID();
      const shot = async (name: string) => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(650);
        await page.screenshot({
          path:
            "docs/" +
            info.project.name +
            "-" +
            name +
            (scheme === "dark" ? "-dark" : "") +
            ".png",
          animations: "disabled",
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBeTruthy();
      };

      page.on("pageerror", (e) => console.log(e.message.slice(0, 160)));
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await shot("home");
      await page.getByText("Start ordering").click();
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByLabel("Name", { exact: true }).fill("Mira");
      await page.getByText("Create account").click();
      await expect(page.getByText("Hi, Mira!")).toBeVisible();
      await shot("chat");
      await page.goto("/restaurants");
      await page.locator(".kitchen").first().click();
      await page.waitForURL("**/menu/*");
      await page.locator(".dish button").first().click();
      await expect(page.getByText("Added to your cart")).toBeVisible();
      if (mobile) await page.getByLabel("Open cart").click();
      await page.getByRole("button", { name: "Increase" }).click();
      await expect(page.locator(".counter:visible")).toHaveText("2");
      await shot("cart");
      await page.getByRole("button", { name: "Review order" }).click();
      await page.getByText("Confirm order").click();
      await expect(page.getByText("Cancel order")).toBeVisible();
      await page.getByText("Cancel order").click();
      await expect(
        page.locator(".green").filter({ hasText: "CANCELLED" }),
      ).toBeVisible();
      if (mobile) await page.getByLabel("Navigation").click();
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL("**/");
      expect((await page.request.get("/api/profile")).status()).toBe(401);
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
      await page.getByRole("button", { name: "Sign in" }).click();
      await expect(page.getByText("Hi, Mira!")).toBeVisible();
    },
  );
