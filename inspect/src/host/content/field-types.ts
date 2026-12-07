export enum FieldType {
  Text = 'text',
  Paragraph = 'paragraph',
  Price = 'price',
  Link = 'link',
  Image = 'image'
}

export enum Input {
  Line = 'line',
  Area = 'area',
  Url = 'url',
  Image = 'image'
}

export enum Write {
  Text = 'text',
  Href = 'href',
  Src = 'src'
}

export type Constraints = { type: FieldType; max?: number };

type Rule = { input: Input; write: Write; max: number; multiline: boolean; accepts: (value: string) => string | null };

const MARKUP = /[<>{}]/;
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/;
const LINE_BREAK = /[\r\n]/;
const HAS_DIGIT = /\d/;
const SAFE_LINK = /^(https?:\/\/[^\s"'<>]+|mailto:[^\s"'<>]+|tel:[+\d\s().-]+|\/(?!\/)[^\s"'<>]*|#[\w-]*)$/i;
const IMAGE_FILE = /^[^\s"'<>]+\.(png|jpe?g|webp|avif|gif|svg)(\?[^\s"'<>]*)?$/i;
const HTTPS = 'https://';
const PARENT_PATH = /(^|\/)\.\.(\/|$)/;
const PROTOCOL_RELATIVE = '//';

const anything = () => null;

const priceHasNumber = (value: string) => (HAS_DIGIT.test(value) ? null : 'A price needs a number');

const linkIsSafe = (value: string) => (SAFE_LINK.test(value) ? null : 'Use a web address, an email (mailto:), a phone (tel:), a page path or an anchor');

function imageIsSafe(value: string): string | null {
  const local = !value.startsWith(HTTPS) && !value.includes(':') && !value.startsWith(PROTOCOL_RELATIVE) && !PARENT_PATH.test(value);
  const named = IMAGE_FILE.test(value) && (local || value.startsWith(HTTPS));

  return named ? null : 'Pick an image file from the project or an https address';
}

const RULES: Record<FieldType, Rule> = {
  [FieldType.Text]: { input: Input.Line, write: Write.Text, max: 120, multiline: false, accepts: anything },
  [FieldType.Paragraph]: { input: Input.Area, write: Write.Text, max: 600, multiline: true, accepts: anything },
  [FieldType.Price]: { input: Input.Line, write: Write.Text, max: 24, multiline: false, accepts: priceHasNumber },
  [FieldType.Link]: { input: Input.Url, write: Write.Href, max: 2048, multiline: false, accepts: linkIsSafe },
  [FieldType.Image]: { input: Input.Image, write: Write.Src, max: 2048, multiline: false, accepts: imageIsSafe }
};

export const ruleOf = (type: FieldType): Pick<Rule, 'input' | 'write'> => RULES[type];

export const isFieldType = (value: unknown): value is FieldType => typeof value === 'string' && Object.hasOwn(RULES, value);

export function refusalFor({ type, max }: Constraints, value: string): string | null {
  const rule = RULES[type];
  const limit = max ?? rule.max;
  if (!value.trim()) {
    return 'This cannot be empty';
  }
  if (value.length > limit) {
    return `Keep it under ${limit} characters`;
  }
  if (CONTROL.test(value) || (!rule.multiline && LINE_BREAK.test(value))) {
    return 'Line breaks are not allowed here';
  }
  if (type !== FieldType.Link && type !== FieldType.Image && MARKUP.test(value)) {
    return 'The characters < > { } cannot be used';
  }
  return rule.accepts(value.trim());
}
