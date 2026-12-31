import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";

import { db } from "@/db";
import * as schema from "@/db/auth-schema";
import { userRole } from "@/db/authorization-schema";
import { finishPasswordRecovery, passwordResetIdentifier, PASSWORD_RESET_LIFETIME_SECONDS } from "@/features/authorization/password-recovery-service";
import { passwordRecovery } from "@/features/authorization/password-recovery-plugin";

export const auth = betterAuth({
  // A callback extends Better Auth's base-URL trust instead of replacing it.
  trustedOrigins: () => (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  // Render supplies this client-IP header; keep other hosts' defaults unchanged.
  advanced: process.env.RENDER === "true"
    ? { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } }
    : undefined,

  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),

  // Since 1.7.3 the provider is Better Auth's identifier. Our recovery
  // service also requires the original issuer on local credentials.
  account: {
    additionalFields: {
      issuer: { type: "string", required: true, input: false, returned: false },
    },
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: PASSWORD_RESET_LIFETIME_SECONDS,
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }) => finishPasswordRecovery(user.id),
  },

  verification: {
    storeIdentifier: {
      default: "plain",
      overrides: {
        "reset-password:": { hash: async (identifier) => passwordResetIdentifier(identifier) },
      },
    },
  },

  databaseHooks: {
    account: {
      create: {
        before: async (account) => {
          // Only local credentials are configured. A future provider must
          // supply its own issuer mapping before it can create accounts.
          if (account.providerId !== "credential") return false;
          return { data: { ...account, issuer: "local:credential" } };
        },
      },
    },
    user: {
      create: {
        after: async (user) => {
          await db
            .insert(userRole)
            .values({
              userId: user.id,
              role: "player",
            })
            .onConflictDoNothing();
        },
      },
    },
  },

  plugins: [
    passwordRecovery(),
    username({
      immutableUsername: true,
    }),
  ],
  rateLimit: { enabled: true },
});
