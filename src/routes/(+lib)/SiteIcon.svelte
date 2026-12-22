<script lang="ts">
  import ico from '$lib/logo/favicon.ico?no-inline';
  import svg from '$lib/logo/favicon.svg?no-inline';
  import touch from '$lib/logo/apple-touch-icon.png?no-inline';
  // The icon on the browser's tab and on a phone's home screen: the two dots of BookMD's logo. The one place that names
  // it, for the day a collection can bring its own.
</script>

<svelte:head>
  <link rel="icon" href={ico} sizes="32x32" />
  <link rel="icon" href={svg} type="image/svg+xml" />
  <link rel="apple-touch-icon" href={touch} />
</svelte:head>
