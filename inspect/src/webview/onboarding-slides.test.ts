import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MCP_COMMAND, MCP_DOCS_URL } from './onboarding-slides';

const DOCS_ORIGIN = 'https://docs.feega.app/';
const DOCS_CONTENT = fileURLToPath(new URL('../../../web-docs/src/content/docs/', import.meta.url));

describe('MCP_DOCS_URL', () => {
  it('apre la pagina docs che spiega la connessione via MCP', () => {
    expect(MCP_DOCS_URL.startsWith(DOCS_ORIGIN)).toBe(true);

    const slug = MCP_DOCS_URL.slice(DOCS_ORIGIN.length).replace(/\/$/, '');

    expect(slug).toBe('more/connect-your-agent-via-mcp');
    expect(existsSync(join(DOCS_CONTENT, `${slug}.md`))).toBe(true);
  });
});

describe('MCP_COMMAND', () => {
  it('passa -y a npx così il server stdio non si blocca sul prompt di installazione', () => {
    expect(MCP_COMMAND).toBe('claude mcp add feega -- npx -y feega mcp');
  });
});

describe('SLIDES', () => {
  it('non mostra più la slide "you design, your agent codes"', async () => {
    const { SLIDES } = await import('./onboarding-slides');
    const { OnboardingStep } = await import('../messages');

    expect(SLIDES.map((slide) => slide.step)).not.toContain(OnboardingStep.Agent);
  });
});

describe('SLIDES order', () => {
  it('presents live share and the relay after sign-in and before support', async () => {
    const { SLIDES } = await import('./onboarding-slides');
    const { OnboardingStep } = await import('../messages');

    expect(SLIDES.map((slide) => slide.step)).toEqual([
      OnboardingStep.Welcome,
      OnboardingStep.LocalAgents,
      OnboardingStep.Agents,
      OnboardingStep.SignIn,
      OnboardingStep.Profile,
      OnboardingStep.Team,
      OnboardingStep.LiveShare,
      OnboardingStep.Relay,
      OnboardingStep.Support
    ]);
  });

  it('names the real Share button and the Not now guest path', async () => {
    const { SLIDES, slideIndexOf } = await import('./onboarding-slides');
    const { OnboardingStep } = await import('../messages');
    const text = (step: OnboardingStep) => `${SLIDES[slideIndexOf(step)].body} ${SLIDES[slideIndexOf(step)].more ?? ''}`;

    expect(text(OnboardingStep.LiveShare)).toContain('Share');
    expect(text(OnboardingStep.Relay)).toContain('Not now');
  });
});

describe('slidesShown', () => {
  it('hides the profile and team steps until the account is signed in with the questions pending', async () => {
    const { slidesShown } = await import('./onboarding-slides');
    const { OnboardingStep } = await import('../messages');

    expect(slidesShown(false).map((slide) => slide.step)).not.toContain(OnboardingStep.Profile);
    expect(slidesShown(false).map((slide) => slide.step)).not.toContain(OnboardingStep.Team);
    expect(slidesShown(true).map((slide) => slide.step)).toEqual(expect.arrayContaining([OnboardingStep.Profile, OnboardingStep.Team]));
  });
});

describe('CLAUDE_ROWS', () => {
  it('copies the Claude Code command, the two plugin lines and the any-agent prompt', async () => {
    const { CLAUDE_ROWS } = await import('./onboarding-slides');

    expect(CLAUDE_ROWS.map((row) => row.text)).toEqual([
      'claude mcp add --transport http feega https://oh.feega.app/mcp',
      '/plugin marketplace add andreabuttarelli/feega\n/plugin install feega@feega',
      'set up feega \u2014 https://www.feega.app/llms.txt'
    ]);
  });

  it('gives every row its own key so copy feedback stays on one button', async () => {
    const { CLAUDE_ROWS } = await import('./onboarding-slides');

    expect(new Set(CLAUDE_ROWS.map((row) => row.key)).size).toBe(CLAUDE_ROWS.length);
  });

  it('opens the Add to Claude.ai link', async () => {
    const { CLAUDE_CONNECTOR_LINK } = await import('./onboarding-slides');

    expect(CLAUDE_CONNECTOR_LINK).toBe('https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Feega&connectorUrl=https%3A%2F%2Foh.feega.app%2Fmcp');
  });
});

describe('slideIndexOf', () => {
  it('finds the connect-your-agents slide so the menu can open it', async () => {
    const { SLIDES, slideIndexOf } = await import('./onboarding-slides');
    const { OnboardingStep } = await import('../messages');

    expect(SLIDES[slideIndexOf(OnboardingStep.Agents)].step).toBe(OnboardingStep.Agents);
  });
});

describe('slidesFor', () => {
  it('desktop: tells the app story, ends with sign in then support, no connect-agent slide', async () => {
    const { slidesFor, Surface } = await import('./onboarding-slides');
    const { OnboardingStep } = await import('../messages');

    expect(slidesFor(Surface.Desktop).map((slide) => slide.step)).toEqual([
      OnboardingStep.Welcome,
      OnboardingStep.LocalAgents,
      OnboardingStep.LiveShare,
      OnboardingStep.Relay,
      OnboardingStep.SignIn,
      OnboardingStep.Support
    ]);
  });

  it('editor: keeps the editor slides unchanged', async () => {
    const { slidesFor, Surface, SLIDES } = await import('./onboarding-slides');

    expect(slidesFor(Surface.Editor)).toEqual(SLIDES);
  });

  it('every desktop step is a step the telemetry endpoint accepts', async () => {
    const { slidesFor, Surface } = await import('./onboarding-slides');
    const { readFileSync } = await import('node:fs');
    const usage = readFileSync(fileURLToPath(new URL('../../../src/lib/server/telemetry/usage.ts', import.meta.url)), 'utf8');

    for (const slide of slidesFor(Surface.Desktop)) {
      expect(usage).toContain(`'${slide.step}'`);
    }
  });
});
