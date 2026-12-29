# Code comments

- Do not write comments that only make sense in the context of the current task or conversation: no explanations of a bug that was just fixed, what changed, why something was moved, or which rule used to override it. That belongs in the commit message, not the code.
- Only add a comment when it explains something a future reader can't see from the code itself and that stays true independent of how the code got there. When in doubt, leave it out.

# Project overview

Monorepo for a CMS for animal shelters. UI texts are German.

- `sheltify-lib/`: shared TypeScript types (`article-types.ts`, `cms-types.ts`) and utils (`animal-util.ts`, ...). Always import from source: `sheltify-lib/<file>`, never `sheltify-lib/dist/...`. No `tsc` build is needed. Inside the lib, use relative imports (`./cms-types`).
- `article-renderer/`: Svelte 5 custom elements, one per section type (`components/RenderSection*.svelte`). Styles live in `styles/*.scss`, imported via `styles/_index.scss`.
  - `npm run build` (esbuild) writes `dist/web-components.js`. The admin loads that bundle, so rebuild after renderer changes for the admin preview.
  - The websites import the `.svelte` and `.scss` sources directly.
- `sheltify-admin/`: Angular 22 admin, run with `ng serve`.
  - `tsconfig.json` maps `sheltify-lib/*` to `../sheltify-lib/*`, so lib changes are picked up without clearing the `.angular` cache.
  - Unit tests: `npx ng test --watch=false`. Typecheck including templates: `npx ngc -p tsconfig.app.json --noEmit`.
- `clients/`: Astro websites, one per tenant in `sites/<tenant>` (snhg, mft, hhg, test). Shared code is in `clients/shared`, e.g. `components/Article.astro` and `SectionRendererColumns.astro`.
  - Tenant themes live in `sites/<tenant>/theme/*.scss`. The website imports them directly.
  - The admin preview loads `/provided-article-theme.css` from the site instead. `shared/article-theme-integration.mjs` adds a route for it that returns the site's fonts and the compiled `theme/article.scss` (`shared/article-theme-endpoint.ts`). In dev the admin reloads it when its tab regains focus.
  - Fonts are in `sites/<tenant>/assets/fonts` and declared under `fonts` in the site's `astro.config.mjs`. The shared `Layout.astro` includes all of them. Themes use them via their `cssVariable`, e.g. `font-family: var(--font-manrope)`, never by name, because Astro adds a hash to it.
  - Scripts in `clients/package.json`: `npm run snhg` (dev data), `npm run snhg-prod` (production API), `npm run build:<tenant>` (production API).
  - `article-renderer/config.ts` holds the API addresses for the websites and the renderer.
  - Astro 7 (also in `landing/`) needs Node 22.23.4 or newer, the server uses Node 24.
  - Builds with an `outDir` outside of `clients/`, like the ones the backend starts, go through `clients/dist/.build/<tenant>` (`shared/external-out-dir-integration.mjs`).
- `sheltify-backend/`: Go API on port 3000 (`go run .`), GORM with Postgres.
  - Layers: `routes.go` → `handlers/` (public and CMS handlers are separate files, e.g. `page-handlers-public.go` / `page-handlers-cms.go`) → `services/` → `repository/`. Shared Go types are in `shtypes/`, schema migration in `migrations/migrate.go`.
  - Section contents are stored as JSON and not validated per field, so new section fields need no backend change.
  - Every handler that saves or deletes an entry must make sure it belongs to the tenant of the user (`checkBelongsToTenant` in `handlers/validate.go`).
  - `API_BEARER` only replaces the login if `USE_TEST_DB=true`.
  - `go test ./...` runs the tests in `integration_test.go` only with `TEST_DATABASE_DSN` set to a Postgres database they may write to; the comment in the file has the commands.
- `whatsapp-bot/`: Node bot (Baileys) that uploads images from a WhatsApp group to the animal named in the group. Runs `.ts` directly with Node 24, `npm test`, `npm run typecheck`. Logs in as a CMS user and uploads scaled webps like the admin.
- `landing/`: Astro landing page that promotes Sheltify (`npm run dev` on port 4210, `npm run build`). Independent of the CMS. Screenshots and photos in `src/assets/` come from the snhg production data.
- Other folders:
  - `uitests/`: Playwright UI tests for the admin.
  - `rest-usebruno/`: Bruno request collections for the API.
  - `architekturdokumentation/arc42.md`: architecture documentation (German).
  - `apps/`: Turborepo template leftovers, not part of the product.

