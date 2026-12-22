<script lang="ts">
  import DocumentPage from './DocumentPage.svelte';
  import catalog from '$lib/generated/catalog.json';
  import type { PortalPageData } from '$lib/portal-page';
  import { labelsFor } from './labels';
  import { defaultTheme } from '../../core/theme';
  let { status = 404 }: { status?: number } = $props();
  const title = (language?: string) => status === 404 ? labelsFor(language).notFound : labelsFor(language).wrong;
  const noted = (html: string, language?: string) => `<p role="status" class="mb-6 text-muted-contrast">${status === 404 ? labelsFor(language).notFoundHint : labelsFor(language).wrongHint}</p>${html}`;
  const own = catalog.languages?.[0];
  const data = $derived({
    page: { ...catalog.page, title: title(own), translations: catalog.page.translations?.map(item => ({ ...item, title: title(item.language), html: noted(item.html, item.language) })) },
    languages: catalog.languages ?? [],
    course: null,
    branding: catalog.branding || '',
    theme: catalog.theme ?? defaultTheme(),
    analytics: catalog.analytics ?? null,
    courseTree: [],
    courses: catalog.courses,
    titleHeading: null,
    articleHtml: noted(catalog.page.html, own),
    breadcrumb: [],
    treePaths: {},
    previous: null,
    next: null,
    previousFromParent: false,
    nextFromParent: false,
    nextToChild: false
  } satisfies PortalPageData);
</script>
<DocumentPage {data}/>
