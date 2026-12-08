<script lang="ts">
  import { enhance } from '$app/forms';
  import { ROLE_LABEL as ORG_ROLE_LABEL, type OrgRole } from '$lib/org-roles';
  import Step from '../Step.svelte';

  let { data, form } = $props();

  const NEXT_COPY = 'continue';

  let emails = $state('');
  let sending = $state(false);
  let role = $state<OrgRole>(data.roles[0]);

  const action = $derived(`?/invite&next=${encodeURIComponent(data.next)}`);
  const skipAction = $derived(`?/skip&next=${encodeURIComponent(data.next)}`);
  const results = $derived(form?.results ?? []);
</script>

<svelte:head>
  <title>invite your team · feega</title>
</svelte:head>

<Step title="invite your team">
  <section class="start" data-testid="start-card" data-kind={data.start.kind}>
    <h2>{data.start.title}</h2>
    <p>{data.start.body}</p>
    <p class="links">
      {#each data.start.links as link (link.href)}
        <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
      {/each}
    </p>
  </section>

  <form
    method="POST"
    {action}
    class="form"
    data-testid="team-form"
    use:enhance={() => {
      sending = true;
      return async ({ update }) => {
        await update({ reset: false });
        sending = false;
      };
    }}
  >
    <label class="field">
      <span>Email addresses, up to {data.max}</span>
      <textarea name="emails" rows="3" placeholder="ada@example.com, grace@example.com" bind:value={emails}></textarea>
    </label>

    {#if data.roles.length > 1}
      <div class="roles" role="radiogroup" aria-label="Role">
        {#each data.roles as option (option)}
          <label class="role" class:on={role === option}>
            <input type="radio" name="role" value={option} bind:group={role} />
            {ORG_ROLE_LABEL[option as OrgRole]}
          </label>
        {/each}
      </div>
    {:else}
      <input type="hidden" name="role" value={data.roles[0]} />
    {/if}

    <p class="reward">They get a month of Feega Cloud free when they join.</p>

    {#if form?.error === 'no_emails'}<p class="err" role="alert">add at least one email, or skip</p>{/if}

    {#if results.length}
      <ul class="results" data-testid="team-results">
        {#each results as result (result.email)}
          <li class:bad={!result.ok}>
            <span>{result.email}</span>
            <span>{result.ok ? 'invited' : (result.message ?? result.error)}</span>
          </li>
        {/each}
      </ul>
    {/if}

    <button type="submit" class="cta" disabled={!emails.trim() || sending} data-testid="team-invite">send invites</button>
  </form>

  <form method="POST" action={skipAction} use:enhance>
    <button type="submit" class="skip" data-testid="team-skip">{results.length ? NEXT_COPY : 'skip'}</button>
  </form>
</Step>

<style>
  .start {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    padding: var(--ui-space-4);
    border-radius: var(--ui-radius-md);
    background: var(--ui-wash);
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: var(--ui-weight-medium);
    color: var(--ui-text);
  }
  .start p {
    margin: 0;
    font-size: 14px;
    color: var(--ui-text-secondary);
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-4);
  }
  .links a {
    color: var(--ui-accent-solid);
    font-size: 14px;
    text-decoration: none;
  }
  .links a:hover {
    text-decoration: underline;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-4);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .field span {
    font-size: 13px;
    color: var(--ui-text-secondary);
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 10px 12px;
    border: 0;
    outline: none;
    resize: vertical;
    font: inherit;
    font-size: 16px;
    background: var(--ui-wash);
    color: var(--ui-text);
    border-radius: var(--ui-radius-md);
  }
  textarea:focus {
    box-shadow: var(--ui-ring);
  }
  .roles {
    display: flex;
    gap: var(--ui-space-2);
  }
  .role {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 40px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-wash);
    color: var(--ui-text);
    font-size: 14px;
    cursor: pointer;
  }
  .role.on {
    box-shadow: inset 0 0 0 2px var(--ui-accent-solid);
  }
  .role input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .reward {
    margin: 0;
    font-size: 13px;
    color: var(--ui-text-tertiary);
  }
  .results {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: var(--ui-text-secondary);
  }
  .results li {
    display: flex;
    justify-content: space-between;
    gap: var(--ui-space-4);
  }
  .results li.bad {
    color: var(--ui-danger, #e5484d);
  }
  .cta {
    height: 40px;
    border: 0;
    border-radius: 999px;
    font-size: var(--ui-text-lg);
    font-weight: var(--ui-weight-medium);
    cursor: pointer;
    background: var(--ui-accent-solid);
    color: var(--ui-on-accent);
  }
  .cta:disabled {
    cursor: default;
    opacity: 0.5;
  }
  .skip {
    width: 100%;
    margin-top: calc(-1 * var(--ui-space-2));
    height: 32px;
    border: 0;
    background: none;
    color: var(--ui-text-tertiary);
    font-size: 14px;
    cursor: pointer;
  }
  .skip:hover {
    color: var(--ui-text);
  }
  .err {
    margin: 0;
    color: var(--ui-danger, #e5484d);
    font-size: 14px;
  }
</style>
