# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.5.14] - 2026-12-26

### Added

- Tables and charts from data: a named `csv` or `json` block, or a file (`![data:sales](data/sales.csv)`), is shown by `table` and `chart` blocks and by values in the text (`{{sales: sum(income)}}`), with filtering (`and`, `or`, brackets), grouping, sorting, functions and joined sources (`data: sales + shops`). The build works them out, and a mistake in them is a build error that names the page. In a file with data, `{{function(column)}}` in the text is now a value; `chart` and `table` code blocks are always views.
- 3D models: a `.glb` or `.stl` file written like an image can be turned and zoomed. The viewer is loaded only on pages with a model.
- Embeds: PhET simulations, PubChem molecules and RCSB proteins, by the address of their page.

### Changed

- A `.gltf` or `.obj` file used as an image is a build error: it never showed anything, and a 3D model has to be a single `.glb` or `.stl` file.

### Fixed

- Changing the theme no longer reloads the embedded videos, figures and simulations of the page.

## [0.5.13] - 2026-12-24

### Changed

- Front page: a book that turns over has thickness, with its title on the spine and the top of its pages.

## [0.5.12] - 2026-12-22

### Changed

- The footer is a card in the colour, border and width of the bar at the top.

## [0.5.11] - 2026-12-22

### Changed

- Front page: the introduction is as wide as its box, and the collection's name is next to the logo only once the box, with the title in it, has scrolled away.

## [0.5.10] - 2026-12-22

### Added

- Visitor statistics: `analytics` in the collection's entry file takes the owner's own Google Analytics, Plausible or Umami ID (the last two also self-hosted, with `host`). Without it nothing is loaded. Google Analytics is not downloaded until the reader accepts it; refusing is as easy, and the foot of every page brings the question back, in English and Hungarian.
- The site has an icon on the browser's tab and on a phone's home screen: the two dots of the BookMD logo.

### Fixed

- The "Page not found" page works at every address: deeper than one level its search and buttons did nothing.

## [0.5.9] - 2026-12-22

### Added

- The front page in several languages: next to `books.md`, `books.hu.md` holds its whole text in Hungarian, with its own title. `books.md` names its own language (`language: en`). The reader sees it in the browser's language, else in the collection's own; the small language choice next to the number of books also changes the text, and the site remembers it.
- The interface in Hungarian, besides English: a collection that names its language is shown in it, or in the language the reader chose. A collection that names none stays as it was.

### Changed

- Scrolling the front page, the box snaps into the round bar like rubber, and stretches out of it again on the way back (not when the system asks for less motion).
- The front page's backdrop stays in place while the page scrolls.

### Fixed

- Scrolling the front page, the page's background does not show through between the bar and the box.

## [0.5.8] - 2026-12-22

### Added

- Search on the front page: it lists the books found by their title, by their author and by their tags, with the matching text marked, then the pages.
- Search: the arrow keys walk the results, Enter opens the first one, Escape closes it at once, also with text in the field.

### Changed

- In an open book the search looks only in that book; on the front page it looks in every book.
- The front page's title and introduction are one box with the bar above them; scrolling, the bar stays alone. The only filter is the language, small, next to the number of books (where there is more than one). The author, tag and topic filters are gone: the search covers the authors and the tags.
- The light and dark themes are chosen with a switch.
- The footer is at the bottom of the window on a short page too; on a longer page it follows the content.
- The title of the front page and the titles of the books (on the covers and on their start pages) are set in a narrower face.

## [0.5.7] - 2026-12-21

### Fixed

- Phones: no field is smaller than 16px, so iOS does not zoom in when one is focused (the search).

## [0.5.6] - 2026-12-21

### Fixed

- A collection with no books builds (the catch-all page is not reached when nothing links to it).

## [0.5.5] - 2026-12-21

### Fixed

- The header no longer slides up by its top gap before it sticks: the gap is inside the sticky box.
- `hast-util-to-html` (used by the help entries) is a declared dependency.

## [0.5.4] - 2026-12-21

