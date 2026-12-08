<script lang="ts">
  import { _ } from 'svelte-i18n';
  import type { Component, Snippet } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import FolderIcon from '@lucide/svelte/icons/folder';
  import LinkIcon from '@lucide/svelte/icons/link-2';
  import UsersIcon from '@lucide/svelte/icons/users';
  import GlobeIcon from '@lucide/svelte/icons/globe';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import DownloadIcon from '@lucide/svelte/icons/download';
  import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
  import CheckIcon from '@lucide/svelte/icons/check';
  import PlusIcon from '@lucide/svelte/icons/plus';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import Wordmark from './Wordmark.svelte';
  import Face from './Face.svelte';
  import NewTeamDialog from './NewTeamDialog.svelte';
  import '$lib/app/desktop-look.css';
  import '../../../../packages/desktop-ui/tokens.css';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
  import { signOutForm } from '$lib/auth/sign-out-form';
  import { TOUR_REPLAY_PATH } from '$lib/onboarding/tour';
  import { activeNav, NAV_ITEMS, NavItem } from '$lib/app/nav';
  import { chooseWorkspace } from '$lib/dashboard/api';
  import { teamMenu, TeamMenuKind } from '$lib/app/team-menu';
  import { DASHBOARD_PATH, DASHBOARD_SETTINGS_HOME, TEAM_PATH } from '$lib/settings/paths';
  import { dashboardSettingsHref } from '$lib/components/settings/platforms';
  import { SettingsSection } from '$lib/settings/sections';
  import type { AppShell as Shell } from '$lib/server/dashboard/app-shell';

  type Props = { profile: Shell['profile']; org: Shell['org']; workspaces: Shell['workspaces']; pathname: string; children: Snippet };

  let { profile, org, workspaces, pathname, children }: Props = $props();

  const ICONS: Record<NavItem, Component<{ size?: number }>> = {
    [NavItem.Projects]: FolderIcon,
    [NavItem.Links]: LinkIcon,
    [NavItem.Studios]: GlobeIcon,
    [NavItem.Team]: UsersIcon,
    [NavItem.Settings]: SettingsIcon,
    [NavItem.Download]: DownloadIcon
  };

  let switching = $state(false);
  let menuHost = $state<HTMLElement | null>(null);
  let newTeamOpen = $state(false);

  const label = $derived(profile.name?.trim() || profile.email);
  const active = $derived(activeNav(pathname));
  const teamEntries = $derived(teamMenu(workspaces, org.id));

  async function switchTeam(orgId: string) {
    if (orgId === org.id) {
      return;
    }

    switching = true;
    await chooseWorkspace(orgId);
    await invalidateAll();
    switching = false;
  }
</script>

