import { describe, expect, it } from "vitest";
import {
  JAVA_TEMPLATE_CATEGORIES,
  STARTER_JAVA_TEMPLATES,
  createTemplateVersionSnapshot,
  exportJavaTemplate,
  importJavaTemplate,
  resolveJavaTemplates,
  searchJavaTemplates,
} from "@/lib/knowledge/java-templates";

describe("java templates", () => {
  it("covers all 17 required categories with use cases, complexity and pitfalls", () => {
    const required = [
      "arrays",
      "strings",
      "two_pointers",
      "windows",
      "binary_search",
      "linked_lists",
      "stacks",
      "queues",
      "trees",
      "graphs",
      "disjoint_sets",
      "backtracking",
      "dp",
      "heaps",
      "tries",
      "bits",
      "collections",
    ];
    for (const cat of required) {
      expect(
        JAVA_TEMPLATE_CATEGORIES.some((c) => c.id === cat),
        `missing category ${cat}`,
      ).toBe(true);
      const templates = STARTER_JAVA_TEMPLATES.filter((t) => t.category === cat);
      expect(templates.length, `no template for category ${cat}`).toBeGreaterThanOrEqual(1);
      for (const tpl of templates) {
        expect(tpl.useCases.length).toBeGreaterThan(5);
        expect(tpl.timeComplexity.length).toBeGreaterThan(2);
        expect(tpl.spaceComplexity.length).toBeGreaterThan(2);
        expect(tpl.pitfalls.length).toBeGreaterThan(5);
        expect(tpl.code.length).toBeGreaterThan(20);
      }
    }
  });

  it("merges customizations while keeping starter fallback and supports search", () => {
    const resolved = resolveJavaTemplates([
      {
        id: "tpl-binary-search-lower",
        code: "class CustomBS { int lower() { return 0; } }",
        useCases: "Custom lower bound usage",
        revision: 2,
        updatedAt: "2026-12-26T10:00:00.000Z",
      },
    ]);

    const customized = resolved.find((t) => t.id === "tpl-binary-search-lower")!;
    expect(customized.isCustomized).toBe(true);
    expect(customized.code).toContain("CustomBS");
    expect(customized.starterCode).toContain("class");

    const hits = searchJavaTemplates(resolved, "CustomBS");
    expect(hits.map((h) => h.id)).toContain("tpl-binary-search-lower");
  });

  it("creates version snapshots and round-trips Java import/export", () => {
    const tpl = resolveJavaTemplates([])[0];
    const snap = createTemplateVersionSnapshot(tpl, {
      id: "tv-1",
      label: "Before tweak",
      nowIso: "2026-12-26T10:00:00.000Z",
    });
    expect(snap.templateId).toBe(tpl.id);
    expect(snap.code).toBe(tpl.code);

    const exported = exportJavaTemplate(tpl);
    expect(exported.filename.endsWith(".java")).toBe(true);
    expect(exported.content).toContain(tpl.code);

    const imported = importJavaTemplate(
      "MyCustomTrie.java",
      "class MyCustomTrie { void insert(String s) {} }",
      "tpl-custom-1",
      "2026-12-26T10:00:00.000Z",
    );
    expect(imported.id).toBe("tpl-custom-1");
    expect(imported.title).toBe("MyCustomTrie");
    expect(imported.isCustom).toBe(true);
  });
});
