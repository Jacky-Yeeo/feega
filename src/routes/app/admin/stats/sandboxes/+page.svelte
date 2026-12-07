<script lang="ts">
  import { enhance } from '$app/forms';
  import type { AbuseView } from '$lib/server/admin/sandbox-abuse';

  type Form = { error?: string; email?: string | null; userId?: string } | null;

  let { data, form }: { data: { view: AbuseView | null }; form?: Form } = $props();

  const UNAVAILABLE = 'The sandbox tables are not in the database yet.';
  const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  const MICROS_PER_DOLLAR = 1_000_000;
  const dollars = (micros: number) => `$${(micros / MICROS_PER_DOLLAR).toFixed(2)}`;
  const SNAPSHOT_ALERT_GB = 5;
  const hours = (value: number) => value.toFixed(1);
</script>

{#if data.view}
  {@const stats = data.view.stats}
  {@const storage = data.view.snapshots}
  {#if storage.alert}
    <p class="note error" role="alert" data-testid="snapshot-alert">Snapshot storage is {storage.gigabytes.toFixed(1)} GB, over {SNAPSHOT_ALERT_GB} GB. Only the base snapshot should be kept.</p>
  {/if}
  <h2>Snapshot storage</h2>
  <div class="scroll"><table data-testid="sandbox-storage">
    <thead><tr><th>Live snapshots</th><th>GB</th><th>Estimated per month</th></tr></thead>
    <tbody>
      <tr><td>{storage.count}</td><td>{storage.gigabytes.toFixed(1)}</td><td>{dollars(storage.monthlyMicros)}</td></tr>
    </tbody>
  </table></div>
  <p class="note">Priced at $0.08 per GB-month, the Vercel Sandbox snapshot storage rate. The reaper deletes every snapshot but the base one.</p>

  <h2>Sandbox spend</h2>
  {#if stats.alert}
    <p class="note error" role="alert" data-testid="sandbox-alert">
      {#if stats.overTwoHours.length}{stats.overTwoHours.length} running over 2 h. {/if}{#if stats.stopFailed}{stats.stopFailed} would not stop. {/if}{#if stats.orphansToday}{stats.orphansToday} orphan{stats.orphansToday === 1 ? '' : 's'} stopped today.{/if}
    </p>
  {/if}
  <div class="scroll"><table data-testid="sandbox-spend">
    <thead><tr><th></th><th>Sandbox hours</th><th>Cost</th><th>Orphans stopped</th></tr></thead>
    <tbody>
      <tr><td>Today (UTC)</td><td>{hours(stats.today.hours)}</td><td>{dollars(stats.today.costMicros)}</td><td>{stats.orphansToday}</td></tr>
      <tr><td>Last 7 days</td><td>{hours(stats.week.hours)}</td><td>{dollars(stats.week.costMicros)}</td><td>{stats.orphansWeek}</td></tr>
    </tbody>
  </table></div>
  <p class="note">Cost is booked from provider sessions; a session still running is priced at the worst case. An orphan is a provider sandbox the ledger did not expect to be running.</p>

  {#if stats.overTwoHours.length}
    <h2>Running over 2 hours</h2>
    <div class="scroll"><table data-testid="sandbox-long">
      <thead><tr><th>Repo</th><th>Hours</th></tr></thead>
      <tbody>
        {#each stats.overTwoHours as one (one.id)}
          <tr><td>{one.repo}</td><td>{hours(one.hours)}</td></tr>
        {/each}
      </tbody>
    </table></div>
  {/if}

  <h2>Reaper actions</h2>
  <div class="scroll"><table data-testid="sandbox-actions">
    <thead><tr><th>When</th><th>Action</th><th>Sandbox</th><th>Why</th></tr></thead>
    <tbody>
      {#each stats.recent as one (one.id)}
        <tr><td>{stamp(one.atMs)}</td><td>{one.action}</td><td class="name">{one.providerName}</td><td>{one.reason}</td></tr>
      {:else}
        <tr><td colspan="4">The reaper has done nothing yet.</td></tr>
      {/each}
    </tbody>
  </table></div>

  <h2>Paused for review</h2>
  <div class="scroll"><table data-testid="sandbox-flags">
    <thead><tr><th>Since</th><th>Kind</th><th>Id</th><th>Why</th><th></th></tr></thead>
    <tbody>
      {#each data.view.flags as flag (flag.id)}
        <tr>
          <td>{stamp(flag.atMs)}</td>
          <td>{flag.subject}</td>
          <td class="name">{flag.who}</td>
          <td>{flag.reason}</td>
          <td>
            <form method="post" action="?/unpause" use:enhance>
              <input type="hidden" name="flag_id" value={flag.id} />
              <button type="submit" class="plain" aria-label="Unpause {flag.subject} {flag.who}">Unpause</button>
            </form>
          </td>
        </tr>
      {:else}
        <tr><td colspan="5">Nobody is paused.</td></tr>
      {/each}
    </tbody>
  </table></div>
  <p class="note">Flagged by the reaper when a user or an org passes the daily hours, opens or cost thresholds. New opens are refused until you unpause.</p>

  <h2>Last 50 sandboxes</h2>
  <div class="scroll"><table data-testid="sandbox-recent">
    <thead><tr><th>Opened</th><th>State</th><th>User</th><th>Org</th><th>Project</th><th>Repo</th><th></th></tr></thead>
    <tbody>
      {#each data.view.recent as row (row.id)}
        <tr>
          <td>{stamp(row.atMs)}</td>
          <td>{row.state}</td>
          <td class="name">{row.user}</td>
          <td class="name">{row.org}</td>
          <td class="name">{row.project}</td>
          <td>{row.repo}</td>
          <td>
            <form method="post" action="?/reveal" use:enhance>
              <input type="hidden" name="user_id" value={row.userId} />
              <button type="submit" class="plain" aria-label="Show the email of {row.user}">Who</button>
            </form>
          </td>
        </tr>
      {:else}
        <tr><td colspan="7">No sandbox opened yet.</td></tr>
      {/each}
    </tbody>
  </table></div>
  {#if form?.userId}
    <p class="note" data-testid="sandbox-who">{form.userId.slice(0, 8)}: {form.email ?? 'no account found'}</p>
  {/if}
  {#if form?.error}
    <p class="note error" role="alert">{form.error}</p>
  {/if}
{:else}
  <p class="note unavailable" data-testid="sandboxes-unavailable">{UNAVAILABLE}</p>
{/if}
