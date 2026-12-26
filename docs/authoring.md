# Writing books

BookMD turns Markdown files into a static book collection on the web. This guide is for authors: how a collection and a book are structured, and which metadata and content the system supports.

- Try your book without installing anything: [Previewing your book locally](#previewing-your-book-locally)
- First upload to GitHub Pages: [Publishing a collection on GitHub](deploy-a-book.md)
- Including a book from another repository: [Books from other GitHub repositories](remote-books.md)
- On your own server: [Self-hosting: build and upload](self-hosted.md)
- Commands and settings: [The `bookmd` command line and configuration](cli.md)
- Writing with an AI assistant: give it [llm.md](llm.md#!download), a compact reference of these rules

## Contents

1. [Basic concepts](#basic-concepts)
2. [The smallest collection](#the-smallest-collection)
3. [Previewing your book locally](#previewing-your-book-locally)
4. [Structure and hierarchy](#structure-and-hierarchy)
5. [Metadata](#metadata)
6. [Supported content](#supported-content)
7. [URLs and the error page](#urls-and-the-error-page)

## Basic concepts

BookMD turns Markdown files into a static website. Three concepts are worth knowing:

- **Collection**: the whole site. A GitHub repository with a front page and a list of books.
- **Book**: a self-contained unit of the collection, with its own front page, chapters and pages. The menu on the left shows the structure of one book.
- **Page**: a single Markdown file. It can be a chapter, a content page or auxiliary material.

## The smallest collection

```tree
my-books/
  package.json
  portal.config.ts
  content/
    books.md          # the front page and the list of books
    my-first-book/
      book.md         # the front page of the book
      01-intro.md
```

`portal.config.ts` gives the location of the content and the entry file:

```ts
export default {
  title: 'My books',
  contentRoot: './content',
  entrypoint: 'books.md'
};
```

In the frontmatter of `content/books.md` the `books` list names the books; its items are the front pages of the books. (The older name `courses` is still accepted; using both in one file is an error.)

```md
---
books:
  - "[[my-first-book/book.md]]"
  - "[[another-book/book.md]]"
---
# My books

Welcome.
```

`books` and the other reference lists (`children`, `sources`) are ordered lists of quoted wikilinks. The quotes are required, otherwise YAML would read the square brackets as a nested list. Paths are relative to the declaring document, and the `.md` extension may be omitted.

### The front page in several languages

The front page's title and text can be given in more than one language. Name the language of `books.md` in its frontmatter, and put the other versions next to it, with the language code in the file name:

```tree
content/
  books.md          # language: en, the list of books, the English text
  books.hu.md       # the Hungarian text
```

```md
---
language: en
books:
  - "[[my-first-book/book.md]]"
---
# My books

Welcome.
```

```md
---
title: Könyveim
---
Üdvözöllek.
```

- A version is a whole page of its own: its title (`title`, or the first heading) and any Markdown. The list of books, `branding`, `theme` and `analytics` stay in `books.md`; in a version they are an error.
- The code is two letters, with a region if needed: `hu`, `pt-BR`.
- The reader sees the version in the browser's language; when there is none, the text of `books.md`. The language buttons next to the number of books switch the text too, and the site remembers the choice. They also filter the books; a language that no book has leaves every book in the list.
- The interface (search, buttons, labels) follows the same choice. It is available in English and Hungarian; in any other language it is English.
- Without `language` in `books.md` the versions are not read, and the build warns about them.

### A ready-made starting point

The quickest start is the [`bookmd-starter`](https://github.com/atom-forge/bookmd-starter) template repository: a working collection with a sample book and the publishing workflow. The steps are in the [publishing guide](deploy-a-book.md).

### Good to know

- The entry file of the collection (`books.md` here) is set in `portal.config.ts`. The catalogue is shown at `/`.
- The content root may contain symlinks, for example to an external notes folder. A path that leaves the root with `../` is still an error.
- Running the engine locally requires Bun 1.4+ and Node 22.12+. The GitHub Pages workflow installs them itself, so you need nothing on your own machine to publish.

## Previewing your book locally

You can check how a book looks **without installing anything and without a repository**. Every BookMD site has a preview page at `/@dev`, for example [atom-forge.github.io/@dev/](https://atom-forge.github.io/@dev/):

1. Open the preview page in a desktop **Chrome or Edge** (the browser must offer folder access; it works on HTTPS and on localhost).
2. Press **Open book folder**, choose **the folder of your book**, the one that contains its `book.md`, and allow read access.
3. Pick the entry file. `book.md`, `course.md`, `index.md` and `readme.md` are highlighted, and the best match is preselected; you always confirm the choice.
4. Read the book as readers will see it: menu, chapters, numbering, formulas, callouts, embedded videos and figures.

After you edit a file, press **Reload** in the bar above the preview to see the change. **Entry file** and **Folder** in the same bar switch to another entry file or folder. If the browser is reloaded, the preview restores the folder and the page; if Chrome no longer grants access, press "Continue with this folder".

What to expect:

- Your files are read in the browser only. Nothing is uploaded and nothing is written.
- Broken links and missing images do not stop the preview. They are listed as diagnostics, so you can fix them before publishing.
- Hidden folders and `node_modules` are skipped; at most 20,000 files are listed, and Markdown files over 5 MB are rejected.
- The preview shows one book. The collection around it (the catalogue and other books) is not part of it.

The preview is for writing. When the book is ready, [publish it](deploy-a-book.md).

## Structure and hierarchy

There is no central tree, and no `tree` or `series` field. Every document declares its direct subpages with its own optional `children` list. Paths are always relative to the declaring file. Every child can have its own `children` and `sources` lists.

```md
---
children:
  - "[[web-as-a-platform.md]]"
  - "[Web evolution](web-evolution.md)"
---
# 01 – Introduction

Weekly introduction.
```

A wikilink without a title uses the title of the target (see below); for a custom title use a Markdown link. The items of `children` are quoted links; a plain path is not allowed. The order of the lists gives the menu order and the previous/next navigation between direct siblings. A parent is not part of its own child list. `children` does not concatenate the content of documents.

A document can have one hierarchical parent. A repeated child, several parents or a hierarchy cycle is a build error. The old `series` and `tree` fields are errors; rewrite them as `children`. `***` is a plain Markdown divider with no navigation role.

### Children from a folder

Instead of listing `children`, put the subpages in a folder next to the document, named like the document without `.md`:

```tree
algebra.md           # the parent
algebra/
  01-sets.md         # children, in natural file-name order
  02-functions.md
  10-limits.md
```

Only the `.md` files directly inside the folder are children. A subfolder contributes its pages only through a document with the same name (`algebra/02-functions.md` + `algebra/02-functions/...`). If the document has a `children` field in its frontmatter, even an empty one, the folder is ignored completely. A file claimed both by a folder and by another document's `children` is a repeated child, which is a build error. Files that are not claimed stay outside the tree, reachable only by links.

### Page titles

The title of a page comes from, in this order: the title in the parent's `children` link, the `title` frontmatter field, the first heading of the shallowest level in the document (an H2 is used when there is no H1), and finally the file name. A book's name works the same way with `name` instead of `title`.

### Chapters and numbering

The `type` field determines how a page is numbered:

- `type: chapter`: a numbered chapter; its descendants inherit the number prefix.
- `type: content`: a numbered content page within the nearest chapter.
- The pages below a numbered page (a chapter or a content page) are numbered below it: under `1.2` come `1.2.1`, `1.2.2`, and so on, down to any depth.
- Any other or missing `type`: unnumbered auxiliary material that consumes no number.

The declared `children` order determines traversal and numbering. Each book starts its own numbering; nested chapters extend the prefix. File names have no numbering requirement, and a `chapter` frontmatter field is ignored.

### Sources: composing a page from several files

After the document's own content, the files in `sources` appear in order:

```md
---
sources:
  - "[[01/overview.md]]"
  - "[[02/overview.md]]"
---
# Syllabus

Introduction of the book.
```

Sources can add further sources. Every link and image in a source is relative to its own file. Circular concatenation is a build error; repeated heading ids get a unique suffix. `sources` on its own does not create a numbered page.

### Links

The system follows local Markdown links and processes cycles once. Other links in documents do not change the breadcrumb tree. A document outside the tree gets the breadcrumb of the last visited branch of the book, with an icon marking its own title. Opened directly, it starts from the root of the book. A path that leaves the content root is a build error.

### How it is displayed

Inside a book, a recursive book tree is shown on the left from 900 px, and from 1280 px a table of contents built from the headings of the current document is shown on the right ("On this page"). Exactly one branch path is open: the whole row is a native link that navigates and opens the selected path. The breadcrumb shows the ancestors, the direct parent and the current document separately. Below 900 px a hamburger opens a navigation panel and the table of contents is hidden.

## Metadata

### Book data

The frontmatter of the front page of a book (`book.md`) holds the data of the book:

```md
---
title: Web Programming 1
author: [Elvis, Jane Doe]
released: 2026-10
copyright: © 2026 Elvis
license: CC BY-SA 4.0
language: en
tags: [web, programming]
intro: How the web works.
image: cover.webp
color: "#1b2350"
children:
  - "[Syllabus](syllabus.md)"
  - "[[01/overview.md]]"
  - "[[02/overview.md]]"
---
# Web Programming 1

Book introduction.
```

The catalogue and the front page of the book use the same data. `language` is required; it is not a separate language entry point. The name of the book is its `title`; without one the first H1 is used. (`name` is the older key for the same thing: it is used only when there is no `title`.) The subtitle (`subtitle`, a second line under the name in the catalogue and the header), the author (`author`: one name or a list of names), the release date (`released`: a year, a month or a day, as `2026`, `2026-10` or `2026-10-15`), the copyright (`copyright`, free text such as `© 2026 AtomForge`), the license (`license`, for example `CC BY-SA 4.0`), tags, short introduction (`intro`), the cover image (`image`, shown at 3:4) and the cover colour (`color`, a hex colour such as `"#1b2350"`, used when there is no image; without one a colour is drawn from the title) are optional. The `intro` is plain text, or a single quoted wikilink to a Markdown file (`intro: "[[about.md]]"`): then the text of that file is used, without headings, formatting and frontmatter, shortened to 600 characters. The catalogue shows the books as covers; a "Filters" button opens the filter panel above them: the languages, the authors, the tags of the books and the tags of their pages ("Topics") as buttons that you switch on and off. Inside the language and the author group a book needs **any** of the selected options; inside the tags and topics group it needs **all** of them; the groups are combined with **and**. Each button shows how many books it leaves, and the choice is kept in the address (`?lang=hu&tag=web`) so that a filtered list can be shared. The full text of every page is searchable from the header (or with `/` and Ctrl/Cmd+K): the build writes a [Pagefind](https://pagefind.app) index into `pagefind/`; the development server has no index.

The old `instructor` field and the book `year` field are build errors. Besides its own tags, the search of the catalogue also covers the tags of every page belonging to the book, de-duplicated regardless of case, accents and whitespace.

### The collection's own look

The entry file of the collection can give the site its own look with `theme`:

```md
---
branding: University of Pécs
theme:
  font: Source Sans 3        # any Google Fonts family
  accent: "#0f766e"          # buttons, links, highlights
  logo: logo.svg             # next to this file, or an https address; replaces the BookMD logo
  footer:
    bookmd: false            # hides "Built with BookMD"
    text: © 2026 University of Pécs
    links:
      - { label: Contact, url: "mailto:info@example.com" }
---
```

Every key is optional. The font is copied into the site when it is built, so the readers' browsers do not ask Google for it (the local preview loads it from Google Fonts); if it cannot be fetched the build warns and uses the default faces. The accent colour also colours the diagrams and the share images; a collection that hides the BookMD line has no BookMD mark on its share images either. A collection published through the BookMD registry gets these settings from the registry (its Pro plan), which writes them into the file.

### Visitor statistics

The entry file of the collection can name the owner's own account at one statistics service with `analytics`. Without it the site loads no statistics at all.

```yaml
analytics:
  google: G-AB12CD34EF       # Google Analytics 4: the measurement ID of the web data stream
```

```yaml
analytics:
  plausible: pa-AbC123       # the name in the address of the script Plausible gives you (…/js/pa-AbC123.js),
                             # or the site's domain with the older script (data-domain)
```

```yaml
analytics:
  umami: 1f0c3a52-7c1e-4b7e-9d53-0a2b4c6d8e10   # the website ID
  host: https://stats.example.com               # only for a self-hosted Umami or Plausible
```

Name exactly one service; anything else is a build error. Moving from page to page counts as a page view with each of them, changing the filters of the front page or jumping to a heading does not count with Plausible and Umami. Nothing is sent from the local preview or from `localhost`.

- **Google Analytics** stores cookies, so the reader is asked first, with an equally easy "Reject" and "Accept"; until they accept, nothing is downloaded from Google. The answer holds for a year. "Cookie settings" at the foot of every page brings the question back, and rejecting there stops the counting and removes the cookies. Keep "Page changes based on browser history events" on in the stream's enhanced measurement (it is on by default): the site itself reports only the first page of a visit, and this counts the later ones, so nothing is counted twice.
- **Plausible** and **Umami** store no cookies, so they start without a question.

The site's privacy notice stays the owner's task; the `theme`'s `footer` can link to it.

### Author and tags of a page

Any page can have the optional `author` and `tags` in its frontmatter:

```yaml
---
author: Jane Doe
tags:
  - usability
  - my own tag
---
```

The author and tags appear before the content of the page. Tags are free-form. These values are not inherited from the book, the parent chapter or `sources` files; a missing field shows no empty placeholder.

### Prerequisites and taught concepts

Any page can have the optional `requires` and `teaches` concept lists in its frontmatter:

```yaml
---
requires:
  - client–server model
teaches:
  - HTTP
  - HTTP method
---
```

- `requires`: concepts assumed to be known for understanding the page.
- `teaches`: concepts the page actually teaches.

The values are lists of non-empty strings; the build trims whitespace and drops duplicates. A wrong type is a build error, and the fields are not allowed under `resources`. A block at the bottom of the right-hand sidebar shows them ("Prerequisites (n)" and "Teaches (n)" lists); on narrow screens it appears at the end of the article. If neither field is set, the block is not shown. These values are not inherited either.

## Supported content

Supported: mathematical formulas, Mermaid diagrams, highlighted code blocks (including Svelte, as `svelte`), tables and charts made from data, 3D models, embedded videos, simulations, molecules and interactive math figures, and Obsidian callouts. Raw HTML does not reach the output.

### Formulas and diagrams

Formulas use LaTeX syntax: `$x^2$` gives an inline formula, `$$E = mc^2$$` a display formula. Chemical formulas, equations and units use `\ce{…}` and `\pu{…}` inside a formula (the [mhchem](https://mhchem.github.io/MathJax-mhchem/) notation):

```md
$\ce{H2O}$   $\ce{Fe^{3+}}$   $\ce{2H2 + O2 -> 2H2O}$   $$\ce{CO2 + H2O <=> H2CO3}$$   $\pu{12.5 kJ mol-1}$
```

Diagrams are written in a code block with the language `mermaid`:

````md
```mermaid
graph TD; A-->B
```
````

### Code from a file

A fenced code block shows the text of a source file when its first line names it with `file=`. The code lives in a real file, where it can be run and tested, and the book never drifts away from it:

````md
```ts file=examples/server.ts
```

```ts file=examples/server.ts lines=10-20
```

```file=examples/server.ts lines=5-
```
````

- The path is relative to the Markdown file, and the file must be inside the book's folder. Quote a path with spaces: `file="my example.ts"`.
- `lines=` is optional: `10-20` (inclusive, counting from 1), `5` (one line) or `5-` (to the end). A range outside the file is a build error.
- The language after the backticks sets the highlighting. Without one, the file extension is used (`.ts` → `ts`).
- Anything written inside the block is replaced by the file. On GitHub the block appears empty.
- The text is shown as code and is also searched. A file over 200 KB, or a missing file, is a build error (a diagnostic in the local preview).

If you write in Obsidian with a code-embedding plugin, the syntax of two popular ones works as well, so the same source shows the code in both places:

````md
```embed-ts
PATH: "examples/server.ts"
LINES: "10-20"
TITLE: "Server"
```

```codefile examples/server.ts:10-20
```
````

- `embed-<language>` is the syntax of [Embed Code File](https://github.com/almariah/embed-code-file): `PATH:` is required, `LINES:` is optional (`10-20`, `5` or `5-`), and `TITLE:` is accepted and ignored. A `vault://` path starts at the root of the book (the Obsidian vault of the book), not at the page. A remote address is not supported.
- `codefile <path>[:lines]` is the syntax of [Code File Embed](https://www.obsidianstats.com/plugins/codefile); the language comes from the file extension.
- All three spellings have the same rules: the file stays inside the book, the size limit is 200 KB, and a block that does not name a file is left as it is.

### File structures

A code block with the language `tree` is shown as a file structure with folder and file icons:

````md
```tree
my-books/
  package.json     # the project
  content/
    books.md
    **01-intro.md**  # the file to look at
    ...
```
````

- The nesting follows the **indentation**. A trailing `/` marks a folder (a line with children is a folder anyway).
- `# text` after the name is a comment. `**name**` highlights an entry, and `...` stands for more files.
- The output of the `tree` command, with its `├──` and `│` lines, can be pasted as it is.
- Icons follow the file extension (code, text, image, archive, data and configuration files; anything else gets a plain file icon).
- On GitHub and in Obsidian the block is an ordinary code block, which reads just as well. The structure is hand-written: it does not read the real folder.

### Tables and charts from data

A page can hold data and show it as a table, as a chart or as a single number in the text. The data is written once; change it, and everything that shows it follows.

**The data** is a `csv` or `json` block with a name, or a file of the book. Neither shows anything by itself:

````md
```csv sales
month,shop,income,cost
2026-01,Pécs,120,80
2026-01,Győr,95,70
2026-02,Pécs,140,90
```

![data:results](data/results.csv)
````

**The views** use the same words, so a chart becomes a table by changing the word after the backticks:

````md
```chart
data: sales
x: month
y: sum(income) as Income
color: shop
```

```table
data: sales
x: shop
y: sum(income) as Income
sort: -Income
```

The total is {{sales: sum(income)}}.
````

| Word | Meaning |
|---|---|
| `data` | the name of the data; not needed when the file has a single one. `data: sales + costs` joins two or more |
| `on` | the columns that match the joined data: `on: month, shop`, or `on: shop = store` when the names differ |
| `x`, `y` | the columns of a chart; `y` may be several, separated by commas |
| `color` | a column that splits a chart into series (at most 8) |
| `columns` | the columns of a table, for example `columns: shop, income`; without it, all of them |
| `where` | only these rows: `where: shop = Pécs and income > 100` (`=`, `!=`, `<`, `>`, `<=`, `>=`), joined by `and`, `or` and brackets, see below |
| `rows` | only these rows by number, before `where`: `4-10`, `4-` or `last 5`; the first row under the names is 1 |
| `sort` | the order: `sort: income`, or `sort: -income` for the largest first |
| `top` | how many rows to show |
| `type` | the kind of chart: `line`, `bar`, `pie` or `scatter`. Without it, dates and numbers on `x` give a line, texts give bars |

- **Functions:** `sum`, `avg`, `median`, `mode`, `min`, `max`, `count`, `first` and `last`. With a function in it, a view is grouped by its other columns. Empty cells are left out. `as` gives a column a name to show. A name with a comma in it goes between double quotes.
- **Filters:** `where: month >= 2026-02 and (shop = Pécs or shop = Győr)`. `and` binds tighter than `or`; several `where` lines must all be true. A name or a value that has `and`, `or` or an unpaired bracket in it goes between double quotes: `shop = "Trial and Error"`.
- **Joined data:** `data: sales + costs` puts the matching rows of the sources side by side. Without `on` they are matched by the columns of the same name, capitals do not matter. A row that has no pair in every source is left out. For a row of the first source there may be one row in the others, so the one with more rows comes first: `sales + shops`, not the other way round. A column that more sources have is written with the name of its source: `y: sales.total, costs.total`. A number in the text takes a single source.
- **A number in the text** is `{{name: function(column)}}`, or `{{function(column)}}` when the file has a single data. Anything else between double braces stays as it is, and so does everything in code.
- **Files** are CSV (separated by commas, semicolons or tabs, with decimal points or commas) or JSON, in UTF-8; in Excel, save as "CSV UTF-8". To take one table out of a sheet, give its cells: `![data:results](data/results.csv#range=B4:E10)`; the first row has the names, and `B4:E` goes to the last row. In a JSON, `#daily` or `#data/items` is the place of the table; without it, the first one found is used.
- The names belong to the file they are in: another page, also an embedded one, does not see them.
- A table without `top` or an end in `rows` stops at 12 rows and says how many are left out.
- Numbers and dates are written in the language of the book. A time is shown as it is in the data, without converting time zones.
- The build works out the tables, the numbers and the charts, so they do not need the data file later; tables and numbers are found by the search too, and a chart carries its numbers as a table for screen readers.
- **Mistakes stop the build:** an unknown column, a missing file or a line that cannot be understood is an error that names the page and lists the columns there are.
- The data is part of the book: an address on another site cannot be a source. When the data changes, publish the book again.
- A `csv` or `json` block without a name, or with a name that nothing shows, stays a code block. `chart` and `table` blocks need no name.

### 3D models

A `.glb` or `.stl` file is written like an image, and the reader can turn and zoom it:

```md
![The heart](models/heart.glb)

![The bracket to print](models/bracket.stl)
```

The text describes the model for screen readers, and is the link to the file where scripts do not run. An `.stl` file, the usual one for 3D printing, has only a shape, so it is shown in one neutral colour, standing on its base as on the printer. For colours and textures use `.glb`. A `.gltf` or `.obj` file keeps its colours, textures or shapes in other files, so it is a build error: export it as `.glb` (Blender and most 3D programs can). The viewer (about 1 MB) is loaded only on a page with a model, when the reader gets near it. For a model with Draco or KTX2 compression the reader's browser also loads the unpacker from Google (`gstatic.com`); export without compression to avoid it.

### Embedding video, interactive math, simulations and molecules

External content is embedded in the page (as an iframe) when you put its address in **double square brackets**. Write it in a paragraph of its own:

```md
[[https://youtu.be/dQw4w9WgXcQ]]

[[https://www.desmos.com/calculator/abcdefghij]]

[[https://www.geogebra.org/m/RHYH3UQ8]]

[[https://phet.colorado.edu/en/simulations/ph-scale]]

[[https://pubchem.ncbi.nlm.nih.gov/compound/2519]]

[[https://www.rcsb.org/structure/4HHB]]
```

Supported services and address forms:

| Service | Accepted address |
|---|---|
| YouTube | `https://youtu.be/<id>`, `https://www.youtube.com/watch?v=<id>`, `…/embed/<id>`, `…/shorts/<id>` (the id is 11 characters) |
| Desmos | `https://www.desmos.com/calculator/<id>` |
| Desmos 3D | `https://www.desmos.com/3d/<id>` |
| GeoGebra | `https://www.geogebra.org/m/<id>` |
| PhET simulation | `https://phet.colorado.edu/<language>/simulations/<name>`; it opens in the language of the address, or in English when it has no translation |
| Molecule (PubChem) | `https://pubchem.ncbi.nlm.nih.gov/compound/<number>`, or with a name (`…/compound/Caffeine`); the number is safer |
| Protein (RCSB PDB) | `https://www.rcsb.org/structure/<id>` |

- YouTube videos load from the privacy-enhanced `youtube-nocookie.com` domain.
- Figures are edited and shared on the service's own site; paste the share address to embed them. Embedded Desmos and GeoGebra figures are interactive.
- Molecules and proteins can be turned; they are shown by the [Mol\*](https://molstar.org) viewer, on its own white background. A molecule needs a 3D structure on PubChem, which very large and ionic ones do not have.
- **Terms of use:** these services are free for non-commercial teaching. PhET and GeoGebra ask for a licence for commercial use, which may include a site with advertisements or a paid course. If yours is one, check their terms before publishing.
- **Only the `[[…]]` form embeds.** A plain Markdown link (`[Video](https://youtu.be/…)`), an inline link and a bare address in text stay ordinary links.
- Another service, another address form (for example extra path parts on a GeoGebra address), a malformed host or one that merely resembles the service (such as `desmos.com.evil.test`), and an address containing a user name are not embedded; they also stay ordinary links.
- The iframe loads lazily, and only the services above can be loaded this way. Embedding arbitrary external pages is not supported.

### Obsidian callouts

```md
> [!note] Note
> The content supports **Markdown** formatting and local links.

> [!tip]+ Open by default
> Collapsible content.

> [!warning]- Closed by default
> Can be opened by click or keyboard.
```

Types: `note`, `abstract`, `info`, `todo`, `tip`, `success`, `question`, `warning`, `failure`, `danger`, `bug`, `example`, `quote`. Obsidian aliases work too (`summary`, `tldr`, `hint`, `important`, `check`, `done`, `help`, `faq`, `caution`, `attention`, `fail`, `missing`, `error`, `cite`). The type is case-insensitive; an unknown type is shown as `note`.

A custom title, no title, a title only, and nested callouts are supported. Inner Markdown, images, formulas and code blocks get the usual processing. The `+` and `-` variants use the native HTML `details` element and work without JavaScript. Syntax: [Obsidian callouts](https://obsidian.md/help/callouts).

### Wikilinks

In the body, the wikilinks `[[document.md]]`, `[[document]]` and `[[document#heading|Custom title]]` are followed and rendered. Without a title, the title of the document is used (see page titles). Wikilinks in code blocks and inline code stay as text. Links in the body do not change the navigation tree. `![[...]]` embeds content, see [Embedding pages and images](#embedding-pages-and-images).

### Embedding pages and images

`![[...]]` (Obsidian's embed syntax) puts the content of another file **where you write it**, which makes it a more flexible alternative to `sources`:

```md
![[shared/prerequisites]]

![[shared/glossary#Latency]]

![[diagram.png]]  ![[diagram.png|300]]  ![[diagram.png|The architecture]]
```

- **A Markdown file**, alone in its paragraph: its body replaces the line. `![[note#Heading]]` embeds only that section: the heading and everything up to the next heading of the same or a higher level. Block references (`#^id`) are not supported.
- The embedded file's frontmatter is ignored (it does not set the title, type or children), but its own `sources` are appended after it and it can embed further files. A circular embed is a build error.
- Links, images and embeds in an embedded file are relative to **that file**, as with `sources`. The files stay inside the book's folder.
- The text of an embedded file is part of the page for searching, and its headings appear in "On this page"; repeated heading ids get a unique suffix.
- **A picture**, anywhere in a paragraph: `![[img.png]]` is an image; after the bar come a width in pixels (`|300`, or `|300x200`) or an alt text (`|The architecture`).
- An embedded file does not become a page of its own, unless it is also listed in `children` or linked.

### Images and downloads

Images and files that a page links to (`![alt](img/chart.png)`, `[slides](slides.pdf)`) are copied into the site; the link is rewritten, so the original location does not matter. A file must be inside the book's folder. The copy keeps its file name (`/content-assets/<hash>/slides.pdf`), so a download is saved under the name you gave it.

A link to a `.md` file is a page of the book. To offer a Markdown file (or any file) **as it is**, end the link with `#!download`. It works in both link forms:

```md
[LLM notes](docs/llm.md#!download)

[[docs/llm#!download|LLM notes]]
```

- The file is not rendered, searched or added to the navigation, and the browser saves it under its own name. Without a link text (`[[docs/llm#!download]]`) the file name is the text.
- The fragment `#!download` cannot clash with a heading: heading ids never contain `!`. On GitHub and in Obsidian the same links still open the file.
- A file with another extension (`slides.pdf`, `llms.txt`) is copied and linked even without it; `#!download` makes the browser save it instead of opening it.

A build warns about a file of 25 MB or more, and when all the files together reach 500 MB (GitHub Pages: 100 MB per file, 1 GB per site).

## URLs and the error page

The catalogue is available at `/`. `web-programming-1/book.md` (or `course.md`) is served at `/web-programming-1/`, and other Markdown files at the address matching their path. There is no global language or `/portal` prefix.

The `build/` folder is static output. URLs start from the root; if the collection lives in a subdirectory (for example on a GitHub project page), the `BASE_PATH` environment variable gives the prefix, see the [publishing guide](deploy-a-book.md). The build also draws a share image (1200×630, `og/`) for the collection and for every book, and writes `pagefind/`, the search index. The pages link the share image only when the build knows the public address of the site: `SITE_URL` (or `siteUrl` in `portal.config.ts`), for example `https://example.github.io/books`.

### Wrong URLs

A wrong URL shows the list of books with a short "Page not found. Choose a course below." notice. The build prerenders the error catalogue and also saves it as `build/404.html`; GitHub Pages serves it with an HTTP 404 status. The book cards are in the HTML even without JavaScript. The URL stays as it is; there is no redirect.
