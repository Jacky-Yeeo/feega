import { flatDecoded } from './flat';
import { Extraction, SegmentKind, extractionOf } from './kinds';

export type Segment = { start: number; end: number; text: string; kind: SegmentKind; quote: string };

type Collector = (code: string) => Segment[];

const RAW_BLOCK = /<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi;
const MARKUP_TEXT = />([^<>]+)</g;
const STRING_LITERAL = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
const JSON_STRING = /"((?:\\.|[^"\\])*)"/g;
const NOT_LITERAL = /[{}]/;
const EXPRESSION = /\{[^{}]*\}/g;
const INLINE_TOKEN = /\*+|(?<!\w)_+|_+(?!\w)|`[^`]*`|!?\[|\]\([^)]*\)|\]|<[^>]*>|\{[^{}]*\}/g;
const FENCE = /^\s*(```|~~~)/;
const TEMPLATE_HOLE = /\$\{/;
const ESCAPE_BEYOND_QUOTE = /\\[^'"`\\]/;
const BEFORE_ATTRIBUTE = /\w=$/;
const BEFORE_MODULE = /(?:\bfrom|\bimport|\brequire\(|\bimport\()\s*$/;
const LOOKBACK = 24;
const MARKDOWN_MARKERS = /^(\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s*))*/;
const FRONT_MATTER_FENCE = '---';
const YAML_LINE = /^(\s*(?:-\s+)*(?:[\w.-]+:\s+)?)(?:(["'])(.*)\2|([^"'\s#\[{|>&*!%@`-][^#]*?))\s*(?:\s#.*)?$/;

const maskBlocks = (html: string) => html.replace(RAW_BLOCK, (block) => ' '.repeat(block.length));

function trimmedSpan(raw: string, offset: number) {
  const lead = raw.length - raw.trimStart().length;

  return { start: offset + lead, end: offset + raw.trimEnd().length };
}

type Piece = { start: number; end: number; raw: string };

function piecesOf(raw: string, offset: number, splitter: RegExp): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  const push = (to: number) => {
    const piece = raw.slice(from, to);
    if (piece.trim() && !NOT_LITERAL.test(piece)) {
      out.push({ ...trimmedSpan(piece, offset + from), raw: piece });
    }
  };
  for (const found of raw.matchAll(splitter)) {
    push(found.index!);
    from = found.index! + found[0].length;
  }
  push(raw.length);

  return out;
}

function markup(code: string): Segment[] {
  const out: Segment[] = [];
  for (const found of maskBlocks(code).matchAll(MARKUP_TEXT)) {
    for (const { start, end, raw } of piecesOf(found[1], found.index! + 1, EXPRESSION)) {
      out.push({ start, end, text: flatDecoded(raw), kind: SegmentKind.Markup, quote: '' });
    }
  }

  return out;
}

function strings(code: string): Segment[] {
  const out: Segment[] = [];
  for (const found of code.matchAll(STRING_LITERAL)) {
    const [, quote, body] = found;
    const before = code.slice(Math.max(0, found.index! - LOOKBACK), found.index!);
    const dynamic = ESCAPE_BEYOND_QUOTE.test(body) || (quote === '`' && TEMPLATE_HOLE.test(body));
    if (!body.trim() || dynamic || BEFORE_ATTRIBUTE.test(before) || BEFORE_MODULE.test(before)) {
      continue;
    }
    const start = found.index! + 1;
    out.push({ start, end: start + body.length, text: flatDecoded(body.replace(/\\(.)/g, '$1')), kind: SegmentKind.Quoted, quote });
  }

  return out;
}

function json(code: string): Segment[] {
  const out: Segment[] = [];
  for (const found of code.matchAll(JSON_STRING)) {
    const after = code.slice(found.index! + found[0].length);
    if (/^\s*:/.test(after)) {
      continue;
    }
    try {
      const value: string = JSON.parse(found[0]);
      out.push({ start: found.index! + 1, end: found.index! + found[0].length - 1, text: flatDecoded(value), kind: SegmentKind.Json, quote: '"' });
    } catch {
      continue;
    }
  }

  return out;
}

function yamlSegment(line: string, offset: number): Segment | null {
  const found = YAML_LINE.exec(line);
  if (!found) {
    return null;
  }
  const quote = found[2] ?? '';
  const value = found[3] ?? found[4];
  const start = offset + found[1].length + quote.length;

  return { start, end: start + value.length, text: flatDecoded(value), kind: quote ? SegmentKind.YamlQuoted : SegmentKind.YamlPlain, quote };
}

function markdownSegments(line: string, offset: number): Segment[] {
  const marker = MARKDOWN_MARKERS.exec(line)![0].length;

  return piecesOf(line.slice(marker), offset + marker, INLINE_TOKEN).map(({ start, end, raw }) => ({ start, end, text: flatDecoded(raw), kind: SegmentKind.Markdown, quote: '' }));
}

function markdown(code: string): Segment[] {
  const out: Segment[] = [];
  let offset = 0;
  let inFront = false;
  let inFence = false;
  let seenLines = 0;
  for (const line of code.split('\n')) {
    const fence = line.trim() === FRONT_MATTER_FENCE;
    if (fence && (inFront || seenLines === 0)) {
      inFront = !inFront;
    } else if (!inFront && FENCE.test(line)) {
      inFence = !inFence;
    } else if (inFront) {
      out.push(...[yamlSegment(line, offset)].filter((segment): segment is Segment => segment !== null));
    } else if (!inFence) {
      out.push(...markdownSegments(line, offset));
    }
    offset += line.length + 1;
    seenLines += 1;
  }

  return out;
}

function yaml(code: string): Segment[] {
  const out: Segment[] = [];
  let offset = 0;
  for (const line of code.split('\n')) {
    const segment = yamlSegment(line, offset);
    if (segment) {
      out.push(segment);
    }
    offset += line.length + 1;
  }

  return out;
}

const COLLECTORS: Record<Extraction, Collector[]> = {
  [Extraction.MarkupOnly]: [markup],
  [Extraction.MarkupAndStrings]: [markup, strings],
  [Extraction.JsonOnly]: [json],
  [Extraction.YamlOnly]: [yaml],
  [Extraction.MarkdownOnly]: [markdown]
};

export function segmentsOf(path: string, code: string): Segment[] {
  const extraction = extractionOf(path);
  if (!extraction) {
    return [];
  }

  return COLLECTORS[extraction].flatMap((collect) => collect(code)).sort((a, b) => a.start - b.start);
}
