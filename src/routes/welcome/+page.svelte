<script lang="ts">
  import '../../../packages/site-theme/tokens.css';
  import { enhance } from '$app/forms';
  import { _ } from 'svelte-i18n';
  import FeegaMark from '$lib/components/FeegaMark.svelte';
  import DownloadCard from '$lib/components/app/DownloadCard.svelte';
  import { GITHUB_URL, SOCIAL_LINKS } from '../../../packages/site-theme/social.mjs';
  import { STEP_TEXT, TOUR_STEPS, TourMode, TourStatus, TourStep } from '$lib/onboarding/tour';

  const PEOPLE = [
    { initials: 'AB', color: 'var(--sx-accent)' },
    { initials: 'MC', color: 'var(--sx-blue)' },
    { initials: 'G', color: 'var(--sx-grey-3)' }
  ];

  let { data } = $props();

  let index = $state(0);

  const finishAction = $derived(data.mode === TourMode.Replay ? '?/finish&replay=1' : '?/finish');

  const step = $derived(TOUR_STEPS[index]);
  const last = $derived(index === TOUR_STEPS.length - 1);
</script>

<svelte:head><title>Welcome · Feega</title></svelte:head>

<main class="page" data-testid="tour">
  <header>
    <span class="brand"><FeegaMark size={22} />feega</span>
    <form method="POST" action={finishAction} use:enhance>
      <input type="hidden" name="status" value={TourStatus.Dismissed} />
      <button class="skip" type="submit" data-testid="tour-skip">{$_('tour.skip')}</button>
    </form>
  </header>

  <section class="stage" data-step={step}>
    <div class="art" aria-hidden={step !== TourStep.Get && step !== TourStep.Support}>
      {#if step === TourStep.What}
        <div class="browser">
          <div class="bar"><i></i><i></i><i></i></div>
          <div class="page-mock">
            <div class="line short"></div>
            <div class="picked"><span class="tag">{$_('tour.what.pick')}</span>button</div>
            <div class="line"></div>
          </div>
        </div>
        <div class="diff">
          <p class="minus">- class="px-4 py-2"</p>
          <p class="plus">+ class="px-6 py-3"</p>
        </div>
      {:else if step === TourStep.Live}
        <div class="browser">
          <div class="bar"><span class="live">{$_('tour.live.live')}</span><span class="faces">{#each PEOPLE as person (person.initials)}<b style:background={person.color}>{person.initials}</b>{/each}</span></div>
          <div class="page-mock">
            <div class="line short"></div>
            <div class="picked other"><span class="tag blue">MC</span>heading</div>
            <div class="bubble">{$_('tour.live.comment')}</div>
          </div>
        </div>
      {:else if step === TourStep.Relay}
        <div class="devices">
          <div class="laptop"><span>{$_('tour.relay.local')}</span></div>
          <div class="wire"></div>
          <div class="phone"><span>{$_('tour.relay.anywhere')}</span></div>
        </div>
      {:else if step === TourStep.Get}
        <DownloadCard />
        <p class="vscode">{$_('tour.get.vscode')}</p>
      {:else}
        <ul class="support" data-testid="tour-support">
          {#each SOCIAL_LINKS as link (link.href)}
            <li>
              <a href={link.href} target="_blank" rel="noopener noreferrer">
                <span class="icon">{@html link.icon}</span>
                <span class="name">{link.href === GITHUB_URL ? $_('tour.support.star') : link.label}</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="copy">
      <p class="progress">{$_('tour.progress', { values: { step: index + 1, total: TOUR_STEPS.length } })}</p>
      <h1>{$_(STEP_TEXT[step].title)}</h1>
      <p class="body">{$_(STEP_TEXT[step].body)}</p>
    </div>
  </section>

  <footer>
    <span class="dots">{#each TOUR_STEPS as id, i (id)}<i class:on={i === index}></i>{/each}</span>
    {#if last}
      <form method="POST" action={finishAction} use:enhance>
        <input type="hidden" name="status" value={TourStatus.Completed} />
        <button class="next" type="submit" data-testid="tour-done">{$_('tour.done')}</button>
      </form>
    {:else}
      <button class="next" type="button" data-testid="tour-next" onclick={() => (index += 1)}>{$_('tour.next')}</button>
    {/if}
  </footer>
</main>

<style>
  :global(body) {
    background: var(--sx-bg);
  }

  .page {
    display: flex;
    flex-direction: column;
    gap: 24px;
    min-height: 100dvh;
    box-sizing: border-box;
    max-width: 1040px;
    margin: 0 auto;
    padding: 24px 20px;
    background: var(--sx-bg);
    color: var(--sx-ink);
    font-family: var(--sx-font);
  }

  header,
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  footer {
    margin-top: auto;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .skip {
    border: 0;
    background: none;
    color: var(--sx-ink-2);
    font: inherit;
    font-size: 15px;
    cursor: pointer;
  }

  .stage {
    display: flex;
    flex-direction: column-reverse;
    gap: 28px;
    flex: 1;
    justify-content: center;
  }

  .progress {
    margin: 0 0 10px;
    font-size: 13px;
    color: var(--sx-accent-soft);
  }

  h1 {
    margin: 0;
    font-size: clamp(38px, 10vw, 64px);
    font-weight: var(--sx-w-title);
    letter-spacing: -0.04em;
    line-height: 0.98;
    text-transform: lowercase;
  }

  .body {
    max-width: 520px;
    margin: 16px 0 0;
    font-size: 17px;
    line-height: 1.5;
    color: var(--sx-ink-2);
  }

  .art {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .browser {
    overflow: hidden;
    border: 1px solid var(--sx-line);
    border-radius: 16px;
    background: #0d0d0d;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--sx-line);
  }

  .bar i {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--sx-grey-3);
  }

  .bar:has(i) {
    justify-content: flex-start;
  }

  .live {
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--sx-tint-accent);
    color: var(--sx-accent);
    font-size: 13px;
    font-weight: 600;
  }

  .faces {
    display: flex;
  }

  .faces b {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    margin-left: -6px;
    border: 2px solid #0d0d0d;
    border-radius: 50%;
    font-size: 10px;
    color: #fff;
  }

  .page-mock {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 28px 20px 36px;
  }

  .line {
    height: 12px;
    border-radius: 6px;
    background: var(--sx-grey-1);
  }

  .line.short {
    width: 55%;
  }

  .picked {
    position: relative;
    width: fit-content;
    padding: 12px 22px;
    border: 2px solid var(--sx-blue);
    border-radius: 8px;
    background: var(--sx-tint-blue);
    font-size: 15px;
  }

  .picked.other {
    border-color: var(--sx-accent);
    background: var(--sx-tint-accent);
  }

  .tag {
    position: absolute;
    top: -12px;
    left: -2px;
    padding: 1px 7px;
    border-radius: 4px 4px 4px 0;
    background: var(--sx-blue);
    font-size: 11px;
    color: #fff;
  }

  .tag.blue {
    background: var(--sx-accent);
  }

  .bubble {
    width: fit-content;
    padding: 8px 14px;
    border-radius: 14px 14px 14px 2px;
    background: var(--sx-grey-1);
    font-size: 14px;
  }

  .diff {
    padding: 14px 16px;
    border: 1px solid var(--sx-line);
    border-radius: 12px;
    background: #0d0d0d;
    font-family: var(--sx-mono);
    font-size: 13px;
  }

  .diff p {
    margin: 0;
  }

  .minus {
    color: #ff7a7a;
  }

  .plus {
    color: #6fdc8c;
  }

  .devices {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 36px 8px;
  }

  .laptop,
  .phone {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 12px;
    border: 1px solid var(--sx-line-strong);
    background: #0d0d0d;
    font-size: 13px;
    color: var(--sx-ink-2);
    text-align: center;
  }

  .laptop {
    flex: 3;
    height: 120px;
    border-radius: 12px;
  }

  .phone {
    flex: 1;
    height: 150px;
    border-radius: 18px;
  }

  .wire {
    flex: 1;
    height: 2px;
    background: repeating-linear-gradient(90deg, var(--sx-accent) 0 6px, transparent 6px 12px);
  }

  .vscode {
    margin: 0;
    font-size: 14px;
    color: var(--sx-ink-3);
  }

  .support {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .support a {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 56px;
    padding: 0 20px;
    border: 1px solid var(--sx-line);
    border-radius: 16px;
    background: #0d0d0d;
    color: var(--sx-ink);
    font-size: 16px;
    font-weight: 600;
    text-decoration: none;
  }

  .support a:hover {
    background: var(--sx-grey-1);
  }

  .icon {
    display: flex;
    width: 22px;
    height: 22px;
    color: var(--sx-ink-2);
  }

  .icon :global(svg) {
    width: 100%;
    height: 100%;
  }

  .dots {
    display: flex;
    gap: 8px;
  }

  .dots i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--sx-grey-2);
  }

  .dots i.on {
    background: var(--sx-accent);
  }

  .next {
    min-height: 48px;
    padding: 0 28px;
    border: 0;
    border-radius: 999px;
    background: #fff;
    color: #000;
    font: inherit;
    font-size: 17px;
    font-weight: 600;
    cursor: pointer;
  }

  @media (min-width: 900px) {
    .page {
      padding: 32px 40px;
    }

    .stage {
      flex-direction: row;
      align-items: center;
      gap: 56px;
    }

    .stage > * {
      flex: 1;
      min-width: 0;
    }
  }
</style>
