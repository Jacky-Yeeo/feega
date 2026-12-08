<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { _ } from 'svelte-i18n';
  import { Panel } from '$lib/components/ui/panel';
  import { Field, FieldLayout } from '$lib/components/ui/field';
  import { Button, buttonVariants } from '$lib/components/ui/button';
  import { Notice } from '$lib/components/ui/notice';
  import { DISCONNECT_PATH, GithubBusy as Busy, GithubState, type GithubStatus } from '$lib/github-account/status';

  let { data }: { data: GithubStatus & { canManage: boolean } } = $props();

  let busy = $state(Busy.Idle);
  let justDisconnected = $state(false);

  const connected = $derived(data.state === GithubState.Connected);

  async function disconnect() {
    busy = Busy.Disconnecting;
    await fetch(DISCONNECT_PATH, { method: 'POST' });
    justDisconnected = true;
    await invalidateAll();
    busy = Busy.Idle;
  }
</script>

{#if justDisconnected && !connected}
  <Notice tone="success">{$_('app.settings.github.disconnected')}</Notice>
{/if}

{#if data.state === GithubState.Unavailable}
  <Notice tone="error">{$_('app.settings.github.unavailable')}</Notice>
{:else}
  <Panel title={$_('app.settings.github.account')}>
    <Field label={connected ? $_('app.settings.github.connectedAs', { values: { login: data.login } }) : $_('app.settings.github.notConnected')} layout={FieldLayout.Row}>
      <div class="actions">
        {#if connected}
          {#if data.canManage}
            <a class={buttonVariants({ variant: 'secondary' })} href={data.connectPath} data-testid="github-refresh">{$_('app.settings.github.refresh')}</a>
            <Button variant="ghost" type="button" disabled={busy === Busy.Disconnecting} onclick={disconnect} data-testid="github-disconnect">{$_('app.settings.github.disconnect')}</Button>
          {/if}
        {:else if data.canManage}
          <a class={buttonVariants({ variant: 'primary' })} href={data.connectPath} data-testid="github-connect">{$_('app.settings.github.connect')}</a>
        {:else}
          <span data-testid="github-ask-admin">{$_('app.settings.github.askAdmin')}</span>
        {/if}
      </div>
    </Field>
  </Panel>

  {#if connected}
    <Panel title={$_('app.settings.github.repos')}>
      <Field label={data.installationCount > 0 ? $_('app.settings.github.installations', { values: { count: data.installationCount } }) : $_('app.settings.github.noInstallation')} layout={FieldLayout.Row}>
        <div class="actions">
        <a class={buttonVariants({ variant: 'secondary' })} href={data.manageUrl} target="_blank" rel="noreferrer" data-testid="github-manage">
          {data.installationCount > 0 ? $_('app.settings.github.manage') : $_('app.settings.github.install')}
        </a>
        {#if data.installationCount > 0 && data.addAccountUrl}
          <a class={buttonVariants({ variant: 'secondary' })} href={data.addAccountUrl} target="_blank" rel="noreferrer" data-testid="github-add-account">{$_('app.settings.github.addAccount')}</a>
        {/if}
        </div>
      </Field>
    </Panel>
  {/if}
{/if}

<style>
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
