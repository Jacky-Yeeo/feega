import { describe, expect, it } from 'vitest';
import { Result, Step, prepareInvite, runInvite, type InvitePorts, type StepReport } from './invite-run';
import { memoryFiles } from './memory-files';

const FEEGA = 'https://oh.feega.app';
const ASTRO = { 'package.json': JSON.stringify({ dependencies: { astro: '1' }, homepage: 'https://client.com' }), 'src/layouts/Layout.astro': '<body></body>' };
const VIEW = JSON.stringify({ title: 'Orders', source: { kind: 'http', url: 'https://api.x.com', headers: { authorization: 'Bearer ${API_TOKEN}' } }, show: { shape: 'table' } });

type Calls = { written: string[]; registered: string[]; keys: { origin: string; vars: { key: string; value: string }[] }[]; invited: string[]; asked: string[]; connected: number };

function setup(options: { files?: Record<string, string>; role?: string; github?: boolean; connects?: boolean; remote?: string | null; writeFails?: boolean; mailSent?: boolean } = {}) {
  const calls: Calls = { written: [], registered: [], keys: [], invited: [], asked: [], connected: 0 };
  let github = options.github ?? true;
  const ports: InvitePorts = {
    feega: FEEGA,
    files: memoryFiles(options.files ?? ASTRO),
    git: { remote: async () => (options.remote === undefined ? 'git@github.com:acme/site.git' : options.remote), remoteHead: async () => 'origin/main', branch: async () => 'main' },
    write: async (edit) => {
      if (options.writeFails) {
        return { ok: false, reason: 'read-only' };
      }
      calls.written.push(edit.path);

      return { ok: true };
    },
    cloud: {
      status: async () => ({ orgId: 'org-1', role: options.role ?? 'admin', github }),
      connectGithub: async () => {
        calls.connected += 1;
        github = options.connects ?? true;

        return github;
      },
      askAdmin: async (request) => void calls.asked.push(request.repo),
      registerSite: async (site) => void calls.registered.push(`${site.origin} ${site.repo} ${site.branch}`),
      putKeys: async (origin, vars) => void calls.keys.push({ origin, vars }),
      invite: async (_org, email) => (calls.invited.push(email), { emailSent: options.mailSent ?? true }),
      studioUrl: (origin) => `${FEEGA}/studio/${new URL(origin).host}`
    }
  };

  return { ports, calls };
}

async function run(options: Parameters<typeof setup>[0], input: { emails: string[]; site?: string; uploadKeys?: boolean }) {
  const { ports, calls } = setup(options);
  const reports: StepReport[] = [];
  const outcome = await runInvite(ports, { uploadKeys: false, ...input }, (report) => reports.push(report));
  const of = (step: Step) => reports.filter((report) => report.step === step).at(-1);

  return { calls, reports, outcome, of };
}

