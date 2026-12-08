<script lang="ts">
  import { _ } from 'svelte-i18n';
  import AppHead from '$lib/components/app/AppHead.svelte';
  import EnvVars from '$lib/components/app/EnvVars.svelte';

  let { data } = $props();
</script>

<svelte:head><title>{$_('app.env.title')} · {data.name} · Feega</title></svelte:head>

<div>
  <AppHead title={$_('app.env.title')} lead={data.name} />
  <EnvVars project={data.project} editor={data.editor} />
</div>
