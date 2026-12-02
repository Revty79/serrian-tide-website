import { FoundationPage, type FoundationQuery } from "../foundation-page";
export const metadata = { title: "Play | Convergence" };
export default async function PlayPage({ searchParams }: { searchParams: Promise<FoundationQuery> }) {
  return <FoundationPage mode="player" query={await searchParams} />;
}
