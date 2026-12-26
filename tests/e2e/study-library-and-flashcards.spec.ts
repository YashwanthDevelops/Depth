import { expect, test } from "@playwright/test";

test.describe("Java templates, starter theory, resources, patterns and flashcards", () => {
  test("persists customized template, annotated resource, pattern and flashcard recall across reload", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Knowledge Base/i }).click();
    await expect(page.getByTestId("knowledge-workspace")).toBeVisible();

    // 1. Create a personal note with approach, complexity and edge cases
    await page.getByTestId("new-note-button").click();
    const titleInput = page.getByLabel(/note title/i);
    await titleInput.fill("Two Sum Study Note");
    await page.getByLabel(/^Approach$/i).fill("Store seen numbers in a HashMap and check target - num.");
    await page.getByLabel(/^Complexity$/i).fill("Time O(n), Space O(n)");
    await page.getByLabel(/^Edge cases$/i).fill("Duplicates and negative numbers.");
    await page.getByRole("button", { name: /^Save$/i }).first().click();

    // 2. Customize a Java template via CodeMirror and verify version history
    await page.getByTestId("knowledge-tab-templates").click();
    await expect(page.getByText(/Java Templates/i)).toBeVisible();
    const useCases = page.getByLabel(/Use cases/i);
    await useCases.fill("Customized prefix sum range query use case.");
    await page.getByRole("button", { name: /^Save$/i }).click();
    await expect(page.getByText(/Template saved and versioned/i)).toBeVisible();
    await expect(page.getByText(/v1 backup/i)).toBeVisible();

    // 3. Verify starter theory & attach an annotated resource with timestamp
    await page.getByTestId("knowledge-tab-theory").click();
    await expect(page.getByText(/All 25 Topics/i)).toBeVisible();
    await page.getByLabel(/Personal notes/i).fill("Remember prefix[0] = 0.");
    await page.getByRole("button", { name: /Save additions/i }).click();
    await expect(page.getByText(/Personal theory additions saved safely/i)).toBeVisible();

    await page.getByPlaceholder("Resource title").fill("Arrays Deep Dive");
    await page.getByPlaceholder("https://...").fill("https://example.com/arrays");
    await page.getByPlaceholder(/Timestamps/i).fill("04:30 - Cache locality");
    await page.getByPlaceholder(/Personal annotation/i).fill("Clear explanation of memory layout.");
    await page.getByRole("button", { name: /Attach resource/i }).click();
    await expect(page.getByRole("link", { name: /Arrays Deep Dive/i })).toBeVisible();
    await expect(page.getByText(/04:30 · Cache locality/i)).toBeVisible();

    // 4. Create a reusable pattern linking multiple questions
    await page.getByTestId("knowledge-tab-patterns").click();
    await page.getByPlaceholder(/Pattern name/i).fill("Hash Complement");
    await page.getByPlaceholder(/Recognition cues/i).fill("pair sum, seen lookup");
    await page.getByPlaceholder(/Mistake tags/i).fill("duplicates");
    const qButtons = page.locator("button", { hasText: /^LC \d+ · / });
    await qButtons.nth(0).click();
    await qButtons.nth(1).click();
    await page.getByRole("button", { name: /Save pattern/i }).click();
    await expect(page.getByRole("heading", { name: "Hash Complement" })).toBeVisible();

    // 5. Complete a flashcard recall session
    await page.getByTestId("knowledge-tab-flashcards").click();
    await expect(page.getByText(/scheduled separately/i)).toBeVisible();
    await page.getByRole("button", { name: /Reveal answer/i }).click();
    await page.getByRole("button", { name: /Remembered \(3\)/i }).click();
    await expect(page.getByText(/Recent Recall History/i)).toBeVisible();

    // 6. Reload and confirm durable persistence
    await page.reload();
    await page.getByRole("button", { name: /Knowledge Base/i }).click();

    await page.getByTestId("knowledge-tab-templates").click();
    await expect(page.getByLabel(/Use cases/i)).toHaveValue(
      "Customized prefix sum range query use case.",
    );

    await page.getByTestId("knowledge-tab-theory").click();
    await expect(page.getByLabel(/Personal notes/i)).toHaveValue("Remember prefix[0] = 0.");
    await expect(page.getByRole("link", { name: /Arrays Deep Dive/i })).toBeVisible();

    await page.getByTestId("knowledge-tab-patterns").click();
    await expect(page.getByRole("heading", { name: "Hash Complement" })).toBeVisible();

    await page.getByTestId("knowledge-tab-flashcards").click();
    await expect(page.getByText(/Recent Recall History/i)).toBeVisible();
  });
});
