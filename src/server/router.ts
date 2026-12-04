import { router } from "./trpc.js";

// Procedures for saving and reading the site configuration are added in step 3.
export const appRouter = router({});

export type AppRouter = typeof appRouter;
