<script lang="ts">
  import { enhance } from '$app/forms';
  import { AUDIENCES, AUDIENCE_LABEL, OTHER_MAX_CHARS, Role, ROLES, ROLE_LABEL } from '$lib/onboarding/profile';
  import Step from '../Step.svelte';

  let { data, form } = $props();

  let role = $state<string>(form?.role ?? '');
  let audience = $state<string>(form?.audience ?? '');
  let saving = $state(false);

  const ready = $derived(Boolean(role && audience));
  const action = $derived(`?/answer&next=${encodeURIComponent(data.next)}`);
  const skipAction = $derived(`?/skip&next=${encodeURIComponent(data.next)}`);
</script>

<svelte:head>
  <title>about you · feega</title>
</svelte:head>

<Step title="tell us about you">
  <form
    method="POST"
    {action}
    class="form"
    data-testid="profile-form"
    use:enhance={() => {
      saving = true;
      return async ({ update }) => {
        await update({ reset: false });
        saving = false;
      };
    }}
  >
    <fieldset>
      <legend>What do you do?</legend>
      <div class="cards">
        {#each ROLES as option (option)}
          <label class="card-option" class:on={role === option}>
            <input type="radio" name="role" value={option} bind:group={role} />
            <span class="title">{ROLE_LABEL[option]}</span>
          </label>
        {/each}
      </div>
      {#if role === Role.Other}
        <input class="text" name="other" maxlength={OTHER_MAX_CHARS} placeholder="What do you do? (optional)" value={form?.other ?? ''} />
      {/if}
    </fieldset>

    <fieldset>
      <legend>Who do you build for?</legend>
      <div class="cards">
        {#each AUDIENCES as option (option)}
          <label class="card-option" class:on={audience === option}>
            <input type="radio" name="audience" value={option} bind:group={audience} />
            <span class="title">{AUDIENCE_LABEL[option].title}</span>
            <span class="hint">{AUDIENCE_LABEL[option].hint}</span>
          </label>
        {/each}
      </div>
    </fieldset>

    {#if form?.error}<p class="err" role="alert">pick one answer in each question, or skip</p>{/if}

    <button type="submit" class="cta" disabled={!ready || saving} data-testid="profile-continue">continue</button>
  </form>

  <form method="POST" action={skipAction} use:enhance>
    <button type="submit" class="skip" data-testid="profile-skip">skip</button>
  </form>
</Step>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-6);
  }
  fieldset {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-2);
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--ui-space-2);
    font-size: 13px;
    font-weight: var(--ui-weight-medium);
    color: var(--ui-text-tertiary);
  }
  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--ui-space-2);
  }
  .card-option {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 56px;
    justify-content: center;
    padding: 10px 14px;
    box-sizing: border-box;
    border-radius: var(--ui-radius-md);
    background: var(--ui-wash);
    color: var(--ui-text);
    cursor: pointer;
    transition: background var(--ui-dur-fast) var(--ui-ease), box-shadow var(--ui-dur-fast) var(--ui-ease);
  }
  .card-option:hover {
    background: var(--ui-divider);
  }
  .card-option.on {
    box-shadow: inset 0 0 0 2px var(--ui-accent-solid);
  }
  .card-option:has(input:focus-visible) {
    box-shadow: var(--ui-ring);
  }
  .card-option input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .title {
    font-size: 15px;
    font-weight: var(--ui-weight-medium);
  }
  .hint {
    font-size: 12px;
    color: var(--ui-text-tertiary);
  }
  .text {
    height: 40px;
    padding: 0 12px;
    box-sizing: border-box;
    border: 0;
    outline: none;
    font-size: 16px;
    background: var(--ui-wash);
    color: var(--ui-text);
    border-radius: var(--ui-radius-md);
  }
  .text:focus {
    box-shadow: var(--ui-ring);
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
  .cta:hover:not(:disabled) {
    filter: brightness(1.1);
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
    text-align: center;
  }
  @media (max-width: 480px) {
    .cards {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
