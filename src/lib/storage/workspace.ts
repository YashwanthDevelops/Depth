export const startViews = [
  "roadmap",
  "planner",
  "problems",
  "revision",
  "knowledge",
  "mistakes",
  "mocks",
] as const;
export type StartView = (typeof startViews)[number];
export interface WorkspaceRepository {
  getLandingPage(): Promise<StartView | null>;
  saveLandingPage(view: StartView): Promise<void>;
}
