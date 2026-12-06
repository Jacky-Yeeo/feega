import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { ToView, type Source } from '../src/messages.ts';
import { AgentView, MessageKind, NOT_CONNECTED, Problem, StepKind, StepStatus, type AgentStep, type CloudAgent } from '../src/webview/cloud-agent.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SUFFIX = process.env.SHOT_SUFFIX ?? '';
const APP = process.env.INSPECT_APP_ROOT!;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const FLASH_PEAK_MS = 420;
const SETTLE_MS = 700;
const SHORT_HEADLINE = 'Plan your launch in an afternoon';
mkdirSync(SHOTS, { recursive: true });

const T0 = new Date('2026-12-06T10:42:03').getTime();
const PROMPTS = ['Make the hero headline shorter and punchier', 'Change the Start free button to the brand orange', 'Tighten the space between the headline and the subtitle'];
const CONNECTED: CloudAgent = { ...NOT_CONNECTED, view: AgentView.Idle, connector: 'Feega connector · Claude', project: 'northwind', prompts: PROMPTS };

const steps = (flash: Source): AgentStep[] => [
  { id: 'read', kind: StepKind.Read, label: 'src/routes/+page.svelte', at: T0, status: StepStatus.Done },
  { id: 'edit', kind: StepKind.Edit, label: 'hero headline', at: T0 + 2000, status: StepStatus.Done, added: 1, removed: 1, flash },
  { id: 'server', kind: StepKind.Server, label: 'dev server', at: T0 + 5000, status: StepStatus.Done },
  { id: 'shot', kind: StepKind.Screenshot, label: '', at: T0 + 8000, status: StepStatus.Running }
];

const messages: CloudAgent['messages'] = [
  { id: 'm1', kind: MessageKind.Note, text: "Starting: I'll shorten the hero headline.", at: T0 - 1000 },
  { id: 'm2', kind: MessageKind.Done, text: "**Done.** Headline is now *Edit your app visually*.\n\nWant me to tighten the subtitle too?", at: T0 + 9000 },
  { id: 'm3', kind: MessageKind.Question, text: 'Keep the **Start free** button as is, or match the brand orange?', at: T0 + 10000 }
];

const { page, pickAt, reply, close } = await openPanel(APP);
const hero = (await pickAt('h1'))!;
await page.waitForTimeout(400);

const send = async (agent: CloudAgent) => {
  await reply({ kind: ToView.CloudAgent, agent });
  await page.waitForTimeout(SETTLE_MS);
};

const shoot = async (name: string) => {
  await page.screenshot({ path: join(SHOTS, `${name}${SUFFIX}.png`) });
  await page.locator('[data-testid=right-bar]').screenshot({ path: join(SHOTS, `${name}-panel${SUFFIX}.png`) });
};

async function openAgentTab(p: Page) {
  await p.locator('[data-testid=ai-tab]').click();
  await p.locator('[data-testid=agent-panel]').waitFor();
}

async function states(prefix: string) {
  await send(NOT_CONNECTED);
  await openAgentTab(page);
  assert.match(await page.locator('[data-testid=agent-connect]').innerText(), prefix === 'desktop' ? /Connect Claude\.ai/ : /Open in Claude/);
  assert.equal(await page.locator('[data-testid=agent-connect]').getAttribute('href'), 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp');
  await send({ ...NOT_CONNECTED, project: 'northwind', prompts: PROMPTS });
  await shoot(`1-not-connected-${prefix}`);

  if (prefix === 'desktop') {
    await page.locator('[data-testid=agent-qr-toggle]').click();
    await page.waitForTimeout(SETTLE_MS);
    await shoot(`1b-not-connected-qr-${prefix}`);
  }

  await page.locator('[data-testid=agent-copy]').first().click();
  await page.waitForTimeout(200);
  await shoot(`1c-prompt-copied-${prefix}`);

  await send(CONNECTED);
  await shoot(`3-connected-idle-${prefix}`);

  if (prefix === 'desktop') {
    await pickAt('.button');
    await openAgentTab(page);
    await page.frameLocator('[data-testid=app-frame]').locator('h1').evaluate((el, text) => (el.textContent = text), SHORT_HEADLINE);
    await page.waitForTimeout(300);
  }
  await reply({ kind: ToView.CloudAgent, agent: { ...CONNECTED, view: AgentView.Working, messages: messages.slice(0, 1), steps: steps(hero.source) } });
  await page.waitForTimeout(FLASH_PEAK_MS);
  if (prefix === 'desktop') {
    assert.ok(await page.locator('[data-testid=agent-flash]').count(), 'the canvas flashes the changed element');
  }
  await shoot(`4-working-${prefix}`);

  await send({ ...CONNECTED, view: AgentView.Working, messages, steps: steps(hero.source).map((s) => ({ ...s, status: StepStatus.Done })) });
  await shoot(`4c-done-${prefix}`);

  await page.locator('[data-testid=agent-undo]').click();
  await page.waitForTimeout(SETTLE_MS);
  assert.equal(await page.locator('[data-testid=agent-step][data-status=undone]').count(), 1);
  await shoot(`4b-undone-${prefix}`);

  await send({ ...CONNECTED, view: AgentView.Working, steps: steps(hero.source).map((s) => ({ ...s, status: s.id === 'edit' ? StepStatus.Changed : StepStatus.Done })) });
  assert.equal(await page.locator('[data-testid=agent-conflict]').count(), 1);
  await shoot(`5a-undo-conflict-${prefix}`);

  await send({ ...CONNECTED, problem: Problem.Asleep });
  await shoot(`5b-error-asleep-${prefix}`);

  await send({ ...CONNECTED, problem: Problem.NotSignedIn });
  await shoot(`5c-error-not-signed-in-${prefix}`);
}

await states('desktop');

await page.setViewportSize(PHONE);
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=phone-right]').click();
await page.waitForTimeout(SETTLE_MS);
await states('phone');

await page.setViewportSize(DESKTOP);
await close();
