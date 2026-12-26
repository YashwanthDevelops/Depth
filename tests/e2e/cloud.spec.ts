import { createServer } from "node:http";
import { test, expect } from "@playwright/test";

const url = "http://127.0.0.1:3151";
test("owner reopens a cloud landing page in a clean browser and signs out", async ({
  browser,
}) => {
  test.setTimeout(60000);
  let saved: unknown[] = [];
  const auth = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/auth/v1/user") {
      const email =
        req.headers.authorization === "Bearer owner"
          ? "owner@example.org"
          : "other@example.org";
      res.end(
        JSON.stringify({
          email,
          email_confirmed_at: "2026-01-01",
          app_metadata: { provider: "google" },
          identities: [
            {
              provider: "google",
              identity_data: { email, email_verified: true },
            },
          ],
        }),
      );
      return;
    }
    if (req.url?.startsWith("/rest/v1/workspace_preferences")) {
      if (req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        saved = [JSON.parse(body)];
      }
      res.end(JSON.stringify(saved));
      return;
    }
    res.end("{}");
  });
  await new Promise<void>((resolve) => auth.listen(3152, "127.0.0.1", resolve));
  const first = await browser.newContext(),
    second = await browser.newContext();
  try {
    const page = await first.newPage();
    await page.goto(url);
    await expect(page.getByText("Sign in with Google")).toBeVisible();
    await first.addCookies([{ url, name: "depth_session", value: "other" }]);
    await page.reload();
    await expect(page.getByText(/Access denied/)).toBeVisible();
    expect(
      (
        await first.request.put(url + "/api/workspace", {
          data: JSON.stringify("planner"),
          headers: { Origin: url },
        })
      ).status(),
    ).toBe(403);
    for (const context of [first, second])
      await context.addCookies([
        { url, name: "depth_session", value: "owner" },
      ]);
    await page.reload();
    await expect(page.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await page.route(
      "**/api/workspace",
      (route) => route.fulfill({ status: 503 }),
      { times: 1 },
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.getByRole("button", { name: "Retry session check" }).click();
    await expect(page.getByLabel("Cloud landing page")).toBeVisible();
    const saving = page.waitForResponse((r) => r.request().method() === "PUT");
    await page.getByLabel("Cloud landing page").selectOption("problems");
    expect((await saving).status()).toBe(204);
    await expect(page.getByText("Saved to cloud")).toBeVisible();
    const mock = await first.newPage();
    await mock.goto(url);
    const nav = mock.getByRole("navigation", { name: "Primary navigation" });
    await nav.getByRole("button", { name: "Mocks" }).click();
    await mock.getByTestId("mocks-open-planner").click();
    await mock
      .getByTestId("planner-empty")
      .getByTestId("begin-preparation-button")
      .click();
    await expect(mock.getByTestId("planner-workspace")).toBeVisible();
    await nav.getByRole("button", { name: "Mocks" }).click();
    await mock.getByTestId("mock-start-01").click();
    await expect(mock.getByTestId("mock-runner")).toBeVisible();
    await expect(mock.getByRole("button", { name: "Sign out" })).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(mock.getByText("Sign in with Google")).toBeVisible();
    await expect(mock.getByTestId("mock-runner")).toHaveCount(0);
    const reopened = await second.newPage();
    await reopened.goto(url);
    await expect(
      reopened.getByTestId("practice-curriculum-view"),
    ).toBeVisible();
    await reopened.goto(url + "/?again");
    await expect(reopened.getByTestId("depth-shell")).toHaveAttribute(
      "data-attempts-hydrated",
      "true",
    );
    await reopened.route(
      "**/api/workspace",
      (route) => route.fulfill({ status: 503 }),
      { times: 1 },
    );
    await reopened.getByRole("button", { name: "Sign out" }).click();
    await reopened.getByRole("button", { name: "Retry sign-out" }).click();
    await expect(reopened.getByText("Sign in with Google")).toBeVisible();
    await reopened.goBack();
    await expect(reopened.getByText("Sign in with Google")).toBeVisible();
    await expect(reopened.getByTestId("depth-shell")).toHaveCount(0);
    expect((await second.request.get(url + "/api/workspace")).status()).toBe(
      401,
    );
  } finally {
    await first.close();
    await second.close();
    auth.close();
  }
});
