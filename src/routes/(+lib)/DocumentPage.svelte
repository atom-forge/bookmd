<script lang="ts">
  import { onMount } from 'svelte';
  import { base } from '$app/paths';
  import { getThemeManager } from '@atom-forge/ui';
  import Article from './DocumentPage/Article.svelte';
  import type { PortalPageData } from '$lib/portal-page';
  import BookHome from './DocumentPage/BookHome.svelte';
  import CourseCatalog from './DocumentPage/CourseCatalog.svelte';
  import CourseNavigation from './DocumentPage/CourseNavigation.svelte';
  import DocumentBreadcrumb from './DocumentPage/DocumentBreadcrumb.svelte';
  import ReadingNavigation from './DocumentPage/ReadingNavigation.svelte';
  import DocumentMetadata from './DocumentPage/DocumentMetadata.svelte';
  import PageConcepts from './DocumentPage/PageConcepts.svelte';
  import TableOfContents from './DocumentPage/TableOfContents.svelte';
  import SiteHeader from './SiteHeader.svelte';
  import SiteFooter from './SiteFooter.svelte';
  import SearchDialog from './SearchDialog.svelte';

  // Every page of the site: the collection's front page, a book's start page, and a reading page.
  let { data }: { data: PortalPageData } = $props();
  const theme = getThemeManager();
  let navigation = $state<CourseNavigation>();
  let search = $state<SearchDialog>();
  let mounted = $state(false);
  let contextSlug = $state('');
  onMount(() => { mounted = true; });
  // A page outside the tree keeps the tree open where the reader came from.
  $effect(() => {
    if (!mounted) return;
    const key = `portal:tree-context:${base}`;
    if (data.page.inTree) {
      contextSlug = data.page.slug;
      try { sessionStorage.setItem(key, contextSlug); } catch {}
    } else {
      try { contextSlug = sessionStorage.getItem(key) || data.course?.slug || ''; } catch { contextSlug = ''; }
    }
  });
  const contextPath = $derived(Object.hasOwn(data.treePaths, contextSlug) ? data.treePaths[contextSlug] : data.breadcrumb);
  const displayedPath = $derived((data.page.inTree ? data.breadcrumb : contextPath).filter(item => item.slug !== ''));
  const navigationContext = $derived(data.page.inTree ? data.page.slug : displayedPath.at(-1)?.slug || data.course?.slug || '');
  const front = $derived(data.page.slug === '');
  const bookHome = $derived(data.course !== null && data.page.slug === data.course.slug);
  const chapters = $derived(data.course ? data.courseTree.filter(item => item.parent === data.course!.slug) : []);
</script>

<svelte:head>
  <title>{data.page.title} · BookMD</title>
  <meta name="description" content={(bookHome && data.course?.intro) || data.page.text.slice(0, 160)} />
</svelte:head>

<a class="bg-canvas fixed -top-20 left-5 z-[100] rounded-xl p-3 focus:top-2.5" href="#main">Skip to content</a>
<SiteHeader branding={data.branding} course={data.course} onmenu={() => navigation?.show()} onsearch={() => search?.open()}/>
<SearchDialog bind:this={search}/>

{#if front}
  <main id="main" tabindex="-1" class="mx-auto w-full max-w-[90rem] outline-none">
    <CourseCatalog title={data.page.title} html={data.articleHtml} dark={theme.dark} courses={data.courses}/>
  </main>
{:else}
  <div class="mx-auto grid w-full max-w-[90rem] gap-x-10 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_14rem]">
    {#if data.course}
      <div class="lg:mt-6 lg:ml-6">
        <CourseNavigation bind:this={navigation} items={data.courseTree} courseSlug={data.course.slug} courseName={data.course.name} activeSlug={data.page.slug} contextSlug={navigationContext}/>
      </div>
    {/if}
    <main id="main" tabindex="-1" class="mx-5 mt-8 min-w-0 outline-none sm:mx-8 lg:ml-0 xl:mr-0 {data.course ? '' : 'lg:col-span-2 lg:ml-6 xl:col-span-2'}">
      <div class="mx-auto max-w-[46rem]">
        {#if bookHome && data.course}
          <BookHome course={data.course} {chapters} first={data.next}/>
          <article class="mt-12 w-full min-w-0 [&_.prose]:max-w-none" lang={data.course.language} data-pagefind-body data-pagefind-meta="book:{data.course.name}">
            <h1 class="sr-only" data-pagefind-meta="title">{data.page.title}</h1>
            <Article html={data.articleHtml} dark={theme.dark} hideTitle/>
          </article>
        {:else}
          <DocumentBreadcrumb page={data.page} path={displayedPath}/>
          <DocumentMetadata page={data.page} course={data.course}/>
          <article class="w-full min-w-0 [&_.prose]:max-w-none" lang={data.course?.language} data-pagefind-body data-pagefind-meta={data.course ? `book:${data.course.name}` : undefined}>
            <Article html={data.articleHtml} dark={theme.dark}/>
          </article>
          <PageConcepts requires={data.page.requires} teaches={data.page.teaches} class="mt-10 xl:hidden"/>
        {/if}
        <ReadingNavigation previous={bookHome ? null : data.previous} next={data.next}/>
      </div>
    </main>
    <div class="mt-8 mr-6 max-xl:hidden">
      <TableOfContents headings={data.page.headings} requires={data.page.requires} teaches={data.page.teaches}/>
    </div>
  </div>
{/if}

<SiteFooter/>
