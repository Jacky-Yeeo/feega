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
    height: 100vh;
    background: #fff;
    color: var(--ui-text);
    font-family: system-ui, sans-serif;
  }
</style>