# Local dev

- Admin: http://localhost:4201. It proxies `/api` and `/admin/api` to the backend on port 3000.
- snhg website: http://localhost:4202 (mft 4203, hhg 4204, test 4205). `.claude/launch.json` has configs `sheltify-admin` and `snhg`.
- Admin routes: `/seiten/<path>` (page editor), `/blog` (blog list).
- The local snhg data has a test page whose path the user may rename; check the `/seiten` list. Test animals have names starting with "Test-" and the internal note "Testtier für Tier-Updates". There are also blog entries "Test-Blog 1" and "Test-Blog 2".
- Many files are CRLF in the working tree. Exact string replacements in scripts must normalize line endings.

# Adding a section type

1. `sheltify-lib/article-types.ts`: add to `SectionTypes`, define the `Section<Name>` type, and add it to the `Section` union.
2. Admin:
   - Default content in `editor/article-editor/article-section.factory.ts`, plus its spec list.
   - Picker group and icon in `pick-new-section.component.ts`. New bootstrap icons must be registered in `bt-icon.component.ts`.
   - Label in `services/article-renderer.ts` (`sectionLabels`).
   - Editor component `section-editor-<name>`, registered in `section-editor-all-sections` (.ts and .html) and, if allowed in columns, in `section-editor-column-sections`.
   - Preview in `section-renderer/section-renderer.component.html`.
3. Renderer: `RenderSection<Name>.svelte`, exported in `components/index.js`, styles in `styles/` and `_index.scss`.
4. Website: `case` in `clients/shared/components/Article.astro` and `SectionRendererColumns.astro`.
5. Dynamic data:
   - Sections show data in `Temp*` fields, e.g. `TempBlogs` and `TempAnimalsByArticle`.
   - The website fills them in `Article.astro`.
   - The admin preview fills them in `editor/article-editor/section-temp-data.ts`. Both should load the same data. Section editors reload it with `TempDataLoader`.

# Users and permissions

- Roles are `SUPERADMIN` (may do everything) and `USER`. A `USER` may read everything except the administration and change only what its `Permissions` allow. `ANIMALS` includes `PATRONS`.
- Backend: constants and `HasPermission` in `shtypes/user.go`. Every admin route that changes data gets its permission in `adminRoutes` (`routes.go`). Saving an article needs the permission for every kind of entry it belongs to (`article-handlers.go`).
- Admin: `services/permissions.ts` mirrors the backend rules. `data.editPermission` of a route makes `AuthService.isReadonly` true for users without it, which locks editors and inputs. Components that edit something else than the page they are opened from provide their own `IS_READONLY` (`services/readonly.ts`).

# Tenant-specific special sections

Section type `special` holds sections that exist for one tenant only. `Content.Type` names the special section.

1. Field definition in `clients/sites/<tenant>/public/provided-special-sections.json`. The admin loads it in `services/tenant-configuration.service.ts` and builds the form in `section-editor-special`.
   - Field types (`SpecialSectionPropertyType` in `cms-types.ts`): `string`, `string-long`, `number`, `image`, `html` (rich text via `app-text-editor`), `color`, `heading` (group title in the form), `br` (line break in the form).
2. Renderer in `article-renderer/components/special-sections/<tenant>/`, exported in `components/index.js`, styles in `_index.scss`.
3. Website: add it to `clients/shared/components/SpecialSectionRenderer.astro`.
4. Admin preview: add a `@case` in the `special` block of `section-renderer.component.html`.

# Styling notes

- Website rows get vertical padding `--section-gap-y/2`. The admin preview gives each section `min-height: 50px`. Sections that must look identical (e.g. spacer) override both.
- Card hover effects follow `AnimalCard`: shadow change plus a slight image zoom (`scale(1.04)`), no text color change in section cards.
