import { redirect } from "next/navigation";
import { npcBookmark, type NpcBookmarkQuery } from "../bookmark";

export default async function LegacyNpcPage({ params, searchParams }: {
  params: Promise<{ npcId: string }>;
  searchParams: Promise<NpcBookmarkQuery>;
}) {
  redirect(npcBookmark(await searchParams, (await params).npcId));
}
