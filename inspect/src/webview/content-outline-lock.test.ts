import { describe, expect, it } from 'vitest';
import { Editability } from '../host/content/editability';
import { LOCKED_TIP, lockedOf } from './content-outline';

describe('lockedOf', () => {
  it('locks what comes from code', () => {
    expect(lockedOf(Editability.CodeText)).toBe(true);
    expect(lockedOf(Editability.CodeMedia)).toBe(true);
    expect(lockedOf(Editability.Formatted)).toBe(true);
  });

  it('leaves editable text and images open', () => {
    expect(lockedOf(Editability.Text)).toBe(false);
    expect(lockedOf(Editability.Media)).toBe(false);
    expect(lockedOf(undefined)).toBe(false);
  });

  it('says it in plain words', () => {
    expect(LOCKED_TIP).toBe('Set by the developer');
  });
});
