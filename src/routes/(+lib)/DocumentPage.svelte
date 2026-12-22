<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { base } from '$app/paths';
  import { getThemeManager } from '@atom-forge/ui';
  import Article from './DocumentPage/Article.svelte';
  import type { PortalPageData } from '$lib/portal-page';
  import BookHome from './DocumentPage/BookHome.svelte';
  import VersionPicker from './DocumentPage/VersionPicker.svelte';
  import CourseCatalog from './DocumentPage/CourseCatalog.svelte';
  import CourseNavigation from './DocumentPage/CourseNavigation.svelte';
  import DocumentBreadcrumb from './DocumentPage/DocumentBreadcrumb.svelte';
  import ReadingNavigation from './DocumentPage/ReadingNavigation.svelte';
  import DocumentMetadata from './DocumentPage/DocumentMetadata.svelte';
  import PageConcepts from './DocumentPage/PageConcepts.svelte';
  import TableOfContents from './DocumentPage/TableOfContents.svelte';
  import Analytics from './Analytics.svelte';
  import SiteHeader from './SiteHeader.svelte';
  import SiteFooter from './SiteFooter.svelte';
  import { BoxMorph, LET_GO } from './box-morph.svelte';
  import SearchDialog from './SearchDialog.svelte';
  import SiteIcon from './SiteIcon.svelte';
  import ThemeStyle from './ThemeStyle.svelte';
  import { publishedHref } from './page-href';
  import { labelsFor, provideLabels } from './labels';
  import { languageKey, reader, savedLanguage, saveLanguage } from './reader-language.svelte';
  import { chooseLanguage } from '$lib/language';

  // Every page of the site: the collection's front page, a book's start page, and a reading page.
  // `measured`: false in the browser preview, whose readers are its authors.
  let { data, measured = true }: { data: PortalPageData; measured?: boolean } = $props();
  const theme = getThemeManager();
  let navigation = $state<CourseNavigation>();
  let search = $state<SearchDialog>();
  let analytics = $state<Analytics>();
  let mounted = $state(false);
  // the front page: the bar and the introduction are one box; scrolling, the introduction slides in behind the bar, and
  // once it is gone the bar floats alone as on the other pages
  let scrolled = $state(0);
  let introHeight = $state(0);
  // the introduction starts 1px under the bar's edge
  const introLeft = $derived(introHeight - 1 - scrolled);
  const attached = $derived(data.page.slug === '' && (!introHeight || introLeft > LET_GO));
  const morph = new BoxMorph(() => (attached ? introLeft : 0));
  $effect.pre(() => {
    const now = data.page.slug === '' && introHeight ? attached : null;
    untrack(() => morph.set(now));
  });
  let contextSlug = $state('');
  onMount(() => {
    mounted = true;
    if (data.languages.length > 1) {
      const asked = data.page.slug === '' ? new URLSearchParams(location.search).getAll('lang').at(-1) : null;
      if (asked || !reader.language) reader.language = chooseLanguage(data.languages, [asked, reader.language, savedLanguage(), ...navigator.languages]);
    }
    document.documentElement.classList.remove('choosing-language');
  });
  // The front page's text and the interface are in the reader's language, else in the collection's own.
  const language = $derived(data.languages.find(item => item === reader.language) ?? data.languages[0] ?? null);
  const labels = $derived(labelsFor(language));
  provideLabels({ get t() { return labels; } });
  const text = $derived(data.page.translations?.find(item => item.language === language) ?? { title: data.page.title, html: data.articleHtml });
  // Runs before the first paint: when another text than the prerendered one will be shown, the text waits for it.
  const waiting = $derived(`<script>try{var l=${JSON.stringify(data.languages)},p=function(x){return x.toLowerCase().split('-')[0]},w=[new URLSearchParams(location.search).getAll('lang').pop(),localStorage.getItem(${JSON.stringify(languageKey)})].concat(navigator.languages).filter(function(x){return x&&l.some(function(y){return p(x)===p(y)})})[0];if(w&&p(w)!==p(l[0]))document.documentElement.classList.add('choosing-language')}catch(e){}<\/script>`);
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
  // an older version kept in the version archive: readable, but left out of the search
  const archived = $derived(Boolean(data.course?.archiveOf));
  // an open book is searched alone (an older version: through its current one), the front page searches every book
  const searchedBook = $derived(data.course ? { slug: data.course.archiveOf || data.course.slug, name: data.course.name } : null);
  // Share data (Open Graph): the image of the collection or of the book, drawn by the build; absolute addresses need
  // the site's public address, so without one there is no image and no canonical address.
  const site = __BOOKMD_SITE_URL__;
  const description = $derived(((bookHome && data.course?.intro) || (front ? data.page.text.slice(data.page.title.length) : data.page.text)).trim().slice(0, 200));
  const shareImage = $derived(site ? `${site}/og/${data.course?.slug || 'index'}.png` : '');
  const shareUrl = $derived(site ? `${site}${publishedHref(data.page.slug).slice(base.length)}` : '');
  const chapters = $derived(data.course ? data.courseTree.filter(item => item.parent === data.course!.slug) : []);
