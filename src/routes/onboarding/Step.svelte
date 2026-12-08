<script lang="ts">
  import type { Snippet } from 'svelte';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import Wordmark from '$lib/components/app/Wordmark.svelte';

  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<main class="page">
  <div class="inner">
    <a class="lockup" href="/" aria-label="feega"><FeegaMark size={24} /><Wordmark /></a>
    <div class="card">
      <h1>{title}</h1>
      {@render children()}
    </div>
  </div>
</main>

<style>
  .page {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: var(--ui-space-8) var(--ui-space-4);
    box-sizing: border-box;
    background: var(--ui-app);
  }
  .inner {
    width: 100%;
    max-width: 480px;
  }
  .lockup {
    display: flex;
    width: fit-content;
    align-items: center;
    gap: var(--ui-space-2);
    margin: 0 auto var(--ui-space-6);
    text-decoration: none;
    line-height: 1;
    --wordmark-size: 22px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-6);
    padding: var(--ui-space-8);
    background: var(--ui-panel);
    border-radius: var(--ui-radius-lg);
    box-shadow: var(--ui-shadow-raised);
  }
  h1 {
    margin: 0;
    font-size: var(--ui-text-xl, 20px);
    font-weight: var(--ui-weight-medium);
    color: var(--ui-text);
    text-align: center;
  }
  @media (max-width: 480px) {
    .card {
      padding: var(--ui-space-6) var(--ui-space-4);
    }
  }
</style>
