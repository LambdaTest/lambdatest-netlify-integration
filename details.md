# Visual regression testing with TestMu AI SmartUI

TestMu AI (formerly LambdaTest) SmartUI catches visual changes on your site before your users do. On every deploy, this extension takes full-page screenshots of your site's HTML pages and sends them to SmartUI. SmartUI then highlights what changed, page by page.

## How it works

1. **Before the deploy goes live**, the extension screenshots the pages of your current live site. These are the baseline.
2. **After the deploy succeeds**, it screenshots the same pages on the new deploy's URL.
3. **In SmartUI**, open the project to review the differences between the two sets of screenshots.

Screenshots are taken on Chrome, in the TestMu AI cloud. Your build doesn't need to install any browsers. If a screenshot fails, the error is logged and your deploy carries on.

To keep builds fast, up to 50 pages are captured per deploy, starting with the home page and top-level pages. To change the limit, set a `LAMBDATEST_MAX_PAGES` environment variable on the site.

## Set up

1. Install the extension on your team.
2. Open the site you want to test and go to the extension's settings under **Site configuration**.
3. Enter your TestMu AI **username** and **access key**. You can find both in your [account settings](https://accounts.lambdatest.com/security).
4. Enter a **SmartUI project name**. You can enter a new name: the project is created on the first run.
5. Save, then deploy the site.

The extension stores these settings as environment variables on the site. The access key is stored as a secret. If you set up the integration before this version, your key is converted to a secret the next time you save the settings. Sites that aren't configured aren't affected.

## Requirements

- A TestMu AI account with SmartUI. [Sign up for free](https://www.testmuai.com/register/).
- A site whose publish directory contains HTML files.

## Learn more

- [Setup guide](https://www.testmuai.com/support/docs/netlify-integration-with-testmu/)
- [SmartUI documentation](https://www.testmuai.com/support/docs/smart-visual-regression-testing/)
- Questions? Email [support@testmuai.com](mailto:support@testmuai.com).