</script>

<svelte:head>
  <title>{text.title} · {data.branding || 'BookMD'}</title>
  <meta name="description" content={description} />
  <meta property="og:type" content={front ? 'website' : 'article'} />
  <meta property="og:title" content={data.page.title} />
  <meta property="og:description" content={description} />
  <meta property="og:site_name" content={data.branding || 'BookMD'} />
  {#if data.theme.accent}<meta name="theme-color" content={data.theme.accent} />{/if}
  {#if shareUrl}<meta property="og:url" content={shareUrl} /><link rel="canonical" href={shareUrl} />{/if}
  {#if shareImage}
    <meta property="og:image" content={shareImage} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content={data.course?.name ?? data.page.title} />
  {/if}
  <meta name="twitter:card" content={shareImage ? 'summary_large_image' : 'summary'} />
  {#if front && data.languages.length > 1}{@html waiting}{/if}
</svelte:head>

<a class="bg-canvas fixed -top-20 left-5 z-[100] rounded-xl p-3 focus:top-2.5" href="#main">{labels.skip}</a>
<SiteIcon/>
<ThemeStyle theme={data.theme}/>
<svelte:window bind:scrollY={scrolled}/>
<SearchDialog bind:this={search} book={searchedBook} courses={data.courses}/>

<!-- at least as tall as the window, so the footer is at the bottom of a short page too -->
<div class="flex min-h-dvh flex-col" lang={language ?? undefined}>
  <SiteHeader {attached} {morph} branding={data.branding} logo={data.theme.logo} course={data.course} onmenu={() => navigation?.show()} onsearch={() => search?.open()}/>
  <div class="grow">
    {#if front}
      <main id="main" tabindex="-1" class="mx-auto w-full max-w-[90rem] outline-none">
        <CourseCatalog {scrolled} {attached} {morph} bind:height={introHeight} title={text.title} html={text.html} dark={theme.dark} courses={data.courses} languages={data.languages} {language} onlanguage={saveLanguage}/>
      </main>
    {:else}
      <div class="mx-auto grid w-full max-w-[90rem] gap-x-10 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)_14rem]">
        {#if data.course}
          <div class="lg:mt-6 lg:ml-6">
            <CourseNavigation bind:this={navigation} items={data.courseTree} courseSlug={data.course.slug} courseName={data.course.name} activeSlug={data.page.slug} contextSlug={navigationContext}/>
          </div>
        {/if}
        <main id="main" tabindex="-1" class="mx-5 mt-8 min-w-0 outline-none sm:mx-8 lg:ml-0 xl:mr-0 {data.course ? '' : 'lg:col-span-2 lg:ml-6 xl:col-span-2'}">
          <div class="mx-auto max-w-[54rem]">
            {#if bookHome && data.course}
              <BookHome course={data.course} {chapters} first={data.next}/>
              <article class="mt-12 w-full min-w-0 [&_.prose]:max-w-none" lang={data.course.language} data-pagefind-body={archived ? undefined : ''} data-pagefind-meta="book:{data.course.name}" data-pagefind-filter="book:{data.course.slug}">
                <h1 class="sr-only" data-pagefind-meta="title">{data.page.title}</h1>
                <Article html={data.articleHtml} dark={theme.dark} hideTitle/>
              </article>
            {:else}
              {#if data.course?.archiveOf}<VersionPicker course={data.course} select={false}/>{/if}
              <DocumentBreadcrumb page={data.page} path={displayedPath}/>
              <DocumentMetadata page={data.page} course={data.course}/>
              <article class="w-full min-w-0 [&_.prose]:max-w-none" lang={data.course?.language} data-pagefind-body={archived ? undefined : ''} data-pagefind-meta={data.course ? `book:${data.course.name}` : undefined} data-pagefind-filter={data.course ? `book:${data.course.slug}` : undefined}>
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
  </div>
  <SiteFooter footer={data.theme.footer} onstatistics={measured && data.analytics?.provider === 'google' ? () => analytics?.ask() : undefined}/>
  {#if measured && data.analytics}<Analytics bind:this={analytics} analytics={data.analytics} slug={data.page.slug}/>{/if}
</div>
