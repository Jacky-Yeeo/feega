<script lang="ts">
  import FunnelDetails from '$lib/components/admin/FunnelDetails.svelte';
  import Sankey from '$lib/components/admin/Sankey.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';
  import VisitFunnel from '$lib/components/admin/VisitFunnel.svelte';
  import UsageFilters from '$lib/components/admin/UsageFilters.svelte';
  import { Step } from '$lib/admin/funnel-steps';

  let { data } = $props();

  let selected = $state('');

  const funnel = $derived(data.funnel);
  const reach = (step: Step) => funnel.details[step]?.count ?? 0;
  const share = (step: Step) => (funnel.total === 0 ? '0%' : `${funnel.details[step]?.ofTotal ?? 0}%`);
  const fields = $derived([
    { name: 'surface', label: 'Surface', value: data.filters.surface, options: funnel.options.surface },
    { name: 'os', label: 'OS', value: data.filters.os, options: funnel.options.os },
    { name: 'framework', label: 'Framework', value: data.filters.framework, options: funnel.options.framework }
  ]);
</script>

<UsageFilters range={data.range} {fields} label="Funnel filters" />

<h2>From site visit to a week later</h2>
<VisitFunnel funnel={data.visitFunnel} />

<h2>Where installs go</h2>
<p class="measured">Installs whose first event falls in the range, followed through everything they did since. Height of a node is the number of installs.</p>

<div class="tiles">
  <Tile value={funnel.total} label="Installs" />
  <Tile value={share(Step.ProjectDetected)} label="Project detected" />
  <Tile value={share(Step.PreviewReady)} label="Preview ready" />
  <Tile value={share(Step.FirstEdit)} label="First edit" />
  <Tile value={reach(Step.Repeat)} label="Edited again or came back" />
</div>

{#if funnel.total === 0}
  <p class="empty">No installs in this range.</p>
{:else}
  <Sankey {funnel} bind:selected />
  <FunnelDetails detail={funnel.details[selected]} />
{/if}
