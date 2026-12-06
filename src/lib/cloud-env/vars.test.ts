import { describe, expect, it } from 'vitest';
import { MAX_VALUE_CHARS, MAX_VARS, Rejection, checkVars, parseDotenv } from './vars';

describe('checking variables', () => {
  it('accepts a plain variable', () => {
    expect(checkVars([{ key: 'DATABASE_URL', value: 'postgres://x' }])).toEqual({ vars: [{ key: 'DATABASE_URL', value: 'postgres://x' }] });
  });

  it('accepts NEXT_PUBLIC_ and underscore-led names', () => {
    expect(checkVars([{ key: 'NEXT_PUBLIC_API', value: 'a' }, { key: '_X1', value: '' }])).toHaveProperty('vars');
  });

  it.each(['lower', '1START', 'HAS-DASH', 'HAS SPACE', '', 'ÜBER'])('rejects the name %j', (key) => {
    expect(checkVars([{ key, value: 'a' }])).toEqual({ rejection: Rejection.BadName, key });
  });

  it.each(['FEEGA_SHARE_HOST_TOKEN', 'FEEGA_ANYTHING', 'PATH', 'NODE_OPTIONS', 'LD_PRELOAD', 'HOME'])('rejects the reserved name %s', (key) => {
    expect(checkVars([{ key, value: 'a' }])).toEqual({ rejection: Rejection.Reserved, key });
  });

  it('rejects a value over the cap', () => {
    expect(checkVars([{ key: 'BIG', value: 'a'.repeat(MAX_VALUE_CHARS + 1) }])).toEqual({ rejection: Rejection.TooLong, key: 'BIG' });
  });

  it('rejects a value with a null byte', () => {
    expect(checkVars([{ key: 'NUL', value: 'a\0b' }])).toEqual({ rejection: Rejection.BadValue, key: 'NUL' });
  });

  it('rejects a repeated name', () => {
    expect(checkVars([{ key: 'A', value: '1' }, { key: 'A', value: '2' }])).toEqual({ rejection: Rejection.Duplicate, key: 'A' });
  });

  it('rejects more variables than the cap', () => {
    const many = Array.from({ length: MAX_VARS + 1 }, (_, i) => ({ key: `K${i}`, value: 'x' }));

    expect(checkVars(many)).toEqual({ rejection: Rejection.TooMany, key: '' });
  });

  it('rejects something that is not a list of pairs', () => {
    expect(checkVars('nope')).toEqual({ rejection: Rejection.Shape, key: '' });
    expect(checkVars([{ key: 'A' }])).toEqual({ rejection: Rejection.Shape, key: '' });
  });
});

describe('parsing a pasted .env block', () => {
  it('reads KEY=value lines', () => {
    expect(parseDotenv('A=1\nB=two')).toEqual([{ key: 'A', value: '1' }, { key: 'B', value: 'two' }]);
  });

  it('skips blanks and comments', () => {
    expect(parseDotenv('# note\n\nA=1\n   \n# B=2')).toEqual([{ key: 'A', value: '1' }]);
  });

  it('strips export and matching quotes', () => {
    expect(parseDotenv('export A="x y"\nB=\'z\'')).toEqual([{ key: 'A', value: 'x y' }, { key: 'B', value: 'z' }]);
  });

  it('keeps an equals sign inside the value', () => {
    expect(parseDotenv('URL=postgres://u:p@h/db?ssl=true')).toEqual([{ key: 'URL', value: 'postgres://u:p@h/db?ssl=true' }]);
  });

  it('handles windows line endings', () => {
    expect(parseDotenv('A=1\r\nB=2\r\n')).toEqual([{ key: 'A', value: '1' }, { key: 'B', value: '2' }]);
  });

  it('keeps an empty value', () => {
    expect(parseDotenv('A=')).toEqual([{ key: 'A', value: '' }]);
  });

  it('lets the last duplicate win', () => {
    expect(parseDotenv('A=1\nA=2')).toEqual([{ key: 'A', value: '2' }]);
  });

  it('keeps a line it cannot read as a bad name, so it is reported', () => {
    expect(parseDotenv('nonsense')).toEqual([{ key: 'nonsense', value: '' }]);
  });
});
