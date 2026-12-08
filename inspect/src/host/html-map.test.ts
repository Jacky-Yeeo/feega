import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapByText, repoSources, stampFile, textStamp } from './html-map';

const SERVER = { path: 'server.js', text: "res.end(`<html><body>\n  <div class=\"card\"><h1>Node server</h1><p>Rendered by node</p></div>\n</body></html>`);\n" };

describe('mapping a page nobody stamped back to the files it came from', () => {
  it('stamps an element whose text appears once in the project, as a guess', () => {
    expect(mapByText('<html><body><h1>Node server</h1></body></html>', [SERVER])).toContain('<h1 data-feega-src="server.js:2:21" data-feega-guess>Node server</h1>');
  });

  it('stamps by id, then by class, when the element has no text of its own', () => {
    const files = [{ path: 'a.html', text: '<div id="hero"></div>\n<section class="band wide"></section>\n' }];

    expect(mapByText('<div id="hero"></div><section class="band  wide"></section>', files)).toBe('<div data-feega-src="a.html:1:1" data-feega-guess id="hero"></div><section data-feega-src="a.html:2:1" data-feega-guess class="band  wide"></section>');
  });

  it('leaves an element alone when two places could be it', () => {
    const files = [SERVER, { path: 'other.html', text: '<h1>Node server</h1>' }];

    expect(mapByText('<h1>Node server</h1>', files)).toBe('<h1>Node server</h1>');
  });

  it('matches text written with entities and extra whitespace', () => {
    const files = [{ path: 'a.html', text: '<p>Fish &amp;   chips</p>' }];

    expect(mapByText('<p>Fish & chips</p>', files)).toContain('data-feega-src="a.html:1:1"');
  });

  it('leaves a page that already carries sources untouched', () => {
    const html = '<h1 data-feega-src="a.html:1:1">Node server</h1>';

    expect(mapByText(html, [SERVER])).toBe(html);
  });

  it('does not read tags written inside a script or a style', () => {
    const html = '<script>const t = "<h1>Node server</h1>";</script><style>h1 { }</style>';

    expect(mapByText(html, [SERVER])).toBe(html);
  });

  it('does not match text that holds an expression in the source', () => {
    const files = [{ path: 'a.jsx', text: '<h1>Hello {name}</h1>' }];

    expect(mapByText('<h1>Hello {name}</h1>', files)).toBe('<h1>Hello {name}</h1>');
  });
});

describe('a page that is a file on disk', () => {
  it('has every element stamped with its own line and column, exactly', () => {
    expect(stampFile('<html>\n<body>\n  <h1>Hi</h1>\n  <p class="x">There</p>\n</body>\n</html>', 'site/index.html')).toBe('<html>\n<body>\n  <h1 data-feega-src="site/index.html:3:3">Hi</h1>\n  <p data-feega-src="site/index.html:4:3" class="x">There</p>\n</body>\n</html>');
  });

  it('does not stamp what is inside a comment, a script or a style', () => {
    const html = '<!-- <h1>old</h1> --><script>"<b>x</b>"</script><style>a{}</style>';

    expect(stampFile(html, 'a.html')).toBe(html);
  });
});

describe('the files of a project that can hold markup', () => {
  function project(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), 'feega-map-'));
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }

    return root;
  }

  it('lists source files with root-relative paths and skips dependencies and build output', async () => {
    const root = project({ 'server.js': 'x', 'views/home.ejs': 'y', 'node_modules/a/index.js': 'z', 'dist/out.html': 'z', 'logo.png': 'z' });

    expect((await repoSources(root)).map((f) => f.path).sort()).toEqual(['server.js', 'views/home.ejs']);
  });

  it('stamps a served page from the files on disk', async () => {
    const root = project({ 'views/home.ejs': '<main>\n  <h2>Welcome home</h2>\n</main>\n' });

    expect(await textStamp(root)('<main><h2>Welcome home</h2></main>')).toContain('<h2 data-feega-src="views/home.ejs:2:3" data-feega-guess>');
  });
});
