import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { account } from "@/db/schema";
import { getAuth } from "@/lib/auth";

/**
 * Mints (and auto-refreshes) the access token for a user's Google grant.
 *
 * Connections store the provider-side Google subject (`account.accountId`).
 * Since better-auth 1.7, `getAccessToken` selects an account only by the local
 * row id (`account.id`) and no longer takes `providerId`, so the row is looked
 * up here first. Without `providerAccountId` the user's oldest grant for the
 * provider is used, which keeps the legacy null-account fallback working.
 *
 * Returns undefined when the user has no such grant. Errors from better-auth
 * (revoked or expired refresh token) propagate to the caller.
 */
export async function mintGoogleGrantAccessToken(input: {
  userId: string;
  providerId: string;
  providerAccountId?: string;
}): Promise<string | undefined> {
  const [grant] = await db
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, input.userId),
        eq(account.providerId, input.providerId),
        input.providerAccountId === undefined
          ? undefined
          : eq(account.accountId, input.providerAccountId),
      ),
    )
    .orderBy(asc(account.createdAt))
    .limit(1);
  if (!grant) return undefined;

  const result = await getAuth().api.getAccessToken({
    body: { accountId: grant.id, userId: input.userId },
  });
  return result?.accessToken;
}
