# Josh Tell — Personal portfolio

Source for [joshtell.dev](https://joshtell.dev), showcasing client work, engineering experience, and personal projects.

The frontend uses Angular 22, TypeScript 6, RxJS, and SCSS. Firebase Hosting serves the site. A Node.js 24 Firebase Function sends contact enquiries through Resend.

## Getting started

Use Node **24.24.0**, as specified in [`.nvmrc`](.nvmrc). Local development and GitHub builds share this version, which meets [Angular 22's compatibility requirements](https://angular.dev/reference/versions).

Run these commands from the repository root:

```bash
nvm install
nvm use
yarn install --frozen-lockfile
yarn start
```

Open [localhost:4200](http://localhost:4200/). If you do not use nvm, install the version in `.nvmrc` through your preferred version manager.

`yarn start` runs the frontend only. It has no `/api/contact` handler or API proxy, so sending a valid contact enquiry here returns `Cannot POST /api/contact`. Use the Firebase emulators below to test delivery.

## Commands

| Command | Purpose |
| --- | --- |
| `yarn start` | Start the Angular development server with live reload. |
| `yarn build` | Create a production build with prerendered pages and a static 404 page. |
| `yarn watch` | Rebuild continuously using the development configuration. |
| `yarn test` | Run the Vitest tests; watch mode is enabled in interactive terminals. |
| `yarn test --watch=false` | Run tests once with jsdom; no Chrome installation is needed. |
| `yarn test --watch=false --coverage` | Run tests once and generate a V8 coverage report. |
| `npm test --prefix functions` | Test request validation, throttling and mocked delivery without a Firebase project or API key. |
| `yarn test:e2e` | Run Playwright against the production build in desktop and mobile Chromium. |
| `yarn test:lighthouse` | Audit all four public pages and save local reports in `.lighthouseci/`. |
| `yarn social:generate` | Regenerate the four 1200 × 630 social images in `public/social/`. |
| `yarn firebase --version` | Check the Firebase CLI version pinned in `package.json`. |
| `yarn deploy` | Deploy Firebase Hosting only. |

The `@angular/build` builders handle builds, development serving, and unit tests. Production files are written to `dist/personal-portfolio/browser`, which matches the Hosting configuration. Frontend unit tests run in Node.js with jsdom.

### Browser checks

Install Chromium once and again after updating Playwright. Run the checks in sequence after building the site.

```bash
yarn playwright install chromium --no-shell
yarn build
yarn test:e2e
yarn test:lighthouse
```

Both suites start a local static server on `127.0.0.1:4173`. Playwright intercepts contact submissions and tests validation, rate limiting, draft recovery and successful delivery without sending email. It also checks keyboard navigation, the 404 page and the HTML available to social crawlers.

Lighthouse CI takes the median of three mobile runs per page on pull requests. Accessibility and SEO scores below 95 fail the check. Performance below 90 and best practices below 95 produce warnings. GitHub keeps the HTML reports in the `lighthouse-reports` artifact for seven days.

### Dependency maintenance

The frontend uses Yarn and `yarn.lock`. The separate `functions/` package has its own `package-lock.json`; install its dependencies with `npm ci --prefix functions`. Avoid generating an npm lockfile at the repository root.

Run `yarn audit` and `npm audit --prefix functions` to check the two lockfiles. [Dependabot](.github/dependabot.yml) checks both directories and GitHub Actions weekly. Angular, Vitest and Firebase each have a dedicated group. Dependabot batches other routine patches separately for the frontend, Functions and GitHub Actions. Upgrade `@types/node` manually when changing the Node major version in `.nvmrc`.

When upgrading Node, update the runtime in [`functions/package.json`](functions/package.json) and verify it with `npm ci --prefix functions --engine-strict`. Redeploy Functions separately to apply the new runtime.

## Pages and content

Components use Angular 22's default `OnPush` change detection. Interactive state and contact-form values use signals, so updates notify Angular automatically. Updates to plain properties outside template events must still notify Angular with `markForCheck()`.

| Route | Content |
| --- | --- |
| `/` | Introduction, recent client work, and personal-project links. |
| `/experience` | Recent work and expandable earlier experience and education. |
| `/projects` | Client work and personal projects. |
| `/contact` | Contact form, direct email, and professional profile links. |
| `/404` | Fallback for unknown routes. |

Key files:

- [`src/app/shared/portfolio-content.ts`](src/app/shared/portfolio-content.ts): shared client engagements used by Home, Experience, and Projects.
- [`src/app/pages/experience/experience.component.ts`](src/app/pages/experience/experience.component.ts): previous employment and education.
- [`src/app/pages/projects/projects.component.ts`](src/app/pages/projects/projects.component.ts): personal-project content.
- [`src/app/pages/navbar/`](src/app/pages/navbar/): shared navigation and mobile menu.
- [`src/app/app.component.html`](src/app/app.component.html): shared page shell and footer.
- [`src/styles/`](src/styles/): design tokens, shared patterns, and global styles. Page styles live alongside their components.
- [`src/assets/Images/`](src/assets/Images/): portrait, organisation logos, and project screenshots.
- [`src/app/app.routes.ts`](src/app/app.routes.ts) and [`src/app/seo.ts`](src/app/seo.ts): routes, page titles, descriptions, and canonical site URL.
- [`src/app/app.routes.server.ts`](src/app/app.routes.server.ts): routes rendered to HTML during the build.
- [`PRODUCT.md`](PRODUCT.md) and [`DESIGN.md`](DESIGN.md): product context and visual conventions.

## Static rendering

`yarn build` renders `/`, `/experience`, `/projects`, `/contact`, and `/404` to HTML at build time. Each document includes its page content, title, description, canonical URL, and social metadata. Angular hydrates the existing HTML in the browser to enable navigation and interactions.

The four primary pages load with the application so the first header click does not wait for a route JavaScript download. The 404 page remains lazy-loaded.

The application uses `outputMode: static`; Firebase Hosting serves the generated files without a Node.js rendering server. The email function remains a separate backend.

Angular bundles Space Grotesk and Source Sans 3 from Fontsource and copies their licences to `fonts/`. The postbuild script derives the portrait preload from the home page's high-priority image, keeping its responsive sizes in sync with the markup.

Open Graph and Twitter image tags use the page-specific previews in [`src/app/seo.ts`](src/app/seo.ts). After changing the preview text, logo, portrait or layout, run `yarn social:generate` and commit the updated JPEGs before rebuilding.

The `postbuild` script in [`scripts/prepare-static-hosting.mjs`](scripts/prepare-static-hosting.mjs) copies the prerendered `/404` page to `404.html`. Hosting serves it with HTTP 404 for unknown URLs. The Hosting configuration removes trailing slashes to match canonical URLs and keeps the `/api/contact` function rewrite.

The same script hashes each page's inline scripts after prerendering, including Angular's event replay and style-loading scripts. The page allows same-origin scripts and these exact inline scripts. Firebase Hosting adds the framing, resource, referrer and MIME-type policies in [`firebase.json`](firebase.json). Use `yarn build` before deploying so the hashes and static 404 page match the current build.

Contact drafts are restored after the first browser render, keeping the initial HTML consistent during hydration. Browser-only setup should use `afterNextRender` rather than reading browser storage during construction.

To preview the static output without running the email function:

```bash
yarn build
yarn firebase emulators:start --only hosting
```

Open the printed Hosting URL. `yarn watch` rebuilds page HTML, but does not run `postbuild`; use `yarn build` to refresh `404.html` before deployment.

## Contact form

The form requires name, email, and message. It uses [Angular Signal Forms](https://angular.dev/guide/forms/signals/overview), with a shared signal model and validation schema in [`contact.component.ts`](src/app/pages/contact/contact.component.ts). Signal Forms manages field bindings, touched state, validation, and pending submissions, including preventing concurrent requests.

The form saves drafts in per-tab session storage when available. Drafts are restored after the first browser render and saved as the model changes. Failed and throttled submissions retain the draft and offer a direct email link. Confirmed delivery clears the form and stored draft.

Delivery follows this path:

```text
Contact form → POST /api/contact → sendContactEmail → Resend → inbox
```

[`firebase.json`](firebase.json) rewrites `/api/contact` to `sendContactEmail` in `asia-southeast2`. Page URLs serve their prerendered HTML; unknown URLs receive the static 404 page.

[`functions/index.js`](functions/index.js) configures the runtime. [`functions/contact.js`](functions/contact.js) fixes the subject, sender and recipient on the server. The current sender is `Portfolio Contact <onboarding@resend.dev>`. The client still includes a subject for older deployed functions.

Resend's test sender can send only to the email associated with the Resend account. To send to a different recipient, verify a sending domain and update `CONTACT_FROM_EMAIL`. See [Resend's test-domain restrictions](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).

### Contact abuse controls

The function accepts JSON POST requests up to 12 KiB. Before trimming it checks the name, email and message against limits of 120, 254 and 1,500 characters. A hidden website field catches simple form-filling bots. The function escapes email HTML and omits provider response bodies from logs.

[`functions/rate-limit.js`](functions/rate-limit.js) reserves an attempt before calling Resend. Failed provider calls count towards these rolling limits. Invalid submissions do not.

| Scope | Maximum attempts |
| --- | --- |
| Per client address reported by the HTTP framework | 3 per 15 minutes |
| Across clients | 10 per hour and 30 per 24 hours |

The default store is in memory. The function requests a maximum of one instance. Restarts clear counters and overlapping instances can have separate counters. Clients behind the same proxy may share a limit. These controls reduce unwanted email but cannot guarantee a billing cap.

**Optional shared limits.** Only enable this mode with a private default Firestore database in the same Firebase project. Deny client reads and writes to `portfolioPrivate/contactLimits` and grant the function identity the required read and write access. Set `CONTACT_RATE_LIMIT_STORE=firestore` in the corresponding ignored `functions/.env.<project-id>` file and redeploy Functions. Leave it unset or set it to `memory` to run without a database.

The [Firestore transaction](https://firebase.google.com/docs/firestore/manage-data/transactions) keeps one document containing at most 30 timestamps and keyed address hashes. The next accepted reservation removes expired entries. The HMAC uses the Resend secret, so rotating it changes the address hashes. Quota checks can incur Firestore charges. A store error returns HTTP 503 and blocks delivery. Use `CONTACT_RATE_LIMIT_STORE=memory` in `functions/.env.local` when running the Functions emulator without a Firestore emulator.

### Test the contact form locally

Install the backend dependencies:

```bash
npm ci --prefix functions
```

Create `functions/.secret.local` with your Resend API key:

```dotenv
RESEND_API_KEY=replace_with_your_resend_api_key
```

This file is ignored by Git. The emulator uses it as a local secret override; production uses Secret Manager. See [Firebase secret configuration](https://firebase.google.com/docs/functions/config-env#secrets_and_credentials_in_the_cloud_functions_emulator).

Build the frontend and run both emulators from the repository root:

```bash
yarn build
yarn firebase emulators:start --only hosting,functions
```

Open the **Hosting emulator URL** printed in the terminal, then navigate to `/contact`. This serves the compiled frontend with the `/api/contact` rewrite. The Angular server at port 4200 remains frontend-only. See [Firebase Hosting emulator documentation](https://firebase.google.com/docs/emulator-suite/use_hosting).

Rebuild after frontend changes, or run `yarn watch` in another terminal, and refresh the emulator page. The Functions emulator reloads backend source changes; restart it after changing local secrets.

The emulator still calls the real Resend API, so a successful enquiry sends an email. It does not provide a mock email service.

## Deployment

[`firebase.json`](firebase.json) defines Hosting and the `portfolio` Functions codebase. [`.firebaserc`](.firebaserc) currently selects `personal-portfolio-2ebbc` as the default project.

### Firebase and email setup

Sign in and confirm the intended project:

```bash
yarn firebase login
yarn firebase projects:list
```

Use `yarn firebase use --add` if you need to configure another project alias. Deploying Cloud Functions requires the Firebase project's [Blaze pricing plan](https://firebase.google.com/docs/functions/get-started).

Set the production email secret interactively:

```bash
yarn firebase functions:secrets:set RESEND_API_KEY
```

The function already declares access to this secret. Redeploy Functions after setting or rotating it so the new value takes effect. Local `.secret.local` values are not a substitute for the production secret. See [Firebase secret management](https://firebase.google.com/docs/functions/config-env#store_and_access_sensitive_configuration_information).

### Deploy Hosting and Functions

For the first deployment, or changes to both frontend and backend:

```bash
npm ci --prefix functions
yarn build
yarn firebase deploy --only functions,hosting
```

For frontend-only changes after the backend is deployed:

```bash
yarn build
yarn deploy
```

For backend-only changes:

```bash
yarn firebase deploy --only functions
```

`yarn deploy` runs a Hosting-only deployment and does not build the frontend or deploy the email function.

### GitHub deployments

The [shared build](.github/workflows/firebase-hosting-build.yml) runs frontend and backend tests, builds the site and runs Playwright before uploading the static files. Pull requests also run Lighthouse CI. The build receives no deployment secrets. Separate jobs deploy only the static artifact using pinned actions and the same Firebase CLI version as local deployment.

- Keep pull requests up to date with `master` and wait for the required GitHub Actions check `build / verify` to pass before merging. Updates to `master` deploy live Hosting.
- Pull requests run the build. Same-repository pull requests can deploy previews using the base commit's Hosting configuration and a dedicated preview credential. Forks and Dependabot skip preview deployment. Missing preview credentials also skip deployment.

Configure these repository settings:

| Setting | Type | Value |
| --- | --- | --- |
| `FIREBASE_PROJECT_ID` | Actions variable or secret | The target Firebase project ID. The variable takes precedence. |
| `FIREBASE_SERVICE_ACCOUNT` | Actions secret | Service-account JSON for the live Hosting deployment. |
| `FIREBASE_PREVIEW_SERVICE_ACCOUNT` | Actions secret | Separate, least-privilege Hosting credential for previews. The workflow never falls back to the live credential. |
| `FIREBASE_PREVIEW_PROJECT_ID` | Optional Actions variable | Separate preview project if configured. Defaults to the primary project. |

These workflows deploy **Hosting only**. Deploy Functions separately. PR previews can reach the configured email backend. Restrict who can modify workflows and use protected GitHub environments for production credentials where available.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `Cannot POST /api/contact` on localhost | Open the Hosting emulator URL with both Hosting and Functions running. `yarn start` alone has no backend route. |
| Contact submission returns `502` | Inspect Functions logs and Resend for an invalid/missing key or sender/recipient restrictions. |
| Contact submission returns `429` | Wait for the `Retry-After` interval or use the direct email link. |
| Contact submission returns `503` | Check the optional limit store, Resend availability and secret configuration. |
| Frontend is live but contact delivery fails | Confirm `sendContactEmail` is deployed in `asia-southeast2` and has `RESEND_API_KEY`. Hosting deployment alone is insufficient. |
| Firebase reports an unauthorised or missing project | Check `.firebaserc`, run `yarn firebase projects:list`, and use `yarn firebase login --reauth` if needed. |
| Changes are missing in the Hosting emulator | Rebuild with `yarn build` or `yarn watch`, then refresh the page. |
