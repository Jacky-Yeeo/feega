import { describe, expect, it } from 'vitest';
import { editsOf, fieldsOf } from './fields';
import { Verdict } from './match';

const FILES = [
  { path: 'src/Hero.tsx', text: '<h1>Build faster</h1>\n<p>Welcome</p>' },
  { path: 'src/Other.tsx', text: '<p>Welcome</p>' }
];

describe('fieldsOf', () => {
  it('gives each page text an id and its places in the repo', () => {
    const fields = fieldsOf(['Build faster', 'Welcome', 'Ghost'], FILES);

    expect(fields.map(({ id, text, verdict }) => ({ id, text, verdict }))).toEqual([
      { id: 'f0', text: 'Build faster', verdict: Verdict.Editable },
      { id: 'f1', text: 'Welcome', verdict: Verdict.Shared },
      { id: 'f2', text: 'Ghost', verdict: Verdict.Locked }
    ]);
    expect(fields[1].places).toHaveLength(2);
  });
});

describe('editsOf', () => {
  const fields = fieldsOf(['Build faster', 'Welcome', 'Ghost'], FILES);

  it('turns drafts into one edit per place, shared texts everywhere', () => {
    const edits = editsOf(fields, { f0: 'Ship faster', f1: 'Hello' });

    expect(edits).toEqual([
      { file: 'src/Hero.tsx', before: 'Build faster', after: 'Ship faster', occurrence: 0 },
      { file: 'src/Hero.tsx', before: 'Welcome', after: 'Hello', occurrence: 0 },
      { file: 'src/Other.tsx', before: 'Welcome', after: 'Hello', occurrence: 0 }
    ]);
  });

  it('ignores unchanged, locked and unknown drafts', () => {
    expect(editsOf(fields, { f0: 'Build faster', f2: 'Boo', nope: 'x' })).toEqual([]);
  });

  it('merges the drafts of a repeated shared text into one edit per place', () => {
    const twice = fieldsOf(['Welcome', 'Welcome'], FILES);

    expect(editsOf(twice, { f0: 'Hi', f1: 'Hi' })).toHaveLength(2);
  });
});
