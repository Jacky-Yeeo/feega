<script lang="ts">
  import { Grain, VISIT_STEPS, type Cell, type Period } from '$lib/admin/visit-funnel';

  type Funnel = Record<Grain, Period[]>;

  let { funnel }: { funnel: Funnel } = $props();

  const GRAINS = [
    { id: Grain.Day, label: 'Per day' },
    { id: Grain.Week, label: 'Per week' }
  ];
  const NOT_AVAILABLE = 'n/a';

  let grain = $state(Grain.Week);

  const periods = $derived([...funnel[grain]].reverse());
  const count = (cell: Cell) => (cell.count === null ? NOT_AVAILABLE : cell.count.toLocaleString('en'));
  const rate = (cell: Cell) => (cell.percent === null ? NOT_AVAILABLE : `${cell.percent}%`);
</script>

<div class="visit-funnel">
  <div class="grains" role="group" aria-label="Funnel grain">
    {#each GRAINS as option (option.id)}
      <button type="button" class:on={grain === option.id} aria-pressed={grain === option.id} onclick={() => (grain = option.id)}>{option.label}</button>
    {/each}
  </div>

  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th>{grain === Grain.Day ? 'Day' : 'Week of'}</th>
          {#each VISIT_STEPS as def (def.step)}<th>{def.label}</th>{/each}
          <th>Agent-only installs</th>
        </tr>
      </thead>
      <tbody>
        {#each periods as period (period.start)}
          <tr>
            <td>{period.start}</td>
            {#each VISIT_STEPS as def (def.step)}
              <td>
                {count(period.cells[def.step])}
                {#if def.from !== null}<span class="rate">{rate(period.cells[def.step])}</span>{/if}
              </td>
            {/each}
            <td>{period.agentOnly}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="note">Percent is the share of the step before. Visits are landing visitors. D7 counts first editors seen at least seven days after install, and only once they are that old.</p>
</div>

<style>
  .visit-funnel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-variant-numeric: tabular-nums;
  }

  .grains {
    display: flex;
    gap: 6px;
  }

  button {
    padding: 4px 12px;
    border: 1px solid var(--sx-line);
    border-radius: var(--sx-radius-xl);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  button.on {
    background: var(--fd-card);
  }

  .scroll {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  th,
  td {
    padding: 8px 12px;
    text-align: right;
    border-bottom: 1px solid var(--sx-line);
    white-space: nowrap;
  }

  th:first-child,
  td:first-child {
    text-align: left;
  }

  .rate {
    margin-left: 6px;
    opacity: 0.6;
  }

  .note {
    margin: 0;
    opacity: 0.6;
  }
</style>
