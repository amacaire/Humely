# Imported templates (vendor-realistic landing pages & e-mails)

This folder holds landing pages and e-mails whose *original* HTML came from third-party phishing-simulation
platforms (usecure.io / caniphish.com exports), brought into Humely's own template library with the user's
confirmed authorization to reuse that content. It is separate from `library/templates/*.ts` (Humely's own curated
scenario library) because these designs are meant to be preserved pixel-for-pixel, not rewritten in the `.hx-*` kit.

## Layout

- `raw/` — the original file exactly as received, kept for reference/diffing. Never read at runtime.
- `pages/*.ts`, `emails/*.ts` — the same content, rewritten for Humely (see "What gets rewritten" below), each
  exporting `export const html = \`...\`;`. This is what actually ships.
- `manifest.ts` — the catalogue: one entry per page/e-mail (slug, name, category, description/subject) pointing at
  its `html` export. `LibrarySeedService.seedImportedTemplates()` reads this manifest and upserts `page_templates`/
  `email_templates` rows with `organization_id = NULL` (a system template, visible to every organization, exactly
  like the curated library and the Microsoft 365 standalone page) — created if missing, updated in place only when
  content changed, idempotent like the rest of the seed. It runs on every API boot (`LibrarySeedService.onModuleInit`),
  no separate command needed.

## What gets rewritten (and why)

1. **External images → Humely-hosted.** Every `src="https://…"` pointing at a vendor's own CDN (`assets.eu.usecure.io`,
   `usecure.s3.eu-west-1.amazonaws.com`, `d1yynrqd2fp86j.cloudfront.net`, `itsecuredesk.com`, …) is downloaded once
   and re-hosted under `api/public/imported-templates/assets/`, served at `/imported-templates/assets/…`
   (`main.ts` → `useStaticAssets`). A served simulation must never make a real employee's browser fetch anything
   from a server Humely doesn't control — that would leak their IP/user-agent to an unrelated third party and make
   the page depend on that third party staying up.
2. **Vendor placeholder syntax → Humely's own.** usecure's `%first_name%`, `%email_address%`, `%phishing_link%`,
   `%usecure_event_trigger%` and caniphish's `{{.Target-FName}}`, `{{.Target-Email}}`, `{{.PhishWebsite}}` are all
   replaced by Humely's own `{{first_name}}`, `{{email}}`, `{{link}}` (see `common/template-renderer.ts` and
   `campaigns/email.service.ts` — every `{{link}}` occurrence receives the same tracked click URL; there's no
   separate "safe" vs "phish" link in this product, so every CTA maps to it).
3. **Everything else — layout, CSS, copy, images' own dimensions, MSO/VML markup for Outlook — is left untouched.**

## Why these templates need their own sanitizer

`common/sanitizeTemplateHtml()` (used by the tenant-facing `POST/PATCH /page-templates` and `/email-templates`) is
deliberately narrow — no `<style>`, no `background-image`, no `<head>` — because it has to be safe for **arbitrary,
unreviewed HTML an organization's own admin might paste in**. Applying it here would strip every one of these
designs' own stylesheets and turn "preserve the original design" into "cannot preserve the original design."

`sanitizeImportedTemplateHtml()` (`common/html-sanitizer.ts`) is used **only** by `seedImportedTemplates()` — never
by the tenant HTTP endpoints, so nothing here changes what an organization's own admin is allowed to submit. It
still blocks every script/exfiltration vector (`<script>`, event handlers, `javascript:`/`data:` URLs outside
`<img>`, `@import`, CSS `expression()`/`-moz-binding()`); its `background-image`/`background` is restricted to our
own `/imported-templates/assets/…` paths only, never an arbitrary host. It additionally keeps a full `<html>` /
`<head>` / `<style>` document intact, and preserves MSO conditional comments (`<!--[if mso]>…<![endif]-->`)
verbatim — inert everywhere except Outlook's own rendering engine, so keeping them exactly as authored is what
makes the e-mail still look right *in Outlook* without ever creating a live, scriptable DOM node from them.

A page stored this way is served **as itself**, not re-wrapped in a second document:
`library/landing-css.ts` → `wrapLandingDocument()` detects a body that already starts with `<html` and serves it
as-is (its own `<title>`/`<style>` intact), only inserting the "Continuer" footer before its own `</body>` when the
page has no form of its own. Form neutering (`neuterFormActions`, `ensureSubmittable` in `common/html-sanitizer.ts`)
runs at serve time exactly as for every other template — an imported page's `name="…"` attributes on its fields are
real in the stored HTML (kept, same as the tenant sanitizer already does) and are stripped only when the page is
actually served to a recipient, so nothing typed is ever transmitted, named or not.

## Adding the rest

This was proven end-to-end (real campaign, real send, real `/t/:token → /p/:token` fetch — see
`test/smoke.mjs` → `testImportedTemplates`) for 3 representative files (2 pages, 1 e-mail) covering both vendors'
placeholder syntax, MSO preservation and image re-hosting. To add another source file:

1. Save the original under `raw/<name>.html` (documentation only).
2. Classify it: a page has a `<form>`/`usecure-event-trigger` block and no `xmlns:v`/MSO wrapper; an e-mail has the
   `xmlns:v="urn:schemas-microsoft-com:vml"` / `<!--[if mso]>` wrapper (some, like `teams.html`/`zoom.html`, are a
   `<table>` fragment rather than a full document — either is fine, `wrapLandingDocument`'s passthrough only
   activates on a leading `<html`, so a fragment continues to go through the normal `.hx-page`-style wrapping path).
3. Download every external image it references into `api/public/imported-templates/assets/` (pick a short, readable
   filename) and rewrite its `src="https://…"` to `/imported-templates/assets/<file>`.
4. Rewrite the vendor's placeholders per the table above.
5. Save the result as `pages/<slug>.ts` or `emails/<slug>.ts` (`export const html = \`…\`;`) and add its entry to
   `manifest.ts`.
6. Restart the API (or call `LibrarySeedService.seed()`) — the new row is created automatically, idempotently.
