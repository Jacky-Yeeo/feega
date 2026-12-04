import { describe, expect, it } from 'vitest';
import { addMotion, motion, wireMotion, type MotionDriver } from './motion-state.svelte';

const driver = (calls: string[]): MotionDriver => ({
  read: (source) => calls.push(`read ${source}`),
  seek: () => undefined,
  play: () => undefined,
  replay: () => undefined,
  trigger: () => undefined,
  ease: () => undefined,
  edit: () => undefined,
  scan: () => calls.push('scan'),
  add: (at) => calls.push(`add ${at}`)
});

describe('addMotion', () => {
  it('writes the animation, then opens the timeline on that element', () => {
    const calls: string[] = [];
    wireMotion(driver(calls));

    addMotion('src/App.tsx:3:5');

    expect(calls[0]).toBe('add src/App.tsx:3:5');
    expect(motion.open).toBe(true);
    expect(motion.focus).toBe('src/App.tsx:3:5');
  });
});
