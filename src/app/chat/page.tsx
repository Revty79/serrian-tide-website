import { redirect } from "next/navigation";
import { commonsHref } from "@/features/chat/chat-routes";
import { requireSession } from "@/lib/server-access";

export default async function LegacyChatPage({ searchParams }: {
  searchParams: Promise<{ room?: string | string[] }>;
}) {
  await requireSession().catch(() => redirect("/login"));
  redirect(commonsHref((await searchParams).room));
}
