const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[A-Za-z0-9_$]/;
const NUMBER = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i;
const ESCAPES: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '0': '\0' };

class Reader {
  at = 0;
  constructor(readonly text: string) {}

  fail(what: string): never {
    throw new Error(`Only plain data can be read from a .ts file (${what} at character ${this.at})`);
  }

  skip() {
    for (;;) {
      const rest = this.text.slice(this.at);
      const space = /^\s+/.exec(rest);
      if (space) {
        this.at += space[0].length;
        continue;
      }
      const comment = /^(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
      if (!comment) {
        return;
      }
      this.at += comment[0].length;
    }
  }

  peek() {
    this.skip();

    return this.text[this.at];
  }

  eat(char: string) {
    if (this.peek() !== char) {
      this.fail(`expected "${char}"`);
    }
    this.at += 1;
  }
}

function stringOf(r: Reader): string {
  const quote = r.text[r.at];
  r.at += 1;
  let out = '';
  for (;;) {
    const c = r.text[r.at];
    if (c === undefined) {
      r.fail('unterminated string');
    }
    r.at += 1;
    if (c === quote) {
      return out;
    }
    if (quote === '`' && c === '$' && r.text[r.at] === '{') {
      r.fail('a template with ${}');
    }
    if (c !== '\\') {
      out += c;
      continue;
    }
    const next = r.text[r.at];
    r.at += 1;
    out += ESCAPES[next] ?? next;
  }
}

function keyOf(r: Reader): string {
  const c = r.peek();
  if (c === '"' || c === "'") {
    return stringOf(r);
  }
  if (!c || !IDENT_START.test(c)) {
    r.fail('a key');
  }
  const start = r.at;
  while (IDENT_PART.test(r.text[r.at] ?? '')) {
    r.at += 1;
  }

  return r.text.slice(start, r.at);
}

function valueOf(r: Reader): unknown {
  const c = r.peek();
  if (c === '{') {
    return objectOf(r);
  }
  if (c === '[') {
    return arrayOf(r);
  }
  if (c === '"' || c === "'" || c === '`') {
    return stringOf(r);
  }
  const rest = r.text.slice(r.at);
  const number = NUMBER.exec(rest);
  if (number) {
    r.at += number[0].length;

    return Number(number[0]);
  }
  const word = /^(true|false|null)\b/.exec(rest);
  if (!word) {
    return r.fail('code or a reference');
  }
  r.at += word[0].length;

  return word[0] === 'null' ? null : word[0] === 'true';
}

function objectOf(r: Reader): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  r.eat('{');
  while (r.peek() !== '}') {
    const key = keyOf(r);
    r.eat(':');
    out[key] = valueOf(r);
    if (r.peek() === ',') {
      r.at += 1;
    }
  }
  r.eat('}');

  return out;
}

function arrayOf(r: Reader): unknown[] {
  const out: unknown[] = [];
  r.eat('[');
  while (r.peek() !== ']') {
    out.push(valueOf(r));
    if (r.peek() === ',') {
      r.at += 1;
    }
  }
  r.eat(']');

  return out;
}

export function parseLiteral(text: string): unknown {
  return valueOf(new Reader(text));
}

const LITERAL_START = /[{[]/;

function literalAfter(source: string, from: number): unknown {
  const rest = source.slice(from);
  const start = rest.search(LITERAL_START);
  if (start < 0) {
    throw new Error('No object or list found to read');
  }

  return parseLiteral(rest.slice(start));
}

function declared(source: string, name: string): unknown {
  const declaration = new RegExp(`(?:const|let|var)\\s+${name}\\s*(?::[^=]+)?=\\s*`).exec(source);
  if (!declaration) {
    throw new Error(`Could not find "${name}" in the file`);
  }

  return literalAfter(source, declaration.index + declaration[0].length);
}

export function exportedLiteral(source: string, name: string | undefined): unknown {
  if (name) {
    const found = new RegExp(`export\\s+const\\s+${name}\\s*(?::[^=]+)?=\\s*`).exec(source);
    if (!found) {
      throw new Error(`No export named "${name}" in the file`);
    }

    return literalAfter(source, found.index + found[0].length);
  }
  const inline = /export\s+default\s+(?=[{[])/.exec(source);
  if (inline) {
    return literalAfter(source, inline.index + inline[0].length);
  }
  const reference = /export\s+default\s+([A-Za-z_$][\w$]*)\s*;?/.exec(source);
  if (!reference) {
    throw new Error('No default export found');
  }

  return declared(source, reference[1]);
}
