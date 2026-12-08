import { describe, expect, it } from 'vitest';
import { PAGE_LOADING } from '../../../packages/share-protocol/src/loading';
import { StartCause } from '../host/start-cause';
import { emptyText, loadedPage, Preview, previewOf, stallCause } from './preview-load';

describe('previewOf', () => {
  it('is loading while the page has not finished loading', () => {
    expect(previewOf({ bridged: false, pageLoaded: false, graceOver: false, stalled: false })).toBe(Preview.Loading);
  });

  it('keeps loading after the page loaded until the bridge had its grace period', () => {
    expect(previewOf({ bridged: false, pageLoaded: true, graceOver: false, stalled: false })).toBe(Preview.Loading);
  });

  it('reports a missing source map only after the page loaded and the grace ran out', () => {
    expect(previewOf({ bridged: false, pageLoaded: true, graceOver: true, stalled: false })).toBe(Preview.NoBridge);
  });

  it('is ready once the bridge connects, whatever else is set', () => {
    expect(previewOf({ bridged: true, pageLoaded: false, graceOver: true, stalled: false })).toBe(Preview.Ready);
  });
});

describe('emptyText', () => {
  it('never claims the source map is missing while the page is loading', () => {
    expect(emptyText(Preview.Loading)).not.toMatch(/source map/);
    expect(emptyText(Preview.NoBridge)).toMatch(/source map/);
  });

  it('tells the user to click anything once the page is ready', () => {
    expect(emptyText(Preview.Ready)).toBe('Click anything in the page to edit it');
  });
});

describe('loadedPage', () => {
  it('does not count the relay loader as the page: the canvas keeps its loader while the app compiles', () => {
    expect(loadedPage(PAGE_LOADING)).toBe(false);
    expect(loadedPage(undefined)).toBe(true);
    expect(loadedPage({ kind: 'other' })).toBe(true);
  });
});

describe('a preview that stays silent', () => {
  it('says the page never loaded once the wait ran out', () => {
    expect(previewOf({ bridged: false, pageLoaded: false, graceOver: true, stalled: true })).toBe(Preview.PageNotLoaded);
    expect(emptyText(Preview.PageNotLoaded)).toMatch(/did not load/);
  });

  it('says the source map is missing once a loaded page never connected', () => {
    expect(previewOf({ bridged: false, pageLoaded: true, graceOver: true, stalled: true })).toBe(Preview.NoBridge);
  });

  it('is ready if the bridge connected, stalled or not', () => {
    expect(previewOf({ bridged: true, pageLoaded: false, graceOver: true, stalled: true })).toBe(Preview.Ready);
  });

  it('reports a cause only for the states that stall', () => {
    expect(stallCause(Preview.PageNotLoaded)).toBe(StartCause.PageNotLoaded);
    expect(stallCause(Preview.NoBridge)).toBe(StartCause.NoBridge);
    expect(stallCause(Preview.Loading)).toBeNull();
    expect(stallCause(Preview.Ready)).toBeNull();
  });
});
