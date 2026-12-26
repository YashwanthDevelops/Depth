"use client";

import { useEffect, useId, useState } from "react";
import { AlertCircle } from "lucide-react";

let mermaidInitialized = false;

export interface MermaidDiagramProps {
  code: string;
}

export function MermaidDiagram({ code }: MermaidDiagramProps) {
  const reactId = useId();
  const safeId = `depth-mermaid-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const trimmed = code.trim();
    if (!trimmed) {
      setSvg(null);
      setError(null);
      return;
    }

    (async () => {
      try {
        const mod = await import("mermaid");
        const mermaid = mod.default;
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: "dark",
            securityLevel: "strict",
            fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
            themeVariables: {
              darkMode: true,
              background: "#0A0A0A",
              primaryColor: "#171717",
              primaryBorderColor: "#525252",
              primaryTextColor: "#FAFAFA",
              lineColor: "#A3A3A3",
              secondaryColor: "#121212",
              tertiaryColor: "#1A1A1A",
            },
          });
          mermaidInitialized = true;
        }
        const rendered = await mermaid.render(`${safeId}-${Date.now()}`, trimmed);
        if (!cancelled) {
          setSvg(rendered.svg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvg(null);
          setError(err instanceof Error ? err.message : "Could not render Mermaid diagram.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, safeId]);

  if (error) {
    return (
      <div className="space-y-2 rounded-md border border-border bg-canvas p-3 text-xs">
        <div className="flex items-center gap-1.5 text-ink-secondary">
          <AlertCircle className="h-3.5 w-3.5" />
          <span>Mermaid syntax error: {error}</span>
        </div>
        <pre className="overflow-x-auto font-mono text-[11px] text-ink-secondary">{code}</pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="rounded-md border border-border bg-canvas p-3 text-xs text-ink-secondary">
        Rendering Mermaid diagram…
      </div>
    );
  }

  return (
    <div
      className="overflow-x-auto rounded-md border border-border bg-[#0A0A0A] p-3 [&_svg]:mx-auto [&_svg]:max-w-full"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
