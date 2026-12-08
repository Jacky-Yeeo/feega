import { describe, expect, it } from 'vitest';
import { textsOfHtml } from './html-texts';

describe('textsOfHtml', () => {
  it('lists the visible texts of the body in document order', () => {
    const html = '<html><head><title>T</title></head><body><h1>Build  faster</h1><p>Welcome <b>friend</b></p></body></html>';

    expect(textsOfHtml(html)).toEqual(['Build faster', 'Welcome', 'friend']);
  });

  it('skips scripts, styles, code and templates', () => {
    const html = '<body><script>var a = "no"</script><style>p{}</style><code>x</code><template><p>t</p></template><p>yes</p></body>';

    expect(textsOfHtml(html)).toEqual(['yes']);
  });

  it('decodes entities and keeps repeated texts', () => {
    expect(textsOfHtml('<body><p>Fish &amp; chips</p><p>Hi</p><p>Hi</p></body>')).toEqual(['Fish & chips', 'Hi', 'Hi']);
  });
});
