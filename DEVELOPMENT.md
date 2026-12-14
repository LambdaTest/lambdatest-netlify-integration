# Developer guide

How this extension is built, how it reaches users, and how to change and test it locally.

End users never clone this repo. They install the extension from the Netlify UI. This repo is the source that Netlify builds and serves.

## What it does

The extension adds SmartUI visual regression testing to Netlify deploys:

1. The user installs the extension on their Netlify team. Then, in a site's configuration, they enter their username, access key and SmartUI project name.
2. The extension stores these on the site as environment variables.
3. It checks the credentials with TestMu AI before saving them.
4. On every deploy of that site, it lists the HTML pages in the publish folder and opens each one in a cloud browser on the TestMu AI grid using Playwright:
   - In `onPostBuild`, before the deploy goes live, it screenshots those pages on the site's live URL (`URL`). These are the SmartUI baseline.
   - In `onSuccess`, after the deploy succeeds, it screenshots the same pages on the new deploy's URL (`DEPLOY_URL`). SmartUI compares them with the baseline.

   A page that fails, or doesn't exist on the live site yet, is logged and skipped. Screenshot errors never fail the user's build.

## How it reaches users

```
this repo ──(git push to production branch)──▶ Netlify "hosting" site ──▶ the extension (slug: lambdatest-poc)
                                                                             │
                                                    users' Netlify teams ◀───┘ install + configure
```

