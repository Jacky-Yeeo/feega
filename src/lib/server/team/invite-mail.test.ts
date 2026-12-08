import { beforeEach, describe, expect, it, vi } from 'vitest';

const sent = vi.hoisted(() => ({ sendEmail: vi.fn(async () => {}) }));

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/email', async (importOriginal) => ({ ...(await importOriginal<typeof import('$lib/server/email')>()), sendEmail: sent.sendEmail }));

const { inviteMailer } = await import('./invite-mail');

const MAIL = { to: 'ana@dazero.co', orgName: 'Acme Design', role: 'developer', inviterId: 'u1', acceptUrl: 'https://oh.feega.app/login?invite_token=abc' } as const;

const lastMail = () => (sent.sendEmail.mock.calls.at(-1) as unknown as [{ subject: string; html: string; text: string }])[0];

beforeEach(() => {
  sent.sendEmail.mockClear();
});

describe('invite email', () => {
  it('names the inviter, the team and the role in the subject and the body', async () => {
    await inviteMailer({ inviterName: 'Marta Rossi', inviterEmail: 'marta@dazero.co', origin: 'https://oh.feega.app' })(MAIL);

    const { subject, html, text } = lastMail();

    expect(subject).toBe('Marta Rossi invited you to Acme Design on Feega');
    expect(text).toContain('Marta Rossi invited you to join Acme Design as a developer');
    expect(html).toContain('Marta Rossi invited you to join Acme Design as a developer');
  });

  it('puts the accept link behind a button and in the plain text', async () => {
    await inviteMailer({ inviterName: null, inviterEmail: 'marta@dazero.co', origin: 'https://oh.feega.app' })(MAIL);

    const { html, text } = lastMail();

    expect(html).toContain(`href="${MAIL.acceptUrl}"`);
    expect(text).toContain(MAIL.acceptUrl);
  });

  it('falls back to the inviter email, then to a teammate', async () => {
    await inviteMailer({ inviterName: null, inviterEmail: 'marta@dazero.co', origin: 'https://oh.feega.app' })(MAIL);
    expect(lastMail().subject).toBe('marta@dazero.co invited you to Acme Design on Feega');

    await inviteMailer({ inviterName: null, inviterEmail: undefined, origin: 'https://oh.feega.app' })(MAIL);
    expect(lastMail().subject).toBe('A teammate invited you to Acme Design on Feega');
  });

  it('says a viewer is free', async () => {
    await inviteMailer({ inviterName: 'Marta', inviterEmail: undefined, origin: 'https://oh.feega.app' })({ ...MAIL, role: 'viewer' });

    expect(lastMail().text).toContain('as a viewer');
    expect(lastMail().text).toContain('Viewers can read everything and are free');
  });

  it('escapes the team name in the html', async () => {
    await inviteMailer({ inviterName: 'Marta', inviterEmail: undefined, origin: 'https://oh.feega.app' })({ ...MAIL, orgName: '<b>x</b>' });

    expect(lastMail().html).not.toContain('<b>x</b>');
  });
});
