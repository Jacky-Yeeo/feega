import { describe, expect, it } from 'vitest';
import { LINKS_PATH, NEW_PROJECT_PATH, PROJECT_PATH, envPathOf, isEditorPath, isEnvPath, isProjectPath, projectLocationOf, desktopLinkOf, projectPathOf, repoOfSlug, slugOfRepo } from './paths';

describe('desktop link', () => {
  it('names the repo and the branch', () => {
    expect(desktopLinkOf('ada/site', 'dev')).toBe('feega://open?repo=ada%2Fsite&branch=dev');
    expect(desktopLinkOf('ada/site', null)).toBe('feega://open?repo=ada%2Fsite');
  });

  it('only opens the app for a project with no repo', () => {
    expect(desktopLinkOf(null, null)).toBe('feega://open');
  });
});

describe('project paths', () => {
  it('turns a repo into a slug and back', () => {
    expect(slugOfRepo('ada/site')).toBe('ada--site');
    expect(repoOfSlug('ada--site')).toBe('ada/site');
  });

  it('keeps a double dash inside the repo name', () => {
    expect(repoOfSlug(slugOfRepo('ada/my--site'))).toBe('ada/my--site');
  });

  it.each(['new', 'nodash', '--x', 'a--', 'a/b--c', ''])('%s is no repo slug', (slug) => {
    expect(repoOfSlug(slug)).toBeNull();
  });

  it('puts a project under /app/p', () => {
    expect(PROJECT_PATH).toBe('/app/p');
    expect(projectPathOf('ada/site')).toBe('/app/p/ada--site');
    expect(NEW_PROJECT_PATH).toBe('/app/p/new');
    expect(LINKS_PATH).toBe('/app/links');
  });

  it('recognises project paths and nothing that only looks like one', () => {
    expect(isProjectPath('/app/p/new')).toBe(true);
    expect(isProjectPath('/app/p/ada--site')).toBe(true);
    expect(isProjectPath('/app/p/ada--site/')).toBe(true);
    expect(isProjectPath('/app/p')).toBe(false);
    expect(isProjectPath('/app/pricing')).toBe(false);
    expect(isProjectPath('/app/p/a/b')).toBe(false);
  });

  it('maps an old review link to its project page, keeping branch, room and page', () => {
    const location = projectLocationOf(new URLSearchParams('repo=ada/site&ref=feat/x&room=r1&path=/pricing'));

    expect(location).toBe('/app/p/ada--site?ref=feat%2Fx&room=r1&path=%2Fpricing');
  });

  it('maps an old review link with only a repo to the bare project page', () => {
    expect(projectLocationOf(new URLSearchParams('repo=ada/site'))).toBe('/app/p/ada--site');
  });

  it('sends an old link without a valid repo to the repo picker', () => {
    expect(projectLocationOf(new URLSearchParams(''))).toBe('/app/p/new');
    expect(projectLocationOf(new URLSearchParams('repo=nope'))).toBe('/app/p/new');
  });
});

describe('editor path', () => {
  it('is a project page that is not the repo picker', () => {
    expect(isEditorPath('/app/p/ada--site')).toBe(true);
    expect(isEditorPath('/app/p/ada--site/')).toBe(true);
    expect(isEditorPath('/app/p/new')).toBe(false);
    expect(isEditorPath('/app/p/new', '?stack=next&template=blank&name=Shop')).toBe(true);
    expect(isEditorPath('/app/p/new', '?stack=rails&template=blank&name=Shop')).toBe(false);
    expect(isEditorPath('/app')).toBe(false);
    expect(isEditorPath('/app/links')).toBe(false);
  });

  it('is a sandbox page, so it renders without the app shell like a project page', () => {
    expect(isEditorPath('/app/sandbox/0b7e2c1a-4d3f-4a8e-9c61-5f2d8a7b3e10')).toBe(true);
    expect(isEditorPath('/app/sandbox/x')).toBe(false);
  });
});

describe('env vars page path', () => {
  const ID = '3d0c99ab-fb98-44ea-88ec-2173ecef5c3b';

  it('is made from the project id and recognised back', () => {
    expect(envPathOf(ID)).toBe(`/app/env/${ID}`);
    expect(isEnvPath(envPathOf(ID))).toBe(true);
  });

  it('is not an editor path, so the app shell stays around it', () => {
    expect(isEditorPath(envPathOf(ID))).toBe(false);
  });

  it('also takes a repo slug, which the page turns into the project id', () => {
    expect(isEnvPath('/app/env/ada--site')).toBe(true);
    expect(isEnvPath('/app/env/ada--site/x')).toBe(false);
  });
});
