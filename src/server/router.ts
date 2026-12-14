import { TRPCError } from "@trpc/server";
import { z } from "zod";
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
  accessKey: z.string().trim().min(1, "Enter your access key"),
  project: z.string().trim().min(1, "Enter your SmartUI project name"),
});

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
      const { accountId, siteId } = requireSite(ctx);
      await checkCredentials(input.username, input.accessKey);

      await ctx.client.createOrUpdateVariables({
        accountId,
        siteId,
        variables: { [ENV.username]: input.username, [ENV.project]: input.project },
      });

      // Store the access key as a secret: write-only, masked in the UI and logs.
      // Secrets need explicit deploy contexts. The dev context is left out on
      // purpose, because Netlify keeps dev values readable.
      const keyValues = (["production", "deploy-preview", "branch-deploy"] as const).map(
        (context) => ({ context, value: input.accessKey }),
      );
      const exists = (await ctx.client.getEnvironmentVariables({ accountId, siteId })).some(
        (v) => v.key === ENV.accessKey,
      );
      const write = (isSecret: boolean) =>
        exists
          ? ctx.client.updateEnvironmentVariable({
              accountId, siteId, key: ENV.accessKey, values: keyValues, isSecret,
              scopes: ["builds"],
            })
          : ctx.client.createEnvironmentVariable({
              accountId, siteId, key: ENV.accessKey, values: keyValues, isSecret,
              scopes: ["builds"],
            });

      let secret = true;
      try {
        await write(true);
      } catch {
        // Some plans may refuse secret values or custom scopes. Fall back to a
        // normal env var so the extension still works, and tell the user.
        console.warn("Saving the access key as a secret failed, saving it as a normal variable.");
        secret = false;
        await ctx.client.createOrUpdateVariable({
          accountId, siteId, key: ENV.accessKey, value: input.accessKey,
        });
      }

      return { secret };
    }),
  }),
});

export type AppRouter = typeof appRouter;
