import { describe, expect, it } from 'vitest';
import { exportedLiteral, parseLiteral } from './literal';

describe('parseLiteral', () => {
  it('reads objects with loose keys, single quotes, comments and trailing commas', () => {
    const text = "{ date: '2026-12-07', 'a-b': \"x\", n: -3.5, ok: true, none: null, items: ['one', `two`,], // note\n /* c */ nested: { k: 1 }, }";
    expect(parseLiteral(text)).toEqual({ date: '2026-12-07', 'a-b': 'x', n: -3.5, ok: true, none: null, items: ['one', 'two'], nested: { k: 1 } });
  });

  it('keeps escapes in strings', () => {
    expect(parseLiteral("'it\\'s\\nok'")).toBe("it's\nok");
  });

  it('refuses code and says where', () => {
    expect(() => parseLiteral('{ a: fn() }')).toThrow(/plain data/);
    expect(() => parseLiteral('{ a: `x${y}` }')).toThrow(/plain data/);
  });
});

describe('exportedLiteral', () => {
  it('finds a default export through its typed const', () => {
    const source = "import type { E } from './index';\n\nconst entry: E = {\n  title: 'A',\n  items: ['x']\n};\n\nexport default entry;\n";
    expect(exportedLiteral(source, undefined)).toEqual({ title: 'A', items: ['x'] });
  });

  it('finds an inline default export, with satisfies', () => {
    expect(exportedLiteral("export default [{ a: 1 }] satisfies X[];", undefined)).toEqual([{ a: 1 }]);
  });

  it('finds a named export', () => {
    expect(exportedLiteral("export const posts: P[] = [{ t: 1 }];\nexport const other = 2;", 'posts')).toEqual([{ t: 1 }]);
  });

  it('names what it could not find', () => {
    expect(() => exportedLiteral('export const a = 1;', 'posts')).toThrow(/posts/);
    expect(() => exportedLiteral('const a = 1;', undefined)).toThrow(/default export/);
  });
});