### Added

- Help for applications: `<!-- help: key -->` on its own line after a heading marks its section; the build writes `/<book>/help.json` (by key: the section's title, its HTML, the page's name and the heading's address), so an application can show its own book's sections as in-app help. Under a page title with a key, the sections' keys are `<title key>-<key>`. The marker is not shown on the site.

### Changed

- Header: the BookMD logo stands alone; the collection's name sits above the open book's title (on the catalogue page, after the logo's divider).
- Diagrams: a top-down decision's labelled branches leave the diamond well apart, so their labels (yes / no) no longer cover each other.
- Sequence diagrams: lifelines, frames (`par`, `loop`, `alt`…) and their section dividers look different: faint dotted lifelines, a solid tinted frame, dashed dividers in the frame's colour.

## [0.5.3] - 2026-12-21

### Fixed

- A wikilink to a heading (`[[page#Some heading]]`, `[[#Some heading]]`) now leads to the heading's anchor; before, the heading text went into the address as it was. `[[#Heading]]` links within the page instead of becoming an embed.

## [0.5.2] - 2026-12-21

### Changed

- The header is as wide as the page's content, not the whole window.
- The front page: the BookMD site's backdrop instead of the dark panel, a smaller title, the language filter right above the books (when there is more than one language), and only the covers in the grid, the language in a corner. A book turns over in 3D when hovered or focused, with its description, authors and tags on the back.

## [0.5.1] - 2026-12-21

### Changed

- The reading column is wider (54rem), the headings of a page's text are lighter (the heading family at 680, not widened), and links in the text are no longer bold.

## [0.5.0] - 2026-12-21

### Added

- The version archive: a Git book in the `books` list may give the version it shows (`version`) and older versions to keep (`archive: [{ label, version, source }]`). They are built under `/<book>/<label>/`, left out of the catalogue and the search, and reachable through a version picker; their pages lead to the current version.

## [0.4.0] - 2026-12-20

### Added

- `theme` in the collection's entry file: its own font (any Google Fonts family, copied into the site at build time), accent colour, logo and footer (own text and links, and the BookMD line can be hidden). The share images follow the accent colour and the footer setting.

## [0.3.0] - 2026-12-20

### Added

- Share images: `bookmd build` draws a 1200×630 picture for the collection (its title, introduction and first books) and for every book (its cover, title, authors and introduction) into `og/`. The pages carry Open Graph and Twitter card tags; the image and the canonical address need the site's public address, `SITE_URL` (or `siteUrl` in `portal.config.ts`). The publishing guide's workflow sets it from GitHub Pages.

### Changed

- The page title ends with the collection's `branding` instead of "BookMD", when there is one.

## [0.2.0] - 2026-12-20

### Changed

- A new look, the same as the BookMD website's: a floating header, the wide Archivo face for the headings, the orange accent, rounded cards, in light and dark.
- The front page of a collection opens with its title and introduction on a dark panel and shows the books as covers (the `image` of the book, else its colour); the filters open from a "Filters" button above the books.
- A book's front page shows its cover, authors, tags and a "Start reading" button, then its chapters as cards, then its introduction.
- Reading pages have a comfortable width, a breadcrumb above the title, the contents of the page beside it on a wide screen, and the previous and next pages as two cards at the end. On a phone the book's contents open from the header's menu button.
- The footer sits at the end of the page instead of being fixed to the bottom of the window.
- Mermaid diagrams are drawn by BookMD's own renderer: flowcharts, state and class diagrams that fit the column (wide left-to-right ones wrap into rows), sequence diagrams, pie charts and timelines; a diagram can be opened full screen. Every other kind is still drawn by Mermaid, in the BookMD colours.

### Added

- Full-text search of every page from the header (`/` or Ctrl/Cmd+K), from a [Pagefind](https://pagefind.app) index written by `bookmd build` into `pagefind/`.
- `color` in the frontmatter of a book: the colour of its cover when it has no `image`.

### Removed

- The fixed header with the language and course chips; `DocumentHeader` and `CourseLanguage`.

## [0.1.16] - 2026-12-17

### Added

- Books from private repositories can be read with ready, short-lived tokens instead of the GitHub App's key: `BOOKMD_TOKENS` is a JSON object `{ "owner/repo": "token" }`, as a registry issues it for a collection. A repository without a token still uses `BOOKMD_APP_ID` / `BOOKMD_APP_PRIVATE_KEY`, if set.

## [0.1.15] - 2026-10-16

### Changed

- The header shows the BookMD logo (light and dark variant, following the theme) instead of the text name.

## [0.1.14] - 2026-10-15

### Added

- The address of a book from a Git source can be chosen in the collection: an item of the `books` list can be an object `{ source, slug }`. The `slug` wins over the `id` in the book.

### Changed

- The `id` in the entry file of a Git book is no longer required. Without a `slug` or an `id` the book is served at the name of the folder of its entry file (or of the repository). A collision now names the `slug` as the remedy.

## [0.1.13] - 2026-10-15

### Fixed

- The pages below a `content` page are numbered below it (`1.2.1`, `1.2.2`) instead of continuing the numbers of its siblings.

### Added

- Code blocks in `svelte` (or `sveltehtml`) are highlighted: the markup, the `<script>` and `<style>` parts, the `{expressions}` and the `{#if}` / `{:else}` / `{@render}` block tags.

## [0.1.12] - 2026-10-15

### Added

- `author` can be a list of names, on a book and on a page. `released` (a year, a month or a day), `copyright` and `license` are new optional fields of a book's front page; they are shown on the front page of the book.

### Changed

- The catalogue has no search field any more: a filter panel beside the list shows the languages, authors, tags and topics as buttons to switch on and off. Language and author match any of the selected options, tags and topics need all of them, and the groups combine with and. Every button shows how many books it leaves, and the selection is kept in the address.
- The name of a book is its `title`; the older `name` key is still accepted and is used only when there is no `title`. The documentation uses `title` and `subtitle`.

## [0.1.11] - 2026-10-15

### Added

- A book can have a `subtitle` in the frontmatter of its front page: a second line under the name in the catalogue, in the header of the book, and in the catalogue search.

## [0.1.10] - 2026-10-13

### Added

- A book's `intro` can be a wikilink to a Markdown file (`intro: "[[about.md]]"`): the text of that file is shown on the catalogue card.

### Fixed

- The local preview (`/@dev`) offers "Choose another folder" on the entry file screen too, so a folder with an error or without a book can be replaced.
- Column alignment in tables (`:---`, `:---:`, `---:`) is shown; the page styles used to override it.

### Changed

- A book included from a GitHub repository can refer to any file of its own repository (for example a shared `_common/` folder beside the book's folder), not only to its own folder. It is still served at its `id`; a reference that leaves the repository remains an error.
- Tables are shown in a raised card with a header row, cell padding and a row highlight; a wide table scrolls inside its card.
- Mermaid diagrams carry the `not-prose` class, so the typography styles of the page no longer affect them.

## [0.1.9] - 2026-10-12

### Changed
- The download marker of a link is now `#!download` (`[notes](llm.md#!download)`) instead of `#:download`, because GitHub drops links whose fragment contains a colon. Links written with `#:download` become ordinary links again.

## [0.1.8] - 2026-10-12

### Added
- A ```` ```tree ```` code block shows a file structure with folder and file icons: nesting by indentation or pasted `tree` output, `# comments`, `**highlights**` and `...`.
- Chemical formulas, equations and units in formulas: `$\ce{2H2 + O2 -> 2H2O}$`, `$\pu{12.5 kJ mol-1}$` (mhchem).
- A fenced code block with `file=path` (and optionally `lines=10-20`) shows the text of a source file instead of its own, highlighted by the block's language or the file extension. The syntax of the Obsidian plugins Embed Code File (`embed-ts` with `PATH:`/`LINES:`) and Code File Embed (`codefile path:10-25`) works too.
- `![[note]]` embeds another Markdown file where it is written, `![[note#Heading]]` one section of it, and `![[picture.png|300]]` inserts an image (width or alt text after the bar). A more flexible alternative to `sources`.
- The list of books in the collection's entry file is now called `books`. The older `courses` still works; both in one file is an error.
- A link ending in `#:download` (`[notes](llm.md#:download)` or `[[llm#:download|notes]]`) offers the file as it is, even a Markdown file, instead of linking to a page; the browser saves it under its own name. Works in the build and in the local preview.
- A build warns about files of 25 MB or more, and about books whose files add up to 500 MB.

### Changed
- Copied images and files keep their file name (`/content-assets/<hash>/<name>`) instead of a bare hash, so downloads are saved under their own name.

## [0.1.7] - 2026-10-12

### Added
- A book that does not build (broken link, missing file, missing or invalid `id`) no longer stops the whole site. It is built on its own first; if it fails, its last good commit from the baseline plan is used (`--baseline plan.json` on `sources`, `check` and `build`), or the book is left out. A warning names the book. The plan file records what was really built (`used`).

## [0.1.6] - 2026-10-12

### Changed
- A private source without `publish: true` no longer stops the build: it is skipped with a warning and left out of the catalog, so a book that is not ready yet can already be listed.

## [0.1.5] - 2026-10-12

### Added
- An "← All Books" link at the top of the book navigation panel.

### Changed
- The BookMD logo and name in the header are one link back to all books, with an "All Books" tooltip.

## [0.1.4] - 2026-10-10

### Added
- A folder named like a page (without `.md`) supplies that page's children when the page has no `children` field; they are ordered by file name (`2-` before `10-`). A `children` field, even an empty one, always wins.
- An optional `title` page frontmatter field.

### Changed
- A page or book without an H1 takes its title from the first heading of the shallowest level it has (for example an H2), before falling back to the file name.

## [0.1.3] - 2026-10-09

### Added
- A "Support AtomForge" link (GitHub Sponsors) in the page footer.

### Changed
- The local preview (`/@dev`) says "book" instead of "course" ("Open book folder", "Local book preview").

## [0.1.2] - 2026-10-09

### Added
- A course entry named `book.md` gets the same short URL as `course.md` (`/<folder>/`).
- `requires` and `teaches` page frontmatter; a block below "On this page" (at the end of the article on narrow screens) lists them.

### Changed
- Symlinks inside the content root are followed, also when they point outside it (for example book folders linked from a notes vault). A path that leaves the content root by `../` is still rejected.

## [0.1.1] - 2026-10-09

### Fixed
- Git no longer tries to run a non-portable `/bin/false` as credential helper (it failed to start on macOS and obscured the real error).

### Changed
- `bookmd plan`: `--engine-commit` is optional, for engines installed from a registry; their version and the instance lockfile identify the engine.

## [0.1.0] - 2026-10-09

### Added
- `bookmd` CLI (`dev`, `build`, `check`, `content`, `preview`, `sources`, `plan`) that runs the portal app in a disposable `.bookmd/` work directory of the instance.
- Browser-safe content core (`@atom-forge/bookmd/core`): Markdown/frontmatter processing, hierarchy, numbering, link and asset resolution through a `ContentSource` adapter.
- Local course preview at `/@dev`: read-only folder access, entry file choice, hash navigation, blob assets, diagnostics, reload and restore after a browser reload.
- Git course sources (`<ref>@github.com/<owner>/<repo>/<path>.md`): ref-to-commit resolution, exact-commit download, stable course ids, per-course sealed namespaces and a source manifest.
- Private course sources through a read-only GitHub App, with explicit author approval (`publish: true`).
- Change detection (`bookmd plan`) with fingerprints, baseline comparison, forced rebuilds and builds pinned to the planned commits.

### Changed
- Configure releases with Ship.
- Markdown links with schemes other than `http`, `https`, `mailto` and `tel` are rendered as text.

---