- The extension is itself a Netlify site. It deploys from this repo using `netlify.toml`, with the build command `netlify-extension build`.
- A production deploy of that hosting site **is** a release. Every team that has the extension installed gets the new version.
- Changes therefore go through a PR. They are tested on a private test extension first (see [Testing on Netlify](#testing-on-netlify)) and only then merged.

## Tech stack

| Area | What | Notes |
|---|---|---|
| Runtime | Node.js ≥ 20.12.2 | required by the Netlify SDK |
| Extension framework | [`@netlify/sdk`](https://developers.netlify.com/sdk/) v5 | `NetlifyExtension` class plus the `netlify-extension` CLI |
| Language | TypeScript (strict) | type-checked with `tsc -b`; bundled by the SDK (esbuild) |
| Settings UI | React 18, Netlify SDK UI components, Tailwind CSS 3, Vite 5 | rendered by Netlify in a sandboxed iframe |
| UI ↔ backend | tRPC 11 + TanStack Query, validated with Zod | served as a Netlify Function at `/api/trpc` |
| Build-time work | `playwright-core` (connects to the TestMu AI grid; downloads no browsers) | runs inside the user's Netlify build |
| Visual testing | TestMu AI SmartUI | screenshots are sent with the `smartui.takeScreenshot` action |

## Project structure

```
.
├── extension.yaml            # Extension manifest: slug, name, UI surfaces. Do NOT change the slug.
├── details.md                # Text shown to users on the extension's page in Netlify
├── netlify.toml              # How Netlify builds the hosting site
├── package.json              # Scripts and dependencies
├── tsconfig*.json            # Two TS projects: ui (React) and backend (Node)
├── vite.config.ts            # Builds the UI into .ntli/site/static/ui
├── tailwind.config.ts        # Uses Netlify's Tailwind preset
└── src/
    ├── index.ts              # Build event handlers: run during users' builds; take screenshots
    ├── endpoints/
    │   └── trpc.ts           # Netlify Function serving the tRPC API for the UI
    ├── server/
    │   ├── trpc.ts           # tRPC setup (context includes the Netlify API client)
    │   └── router.ts         # API procedures: read and save site configuration
    ├── ui/
    │   ├── index.html / index.tsx / index.css
    │   ├── App.tsx           # Routes Netlify UI surfaces to React components
    │   ├── trpc.ts           # tRPC React client
    │   └── surfaces/
    │       └── SiteConfiguration.tsx   # Settings form under Site configuration
    └── types/                # Module declarations for .css/.png imports
```

Generated folders (git-ignored): `node_modules/`, `.ntli/` (build output), `.netlify/`.

### Environment variables the extension sets on a user's site

| Variable | Meaning |
|---|---|
| `LAMBDATEST_USERNAME` | TestMu AI username |
| `LAMBDATEST_ACCESS_KEY` | TestMu AI access key (secret) |
| `LAMBDATEST_PROJECT_ID` | SmartUI project name |
| `LAMBDATEST_MAX_PAGES` | Optional, set by the user. Pages captured per run (default 50). Shallow pages come first |

These names are kept from the original integration so existing installs keep working. Don't rename them.

The build handlers return early when these variables are missing. This matters because Netlify runs an extension's build handlers on **every site of a team** that installed it, not only on configured ones.

## Set up locally

Prerequisites:
- Node.js 20.12.2 or later, and npm
- A Netlify account (a personal team is fine for testing)
- A TestMu AI account with SmartUI access

```bash
git clone https://github.com/harishrajora/lambdatest-netlify-integration.git
```

```bash
cd lambdatest-netlify-integration
```

```bash
npm install
```

The Netlify CLI is installed as a dev dependency, so run it with `npx netlify` (no global install needed).

## Everyday commands

| Command | What it does |
|---|---|
| `npm run typecheck` | Type-checks the UI and backend |
| `npm run build` | Builds the whole extension into `.ntli/` (the same thing Netlify runs) |
| `npm run dev` | Starts the local dev server for the settings UI |
| `npm run dev:open` | Same as `npm run dev`, then opens the Netlify app's local development settings page |

## Testing locally

### Settings UI

The UI only renders inside the Netlify app. Opening `http://localhost:8888` directly shows "Loading your extension outside of the Netlify app is unsupported". To preview it, Netlify's [local development flow](https://developers.netlify.com/sdk/extension-ui/develop-locally/) needs a private extension on a test team:

1. Publish this code as a **private** extension on your own test team (steps 1–3 of [Testing on Netlify](#testing-on-netlify)).
2. Copy the slug Netlify gives it (**Extensions → Created by your team → the extension → Manage → Details**). Pass it with `--slug` rather than changing `extension.yaml`.
3. Run `npx netlify login`.
4. Run:
   ```bash
   npm run dev:open -- --slug <your-test-slug>
   ```
   This opens `app.netlify.com/extension-ui/dev`. Save the settings there.
5. Install the private extension on the test team and open a site's configuration. The Netlify UI now loads your local UI, and changes to `src/ui/` reload live.
6. When you're done, stop the dev server and select **Delete settings** at https://app.netlify.com/extension-ui/dev.

Saving the form makes real Netlify API calls. Use a throwaway test site.

### Build event handlers (the screenshot logic)

You need a small test site, separate from this repo. Netlify documents this in [Debug and test a build event handler](https://developers.netlify.com/sdk/build-event-handlers/debug-and-test/).

1. Make a folder with a couple of HTML files, run `git init` in it, and create a site for it on Netlify.
2. In the test site folder, run `npx netlify login`, then `npx netlify link`.
3. Add this to the test site's `netlify.toml` (adjust the path):
   ```toml
   [[integrations]]
   name = "lambdatest-poc"

   [integrations.dev]
   path = "../lambdatest-netlify-integration"
   ```
4. Export the credentials in your shell: `LAMBDATEST_USERNAME`, `LAMBDATEST_ACCESS_KEY`, `LAMBDATEST_PROJECT_ID`. A key saved through the settings form isn't available here: it's stored as a secret without a `dev` value.
   Also export `URL` (a live site to use as the baseline) and `DEPLOY_URL` (the URL to compare). A local build doesn't deploy, so these aren't set for you.
5. Build the extension (`npm run build` in this repo). Then, in the test site folder:
   ```bash
   npx netlify build --context=dev
   ```
   The handlers' `console.log` output appears in the terminal. Check the SmartUI dashboard for the screenshots.

## Testing on Netlify

Do this before merging anything to the production branch. It is Netlify's [migration and publishing flow](https://developers.netlify.com/sdk/publish/publish-extensions/).

1. Push your branch to the fork.
2. In **your own** Netlify team: **Add new project → Import an existing project**, pick the fork, and set **Branch to deploy** to your branch.
3. **Extensions → Created by your team → Create an extension**. Choose that project and keep the extension **private**.
4. Install it on your team, configure a test site, deploy the site, and check SmartUI.
5. When you're done, uninstall it, then delete the temporary extension and project.

Never make a test extension public. A public extension can't be made private again or deleted.

## Releasing

1. Open a PR from the fork to `LambdaTest/lambdatest-netlify-integration`.
2. After review, merge it into the production branch of the hosting site.
3. Someone with access to the Netlify team that hosts the extension confirms the production deploy succeeded.
4. Users get the new version on their next site build.

## Gotchas

- **Slug:** `lambdatest-poc` identifies the published extension. Changing it creates a different extension instead of updating this one. The display name (`name` in `extension.yaml`, now "TestMu AI") can change safely. The marketplace listing page (netlify.com/integrations/lambdatest/) is managed by Netlify, so its copy and logo are changed through their partner team.
- **Never log `constants` or `process.env`** in build handlers. They contain `NETLIFY_API_TOKEN` and the user's access key, and build logs are visible to the whole team.
- **Handlers run on every site in the team.** Always return early when the site isn't configured.
- **Build timing:** `onPreBuild` and `onPostBuild` run before the deploy stage, so `URL` still serves the previous deploy. `onSuccess` runs once the deploy has succeeded, so `DEPLOY_URL` serves the new one. Don't read pages from the publish folder in `onPreBuild`: the site hasn't been built yet.
- **Secret access key:** the key is written first, with `is_secret`, for the production, deploy-preview and branch-deploy contexts (never `dev`), scoped to builds.
  - If Netlify won't convert an existing plain key (saved by the old integration), it is deleted and created again as a secret.
  - Only if Netlify refuses the request (HTTP 400, 403 or 422) is the key saved as a normal variable, still without `dev`, and the form shows a warning. Network errors, 5xx responses and rate limits show an error instead, and nothing else is changed.
  - A secret can't be turned back into a normal variable, so there is no plain fallback for a key that's already secret.
  - Existing keys from the old integration stay plain text until the user saves the settings again.
- **Saving without the key:** when a key is saved, the form can be submitted with the key empty to change only the project. Changing the username needs the key, because the credentials are checked again.
- **SmartUI build names:** each run gets its own build name (`Netlify <context> <deploy id> baseline` or `comparison`), so the two runs aren't grouped into one build.
- **Build time:** pages load one after another, twice per deploy, so the page cap (`LAMBDATEST_MAX_PAGES`) keeps large sites from slowing every build. Video recording is off.

## References

- Netlify SDK docs: https://developers.netlify.com/sdk/
- Migration guide (SDK v1 → extensions): https://developers.netlify.com/sdk/get-started/migration-guide/overview/
- Build event handlers: https://developers.netlify.com/sdk/build-event-handlers/hook-into-events/
- Extension UI: https://developers.netlify.com/sdk/extension-ui/overview/
- User docs for this extension: https://www.testmuai.com/support/docs/netlify-integration-with-testmu/
