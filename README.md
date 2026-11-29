# run / build:
## sheltify-backend
`go run *`

## sheltify-admin
`npm run start`

## article-renderer
`npm run build`

## sheltify-lib
`tsc`

## clients
`npm run snhg`
`npm run mft`
`npm run hhg`

* the article theme for the cms preview (`/provided-article-theme.css`) is compiled from `theme/article.scss` automatically

## Spezialsektion für tenant erstellen:
- Sektionsdefinition hinzufügen in clients/sites/{tenant}/public/provided-special-sections.json
- Renderer in `article-renderer/components/special-sections/{tenant}` entwickeln
  - export in index.js und _index.scss nicht vergessen
- in `Article.astro` zu componentMap hinzufügen
- in section-renderer.component.html hinzufügen
