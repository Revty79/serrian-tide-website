import { FoundationPage, type FoundationQuery } from "../../foundation-page";
export const metadata = { title: "Prepare | Convergence" };
export default async function PreparePage({ searchParams }: { searchParams: Promise<FoundationQuery> }) {
  return <FoundationPage mode="god" workspace="prepare" query={await searchParams} />;
}
