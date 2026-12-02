import { GodWorkspacePage, type GodWorkspaceQuery } from "../workspace-page";
export const metadata = { title: "Run Active | Convergence" };
export default async function RunActivePage({ searchParams }: { searchParams: Promise<GodWorkspaceQuery> }) {
  return <GodWorkspacePage mode="run-active" query={await searchParams} />;
}
