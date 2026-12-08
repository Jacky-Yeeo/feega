<script lang="ts">
  type Props = { disabled: boolean; onschedule: (runAt: string) => void };

  let { disabled, onschedule }: Props = $props();

  let when = $state('');

  const ready = $derived(!disabled && when !== '');
  const schedule = () => onschedule(new Date(when).toISOString());
</script>

<div class="schedule">
  <input type="datetime-local" data-testid="schedule-at" aria-label="Publish at" bind:value={when} />
  <button type="button" data-action="schedule" disabled={!ready} onclick={schedule}>Schedule</button>
</div>

<style>
  .schedule {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }

  input {
    flex: 1;
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }

  button {
    padding: 6px 12px;
    border: 1px solid var(--ui-divider);
    border-radius: var(--ui-radius-lg);
    background: transparent;
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
    cursor: pointer;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
