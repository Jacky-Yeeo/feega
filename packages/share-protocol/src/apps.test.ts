import { describe, expect, it } from 'vitest';
import { APPS_LINE, appsLineOf, appsOfLine } from './apps';

describe('the apps line', () => {
  it('carries each app folder with its framework, and reads back the same', () => {
    const choices = [{ dir: 'apps/web', framework: 'next' }, { dir: 'apps/docs', framework: 'astro' }];

    expect(appsLineOf(choices)).toBe(`${APPS_LINE} apps/web:next,apps/docs:astro`);
    expect(appsOfLine(appsLineOf(choices))).toEqual(choices);
  });

  it('reads the root folder as an empty dir', () => {
    expect(appsOfLine(appsLineOf([{ dir: '', framework: 'vite' }]))).toEqual([{ dir: '', framework: 'vite' }]);
  });

  it('drops entries that are not a plain folder and a framework', () => {
    expect(appsOfLine(`${APPS_LINE} ../x:next,a b:next,apps/web:next,broken`)).toEqual([{ dir: 'apps/web', framework: 'next' }]);
  });

  it('reads anything else as no apps', () => {
    expect(appsOfLine('feega: editor ready')).toEqual([]);
    expect(appsOfLine('')).toEqual([]);
  });
});
