import { SegmentKind } from './kinds';

type Escaper = (value: string, quote: string) => string | null;

const MARKUP_CHARS: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '{': '&#123;', '}': '&#125;' };
const MARKDOWN_SPECIAL = /[\\*_`[\]<>]/g;
const MARKDOWN_LEADING = /^[#\-+>]/;
const YAML_UNSAFE = /(^[\s'"#&*!|>%@`[\]{},-])|(: )|( #)|(\s$)/;
const LINE_BREAK = /[\r\n]/;

const quoted: Escaper = (value, quote) => {
  const escaped = value.replace(/\\/g, '\\\\').split(quote).join(`\\${quote}`);

  return quote === '`' ? escaped.replace(/\$\{/g, '\\${') : escaped;
};

const ESCAPERS: Record<SegmentKind, Escaper> = {
  [SegmentKind.Markup]: (value) => value.replace(/[&<>{}]/g, (char) => MARKUP_CHARS[char]),
  [SegmentKind.Quoted]: quoted,
  [SegmentKind.Json]: (value) => JSON.stringify(value).slice(1, -1),
  [SegmentKind.Markdown]: (value) => value.replace(MARKDOWN_SPECIAL, '\\$&').replace(MARKDOWN_LEADING, '\\$&'),
  [SegmentKind.YamlQuoted]: quoted,
  [SegmentKind.YamlPlain]: (value) => (YAML_UNSAFE.test(value) ? null : value)
};

export function escapeFor(kind: SegmentKind, value: string, quote = '"'): string | null {
  if (LINE_BREAK.test(value)) {
    return null;
  }

  return ESCAPERS[kind](value, quote);
}
