import { expect, test } from "@playwright/test";
import { PRACTICE_LEETCODE_ID_ALLOWLIST } from "../../src/lib/curriculum/allowlist";

test.describe("Complete practice curriculum browsing", () => {
  test("browses 25 topics, 46 subtopics, 288 unique questions, 30 uncredited prior solves, and delayed #101 without reserved leakage", async ({
    page,
  }) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        runtimeErrors.push(msg.text());
      }
    });

    const response = await page.goto("/");
    expect(response?.ok()).toBe(true);
    const initialHtml = (await response?.text()) ?? "";
    expect(/blind assessments/i.test(initialHtml)).toBe(false);

    // Navigate to All Problems from the left rail
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("button", { name: "All Problems" }).click();

    const curriculumView = page.getByTestId("practice-curriculum-view");
    await expect(curriculumView).toBeVisible();
    await expect(page.locator("header")).toContainText("All Problems");

    // Verify reconciled summary counts and that 30 prior solves do not credit this pass
    await expect(page.getByTestId("summary-topics")).toContainText("25");
    await expect(page.getByTestId("summary-subtopics")).toContainText("46");
    await expect(page.getByTestId("summary-questions")).toContainText("288");
    await expect(page.getByTestId("summary-this-pass")).toContainText("0 / 288");
    await expect(page.getByTestId("summary-prior-solves")).toContainText("30");
    await expect(page.getByTestId("summary-prior-solves")).toContainText("Not credited");

    // Original sequence view renders all 288 unique practice questions in exact 1..288 order
    const sequenceView = page.getByTestId("curriculum-sequence-view");
    await expect(sequenceView).toBeVisible();

    const sequenceRows = sequenceView.locator('tbody tr[data-testid^="sequence-row-"]');
    await expect(sequenceRows).toHaveCount(288);

    const sequenceAudit = await sequenceRows.evaluateAll((rows) => {
      const numbers = rows.map((row) => Number(row.getAttribute("data-practice-number")));
      const ids = rows.map((row) => row.getAttribute("data-testid") ?? "");
      const lcIds = ids.map((id) => Number(id.replace("sequence-row-lc-", "")));
      return { numbers, lcIds };
    });

    expect(sequenceAudit.numbers[0]).toBe(1);
    expect(sequenceAudit.numbers[287]).toBe(288);
    expect(sequenceAudit.numbers.every((num, idx) => num === idx + 1)).toBe(true);
    expect(new Set(sequenceAudit.lcIds).size).toBe(288);

    // Allowlist check via pure boolean so no non-allowlisted identifiers are ever printed
    const allRenderedIdsAllowlisted = sequenceAudit.lcIds.every((id) =>
      PRACTICE_LEETCODE_ID_ALLOWLIST.has(id),
    );
    expect(allRenderedIdsAllowlisted).toBe(true);

    // Practice #101 (LC 1044) is recommended right after #100 while remaining in Strings -> Exact matching
    expect(sequenceAudit.lcIds[99]).toBe(1482);
    expect(sequenceAudit.lcIds[100]).toBe(1044);
    expect(sequenceAudit.lcIds[101]).toBe(54);
    expect(sequenceAudit.lcIds.filter((id) => id === 1044)).toHaveLength(1);

    const row100 = sequenceView.getByTestId("sequence-row-lc-1482");
    await expect(row100).toContainText("#100");
    await expect(row100).toContainText("Binary search");
    await expect(row100).toContainText("Answer search");

    const row101 = sequenceView.getByTestId("sequence-row-lc-1044");
    await expect(row101).toContainText("#101");
    await expect(row101).toContainText("LC 1044");
    await expect(row101).toContainText("Longest Duplicate Substring");
    await expect(row101).toContainText("Strings");
    await expect(row101).toContainText("Exact matching");
    await expect(row101).toContainText("After #100 · Binary search");

    // Verify 30 prior solves are identified with Review badges without crediting this pass
    const priorRows = sequenceView.locator('tbody tr[data-prior-review="true"]');
    await expect(priorRows).toHaveCount(30);
    await expect(page.getByTestId("summary-this-pass")).toContainText("0 / 288");
    const allPriorRowsMarkedUncredited = await priorRows.evaluateAll((rows) =>
      rows.every((row) => {
        const text = row.textContent ?? "";
        return text.includes("Review") && text.includes("Not started");
      }),
    );
    expect(allPriorRowsMarkedUncredited).toBe(true);

    // Switch to By topic view and verify 25 topics, 46 subtopics, and 288 unique questions counted once
    await page.getByRole("tab", { name: "By topic" }).click();

    const topicsView = page.getByTestId("curriculum-topics-view");
    await expect(topicsView).toBeVisible();
    await expect(topicsView.locator('[data-testid^="curriculum-topic-"]')).toHaveCount(25);
    await expect(topicsView.locator('[data-testid^="curriculum-subtopic-"]')).toHaveCount(46);
    await expect(topicsView.locator('[data-testid^="topic-question-row-"]')).toHaveCount(288);

    // Verify singular/plural grammar on a single-subtopic topic (Sorting)
    const sortingCard = topicsView.getByTestId("curriculum-topic-topic-4");
    await expect(sortingCard).toContainText("6 problems · 1 subtopic");
    await expect(sortingCard).not.toContainText("1 subtopics");

    // #101 lives in Strings -> Exact matching and is not duplicated in Binary search
    const stringsCard = topicsView.getByTestId("curriculum-topic-topic-2");
    await expect(stringsCard).toContainText("Strings");
    await expect(stringsCard).toContainText("0/15 this pass");
    await expect(stringsCard).toContainText("15 problems · 3 subtopics");
    const exactMatchingGroup = stringsCard.getByTestId(
      "curriculum-subtopic-topic-2-exact-matching",
    );
    await expect(exactMatchingGroup.getByTestId("topic-question-row-lc-1044")).toBeVisible();
    await expect(exactMatchingGroup.getByTestId("topic-question-row-lc-1044")).toContainText(
      "After #100 · Binary search",
    );

    const binarySearchCard = topicsView.getByTestId("curriculum-topic-topic-8");
    await expect(binarySearchCard).toContainText("Binary search");
    await expect(binarySearchCard).toContainText("0/15 this pass");
    await expect(binarySearchCard.getByTestId("topic-question-row-lc-1044")).toHaveCount(0);

    const dpCard = topicsView.getByTestId("curriculum-topic-topic-25");
    await expect(dpCard).toContainText("Dynamic programming");
    await expect(dpCard).toContainText("42 problems · 7 subtopics");

    // Clicking a topic opens its detail panel with readable prerequisites and item 101 cue
    await stringsCard.getByRole("button", { name: "Strings", exact: true }).click();
    const detailPanel = page.getByTestId("topic-detail-panel");
    await expect(detailPanel).toBeVisible();
    await expect(detailPanel).toContainText("Topic 02");
    await expect(detailPanel).toContainText("01 Arrays");
    await expect(detailPanel).toContainText("0 / 15");
    await expect(detailPanel.getByTestId("question-row-lc-1044")).toContainText(
      "After #100 · Binary search",
    );

    // Confirm rendered document text excludes blind assessments marker
    const visibleBodyText = await page.locator("body").innerText();
    expect(/blind assessments/i.test(visibleBodyText)).toBe(false);

    expect(runtimeErrors).toEqual([]);
  });
});
