import { CloudSession } from "@/components/shell/cloud-controls";
import { CloudCopy } from "@/components/shell/migration";
import { DepthShell } from "@/components/shell/depth-shell";
import { ClearCloudOffline } from "@/components/settings/offline-manager";
import { loadPracticeCurriculum } from "@/lib/curriculum/loader";
import { PREREQUISITE_EDGES } from "@/lib/curriculum/roadmap-graph";
import { buildStudyPath } from "@/lib/curriculum/study-path";
import {
  layoutDependencyRoadmap,
  layoutStudyPathRoadmap,
} from "@/lib/roadmap/layout";

import { cookies } from "next/headers";
import {
  cloudEnabled,
  ownerStatus,
  sessionCookie,
  workspaceRepository,
} from "@/lib/cloud";
import type { StartView } from "@/lib/storage/workspace";

function Gate({
  message,
  retry = false,
}: {
  message: string;
  retry?: boolean;
}) {
  return (
    <main
      data-depth-cloud-gate="true"
      className="grid min-h-screen place-content-center gap-4 px-6"
    >
      <ClearCloudOffline />
      <h1 className="text-2xl font-semibold">Depth · Private workspace</h1>
      <p role="status" className="text-ink-secondary">
        {message}
      </p>
      <a
        className="w-fit rounded-control border border-border bg-surface px-4 py-2 hover:bg-surface-elevated"
        href={retry ? "/" : "/auth/login"}
      >
        {retry ? "Retry" : "Sign in with Google"}
      </a>
    </main>
  );
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ auth?: string; workspace?: string }>;
}) {
  const jar = await cookies();
  let cloudLanding: StartView | null | undefined;
  if (cloudEnabled()) {
    const token = jar.get(sessionCookie)?.value;
    const { auth } = await searchParams;
    try {
      if (
        !process.env.DEPTH_ORIGIN ||
        !process.env.SUPABASE_URL ||
        !process.env.SUPABASE_PUBLISHABLE_KEY ||
        !process.env.DEPTH_OWNER_EMAIL
      )
        throw new Error();
      const status = await ownerStatus(token);
      if (status === 503) throw new Error();
      if (status === 403 || auth === "denied")
        return (
          <Gate message="Access denied. Use the verified owner account." />
        );
      if (status !== 200 || !token)
        return (
          <Gate
            message={
              auth === "cancelled"
                ? "Sign-in cancelled."
                : auth === "failed"
                  ? "Sign-in failed. Please try again."
                  : token
                    ? "Session expired. Sign in again."
                    : "Signed out. Sign in to open your workspace."
            }
          />
        );
      cloudLanding = await workspaceRepository(token).getLandingPage();
    } catch {
      return (
        <Gate
          retry
          message="Could not open the cloud workspace. Check your connection and configuration."
        />
      );
    }
  }
  const data = await getCurriculum();
  const shell = (
    <DepthShell
      {...data}
      cloudLanding={cloudLanding}
      prerequisiteEdges={PREREQUISITE_EDGES}
    />
  );
  return cloudLanding === undefined ? (
    shell
  ) : (
    <CloudSession>
      {(await searchParams).workspace === "cloud" ? (
        <CloudCopy>{shell}</CloudCopy>
      ) : (
        shell
      )}
    </CloudSession>
  );
}

let cached: ReturnType<typeof prepareCurriculum> | undefined;
function getCurriculum() {
  return (cached ??= prepareCurriculum().catch((error) => {
    cached = undefined;
    throw error;
  }));
}
async function prepareCurriculum() {
  const curriculum = loadPracticeCurriculum();
  const studyPath = buildStudyPath(curriculum);

  const dependencyLayout = await layoutDependencyRoadmap(
    curriculum.topics,
    PREREQUISITE_EDGES,
  );
  const studyPathLayout = layoutStudyPathRoadmap(
    studyPath,
    undefined,
    curriculum.topics,
  );

  return { curriculum, studyPath, dependencyLayout, studyPathLayout };
}
