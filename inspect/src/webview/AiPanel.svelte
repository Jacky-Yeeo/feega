<script lang="ts">
  import { Popover } from 'bits-ui';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Camera from '@lucide/svelte/icons/camera';
  import Check from '@lucide/svelte/icons/check';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import History from '@lucide/svelte/icons/history';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Heading1 from '@lucide/svelte/icons/heading-1';
  import ImageIcon from '@lucide/svelte/icons/image';
  import Layers from '@lucide/svelte/icons/layers';
  import LinkIcon from '@lucide/svelte/icons/link';
  import List from '@lucide/svelte/icons/list';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import ShieldQuestion from '@lucide/svelte/icons/shield-question';
  import Square from '@lucide/svelte/icons/square';
  import Type from '@lucide/svelte/icons/type';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import Bot from '@lucide/svelte/icons/bot';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import X from '@lucide/svelte/icons/x';
  import { AiState, ToHost, type HostMessage } from '../messages';
  import { ai, aiAnswered, aiSaid } from './ai-state.svelte';
  import { ChipIcon, chipView } from './ai-chip';
  import { sendsOnKey } from './ai-keys';
  import { ACCEPT, REFUSALS, SCREENSHOT_MIME, addPictures, cameraShown, imageRowView, mimeOfName, removePicture, unseenImages, type Refusal } from './ai-images';
  import { ImageSource, imageSource, readAsBase64 } from './image-file.svelte';
  import { BLOCK_MESSAGES, SUGGESTIONS, SendBlock, agoOf, byPreference, defaultAgent, isThinking, MenuRowId, Sheet, markOf, menuRows, modelChip, pickerOf, placeholderOf, sendBlock, statusOf, valueName } from './ai-view';
  import { POLICY_ROWS, type Policy } from '../host/ai/permission-policy';
  import { ItemKind } from '../host/ai/transcript';
  import { lineDiff } from './ai-diff';
  import { markdown } from './ai-markdown';
  import { ConfigCategory, ToolStatus, type Picture } from '../host/ai/agent-session';

  type Props = { context: string | null; tohost: (message: HostMessage) => void; capture: () => Promise<string | null> };

  const COMPOSER_MAX_PX = 160;
  const INSTALL_HINTS = 2;
  const CHIP_ICONS = { [ChipIcon.Heading]: Heading1, [ChipIcon.Text]: Type, [ChipIcon.Button]: MousePointerClick, [ChipIcon.Link]: LinkIcon, [ChipIcon.Image]: ImageIcon, [ChipIcon.List]: List, [ChipIcon.Box]: Square, [ChipIcon.Many]: Layers };

  const ROW_SHEETS: Record<MenuRowId, Sheet> = { [MenuRowId.Approvals]: Sheet.Approvals, [MenuRowId.Mode]: Sheet.Mode, [MenuRowId.Agent]: Sheet.Agent };
  const ROW_ICONS = { [MenuRowId.Approvals]: ShieldCheck, [MenuRowId.Mode]: ListChecks, [MenuRowId.Agent]: Bot };

  let { context, tohost, capture }: Props = $props();

  let text = $state('');
  let dropped = $state<string | null>(null);
  let pictures = $state<Picture[]>([]);
  let refusal = $state<Refusal | null>(null);
  let zoomed = $state<Picture | null>(null);
  let fileInput = $state<HTMLInputElement>();
  let shooting = $state(false);
  let menu = $state(false);
  let input = $state<HTMLTextAreaElement>();
  let attempted = $state(false);
  let autoPicked = false;
  let plus = $state(false);
  let plusSheet = $state(Sheet.Root);
  let chipOpen = $state(false);
  let chipSheet = $state(Sheet.Models);
  let chatsOpen = $state(false);
  let renaming = $state<string | null>(null);
  let draft = $state('');
  const now = $derived(ai.chats.length ? Date.now() : 0);

  const chip = $derived(context !== null && dropped !== context ? chipView(context) : null);
  const busy = $derived(ai.state === AiState.Busy);
  const ready = $derived(ai.state === AiState.Ready || busy);
  const camera = $derived(cameraShown(ai.images, ready));
  const current = $derived(ai.agents.find((a) => a.id === ai.agent));
  const available = $derived(ai.agents.filter((a) => a.installed));
  const missing = $derived(ai.agents.filter((a) => !a.installed));
  const status = $derived(statusOf(ai.state));
  const block = $derived(attempted ? sendBlock({ agent: ai.agent, detected: available.length, state: ai.state }) : null);
  const installHints = $derived(byPreference(missing).slice(0, INSTALL_HINTS));
  const mark = $derived(current ? markOf(current.id, current.label) : null);
  const thinking = $derived(isThinking(busy, ai.items));
  const model = $derived(pickerOf(ai.configs, ConfigCategory.Model));
  const effort = $derived(pickerOf(ai.configs, ConfigCategory.Effort));
  const chipParts = $derived(modelChip(ai.configs));
  const rows = $derived(menuRows({ modes: ai.modes, mode: ai.mode, policy: ai.policy, agent: current?.label ?? null }));
  const selectionOff = $derived(context !== null && chip === null);
  const imageRow = $derived(imageRowView(ai.images));

  $effect(() => {
    tohost({ kind: ToHost.AiList });
  });

  $effect(() => {
    if (autoPicked || !ai.listed || ai.agent !== null) {
      return;
    }
    const id = defaultAgent(ai.agents, ai.chats);
    if (id) {
      autoPicked = true;
      tohost({ kind: ToHost.AiStart, agent: id as never });
    }
  });

  $effect(() => {
    void text;
    void ready;
    if (!input) {
      return;
    }
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, COMPOSER_MAX_PX)}px`;
  });

  function pick(id: string) {
    menu = false;
    if (id === ai.agent) {
      return;
    }
    tohost({ kind: ToHost.AiStart, agent: id as never });
  }

  function newChat() {
    const agent = ai.agent ?? available[0]?.id;
    chatsOpen = false;
    if (agent) {
      tohost({ kind: ToHost.AiStart, agent: agent as never });
    }
  }

  function openChat(id: string) {
    chatsOpen = false;
    renaming = null;
    tohost({ kind: ToHost.AiOpen, chat: id });
  }

  function beginRename(id: string, title: string) {
    renaming = id;
    draft = title;
  }

  function commitRename() {
    if (renaming) {
      tohost({ kind: ToHost.AiRename, chat: renaming, title: draft });
    }
    renaming = null;
  }

  function send() {
    const question = text.trim();
    if (!question || busy) {
      return;
    }
    attempted = true;
    if (sendBlock({ agent: ai.agent, detected: available.length, state: ai.state })) {
      return;
    }
    aiSaid(question, chip ? context : null);
    tohost({ kind: ToHost.AiSend, text: question, context: chip ? context : null, images: pictures });
    text = '';
    pictures = [];
    refusal = null;
    attempted = false;
  }

  async function shoot() {
    shooting = true;
    const shot = await capture();
    attachPictures(shot === null ? [] : [{ mimeType: SCREENSHOT_MIME, data: shot }]);
    shooting = false;
  }

  function attachPictures(incoming: Picture[]) {
    const added = addPictures(pictures, incoming, ai.images);
    pictures = added.pictures;
    refusal = added.refusal;
  }

  async function attachFiles(files: File[]) {
    attachPictures(await Promise.all(files.map(async (file) => ({ mimeType: file.type || mimeOfName(file.name), data: await readAsBase64(file) }))));
  }

  function chooseImages() {
    plus = false;
    if (imageSource === ImageSource.Host) {
      tohost({ kind: ToHost.AiPickImage });
      return;
    }
    fileInput?.click();
  }

  function onfiles(e: Event) {
    const target = e.currentTarget as HTMLInputElement;
    void attachFiles([...(target.files ?? [])]);
    target.value = '';
  }

  function onpaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])].filter((file) => file.type.startsWith('image/'));
    if (!files.length) {
      return;
    }
    e.preventDefault();
    void attachFiles(files);
  }

  function ondragover(e: DragEvent) {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
    }
  }

  function ondrop(e: DragEvent) {
    const files = [...(e.dataTransfer?.files ?? [])];
    if (!files.length) {
      return;
    }
    e.preventDefault();
    void attachFiles(files);
  }

  const asked = new Set<string>();

  $effect(() => {
    unseenImages(ai.items, ai.pictures, asked).forEach((image) => {
      asked.add(image.hash);
      tohost({ kind: ToHost.AiImageGet, image });
    });
  });

  $effect(() => {
    if (!ai.picked.length) {
      return;
    }
    const picked = ai.picked;
    ai.picked = [];
    attachPictures(picked.map((p) => ({ mimeType: mimeOfName(p.name), data: p.data })));
  });

  function suggest(suggestion: string) {
    text = suggestion;
    input?.focus();
  }

  function setPolicy(policy: Policy) {
    tohost({ kind: ToHost.AiPolicy, policy });
    plus = false;
  }

  function setMode(id: string) {
    tohost({ kind: ToHost.AiMode, id });
    plus = false;
  }

  function setConfig(id: string, value: string) {
    tohost({ kind: ToHost.AiConfig, id, value });
    chipOpen = false;
  }

  function onkey(e: KeyboardEvent) {
    if (sendsOnKey(e)) {
      e.preventDefault();
      send();
    }
  }

  function retry() {
    tohost({ kind: ToHost.AiRetry });
  }

  function answer(id: string, optionId: string | null, name: string) {
    aiAnswered(id, name);
    tohost({ kind: ToHost.AiAnswer, id, optionId });
  }
</script>

{#snippet glyph(id: string, label: string, size: number)}
  {@const m = markOf(id, label)}
  {#if m.logo}
    <svg class="glyph" width={size} height={size} viewBox={m.logo.viewBox} fill="currentColor" aria-hidden="true"><path d={m.logo.path} /></svg>
  {:else}
    <span class="glyph initial" style:width="{size}px" style:height="{size}px" style:font-size="{size * 0.6}px" aria-hidden="true">{m.initial}</span>
  {/if}
{/snippet}

{#snippet chipBody(view: NonNullable<typeof chip>)}
  {@const Icon = CHIP_ICONS[view.icon]}
  <Icon size={12} />
  <span class="chip-name">{view.name}</span>
  {#if view.place}<span class="chip-place">{view.place}</span>{/if}
{/snippet}

{#snippet diffs(list: { path: string; before: string | null; after: string }[])}
  {#each list as diff (diff.path)}
    <div class="diff"><div class="path">{diff.path}</div>{#each lineDiff(diff.before, diff.after) as row, r (r)}<div class={`line ${row.kind}`}>{row.text || ' '}</div>{/each}</div>
  {/each}
{/snippet}

<div class="ai" data-testid="ai-panel">
  <header>
    <Popover.Root bind:open={menu}>
      <Popover.Trigger class="agent-trigger" data-testid="ai-agent" aria-label="Agent">
        {#if current}{@render glyph(current.id, current.label, 14)}{/if}
        <span class="agent-name">{current ? current.label : 'Choose an agent'}</span>
        <span class="dot {status.dot}" title={status.label} data-testid="ai-state" aria-label={status.label}></span>
        <ChevronDown size={12} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content class="agent-menu" align="start" sideOffset={4} data-testid="ai-agent-menu">
          {#each available as agent (agent.id)}
            <button type="button" class="agent-option" data-testid="ai-agent-option" data-agent={agent.id} onclick={() => pick(agent.id)}>
              {@render glyph(agent.id, agent.label, 14)}
              <span class="agent-name">{agent.label}</span>
              {#if agent.id === ai.agent}<span class="dot {status.dot}"></span>{/if}
            </button>
          {/each}
          {#if !available.length}<p class="menu-note">No coding agent found on this machine.</p>{/if}
          {#if missing.length}
            <p class="menu-label">Not installed ({missing.length})</p>
            {#each missing as agent (agent.id)}
              <div class="agent-option off" data-testid="ai-agent-missing">
                {@render glyph(agent.id, agent.label, 14)}
                <span class="agent-name">{agent.label}</span>
                <code class="install" title={agent.install}>Install</code>
              </div>
            {/each}
          {/if}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    <Popover.Root bind:open={chatsOpen}>
      <Popover.Trigger class="agent-trigger history" data-testid="ai-history" aria-label="Chats">
        <History size={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content class="agent-menu chats-menu" align="end" sideOffset={4} data-testid="ai-chats-menu">
          <button type="button" class="agent-option" data-testid="ai-new-chat" onclick={newChat}><Plus size={14} /><span class="agent-name">New chat</span></button>
          {#if ai.chats.length}<p class="menu-label">Chats</p>{/if}
          {#each ai.chats as chat (chat.id)}
            {@const agent = ai.agents.find((a) => a.id === chat.agent)}
            <div class="chat-row" class:current={chat.id === ai.chat} data-testid="ai-chat-row" data-chat={chat.id}>
              {#if renaming === chat.id}
                <input class="rename" aria-label="Chat name" data-testid="ai-chat-rename" bind:value={draft} onkeydown={(e) => (e.key === 'Enter' ? commitRename() : e.key === 'Escape' ? (renaming = null) : undefined)} onblur={commitRename} />
              {:else}
                <button type="button" class="chat-open" onclick={() => openChat(chat.id)}>
                  {@render glyph(chat.agent, agent?.label ?? chat.agent, 14)}
                  <span class="chat-title">{chat.title || 'New chat'}</span>
                  {#if chat.running}<span class="dot green pulse" title="Working" data-testid="ai-chat-running"></span>{/if}
                  <span class="chat-ago">{agoOf(now, chat.updatedAt)}</span>
                </button>
                <button type="button" class="chat-action" aria-label="Rename chat" data-testid="ai-chat-rename-action" onclick={() => beginRename(chat.id, chat.title)}><Pencil size={12} /></button>
                <button type="button" class="chat-action" aria-label="Delete chat" data-testid="ai-chat-delete" onclick={() => tohost({ kind: ToHost.AiDelete, chat: chat.id })}><Trash2 size={12} /></button>
              {/if}
            </div>
          {/each}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  </header>

  <div class="thread" data-testid="ai-thread">
    {#if ai.state === AiState.Starting && !ai.items.length}
      <div class="empty" data-testid="ai-connecting">
        {#if current}<span class="empty-mark">{@render glyph(current.id, current.label, 20)}</span>{/if}
        <p>Connecting…</p>
      </div>
    {:else if !ai.items.length}
      <div class="empty" data-testid="ai-empty">
        {#if current}<span class="empty-mark">{@render glyph(current.id, current.label, 20)}</span>{/if}
        <p>{current ? `Ask ${current.label} to change what you selected.` : 'Ask an agent to change what you selected.'}</p>
        {#if ready}
          <div class="suggestions">{#each SUGGESTIONS as suggestion (suggestion)}<button type="button" class="suggestion" data-testid="ai-suggestion" onclick={() => suggest(suggestion)}>{suggestion}</button>{/each}</div>
        {/if}
      </div>
    {/if}
    {#each ai.items as item, i (i)}
      {#if item.kind === ItemKind.User}
        {@const view = chipView(item.context)}
        <div class="user">
          {#if view}<span class="chip static" title={view.title}>{@render chipBody(view)}</span>{/if}
          {#if item.images?.length}
            <div class="sent-images" data-testid="ai-sent-images">
              {#each item.images as image, at (at)}
                {@const loaded = ai.pictures[image.hash]}
                {#if loaded}
                  <button type="button" class="sent-image" aria-label="Enlarge image {at + 1}" onclick={() => (zoomed = loaded)}><img src="data:{loaded.mimeType};base64,{loaded.data}" alt="Attached {at + 1}" /></button>
                {:else}
                  <span class="sent-image pending" aria-hidden="true"></span>
                {/if}
              {/each}
            </div>
          {/if}
          <p>{item.text}</p>
        </div>
      {:else if item.kind === ItemKind.Agent}
        <div class="reply">
          <span class="reply-mark">{#if current}{@render glyph(current.id, current.label, 14)}{/if}</span>
          <div class="agent">{@html markdown(item.text)}</div>
        </div>
      {:else if item.kind === ItemKind.Thought}
        <details class="thought"><summary>Thinking</summary><div>{item.text}</div></details>
      {:else if item.kind === ItemKind.Tool}
        <details class="tool" data-status={item.tool.status} data-testid="ai-tool">
          <summary>
            <span class="tool-status">
              {#if item.tool.status === ToolStatus.Done}<Check size={12} />{:else if item.tool.status === ToolStatus.Failed}<X size={12} />{:else}<span class="spin"><LoaderCircle size={12} /></span>{/if}
            </span>
            <span class="tool-title">{item.tool.title}</span>
            <ChevronRight class="tool-caret" size={12} />
          </summary>
          {@render diffs(item.tool.diffs)}
        </details>
      {:else if item.kind === ItemKind.Plan}
        <ul class="plan">{#each item.entries as entry, e (e)}<li data-status={entry.status}>{entry.content}</li>{/each}</ul>
      {:else if item.kind === ItemKind.Permission}
        <div class="permission" data-testid="ai-permission">
          <div class="permission-head"><ShieldQuestion size={14} /><span>{item.tool.title}</span></div>
          {@render diffs(item.tool.diffs)}
          {#if item.answer}
            <span class="answer">{item.answer}</span>
          {:else}
            <div class="choices">{#each [...item.options].sort((a, b) => Number(a.allows) - Number(b.allows)) as option (option.id)}<button type="button" class:allow={option.allows} data-testid="ai-option" onclick={() => answer(item.id, option.id, option.name)}>{option.name}</button>{/each}</div>
          {/if}
        </div>
      {:else if item.kind === ItemKind.Error}
        <p class="error">{item.text}</p>
        {#if item === ai.items.at(-1) && ai.state === AiState.Ready}<button type="button" class="connect" data-testid="ai-retry" onclick={retry}>Retry</button>{/if}
      {:else}
        <p class="note">{item.text}</p>
      {/if}
    {/each}
    {#if thinking}<div class="thinking" data-testid="ai-thinking" aria-label="Thinking"><span></span><span></span><span></span></div>{/if}
  </div>

  <div class="composer" role="group" aria-label="Message composer" {ondragover} {ondrop}>
    <input type="file" class="file" accept={ACCEPT} multiple tabindex="-1" aria-hidden="true" data-testid="ai-file" bind:this={fileInput} onchange={onfiles} />
    {#if chip}
      <span class="chip" data-testid="ai-chip" title={chip.title}>{@render chipBody(chip)}<button type="button" aria-label="Remove the selection from the message" onclick={() => (dropped = context)}><X size={11} /></button></span>
    {/if}
    {#if pictures.length}
      <div class="shots" data-testid="ai-shots">
        {#each pictures as picture, at (at)}
          <span class="shot"><img src="data:{picture.mimeType};base64,{picture.data}" alt="Image {at + 1}" /><button type="button" aria-label="Remove image {at + 1}" onclick={() => (pictures = removePicture(pictures, at))}><X size={10} /></button></span>
        {/each}
      </div>
    {/if}
    {#if refusal}
      <p class="refusal" role="status" data-testid="ai-image-notice">{REFUSALS[refusal]}</p>
    {/if}
    {#if block}
      <div class="block" role="status" data-testid="ai-block" data-block={block}>
        <p>{BLOCK_MESSAGES[block]}</p>
        {#if block === SendBlock.NoAgent}
          {#each installHints as agent (agent.id)}
            <p class="install-row"><span>{agent.label}</span><code class="install" title={agent.install} data-testid="ai-install">{agent.install}</code></p>
          {/each}
        {/if}
      </div>
    {/if}
    <textarea rows="1" placeholder={placeholderOf(current?.label ?? null)} aria-label="Message" data-testid="ai-input" bind:this={input} bind:value={text} onkeydown={onkey} {onpaste} onfocus={() => (attempted = true)}></textarea>
    <div class="send">
      <div class="tools">
        <Popover.Root open={plus} onOpenChange={(open) => ((plus = open), (plusSheet = Sheet.Root))}>
          <Popover.Trigger class="round" data-testid="ai-plus" aria-label="Add context"><Plus size={14} /></Popover.Trigger>
          <Popover.Portal>
            <Popover.Content class="agent-menu sheet" align="start" side="top" sideOffset={6} collisionPadding={8} data-testid="ai-plus-menu">
              {#if plusSheet === Sheet.Root}
                <p class="sheet-title">Add context</p>
                <div class="group">
                    <button type="button" class="row" data-testid="ai-add-image" disabled={imageRow.disabled} title={imageRow.hint ?? undefined} onclick={chooseImages}><ImageIcon size={14} /><span class="grow">Add image</span>{#if imageRow.hint}<span class="value">{imageRow.hint}</span>{/if}</button>
                    {#if camera}
                      <button type="button" class="row" data-testid="ai-camera" disabled={shooting} onclick={() => ((plus = false), void shoot())}><Camera size={14} /><span class="grow">Screenshot of the page</span></button>
                    {/if}
                    {#if selectionOff}
                      <button type="button" class="row" data-testid="ai-add-selection" onclick={() => ((dropped = null), (plus = false))}><MousePointerClick size={14} /><span class="grow">Add selection</span></button>
                    {/if}
                  </div>
                <div class="group">
                  {#each rows as row (row.id)}
                    {@const Icon = ROW_ICONS[row.id]}
                    <button type="button" class="row" data-testid="ai-row" data-row={row.id} onclick={() => (plusSheet = ROW_SHEETS[row.id])}>
                      <Icon size={14} /><span class="grow">{row.label}</span><span class="value">{row.value}</span><ChevronRight size={12} />
                    </button>
                  {/each}
                </div>
              {:else if plusSheet === Sheet.Approvals}
                {@render back('Approvals', () => (plusSheet = Sheet.Root))}
                <div class="group">
                  {#each POLICY_ROWS as row (row.id)}
                    <button type="button" class="row stacked" class:danger={row.danger} data-testid="ai-policy-option" data-policy={row.id} onclick={() => setPolicy(row.id)}>
                      <span class="check">{#if row.id === ai.policy}<Check size={12} />{/if}</span>
                      <span class="stack"><span>{row.name}</span><span class="hint">{row.hint}</span></span>
                    </button>
                  {/each}
                </div>
              {:else if plusSheet === Sheet.Mode}
                {@render back(`${current?.label ?? 'Agent'} mode`, () => (plusSheet = Sheet.Root))}
                <div class="group">
                  {#each ai.modes as mode (mode.id)}
                    <button type="button" class="row stacked" data-testid="ai-mode-option" data-mode={mode.id} onclick={() => setMode(mode.id)}>
                      <span class="check">{#if mode.id === ai.mode}<Check size={12} />{/if}</span>
                      <span class="stack"><span>{mode.name}</span>{#if mode.description}<span class="hint">{mode.description}</span>{/if}</span>
                    </button>
                  {/each}
                </div>
              {:else}
                {@render back('Agent', () => (plusSheet = Sheet.Root))}
                <div class="group">
                  {#each available as agent (agent.id)}
                    <button type="button" class="row" data-testid="ai-agent-row" data-agent={agent.id} onclick={() => ((plus = false), pick(agent.id))}>
                      <span class="check">{#if agent.id === ai.agent}<Check size={12} />{/if}</span><span class="grow">{agent.label}</span>
                    </button>
                  {/each}
                </div>
              {/if}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        {#if chipParts.length}
          <Popover.Root open={chipOpen} onOpenChange={(open) => ((chipOpen = open), (chipSheet = model ? Sheet.Models : Sheet.Effort))}>
            <Popover.Trigger class="model-chip" data-testid="ai-model-chip" aria-label="Model and reasoning">
              {#each chipParts as part (part.text)}<span class:muted={part.muted}>{part.text}</span>{/each}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content class="agent-menu sheet" align="start" side="top" sideOffset={6} collisionPadding={8} data-testid="ai-model-menu">
                {#if chipSheet === Sheet.Models && model}
                  <p class="sheet-title">Select a model</p>
                  <div class="group">
                    {#each model.values as value (value.id)}
                      <button type="button" class="row stacked" data-testid="ai-config-option" data-category={model.category} data-value={value.id} onclick={() => setConfig(model.id, value.id)}>
                        <span class="stack"><span>{value.name}</span>{#if value.description}<span class="hint">{value.description}</span>{/if}</span>
                        <span class="grow"></span>
                        {#if value.id === model.current}<Check size={14} />{/if}
                      </button>
                    {/each}
                  </div>
                  {#if effort}
                    <div class="group">
                      <button type="button" class="row" data-testid="ai-effort-row" onclick={() => (chipSheet = Sheet.Effort)}>
                        <span class="grow">{effort.name}</span><span class="value">{valueName(effort)}</span><ChevronRight size={12} />
                      </button>
                    </div>
                  {/if}
                {:else if effort}
                  {@render back(effort.name, model ? () => (chipSheet = Sheet.Models) : null)}
                  <div class="group">
                    {#each effort.values as value (value.id)}
                      <button type="button" class="row stacked" data-testid="ai-config-option" data-category={effort.category} data-value={value.id} onclick={() => setConfig(effort.id, value.id)}>
                        <span class="stack"><span>{value.name}</span>{#if value.description}<span class="hint">{value.description}</span>{/if}</span>
                        <span class="grow"></span>
                        {#if value.id === effort.current}<Check size={14} />{/if}
                      </button>
                    {/each}
                  </div>
                {/if}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        {/if}
      </div>
      {#if busy}
        <button type="button" class="round" aria-label="Stop" data-testid="ai-cancel" onclick={() => tohost({ kind: ToHost.AiCancel })}><Square size={10} fill="currentColor" /></button>
      {:else}
        <button type="button" class="round primary" aria-label="Send" data-testid="ai-send" disabled={!text.trim()} onclick={send}><ArrowUp size={14} /></button>
      {/if}
    </div>
  </div>
</div>

{#if zoomed}
  <button type="button" class="zoom" data-testid="ai-zoom" aria-label="Close the image" onclick={() => (zoomed = null)}><img src="data:{zoomed.mimeType};base64,{zoomed.data}" alt="Attached" /></button>
{/if}

{#snippet back(title: string, onback: (() => void) | null)}
  <div class="sheet-head">
    {#if onback}<button type="button" class="back" aria-label="Back" data-testid="ai-back" onclick={onback}><ChevronLeft size={14} /></button>{/if}
    <p class="sheet-title">{title}</p>
  </div>
{/snippet}

<style>
  :global(.tabs:has([data-testid='ai-panel'])) {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  :global([role='tabpanel']:not([hidden]):has(> [data-testid='ai-panel'])) {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .ai {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 8px 12px;
    font-size: var(--ui-text-sm);
    color: var(--ui-text);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .chat-row {
    display: flex;
    align-items: center;
    border-radius: var(--ui-radius-sm);
  }

  .chat-row:hover,
  .chat-row.current {
    background: var(--ui-input-hover);
  }

  .chat-open {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .chat-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chat-ago {
    flex: none;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .chat-action {
    display: none;
    place-items: center;
    width: 22px;
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .chat-row:hover .chat-action {
    display: grid;
  }

  .chat-action:hover {
    color: var(--ui-text);
  }

  .rename {
    flex: 1;
    height: var(--ui-hit);
    margin: 0 4px;
    padding: 0 6px;
    border: 1px solid var(--ui-accent);
    border-radius: var(--ui-radius-sm);
    outline: 0;
    background: var(--ui-input);
    color: var(--ui-text);
    font: inherit;
  }

  .pulse {
    animation: pulse 1.2s ease-in-out infinite;
  }

  :global(.agent-trigger) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 6px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  :global(.agent-trigger:hover),
  :global(.agent-trigger[data-state='open']) {
    background: var(--ui-input-hover);
  }

  :global(.agent-trigger:focus-visible) {
    outline: 1px solid var(--ui-accent);
  }

  :global(.agent-menu) {
    z-index: 20;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 220px;
    max-width: 280px;
    padding: 4px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-panel);
    box-shadow: 0 0 0 1px var(--ui-divider), 0 12px 32px rgb(0 0 0 / 0.28);
    color: var(--ui-text);
    font-size: var(--ui-text-sm);
  }

  .agent-option {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--ui-hit);
    padding: 0 8px;
    border: 0;
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  button.agent-option:hover {
    background: var(--ui-input-hover);
  }

  .agent-option.off {
    opacity: 0.55;
    cursor: default;
  }

  .agent-name {
    flex: 1;
    text-align: left;
    white-space: nowrap;
  }

  .install {
    font-family: inherit;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .menu-label,
  .menu-note {
    margin: 4px 8px 2px;
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .glyph {
    flex: none;
  }

  .initial {
    display: inline-grid;
    place-items: center;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-weight: 600;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: var(--ui-radius-full);
    flex: none;
  }

  .grey {
    background: #8e8e93;
  }

  .amber {
    background: #ff9f0a;
  }

  .green {
    background: #30d158;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 32px 8px 16px;
    color: var(--ui-text-2);
    text-align: center;
  }

  .connect {
    padding: 6px 12px;
    border: 1px solid transparent;
    border-radius: var(--ui-radius-md);
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
    font: inherit;
    cursor: pointer;
  }

  .empty p {
    margin: 0;
  }

  .empty-mark {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
    color: var(--ui-text);
  }

  .suggestions {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    width: 100%;
    margin-top: 8px;
  }

  .suggestion {
    padding: 6px 10px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: none;
    color: var(--ui-text-2);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .suggestion:hover {
    border-color: var(--ui-field-border-hover);
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .note,
  .install {
    margin: 0;
  }

  .note {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .thread {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .user {
    align-self: flex-end;
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 90%;
    background: var(--ui-input);
    border-radius: var(--ui-radius-md);
    padding: 6px 8px;
  }

  .user p,
  .error {
    margin: 0;
    white-space: pre-wrap;
  }

  .error {
    color: #ff453a;
  }

  .reply {
    display: grid;
    grid-template-columns: 14px 1fr;
    gap: 8px;
  }

  .reply-mark {
    padding-top: 2px;
    color: var(--ui-text-2);
  }

  .agent {
    min-width: 0;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .agent :global(p),
  .agent :global(ul),
  .agent :global(h4) {
    margin: 0 0 8px;
  }

  .agent :global(:last-child) {
    margin-bottom: 0;
  }

  .agent :global(h4) {
    font-size: var(--ui-text-md);
    font-weight: 600;
  }

  .agent :global(ul) {
    padding-left: 18px;
  }

  .agent :global(a) {
    color: var(--ui-accent);
  }

  .agent :global(pre) {
    background: var(--ui-input);
    border-radius: var(--ui-radius-sm);
    padding: 8px;
    overflow-x: auto;
    margin: 0 0 8px;
  }

  .agent :global(code) {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
  }

  .agent :global(p code),
  .agent :global(li code) {
    padding: 1px 4px;
    border-radius: var(--ui-radius-xs);
    background: var(--ui-input);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    align-self: flex-start;
    height: 20px;
    padding: 0 6px;
    border-radius: var(--ui-radius-sm);
    background: var(--ui-input);
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .shots {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .file {
    display: none;
  }

  .refusal {
    margin: 0;
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }

  .sent-images {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .sent-image {
    all: unset;
    display: inline-flex;
    height: 56px;
    border-radius: var(--ui-radius-sm);
    overflow: hidden;
    cursor: zoom-in;
  }

  .sent-image.pending {
    width: 84px;
    background: var(--ui-input-hover);
    cursor: default;
  }

  .sent-image img {
    height: 100%;
    width: auto;
    max-width: 120px;
    object-fit: cover;
  }

  .zoom {
    all: unset;
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: color-mix(in srgb, var(--ui-bg) 85%, transparent);
    cursor: zoom-out;
  }

  .zoom img {
    max-width: 92%;
    max-height: 92%;
    border-radius: var(--ui-radius-md);
  }

  .shot {
    position: relative;
    display: inline-flex;
    height: 44px;
    border-radius: var(--ui-radius-sm);
    overflow: hidden;
    background: var(--ui-input);
  }

  .shot img {
    height: 100%;
    width: auto;
    max-width: 96px;
    object-fit: cover;
  }

  .shot button {
    all: unset;
    position: absolute;
    top: 2px;
    right: 2px;
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-xs);
    background: color-mix(in srgb, var(--ui-bg) 80%, transparent);
    color: var(--ui-text);
    cursor: pointer;
  }

  .chip.static {
    background: color-mix(in srgb, var(--ui-text) 8%, transparent);
  }

  .chip-name {
    color: var(--ui-text);
    white-space: nowrap;
  }

  .chip-place {
    overflow: hidden;
    color: var(--ui-text-3);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chip button {
    all: unset;
    display: grid;
    place-items: center;
    width: 14px;
    height: 14px;
    border-radius: var(--ui-radius-xs);
    color: var(--ui-text-3);
    cursor: pointer;
  }

  .chip button:hover {
    background: var(--ui-input-hover);
    color: var(--ui-text);
  }

  .tool {
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .tool summary {
    display: flex;
    align-items: center;
    gap: 6px;
    height: var(--ui-hit);
    padding: 0 8px;
    color: var(--ui-text-2);
    cursor: pointer;
    list-style: none;
  }

  .tool summary::-webkit-details-marker {
    display: none;
  }

  .tool-title {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tool-status {
    display: grid;
    place-items: center;
    width: 14px;
    flex: none;
  }

  .tool[data-status='done'] .tool-status {
    color: #30d158;
  }

  .tool[data-status='failed'] .tool-status {
    color: #ff453a;
  }

  .tool :global(.tool-caret) {
    flex: none;
    transition: transform var(--ui-dur-fast);
  }

  .tool[open] :global(.tool-caret) {
    transform: rotate(90deg);
  }

  .tool .diff {
    margin: 0 8px 8px;
  }

  .spin {
    display: grid;
    animation: turn 1s linear infinite;
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  .permission {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
    box-shadow: 0 0 0 1px var(--ui-accent);
  }

  .permission-head {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }

  .permission-head :global(svg) {
    flex: none;
    color: var(--ui-accent);
  }

  .answer {
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
  }

  .diff {
    font-family: var(--ui-mono, ui-monospace, monospace);
    font-size: var(--ui-text-xs);
    border-radius: var(--ui-radius-sm);
    overflow: hidden;
    max-height: 160px;
    overflow-y: auto;
    background: var(--ui-panel);
    padding: 4px 0;
  }

  .path {
    color: var(--ui-text-3);
    padding: 0 8px 2px;
  }

  .line {
    white-space: pre-wrap;
    padding: 0 8px;
  }

  .line.added {
    background: color-mix(in srgb, #2ea043 25%, transparent);
  }

  .line.removed {
    background: color-mix(in srgb, #f85149 25%, transparent);
  }

  .plan {
    margin: 0;
    padding-left: 16px;
  }

  .plan li[data-status='completed'] {
    color: var(--ui-text-3);
    text-decoration: line-through;
  }

  .choices {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }

  .choices button {
    height: var(--ui-hit);
    padding: 0 12px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-sm);
    background: none;
    color: var(--ui-text);
    font: inherit;
    cursor: pointer;
  }

  .choices button:hover {
    background: var(--ui-input-hover);
  }

  .choices button.allow {
    border-color: transparent;
    background: var(--ui-accent);
    color: var(--ui-accent-ink);
  }

  .thinking {
    display: flex;
    gap: 4px;
    padding: 4px 0 4px 22px;
  }

  .thinking span {
    width: 5px;
    height: 5px;
    border-radius: var(--ui-radius-full);
    background: var(--ui-text-3);
    animation: pulse 1.2s ease-in-out infinite;
  }

  .thinking span:nth-child(2) {
    animation-delay: 0.15s;
  }

  .thinking span:nth-child(3) {
    animation-delay: 0.3s;
  }

  @keyframes pulse {
    0%,
    80%,
    100% {
      opacity: 0.25;
    }
    40% {
      opacity: 1;
    }
  }

  .composer {
    position: sticky;
    bottom: 8px;
    --landing-orange: #ff5100;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    border: 1px solid var(--ui-field-border);
    border-radius: var(--ui-radius-md);
    background: var(--ui-input);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 6px 8px;
    border-radius: var(--ui-radius-sm);
    background: color-mix(in srgb, var(--ui-orange) 14%, transparent);
    color: var(--ui-orange);
    font-size: var(--ui-text-xs);
  }

  .block p {
    margin: 0;
  }

  .install-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
    color: var(--ui-text-2);
  }

  .install-row code {
    user-select: all;
    overflow-wrap: anywhere;
  }

  .composer:focus-within {
    border-color: var(--ui-accent);
  }

  textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 0;
    border: 0;
    outline: 0;
    background: none;
    color: var(--ui-text);
    font: inherit;
    line-height: 1.5;
    min-height: 1.5em;
    resize: none;
  }

  textarea::placeholder {
    color: var(--ui-text-3);
  }

  .send {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  :global(.model-chip) {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: var(--ui-hit);
    padding: 0 10px;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    font: inherit;
    font-size: var(--ui-text-xs);
    white-space: nowrap;
    cursor: pointer;
  }

  :global(.model-chip .muted) {
    color: var(--ui-text-3);
  }

  :global(.agent-menu.sheet) {
    gap: 8px;
    width: 280px;
    max-width: calc(100vw - 24px);
    padding: 8px;
    border-radius: var(--ui-radius-lg);
  }

  .sheet-title {
    margin: 0;
    padding: 2px 4px;
    color: var(--ui-text-2);
    font-size: var(--ui-text-xs);
    text-align: center;
  }

  .sheet-head {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .sheet-head .sheet-title {
    flex: 1;
    padding-right: 24px;
  }

  .sheet-head .back {
    display: grid;
    place-items: center;
    width: var(--ui-hit);
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: none;
    color: var(--ui-text-2);
    cursor: pointer;
  }

  .group {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--ui-radius-lg);
    background: var(--ui-input);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 36px;
    padding: 6px 12px;
    border: 0;
    border-top: 1px solid var(--ui-divider);
    background: none;
    color: var(--ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .row:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .row:first-child {
    border-top: 0;
  }

  .row:hover {
    background: var(--ui-input-hover);
  }

  .row .grow {
    flex: 1;
  }

  .row .value {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .row.danger .stack > span:first-child {
    color: #ff9f0a;
  }

  .agent-option.stacked {
    align-items: flex-start;
    height: auto;
    padding: 6px 8px;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 2px;
    text-align: left;
  }

  .hint {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }

  .check {
    display: grid;
    place-items: center;
    width: 12px;
    height: 16px;
    flex: none;
  }

  .agent-option.danger .stack > span:first-child {
    color: #ff9f0a;
  }

  :global(.round) {
    display: grid;
    place-items: center;
    width: var(--ui-hit);
    height: var(--ui-hit);
    padding: 0;
    border: 0;
    border-radius: var(--ui-radius-full);
    background: var(--ui-input-hover);
    color: var(--ui-text);
    cursor: pointer;
  }

  :global(.round.primary) {
    background: var(--landing-orange);
    color: var(--ui-accent-ink);
  }

  :global(.round:disabled) {
    opacity: 0.4;
    cursor: default;
  }

  .thought {
    color: var(--ui-text-3);
    font-size: var(--ui-text-xs);
  }
</style>
