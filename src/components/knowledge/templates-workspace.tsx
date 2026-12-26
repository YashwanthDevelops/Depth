"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  History,
  Plus,
  RotateCcw,
  Save,
  Search,
  Upload,
} from "lucide-react";
import type { EditorPreferences } from "@/lib/knowledge/types";
import {
  JAVA_TEMPLATE_CATEGORIES,
  createTemplateVersionSnapshot,
  exportJavaTemplate,
  importJavaTemplate,
  resolveJavaTemplates,
  searchJavaTemplates,
} from "@/lib/knowledge/java-templates";
import { triggerDownload } from "@/lib/knowledge/io";
import type { UseStudyLibraryReturn } from "@/lib/storage/use-study-library";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { JavaCodeEditor } from "./java-code-editor";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
}

export interface TemplatesWorkspaceProps {
  library: UseStudyLibraryReturn;
  editorPreferences: EditorPreferences;
  initialTemplateId?: string | null;
}

export function TemplatesWorkspace({
  library,
  editorPreferences,
  initialTemplateId,
}: TemplatesWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialTemplateId ?? "tpl-arrays-prefix-sum",
  );
  const [draftCode, setDraftCode] = useState<string | null>(null);
  const [draftUseCases, setDraftUseCases] = useState<string | null>(null);
  const [draftPitfalls, setDraftPitfalls] = useState<string | null>(null);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const allTemplates = useMemo(
    () => resolveJavaTemplates(library.templateOverrides),
    [library.templateOverrides],
  );

  const filteredTemplates = useMemo(
    () => searchJavaTemplates(allTemplates, searchQuery, category),
    [allTemplates, searchQuery, category],
  );

  const activeTemplate = useMemo(
    () =>
      allTemplates.find((t) => t.id === selectedId) ??
      filteredTemplates[0] ??
      allTemplates[0] ??
      null,
    [allTemplates, filteredTemplates, selectedId],
  );

  const activeVersions = useMemo(
    () =>
      activeTemplate
        ? library.templateVersions.filter((v) => v.templateId === activeTemplate.id)
        : [],
    [activeTemplate, library.templateVersions],
  );

  const currentCode = draftCode ?? activeTemplate?.code ?? "";
  const currentUseCases = draftUseCases ?? activeTemplate?.useCases ?? "";
  const currentPitfalls = draftPitfalls ?? activeTemplate?.pitfalls ?? "";
  const hasUnsaved =
    activeTemplate !== null &&
    (currentCode !== activeTemplate.code ||
      currentUseCases !== activeTemplate.useCases ||
      currentPitfalls !== activeTemplate.pitfalls);

  const selectTemplate = (id: string) => {
    setSelectedId(id);
    setDraftCode(null);
    setDraftUseCases(null);
    setDraftPitfalls(null);
    setStatusMessage(null);
  };

  const handleSave = async () => {
    if (!activeTemplate) return;
    const nowIso = new Date().toISOString();
    const nextRevision = activeTemplate.revision + 1;
    await library.saveTemplateVersion(
      createTemplateVersionSnapshot(activeTemplate, {
        id: makeId("tv"),
        label: `v${activeTemplate.revision} backup`,
        nowIso,
      }),
    );
    await library.saveTemplateOverride({
      id: activeTemplate.id,
      title: activeTemplate.title,
      category: activeTemplate.category,
      code: currentCode,
      useCases: currentUseCases,
      timeComplexity: activeTemplate.timeComplexity,
      spaceComplexity: activeTemplate.spaceComplexity,
      pitfalls: currentPitfalls,
      topicIds: activeTemplate.topicIds,
      isCustom: activeTemplate.isCustom,
      revision: nextRevision,
      updatedAt: nowIso,
    });
    setDraftCode(null);
    setDraftUseCases(null);
    setDraftPitfalls(null);
    setStatusMessage("Template saved and versioned.");
  };

  const handleSaveSnapshot = async () => {
    if (!activeTemplate) return;
    await library.saveTemplateVersion(
      createTemplateVersionSnapshot(
        { ...activeTemplate, code: currentCode, useCases: currentUseCases, pitfalls: currentPitfalls },
        {
          id: makeId("tv"),
          label: snapshotLabel.trim() || `Snapshot v${activeTemplate.revision}`,
        },
      ),
    );
    setSnapshotLabel("");
    setStatusMessage("Named template snapshot saved.");
  };

  const handleReset = async () => {
    if (!activeTemplate) return;
    await library.deleteTemplateOverride(activeTemplate.id);
    setDraftCode(null);
    setDraftUseCases(null);
    setDraftPitfalls(null);
    setStatusMessage(
      activeTemplate.isCustom ? "Custom template deleted." : "Reset to starter Java template.",
    );
  };

  const handleExport = () => {
    if (!activeTemplate) return;
    const out = exportJavaTemplate({
      ...activeTemplate,
      code: currentCode,
      useCases: currentUseCases,
      pitfalls: currentPitfalls,
    });
    triggerDownload(out.filename, out.content, "text/x-java-source;charset=utf-8");
    setStatusMessage(`Exported ${out.filename}.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const id = makeId("tpl-custom");
    const imported = importJavaTemplate(file.name, text, id);
    await library.saveTemplateOverride(imported);
    selectTemplate(id);
    setStatusMessage(`Imported ${file.name}.`);
    e.target.value = "";
  };

  const handleCreateCustom = async () => {
    const id = makeId("tpl-custom");
    await library.saveTemplateOverride({
      id,
      title: "Custom Java Template",
      category: category === "all" ? "collections" : category,
      code: `class CustomTemplate {\n    public void solve() {\n        \n    }\n}`,
      useCases: "Describe when to reach for this template.",
      timeComplexity: "O(...)",
      spaceComplexity: "O(...)",
      pitfalls: "",
      topicIds: [],
      isCustom: true,
      revision: 1,
      updatedAt: new Date().toISOString(),
    });
    selectTemplate(id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-3 rounded-lg border border-border bg-surface p-3 lg:w-72">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Java Templates ({filteredTemplates.length})
          </h2>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={handleCreateCustom}
              title="New custom template"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => fileInputRef.current?.click()}
              title="Import .java file"
            >
              <Upload className="h-3.5 w-3.5" />
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".java,.txt"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>

        <label className="relative block">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-secondary" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates or Java code…"
            className="w-full rounded-md border border-border bg-canvas py-1.5 pl-8 pr-2 text-xs text-ink-primary placeholder:text-ink-secondary focus:border-ink-primary focus:outline-none"
          />
        </label>

        <select
          aria-label="Filter templates by category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-md border border-border bg-canvas px-2 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
        >
          <option value="all">All 17 categories</option>
          {JAVA_TEMPLATE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {filteredTemplates.length === 0 ? (
            <p className="rounded border border-dashed border-border p-3 text-xs text-ink-secondary">
              No templates match your filter.
            </p>
          ) : (
            filteredTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => selectTemplate(tpl.id)}
                className={cn(
                  "w-full rounded-md border px-2.5 py-2 text-left text-xs transition-colors",
                  activeTemplate?.id === tpl.id
                    ? "border-ink-primary/40 bg-canvas text-ink-primary"
                    : "border-transparent text-ink-secondary hover:bg-canvas/60 hover:text-ink-primary",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{tpl.title}</span>
                  {tpl.isCustomized ? (
                    <span className="shrink-0 rounded border border-accent/40 px-1 text-[10px] text-accent">
                      Edited
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-ink-secondary">
                  {tpl.category.replace(/_/g, " ")} · {tpl.timeComplexity}
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      {activeTemplate ? (
        <section className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold text-ink-primary">{activeTemplate.title}</h1>
              <p className="mt-0.5 font-mono text-xs text-ink-secondary">
                Time: {activeTemplate.timeComplexity} · Space: {activeTemplate.spaceComplexity} · v
                {activeTemplate.revision}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                onClick={handleSave}
                disabled={!hasUnsaved}
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                Save
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-8 text-xs"
                onClick={handleExport}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Export .java
              </Button>
              {activeTemplate.isCustomized ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={handleReset}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  {activeTemplate.isCustom ? "Delete" : "Reset starter"}
                </Button>
              ) : null}
            </div>
          </div>

          {statusMessage ? (
            <div className="flex items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-3 py-1.5 text-xs text-accent">
              <Check className="h-3.5 w-3.5" />
              {statusMessage}
            </div>
          ) : null}

          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-secondary">Use cases</span>
              <textarea
                rows={2}
                value={currentUseCases}
                onChange={(e) => setDraftUseCases(e.target.value)}
                className="w-full rounded-md border border-border bg-canvas px-2.5 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-ink-secondary">Common pitfalls</span>
              <textarea
                rows={2}
                value={currentPitfalls}
                onChange={(e) => setDraftPitfalls(e.target.value)}
                className="w-full rounded-md border border-border bg-canvas px-2.5 py-1.5 text-xs text-ink-primary focus:border-ink-primary focus:outline-none"
              />
            </label>
          </div>

          <JavaCodeEditor
            value={currentCode}
            onChange={(next) => setDraftCode(next)}
            fontSize={editorPreferences.fontSize}
            tabSize={editorPreferences.tabSize}
            showLineNumbers={editorPreferences.lineNumbers}
            defaultWrap={editorPreferences.lineWrap ?? true}
            label={`${activeTemplate.title} (.java)`}
            minHeight="280px"
            ariaLabel={`${activeTemplate.title} Java template editor`}
          />

          <div className="space-y-2 rounded-md border border-border bg-canvas p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-ink-primary">
                <History className="h-3.5 w-3.5 text-ink-secondary" />
                Version history ({activeVersions.length})
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  placeholder="Snapshot label…"
                  className="rounded border border-border bg-surface px-2 py-1 text-xs text-ink-primary placeholder:text-ink-secondary focus:border-ink-primary focus:outline-none"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleSaveSnapshot}
                >
                  Snapshot
                </Button>
              </div>
            </div>
            {activeVersions.length === 0 ? (
              <p className="text-xs text-ink-secondary">
                Edits and manual snapshots will appear here for safe rollback.
              </p>
            ) : (
              <div className="space-y-1">
                {activeVersions.slice(0, 6).map((ver) => (
                  <div
                    key={ver.id}
                    className="flex items-center justify-between gap-2 rounded border border-border/60 bg-surface px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-ink-primary">
                        {ver.label ?? `v${ver.revision}`}
                      </span>
                      <span className="ml-2 font-mono text-[10px] text-ink-secondary">
                        {new Date(ver.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => {
                        setDraftCode(ver.code);
                        if (ver.useCases !== undefined) setDraftUseCases(ver.useCases);
                        if (ver.pitfalls !== undefined) setDraftPitfalls(ver.pitfalls);
                        setStatusMessage(`Loaded snapshot "${ver.label ?? `v${ver.revision}`}" into editor. Click Save to keep.`);
                      }}
                    >
                      Restore
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
