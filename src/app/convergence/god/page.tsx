import { FoundationPage, type FoundationQuery } from "../foundation-page";
export const metadata = { title: "G.O.D. | Convergence" };
export default async function GodPage({ searchParams }: { searchParams: Promise<FoundationQuery> }) {
  return <FoundationPage mode="god" query={await searchParams} />;
}
