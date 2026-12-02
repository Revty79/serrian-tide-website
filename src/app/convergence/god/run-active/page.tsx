import { FoundationPage, type FoundationQuery } from "../../foundation-page";
export const metadata = { title: "Run Active | Convergence" };
export default async function RunActivePage({ searchParams }: { searchParams: Promise<FoundationQuery> }) {
  return <FoundationPage mode="god" workspace="run-active" query={await searchParams} />;
}
