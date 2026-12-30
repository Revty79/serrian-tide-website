import { Directory } from "@/features/navigation/directory/dashboard";
import styles from "@/features/navigation/directory/entrance.module.css";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { db } from "@/db";
import { userRole } from "@/db/authorization-schema";
import { auth } from "@/lib/auth";

const adminSections = [
  {title:"ARTWORK & TILESETS",subtitle:"Official library",description:"Browse, inspect and manage official character, equipment and Atlas artwork.",href:"/admin/artwork"},
  {
    title: "USER MANAGEMENT",
    subtitle: "Accounts",
    description:
      "View Serrian Tide users and manage their access to the system.",
    href: "/admin/users",
  },
  {
    title: "CONTENT OVERVIEW",
    subtitle: "Site-wide Content",
    description:
      "Review active and archived Campaigns, Characters, NPCs, ownership, and shared catalog totals.",
    href: "/admin/content",
  },
  {
    title: "APPEARANCE",
    subtitle: "Site Theme",
    description:
      "Choose the site-wide color preset or publish a readable custom palette.",
    href: "/admin/appearance",
  },
  {
    title: "ROLE MANAGEMENT",
    subtitle: "Permissions",
    description:
      "Assign and remove Admin, G.O.D., and Player capabilities.",
    href: null,
  },
  {
    title: "SYSTEM OVERVIEW",
    subtitle: "Administration",
    description:
      "Review the health and configuration of the Serrian Tide system.",
    href: null,
  },
];

export default async function AdminPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const adminAccess = await db
    .select({
      role: userRole.role,
    })
    .from(userRole)
    .where(
      and(
        eq(userRole.userId, session.user.id),
        eq(userRole.role, "admin"),
      ),
    )
    .limit(1);

  if (adminAccess.length === 0) {
    redirect("/access");
  }

  const scenes: Record<string, string> = {
    "/admin/artwork": "office-artwork",
    "/admin/appearance": "office-appearance",
    "/admin/users": "office-users",
    "/admin/content": "office-overview",
  };
  const cards = adminSections.flatMap(section => section.href ? [{
    ...section, key: section.href.slice("/admin/".length), href: section.href, scene: scenes[section.href],
  }] : []);

  return (
    <Directory username={session.user.name} cards={cards}
      section={{
        title: "Administration", subtitle: "Admin Dashboard",
        guide: [{ title: "Site administration", content: "Manage accounts and official content here. Open Appearance to preview a site theme before publishing it." }],
      }}>
      <p className={styles.intro}>Manage accounts, permissions and site-wide content for Serrian Tide.</p>
    </Directory>
  );
}
