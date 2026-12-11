# Broadway Pixels Support

The help center runs at https://support.broadwaypixels.com. The website header opens the help center, and the help center’s logo returns to the website. Music opens the FAQ. My Account opens the ticket section of the account portal.

## Editing the help center

- Edit the six FAQ answers in `faq.py`, app and music guides in `source/resources.json`, and the Themes article in `source/theme-basics.md`.
- Keep screenshots in `assets/`. Add them to a numbered step with descriptive alt text and their native pixel dimensions. The build checks the files and indexes the article sections.
- The published product directory is `source/published-products.json`. Keep unreleased products, private screenshots and internal review material out of this public repository.
- Run `python3 support-site/build.py` and `python3 support-site/check.py` from the repository root. To run locally, run `../node_modules/.bin/wrangler dev` from `support-site/`. The support Worker serves only its generated `dist` folder.

The approved Brightline guide is available by direct link at `/docs/brightline`. Until launch, the production build excludes it from navigation, search and product suggestions and adds a search-engine noindex directive. To preview the intended directory placement locally, run `python3 support-site/build.py --preview-brightline` and `python3 support-site/check.py --preview-brightline`. Add Brightline to `source/published-products.json` when its Theme Store listing goes live.

## Accounts and tickets

The support form sends requests through its service binding to the website Worker. My Account uses the existing Firebase sign-in. Customers must verify the address used on their request before it appears. Each claimed ticket is then tied to the account ID. Customers can read staff replies, send replies and close their own tickets. Support staff can see customer replies in the existing dashboard.

For authentication or ticket changes, review `lib/customer-tickets.mjs`, `worker/store.mjs`, `account/tickets.mjs` and the customer ticket tests. Check account switching, retries, simultaneous replies and closing, and access across two different accounts. Verify error messages and keyboard focus on mobile and desktop. Use test records for end-to-end testing of mail and ticket delivery.

The support and deletion forms use the Broadway Pixels Support Turnstile widget. Store its secret as `SUPPORT_TURNSTILE_SECRET` on the main website Worker. Both handlers validate the response with Cloudflare before sending email or recording the ticket.

My Account uses the same managed Cloudflare Turnstile widget on its guest sign-in and registration forms. The website Worker checks a single-use token against the exact hostname and form action before directing the Firebase SDK to Google. Password resets, existing sessions, and game sign-ins use Firebase directly. The shared Firebase project also uses reCAPTCHA Enterprise in audit mode. Verify successful sign-ins and assessments from My Account and the supported Fishadise clients before enabling enforcement.

## Production releases

The website validation workflow runs tests and builds on pushes and pull requests. A successful push to main deploys the main website, the account portal and the support Worker. Production deployments run one at a time. Apply schema changes with backwards-compatible migrations so that the previous version of the website can serve requests during deployment.

GitHub’s `production` environment needs the secret `CLOUDFLARE_API_TOKEN`. Scope the credential to the Broadway Pixels account, the three website Workers and the broadwaypixels.com zone (Workers Routes Write and Zone Read). The workflow contains only the public account identifier. Never add a token to source. Use the workflow’s manual run on main to retry a failed deployment. The deployment job checks the public sites and verifies that unsigned requests to the ticket API require sign-in.

### Database changes

Ordinary releases use a Worker deployment token without a direct D1 grant. The production environment variable `D1_APPLIED_MIGRATIONS_TREE` records which version of the repository’s migrations has been applied to `broadwaypixels-prod`. GitHub compares the two before deploying.

When adding a migration, use a clean checkout of the commit being released. Review the SQL, apply the pending migrations to the Broadway Pixels website database, then verify that Wrangler lists no pending migrations. After successful verification, record the applied version and rerun the deployment job.

```sh
npx --no-install wrangler d1 migrations apply broadwaypixels-prod --remote --config wrangler.jsonc
npx --no-install wrangler d1 migrations list broadwaypixels-prod --remote --config wrangler.jsonc
git rev-parse HEAD:migrations | gh variable set D1_APPLIED_MIGRATIONS_TREE --env production --repo Broadway-Pixels/Website
```
