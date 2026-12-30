import { redirect } from "next/navigation";
import { npcBookmark, type NpcBookmarkQuery } from "./bookmark";

export default async function LegacyNpcsPage({ searchParams }: { searchParams: Promise<NpcBookmarkQuery> }) {
  redirect(npcBookmark(await searchParams));
}
