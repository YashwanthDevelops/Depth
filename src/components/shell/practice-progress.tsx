import type { deriveCurriculumProgress } from "@/lib/learning/attempts";
import { HeaderProgressSkeleton } from "./skeletons";

export function PracticeProgress({
  progress,
  isLoading = false,
}: {
  progress: ReturnType<typeof deriveCurriculumProgress>;
  isLoading?: boolean;
}) {
  if (isLoading) {
    return <HeaderProgressSkeleton />;
  }

  const { overall, byDifficulty } = progress;
  const { coveredCount, totalCount } = overall;
  const percent = totalCount ? (coveredCount / totalCount) * 100 : 0;
  const summary = `${coveredCount} / ${totalCount} · ${Number(percent.toFixed(1))}%`;

  return (
    <>
      <button
        type="button"
        popoverTarget="practice-progress"
        aria-label={`Practice progress: ${summary} attempted`}
        className="grid h-9 min-w-32 cursor-pointer content-center gap-1 rounded-control px-2 text-xs tabular-nums transition-colors duration-[180ms] ease-out hover:bg-surface-elevated motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-primary"
      >
        {summary}
        <span className="h-1 overflow-hidden rounded-full bg-border">
          <span
            className="block h-full bg-accent transition-[width] duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </span>
      </button>
      <div
        id="practice-progress"
        popover="auto"
        className="fixed inset-auto top-12 right-4 rounded-card border border-border bg-surface p-4 text-ink-primary shadow-xl"
      >
        <table className="text-right text-xs tabular-nums [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_tr>:first-child]:text-left">
          <caption className="mb-4 text-left text-sm font-semibold">Practice progress</caption>
          <thead className="text-ink-secondary">
            <tr><th>Difficulty</th><th>Attempted</th><th>Independent</th><th>Remaining</th><th>Total</th></tr>
          </thead>
          <tbody>
            {Object.entries({ ...byDifficulty, Overall: overall }).map(([label, counts]) => (
              <tr key={label} className="last:border-t last:border-border last:font-semibold">
                <td>{label}</td>
                <td>{counts.coveredCount}</td>
                <td>{counts.independentCount}</td>
                <td>{counts.totalCount - counts.coveredCount}</td>
                <td>{counts.totalCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
