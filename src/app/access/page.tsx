import Link from "next/link";
import { NavigationCard } from "@/components/cards";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { db } from "@/db";
import { userRole } from "@/db/authorization-schema";
import { hasWorldsInvitationAccess } from "@/features/worlds/world-collaboration-service";
import {
  getAccessDestinationCards,
} from "@/features/navigation/access-directory";

import styles from "./access.module.css";

export default async function AccessPage({ searchParams }: {
  searchParams: Promise<{ dashboard?: string | string[] }>;
}) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const assignedRoles = await db
    .select({
      role: userRole.role,
    })
    .from(userRole)
    .where(eq(userRole.userId, session.user.id));

  const availableOptions = getAccessDestinationCards(
    assignedRoles.map((entry) => entry.role),
    assignedRoles.some(entry=>entry.role==="god"||entry.role==="admin")?false:await hasWorldsInvitationAccess(session.user.id),
  );

  if (process.env.NODE_ENV === "development" && (await searchParams).dashboard === "preview") {
    const { DashboardPreview } = await import("./preview/dashboard");
    return <DashboardPreview username={session.user.name} cards={availableOptions} />;
  }

  return (
    <main className="relative z-10 flex min-h-screen items-center justify-center px-6 py-12">
      <section className="w-full max-w-6xl">
        <div className="text-center">
          <Link href="/" className="inline-block">
            <h1
              className="
                font-evanescent
                bg-gradient-to-r
                from-purple-500
                via-amber-300
                to-purple-500
                bg-clip-text
                text-5xl
                tracking-tight
                text-transparent
                drop-shadow-lg
                sm:text-6xl
              "
            >
              SERRIAN TIDE
            </h1>
          </Link>

          <h2 className="font-sans mt-8 text-3xl text-slate-100 sm:text-4xl">
            Choose Your Path
          </h2>

          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
            Welcome, {session.user.name}. Choose the path you wish to enter.
          </p>
        </div>

        {availableOptions.length > 0 ? (
          <div className={styles.cardGrid} data-card-count={availableOptions.length}>
            {availableOptions.map((option) => (
              <NavigationCard
                key={option.key}
                href={option.href}
                title={option.title}
                subtitle={option.subtitle}
                description={option.description}
                headingAs="h3"
              />
            ))}
          </div>
        ) : (
          <div
            className="
              mx-auto
              mt-10
              max-w-xl
              rounded-3xl
              border
              border-white/10
              bg-black/35
              p-8
              text-center
              shadow-2xl
              backdrop-blur-md
            "
          >
            <h3 className="font-sans text-2xl text-slate-100">
              No Access Assigned
            </h3>

            <p className="mt-3 text-sm text-slate-400">
              Your account does not currently have access to a Serrian Tide
              destination.
            </p>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-center">
          <Link href="/profile" className="st-button">Profile</Link>
          <Link
            href="/login"
            className="text-sm text-slate-400 transition hover:text-amber-200"
          >
            ← Return to login
          </Link>
        </div>
      </section>
    </main>
  );
}
