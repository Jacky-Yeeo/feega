<script lang="ts">
  import SourceBars from '$lib/components/admin/SourceBars.svelte';
  import Tile from '$lib/components/admin/Tile.svelte';

  let { data } = $props();

  const sources = $derived(data.sources);
  const installs = (lines: typeof sources.hosts) => lines.map((line) => ({ id: line.id, label: line.label, count: line.installs, active: line.active, share: line.share, rate: line.rate }));
  const sessions = $derived(sources.clients.map((line) => ({ id: line.id, label: line.label, count: line.sessions, active: null, share: line.share, rate: null })));
</script>

<div class="tiles">
  <Tile value={sources.installs} label="New installs" />
  <Tile value={sources.hosts.length + sources.launchers.length} label="Sources seen" />
  <Tile value={sources.sessions} label="MCP sessions" />
  <Tile value={sources.launches} label="Agent (MCP) launches" />
</div>

<h2>Editors</h2>
<SourceBars rows={installs(sources.hosts)} unit="Installs" empty="No editor installs in this range." />
<p class="note">The app the extension runs in, from its name and URL scheme. Activation is the share of new installs that made a first edit.</p>

<h2>Launched from</h2>
<SourceBars rows={installs(sources.launchers)} unit="Installs" empty="No terminal installs in this range." />
<p class="note">The agent or app that started npx feega or the desktop app. FEEGA_SOURCE, when set, wins over detection.</p>

<h2>MCP clients</h2>
<SourceBars rows={sessions} unit="Sessions" empty="No MCP sessions in this range." />
<p class="note">One session per initialize, from the remote server and from npx feega mcp. Remote sessions carry no install, so they have no activation.</p>
