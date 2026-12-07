<script lang="ts">
  import { Decision, type PublishPolicy } from '../host/content/publish-policy';
  import { policyRows } from './content-view';

  type Props = { policy: PublishPolicy; deploy: string; onchange: (policy: PublishPolicy) => void; ondeploy: (branch: string) => void };

  let { policy, deploy, onchange, ondeploy }: Props = $props();

  const rows = $derived(policyRows(policy));
  const CHOICES: { decision: Decision; label: string }[] = [
    { decision: Decision.Auto, label: 'Goes live' },
    { decision: Decision.Approval, label: 'Needs approval' }
  ];
</script>

<details class="settings" data-testid="publish-settings">
  <summary>Publishing rules</summary>
  <p class="lead">What your client can publish without you.</p>
  <ul>
    {#each rows as row (row.kind)}
      <li data-kind={row.kind}>
        <div class="what">
          <strong>{row.label}</strong>
          <span>{row.hint}</span>
        </div>
        <div class="choice" role="radiogroup" aria-label={row.label}>
          {#each CHOICES as choice (choice.decision)}
            <button type="button" role="radio" aria-checked={row.decision === choice.decision} class:on={row.decision === choice.decision} data-decision={choice.decision} onclick={() => onchange({ ...policy, [row.kind]: choice.decision })}>{choice.label}</button>
          {/each}
        </div>
      </li>
    {/each}
  </ul>
  <label class="deploy">
    <span>Publishes to branch</span>
    <input type="text" value={deploy} data-testid="deploy-branch" onchange={(e) => ondeploy(e.currentTarget.value.trim())} />
  </label>
</details>

<style>
  .settings {
    padding: 10px 12px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  summary {
    font-size: var(--ui-text-sm);
    font-weight: 600;
    cursor: pointer;
  }

  .lead {
    margin: 6px 0 8px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  ul {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 4px;
  }

  .what {
    display: grid;
  }

  .what strong {
    font-size: var(--ui-text-sm);
  }

  .what span {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .choice {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
  }

  .choice button {
    height: 24px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    font-size: var(--ui-text-xs);
    cursor: pointer;
  }

  .choice button.on {
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font-weight: 600;
  }

  .deploy {
    display: grid;
    gap: 4px;
    margin-top: 10px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .deploy input {
    box-sizing: border-box;
    width: 100%;
    padding: 6px 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: var(--ui-panel);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-sm);
  }
</style>
