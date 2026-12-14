# TestMu AI for Netlify (Formerly LambdaTest)

<p align="center">
  <a href="https://www.testmuai.com/"><img src="https://img.shields.io/badge/MADE%20BY%20TestMu%20AI-000000.svg?style=for-the-badge&labelColor=000" alt="Made by TestMu AI"></a>
  <a href="https://community.testmuai.com/"><img src="https://img.shields.io/badge/Join%20the%20community-blueviolet.svg?style=for-the-badge&labelColor=000000" alt="Community"></a>
</p>

## What it does

The TestMu AI extension for Netlify adds visual regression testing to your Netlify deploys. On every deploy it takes full-page screenshots of your site's HTML pages and sends them to [SmartUI](https://www.testmuai.com/support/docs/smart-visual-regression-testing/), which shows what changed:

1. **Before the deploy goes live**, it screenshots your current live site. These are the baseline.
2. **After the deploy succeeds**, it screenshots the same pages on the new deploy's URL.
3. **In SmartUI**, you review the differences page by page.

## Use it on your site

You don't need this repo to use the extension. Install it from the Netlify UI:

1. In Netlify, open **Extensions** for your team, find **TestMu AI** and install it.
2. Open a site, go to the extension's settings under **Site configuration**, and enter your TestMu AI username, access key and a SmartUI project name. You can find your username and access key in your [account settings](https://accounts.lambdatest.com/security).
3. Deploy the site, then open the project in SmartUI.

The full walkthrough is in the [setup guide](https://www.testmuai.com/support/docs/netlify-integration-with-testmu/). Don't have an account? [Sign up on TestMu AI](https://www.testmuai.com/register/).

## Develop the extension

This repo is the extension's source code. It is built with the [Netlify SDK](https://developers.netlify.com/sdk/) (extensions), TypeScript and React.

```bash
git clone https://github.com/LambdaTest/lambdatest-netlify-integration
```

```bash
cd lambdatest-netlify-integration
```

```bash
npm install
```

```bash
npm run build
```

The project structure, the local and Netlify testing steps, and the release process are in [DEVELOPMENT.md](DEVELOPMENT.md).

## Contributions

Contributions are welcome. Open an issue to discuss your idea before submitting a pull request. When reporting bugs, include your Node.js version, your OS, and the Netlify build log of the deploy that failed.

## TestMu AI (Formerly LambdaTest) Community

Connect with testers and developers in the [TestMu AI Community](https://community.testmuai.com/). Ask questions, share what you are building, and discuss best practices in test automation and DevOps.
  
## TestMu AI (Formerly LambdaTest) Certifications

Earn free [TestMu AI Certifications](https://www.testmuai.com/certifications/) for testers, developers, and QA engineers. Validate your skills in Selenium, Cypress, Playwright, Appium, Espresso and more. Industry-recognized, shareable on LinkedIn, and built by practitioners, not marketers.

## Learning Resources by TestMu AI (Formerly LambdaTest)

Learn modern testing through tutorials, guides, videos, and weekly updates:

* [TestMu AI Blog](https://www.testmuai.com/blog/)
* [TestMu AI Learning Hub](https://www.testmuai.com/learning-hub/)
* [TestMu AI on YouTube](https://www.youtube.com/@TestMuAI)
* [TestMu AI Newsletter](https://www.testmuai.com/newsletter/)
  
## LambdaTest is Now TestMu AI

On **January 12, 2026**, [LambdaTest evolved to TestMu AI](https://www.testmuai.com/lambdatest-is-now-testmuai/), the world's first fully autonomous **Agentic AI Quality Engineering Platform**.

Same team. Same infrastructure. Same customer accounts. All existing LambdaTest logins, scripts, capabilities, and integrations continue to work without change.

Find the new home for [LambdaTest](https://www.testmuai.com).

### How LambdaTest Evolved into TestMu AI

In 2017, we launched LambdaTest with a simple mission: make testing fast, reliable, and accessible. As LambdaTest grew, we expanded into Test Intelligence, Visual Regression Testing, Accessibility Testing, API Testing, and Performance Testing, covering the full depth of the testing lifecycle.

As software development entered the AI era, testing had to evolve, too. We rebuilt the architecture to be AI-native from the ground up, with autonomous agents that **plan, author, execute, analyze, and optimize tests** while keeping humans in the loop. The platform integrates with your repos, CI, IDEs, and terminals, continuously learning from every code change and development signal.

That evolution earned a new name: **TestMu AI**, built for an AI-first future of quality engineering. TestMu is not a new name for us. It is the name of our annual community conference, which has brought together 100,000+ quality engineers to discuss how AI would reshape testing, long before that became an industry norm. 

What started as a high-performance cloud testing platform has transformed into an AI-native, multi-agent system powering a connected, end-to-end quality layer. That evolution defined a new identity: LambdaTest evolved into TestMu AI, built for an AI-first future of quality engineering.

## Support

Got a question? Email [support@testmuai.com](mailto:support@testmuai.com) or chat with us 24x7 from our chat portal.
