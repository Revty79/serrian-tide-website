import { GodWorkspacePage, type GodWorkspaceQuery } from "../workspace-page";
export const metadata = { title: "Prepare | Convergence" };
export default async function PreparePage({ searchParams }: { searchParams: Promise<GodWorkspaceQuery> }) {
  return <GodWorkspacePage mode="prepare" query={await searchParams} />;
}