describe('runInvite', () => {
  it('does every step and returns the Studio link', async () => {
    const { calls, of, outcome } = await run({}, { emails: ['bea@client.com'] });

    expect(calls.written).toEqual(['src/layouts/Layout.astro', 'public/_headers']);
    expect(calls.registered).toEqual(['https://client.com acme/site main']);
    expect(calls.invited).toEqual(['bea@client.com']);
    expect([Step.Project, Step.Site, Step.Code, Step.Github, Step.Register, Step.Invite].map((step) => of(step)?.result)).toEqual(Array(6).fill(Result.Done));
    expect(outcome).toEqual({ studio: 'https://oh.feega.app/studio/client.com' });
  });

  it('uses the address typed in when none is detected', async () => {
    const { calls } = await run({ files: { ...ASTRO, 'package.json': JSON.stringify({ dependencies: { astro: '1' } }) } }, { emails: ['a@b.com'], site: 'https://typed.com/' });

    expect(calls.registered).toEqual(['https://typed.com acme/site main']);
  });

  it('stops and asks for the address when none is detected or typed', async () => {
    const { calls, of, outcome } = await run({ files: { ...ASTRO, 'package.json': JSON.stringify({ dependencies: { astro: '1' } }) } }, { emails: ['a@b.com'] });

    expect(of(Step.Site)?.result).toBe(Result.Failed);
    expect(calls.written).toEqual([]);
    expect(outcome).toEqual({ studio: null });
  });

  it('stops when the project has no GitHub remote', async () => {
    const { calls, of } = await run({ remote: null }, { emails: ['a@b.com'] });

    expect(of(Step.Project)?.result).toBe(Result.Failed);
    expect(calls.registered).toEqual([]);
  });

  it('writes nothing twice: already-installed code reports done', async () => {
    const files = { ...ASTRO, 'src/layouts/Layout.astro': '<body><script src="https://oh.feega.app/feega-site.js" defer></script></body>', 'public/_headers': '/*\n  Content-Security-Policy: frame-ancestors https://oh.feega.app\n' };
    const { calls, of } = await run({ files }, { emails: ['a@b.com'] });

    expect(calls.written).toEqual([]);
    expect(of(Step.Code)?.result).toBe(Result.Done);
  });

  it('warns with the manual step when a header cannot be written', async () => {
    const { of, calls } = await run({ files: { ...ASTRO, 'public/_headers': "/*\n  Content-Security-Policy: frame-ancestors 'none'\n" } }, { emails: ['a@b.com'] });

    expect(of(Step.Code)?.result).toBe(Result.Warn);
    expect(of(Step.Code)?.text).toContain('frame-ancestors');
    expect(calls.invited).toEqual(['a@b.com']);
  });

  it('fails the code step when a file cannot be written', async () => {
    const { of, calls } = await run({ writeFails: true }, { emails: ['a@b.com'] });

    expect(of(Step.Code)?.result).toBe(Result.Failed);
    expect(calls.invited).toEqual([]);
  });

  it('an admin connects GitHub inline', async () => {
    const { calls, of } = await run({ github: false }, { emails: ['a@b.com'] });

    expect(calls.connected).toBe(1);
    expect(of(Step.Github)?.result).toBe(Result.Done);
    expect(calls.invited).toEqual(['a@b.com']);
  });

  it('waits when GitHub does not get connected', async () => {
    const { calls, of, outcome } = await run({ github: false, connects: false }, { emails: ['a@b.com'] });

    expect(of(Step.Github)?.result).toBe(Result.Waiting);
    expect(calls.registered).toEqual([]);
    expect(outcome).toEqual({ studio: null });
  });

  it('a developer asks the admin instead of connecting', async () => {
    const { calls, of } = await run({ github: false, role: 'developer' }, { emails: ['a@b.com'] });

    expect(calls.connected).toBe(0);
    expect(calls.asked).toEqual(['acme/site']);
    expect(of(Step.Github)?.result).toBe(Result.Waiting);
    expect(calls.written).toEqual(['src/layouts/Layout.astro', 'public/_headers']);
    expect(calls.registered).toEqual([]);
  });

  it('a developer with GitHub connected still cannot register or invite', async () => {
    const { calls, of } = await run({ role: 'developer' }, { emails: ['a@b.com'] });

    expect(of(Step.Register)?.result).toBe(Result.Waiting);
    expect(calls.invited).toEqual([]);
  });

  it('a content editor writes nothing to the repo and asks nobody', async () => {
    const { calls, of } = await run({ role: 'content_editor' }, { emails: ['a@b.com'] });

    expect(calls.written).toEqual([]);
    expect(calls.asked).toEqual([]);
    expect(of(Step.Code)?.result).toBe(Result.Waiting);
  });

  describe('keys', () => {
    const withViews = { ...ASTRO, '.feega/views/o.json': VIEW, '.env': 'API_TOKEN=s3cret\nUNRELATED=1' };

    it('uploads only the names the views use, and only when confirmed', async () => {
      const yes = await run({ files: withViews }, { emails: ['a@b.com'], uploadKeys: true });
      const no = await run({ files: withViews }, { emails: ['a@b.com'], uploadKeys: false });

      expect(yes.calls.keys).toEqual([{ origin: 'https://client.com', vars: [{ key: 'API_TOKEN', value: 's3cret' }] }]);
      expect(yes.of(Step.Keys)?.result).toBe(Result.Done);
      expect(no.calls.keys).toEqual([]);
      expect(no.of(Step.Keys)?.result).toBe(Result.Skipped);
    });

    it('never puts a value in a report', async () => {
      const { reports } = await run({ files: withViews }, { emails: ['a@b.com'], uploadKeys: true });

      expect(JSON.stringify(reports)).not.toContain('s3cret');
    });

    it('warns about names missing from the local env', async () => {
      const { of } = await run({ files: { ...ASTRO, '.feega/views/o.json': VIEW } }, { emails: ['a@b.com'], uploadKeys: true });

      expect(of(Step.Keys)?.result).toBe(Result.Warn);
      expect(of(Step.Keys)?.text).toContain('API_TOKEN');
    });

    it('skips when no view uses a key', async () => {
      const { of } = await run({}, { emails: ['a@b.com'], uploadKeys: true });

      expect(of(Step.Keys)?.result).toBe(Result.Skipped);
    });
  });

  it('without an email it sets the Studio up, skips the invite and still returns the link', async () => {
    const { calls, of, outcome } = await run({}, { emails: [] });

    expect(calls.registered).toEqual(['https://client.com acme/site main']);
    expect(calls.invited).toEqual([]);
    expect(of(Step.Invite)?.result).toBe(Result.Skipped);
    expect(outcome).toEqual({ studio: 'https://oh.feega.app/studio/client.com' });
  });

  it('sends one invite per email; one failure does not stop the others', async () => {
    const { ports, calls } = setup();
    ports.cloud.invite = async (_org, email) => {
      if (email === 'bad@x.com') {
        throw new Error('rejected');
      }
      calls.invited.push(email);

      return { emailSent: true };
    };
    const reports: StepReport[] = [];
    const outcome = await runInvite(ports, { emails: ['a@x.com', 'bad@x.com', 'c@x.com'], uploadKeys: false }, (report) => reports.push(report));
    const invites = reports.filter((report) => report.step === Step.Invite);

    expect(calls.invited).toEqual(['a@x.com', 'c@x.com']);
    expect(invites.map((report) => [report.who, report.result])).toEqual([['a@x.com', Result.Done], ['bad@x.com', Result.Failed], ['c@x.com', Result.Done]]);
    expect(outcome).toEqual({ studio: 'https://oh.feega.app/studio/client.com' });
  });

  it('warns when the invite email could not be sent', async () => {
    const { of } = await run({ mailSent: false }, { emails: ['a@b.com'] });

    expect(of(Step.Invite)?.result).toBe(Result.Warn);
  });
});

describe('runInvite failures', () => {
  it('reports a thrown cloud error on the step that was running', async () => {
    const { ports } = setup();
    ports.cloud.registerSite = async () => {
      throw new Error('503 from Feega');
    };
    const reports: StepReport[] = [];
    const outcome = await runInvite(ports, { emails: ['a@b.com'], uploadKeys: false }, (report) => reports.push(report));

    expect(reports.at(-1)).toEqual({ step: Step.Register, result: Result.Failed, text: '503 from Feega' });
    expect(outcome).toEqual({ studio: null });
  });
});

describe('prepareInvite', () => {
  it('reports what the form needs', async () => {
    const { ports } = setup({ files: { ...ASTRO, '.feega/views/o.json': VIEW } });

    expect(await prepareInvite(ports)).toEqual({ repo: 'acme/site', branch: 'main', site: 'https://client.com', keyNames: ['API_TOKEN'] });
  });

  it('leaves the site empty when none is detected', async () => {
    const { ports } = setup({ files: { 'index.html': '<body></body>' } });

    expect((await prepareInvite(ports)).site).toBeNull();
  });
});
