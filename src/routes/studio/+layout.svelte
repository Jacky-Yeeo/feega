<script lang="ts">
  import '@feega/cms-ui/tokens.css';

  let { children } = $props();
</script>

<svelte:head><title>Studio · Feega</title></svelte:head>

<div class="studio">{@render children()}</div>

<style>
  .studio {
    display: flex;
    flex-direction: column;
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--vscode-editor-background);
    color: var(--ui-text);
    font-family: -apple-system, system-ui, sans-serif;
    font-size: var(--ui-text-md);
  }
</style>
