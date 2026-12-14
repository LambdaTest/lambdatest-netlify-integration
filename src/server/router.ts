import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { type Context } from "@netlify/sdk/ui/functions/trpc";
import { procedure, router } from "./trpc.js";

// The build event handlers in src/index.ts read these site env vars. The names
// match the old SDK v1 integration, so sites that set it up before keep working.
export const ENV = {
  username: "LAMBDATEST_USERNAME",
  accessKey: "LAMBDATEST_ACCESS_KEY",
  project: "LAMBDATEST_PROJECT_ID",
} as const;

const AUTH_URL = "https://auth.lambdatest.com/api/user/token/auth";

const saveInput = z.object({
  username: z.string().trim().min(1, "Enter your username"),
  // May be left empty to keep the saved key, as long as the username is unchanged.
  accessKey: z.string().trim(),
  project: z.string().trim().min(1, "Enter your SmartUI project name"),
});

type Ids = { accountId: string; siteId: string };
type NetlifyClient = Context["client"];
type ExistingVar = { key: string; is_secret?: boolean };

/** HTTP status of a failed Netlify API call, if it has one. */
const statusOf = (error: unknown): number | undefined => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
};

/** Short description of a failed Netlify API call, for logs. Never includes request bodies. */
const describe = (error: unknown) => {
  const status = statusOf(error);
  const text = (error as { text?: unknown } | null)?.text;
  return [status ? `HTTP ${status}` : "", typeof text === "string" ? text.slice(0, 300) : String(error)]
    .filter(Boolean)
    .join(" ");
};

/**
 * Whether Netlify refused the request itself (for example a plan that doesn't
 * allow secret values or custom scopes), as opposed to a network error, a 5xx
 * or a rate limit. Only a refusal justifies falling back.
 */
const isRefusal = (error: unknown) => [400, 403, 422].includes(statusOf(error) ?? 0);

const requireSite = (ctx: { teamId: string | null; siteId: string | null }) => {
  if (!ctx.teamId || !ctx.siteId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Open these settings from a site to configure the extension.",
    });
  }
  return { accountId: ctx.teamId, siteId: ctx.siteId };
};

const checkCredentials = async (username: string, accessKey: string) => {
  let response: Response;
  try {
    response = await fetch(AUTH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, token: accessKey }),
    });
  } catch {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Could not reach TestMu AI to check your credentials. Try again.",
    });
  }
  if (response.status === 401 || response.status === 403) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Your username or access key is incorrect.",
    });
  }
  if (!response.ok) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Credential check failed (HTTP ${response.status}). Try again.`,
    });
  }
};

/**
 * Saves the access key, as a secret when Netlify allows it. Returns whether it
 * was stored as a secret.
 *
 * Secret values need explicit deploy contexts. The dev context is left out on
 * purpose, because Netlify keeps dev values readable, and it stays out of the
 * plain-text fallback too.
 */
async function writeAccessKey(
  client: NetlifyClient,
  ids: Ids,
  accessKey: string,
  existing: ExistingVar | undefined,
): Promise<boolean> {
  const values = (["production", "deploy-preview", "branch-deploy"] as const).map((context) => ({
    context,
    value: accessKey,
  }));
  const key = ENV.accessKey;
  const asSecret = { ...ids, key, values, isSecret: true, scopes: ["builds" as const] };
  const asPlain = { ...ids, key, values, isSecret: false };
  let present = Boolean(existing);

  try {
    if (!present) {
      await client.createEnvironmentVariable(asSecret);
    } else {
      try {
        await client.updateEnvironmentVariable(asSecret);
      } catch (error) {
        // A plain variable saved by the old integration may not convert to a
        // secret in place. Delete it and create it again as a secret.
        if (!isRefusal(error) || existing?.is_secret) throw error;
        console.warn(`Converting the access key to a secret failed (${describe(error)}). Recreating it.`);
        await client.deleteEnvironmentVariable({ ...ids, key });
        present = false;
        await client.createEnvironmentVariable(asSecret);
      }
    }
    return true;
  } catch (error) {
    // Fall back to plain text only when Netlify refused secret values. A secret
    // can't be turned back into a plain variable, so there is no fallback then.
    if (!isRefusal(error) || existing?.is_secret) {
      console.error(`Saving the access key failed: ${describe(error)}`);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Netlify could not save the access key. Try again.",
      });
    }
    console.warn(`Netlify refused a secret access key (${describe(error)}). Saving it as a normal variable.`);
    try {
      if (present) await client.updateEnvironmentVariable(asPlain);
      else await client.createEnvironmentVariable(asPlain);
    } catch (fallbackError) {
      console.error(`Saving the access key failed: ${describe(fallbackError)}`);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Netlify could not save the access key. Try again.",
      });
    }
    return false;
  }
}

export const appRouter = router({
  siteConfig: router({
    // Returns the saved username and project. The access key is never sent back,
    // only whether one is set.
    get: procedure.query(async ({ ctx }) => {
      const { accountId, siteId } = requireSite(ctx);
      const vars = await ctx.client.getEnvironmentVariables({ accountId, siteId });
      const valueOf = (key: string) =>
        vars.find((v) => v.key === key)?.values.find((v) => v.value)?.value ?? "";
      const hasKey = vars.some((v) => v.key === ENV.accessKey);
      const username = valueOf(ENV.username);
      const project = valueOf(ENV.project);
      return {
        username,
        project,
        hasAccessKey: hasKey,
        configured: Boolean(username && project && hasKey),
      };
    }),

    save: procedure.input(saveInput).mutation(async ({ ctx, input }) => {
      const ids = requireSite(ctx);
      const vars = await ctx.client.getEnvironmentVariables(ids);
      // The API also returns is_secret, which the SDK's type leaves out.
      const existingKey = vars.find((v) => v.key === ENV.accessKey) as ExistingVar | undefined;
      const savedUsername =
        vars.find((v) => v.key === ENV.username)?.values.find((v) => v.value)?.value ?? "";

      let secret: boolean | null = null;
      if (input.accessKey) {
        await checkCredentials(input.username, input.accessKey);
        // The key is written first, so a failure leaves the other settings unchanged.
        secret = await writeAccessKey(ctx.client, ids, input.accessKey, existingKey);
      } else if (!existingKey) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Enter your access key." });
      } else if (input.username !== savedUsername) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Enter your access key to change the username.",
        });
      }

      try {
        await ctx.client.createOrUpdateVariables({
          ...ids,
          variables: { [ENV.username]: input.username, [ENV.project]: input.project },
        });
      } catch (error) {
        console.error(`Saving the username and project failed: ${describe(error)}`);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Netlify could not save the settings. Try again.",
        });
      }

      // null when the saved key was kept unchanged.
      return { secret };
    }),
  }),
});

export type AppRouter = typeof appRouter;