<div class="shell fd">
  <a class="brand" href={DASHBOARD_PATH} aria-label="feega"><FeegaMark size={20} /><Wordmark /></a>

  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="team" data-testid="team-switcher" disabled={switching}>
      <span class="team-face"><Face name={org.name} url={null} /></span>
      <span class="team-name">{org.name}</span>
      <ChevronsUpDownIcon size={14} />
    </DropdownMenu.Trigger>
    <DropdownMenu.Content align="start" class="fd-menu" portalProps={{ to: menuHost ?? undefined }}>
      <DropdownMenu.Label>{$_('app.team.switch')}</DropdownMenu.Label>
      {#each teamEntries as entry, index (index)}
        {#if entry.kind === TeamMenuKind.Team}
          <DropdownMenu.Item class="team-entry" data-testid="team-option" onSelect={() => switchTeam(entry.id)}>
            <span class="team-entry-name">{entry.name}</span>
            {#if entry.current}<CheckIcon size={16} aria-label={$_('app.team.current')} />{/if}
          </DropdownMenu.Item>
        {:else if entry.kind === TeamMenuKind.Separator}
          <DropdownMenu.Separator />
        {:else if entry.kind === TeamMenuKind.New}
          <DropdownMenu.Item data-testid="team-new" onSelect={() => (newTeamOpen = true)}><PlusIcon size={16} />{$_('app.team.menu.new')}</DropdownMenu.Item>
        {:else}
          <DropdownMenu.Item><a class="entry cased" href={entry.href}>{$_('app.team.menu.settings')}</a></DropdownMenu.Item>
        {/if}
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Root>

  <nav class="nav" data-testid="app-nav" aria-label="Feega">
    {#each NAV_ITEMS as item (item.id)}
      {@const Icon = ICONS[item.id]}
      <a href={item.href} aria-current={item.id === active ? 'page' : undefined}>
        <Icon size={18} />
        <span class="nav-text">{$_(item.labelKey)}</span>
      </a>
    {/each}
  </nav>

  <DropdownMenu.Root>
    <DropdownMenu.Trigger class="account" data-testid="account-menu"><Face name={label} url={profile.avatarUrl} /><span class="account-name">{label}</span></DropdownMenu.Trigger>
    <DropdownMenu.Content align="end" class="fd-menu" portalProps={{ to: menuHost ?? undefined }}>
      <DropdownMenu.Label>
        <span class="who">{profile.name?.trim() ?? ''}</span>
        <span class="email">{profile.email}</span>
      </DropdownMenu.Label>
      <DropdownMenu.Separator />
      <DropdownMenu.Item><a class="entry" href={DASHBOARD_SETTINGS_HOME}>{$_('app.account.settings')}</a></DropdownMenu.Item>
      <DropdownMenu.Item><a class="entry" href={TEAM_PATH}>{$_('app.account.team')}</a></DropdownMenu.Item>
      <DropdownMenu.Item><a class="entry" href={dashboardSettingsHref(SettingsSection.Billing)}>{$_('app.account.billing')}</a></DropdownMenu.Item>
      <DropdownMenu.Item><a class="entry" href={TOUR_REPLAY_PATH} data-sveltekit-reload>{$_('app.account.tour')}</a></DropdownMenu.Item>
      <DropdownMenu.Item>
        <form method="POST" action="/auth/signout" use:signOutForm>
          <button type="submit" class="entry">{$_('app.account.signOut')}</button>
        </form>
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Root>

  <main class="main">
    <div class="dash">
      {@render children()}
    </div>
  </main>

  <div class="menu-host" bind:this={menuHost}></div>

  <NewTeamDialog bind:open={newTeamOpen} host={menuHost} />
</div>

<style>
  .shell {
    --side-w: 232px;

    display: grid;
    grid-template-columns: var(--side-w) minmax(0, 1fr);
    grid-template-rows: auto auto 1fr auto;
    grid-template-areas:
      'brand main'
      'team main'
      'nav main'
      'account main';
    height: 100dvh;
  }

  .brand {
    grid-area: brand;
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
    height: 34px;
    margin: var(--sx-s4) var(--sx-s4) var(--sx-s2);
    padding-left: var(--sx-s2);
    color: #fff;
    text-decoration: none;
  }

  .brand :global(.wordmark) {
    font-size: 22px;
    font-weight: var(--sx-w-body);
    letter-spacing: var(--sx-track-title);
  }

  .shell > :global(.team) {
    grid-area: team;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sx-s2);
    margin: 0 var(--sx-s3) var(--sx-s4);
    padding: 0 14px;
    height: 34px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--sx-ink-2);
    font: inherit;
    text-align: left;
  }

  .shell > :global(button.team:hover) {
    background: var(--sx-hover);
    color: #fff;
  }

  .shell > :global(.team:focus-visible),
  .shell > :global(.account:focus-visible),
  .nav a:focus-visible {
    outline: 2px solid var(--sx-accent);
    outline-offset: 2px;
  }

  .team-face {
    display: none;
  }

  .team-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav {
    grid-area: nav;
    display: flex;
    flex-direction: column;
    gap: var(--sx-s1);
    padding: 0 var(--sx-s3);
    position: sticky;
    top: 0;
  }

  .nav a {
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
    height: 34px;
    padding: 0 14px;
    border-radius: 999px;
    color: var(--sx-ink-2);
    text-decoration: none;
    text-transform: lowercase;
    transition: background 150ms var(--fd-ease), color 150ms var(--fd-ease);
  }

  .nav a:hover {
    background: var(--sx-hover);
    color: #fff;
  }

  .nav a[aria-current='page'] {
    background: var(--sx-pill);
    color: #fff;
  }

  .shell > :global(.account) {
    grid-area: account;
    align-self: end;
    display: flex;
    align-items: center;
    gap: var(--sx-s2);
    height: 34px;
    margin: var(--sx-s4) var(--sx-s3);
    padding: 0 14px 0 5px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--sx-ink-2);
    font: inherit;
    text-align: left;
    overflow: hidden;
  }

  .shell > :global(.account:hover) {
    background: var(--sx-hover);
    color: #fff;
  }

  .shell :global(.account-name) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .main {
    background: var(--fd-app);
    grid-area: main;
    min-width: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .menu-host {
    display: contents;
  }

  .dash {
    position: static;
    z-index: auto;
    width: min(1040px, 100%);
    margin: 0 auto;
    padding: 48px 40px 80px;
  }

  .shell :global(.fd-menu) {
    padding: var(--sx-s2);
    background: #161616;
    border: 1px solid rgb(255 255 255 / 0.1);
    border-radius: var(--sx-radius-xl);
  }

  .shell :global(.fd-menu [data-slot='dropdown-menu-item']) {
    min-height: 40px;
    padding: 0 12px;
    border-radius: 10px;
    font-size: 15px;
  }

  .shell :global(.fd-menu [data-slot='dropdown-menu-item'][data-highlighted]) {
    background: var(--sx-pill);
  }

  .entry.cased {
    text-transform: none;
  }

  .shell :global(.team-entry) {
    justify-content: space-between;
  }

  .who,
  .email {
    display: block;
  }

  .email {
    color: var(--sx-ink-3);
  }

  .entry {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: none;
    text-transform: lowercase;
  }

  @media (max-width: 767px) {
    :global(:root[data-shell='app']) {
      --bottom-nav-clearance: calc(var(--sx-s4) + 64px + var(--sx-s2) + env(safe-area-inset-bottom));
    }

    .shell {
      grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-rows: auto 1fr;
      grid-template-areas:
        'brand team account'
        'main main main';
      height: auto;
      min-height: 100dvh;
      padding-bottom: calc(56px + env(safe-area-inset-bottom));
    }

    .brand {
      display: none;
    }

    .shell {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas:
        'team account'
        'main main';
      padding-bottom: calc(96px + env(safe-area-inset-bottom));
    }

    .shell > :global(.team),
    .shell > :global(.account) {
      position: sticky;
      top: var(--sx-s3);
      z-index: 20;
      align-self: center;
      margin: var(--sx-s3) var(--sx-s4);
      backdrop-filter: blur(20px) saturate(1.6);
      -webkit-backdrop-filter: blur(20px) saturate(1.6);
      box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
    }

    .shell > :global(.team) {
      justify-self: start;
      justify-content: flex-start;
      gap: 10px;
      min-width: 0;
      max-width: 100%;
      height: 44px;
      padding: 0 14px 0 5px;
      border: 1px solid rgb(255 255 255 / 0.08);
      background: rgb(30 30 30 / 0.85);
      color: #fff;
      font-weight: 600;
    }

    .team-face {
      display: flex;
    }

    .team-face :global(.face) {
      width: 34px;
      height: 34px;
      font-size: 15px;
    }

    .shell > :global(.account) {
      padding: 0;
      height: auto;
      border-radius: 50%;
    }

    .shell > :global(.account) :global(.face) {
      width: 44px;
      height: 44px;
    }

    .shell :global(.account-name) {
      display: none;
    }

    .nav {
      position: fixed;
      inset: auto 0 calc(var(--sx-s4) + env(safe-area-inset-bottom)) 0;
      z-index: 20;
      flex-direction: row;
      gap: 0;
      width: min(320px, calc(100% - 2 * var(--sx-s4)));
      margin: 0 auto;
      padding: 5px;
      border: 1px solid rgb(255 255 255 / 0.14);
      border-radius: 999px;
      background: rgb(30 30 30 / 0.85);
      backdrop-filter: blur(20px) saturate(1.6);
      -webkit-backdrop-filter: blur(20px) saturate(1.6);
      box-shadow: 0 10px 30px rgb(0 0 0 / 0.35);
    }

    .nav a {
      flex: 1;
      justify-content: center;
      height: 52px;
      padding: 0;
      color: #fff;
    }

    .nav a[aria-current='page'] {
      background: rgb(0 0 0 / 0.35);
    }

    .nav-text {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }

    .dash {
      padding: var(--sx-s4) var(--sx-s4) calc(96px + env(safe-area-inset-bottom));
    }
  }
</style>
