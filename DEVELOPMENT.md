# Developer guide

How this extension is built, how it reaches users, and how to change and test it locally.

End users never clone this repo. They install the extension from the Netlify UI. This repo is the source that Netlify builds and serves.

## What it does

The extension adds SmartUI visual regression testing to Netlify deploys:

1. The user installs the extension on their Netlify team. Then, in a site's configuration, they enter their username, access key and SmartUI project name.
2. The extension stores these on the site as environment variables.
3. On every deploy of that site, it finds the HTML pages in the publish folder and opens each one in a cloud browser on the TestMu AI grid using Playwright. It sends a full-page screenshot of each page to SmartUI, which compares it against the baseline.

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
| Build-time work | `playwright-core` (connects to the TestMu AI grid; downloads no browsers), `cheerio` (parses HTML) | runs inside the user's Netlify build |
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
| `npm run dev:open` | Same as `npm run dev`, then opens the UI preview inside the Netlify app |

## Testing locally

### Settings UI

```bash
npm run dev:open
```

This opens the Netlify UI with your local extension UI loaded into it. Changes to `src/ui/` reload live.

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
4. Set the credentials on the test site (in Netlify, or exported in your shell): `LAMBDATEST_USERNAME`, `LAMBDATEST_ACCESS_KEY`, `LAMBDATEST_PROJECT_ID`.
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

- **Slug:** `lambdatest-poc` identifies the published extension. Changing it creates a different extension instead of updating this one. The display name and logo can be changed in Netlify's extension settings.
- **Never log `constants` or `process.env`** in build handlers. They contain `NETLIFY_API_TOKEN` and the user's access key, and build logs are visible to the whole team.
- **Handlers run on every site in the team.** Always return early when the site isn't configured.
- **Build timing:** `onPreBuild` and `onPostBuild` run before the new deploy is live. `onSuccess` runs after it's published.

## References

- Netlify SDK docs: https://developers.netlify.com/sdk/
- Migration guide (SDK v1 → extensions): https://developers.netlify.com/sdk/get-started/migration-guide/overview/
- Build event handlers: https://developers.netlify.com/sdk/build-event-handlers/hook-into-events/
- Extension UI: https://developers.netlify.com/sdk/extension-ui/overview/
- User docs for this extension: https://www.testmuai.com/support/docs/netlify-integration-with-testmu/
