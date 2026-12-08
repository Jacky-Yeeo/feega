import { describe, expect, it } from 'vitest';
import { dotenvOf, varsFor } from './dotenv';

describe('dotenvOf', () => {
  it('reads plain, exported and quoted values and skips comments', () => {
    expect(dotenvOf('# c\nA=1\nexport B="two words" # tail\nC=\'x\'\n\nbad')).toEqual({ A: '1', B: 'two words', C: 'x' });
  });
});

describe('varsFor', () => {
  it('keeps only the names a view uses and that have a value', () => {
    expect(varsFor(['A', 'B', 'Z'], { A: '1', B: '', C: '3' })).toEqual([{ key: 'A', value: '1' }]);
  });
});
