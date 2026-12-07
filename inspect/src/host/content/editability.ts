import type { Spot } from './element-spot';

export enum Editability {
  Text = 'text',
  Media = 'media',
  CodeText = 'code-text',
  CodeMedia = 'code-media',
  Formatted = 'formatted',
  None = 'none'
}

export const HINT: Record<Editability, string | null> = {
  [Editability.Text]: null,
  [Editability.Media]: null,
  [Editability.CodeText]: 'Set by the developer',
  [Editability.CodeMedia]: 'Set by the developer',
  [Editability.Formatted]: 'Set by the developer',
  [Editability.None]: null
};

enum Body {
  Plain = 'plain',
  Code = 'code',
  Markup = 'markup'
}

const BODY_RESULT: Record<Body, Editability> = {
  [Body.Plain]: Editability.Text,
  [Body.Code]: Editability.CodeText,
  [Body.Markup]: Editability.Formatted
};

const TEXT_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'a', 'button', 'span', 'blockquote', 'label', 'figcaption', 'dt', 'dd', 'td', 'th', 'summary', 'small', 'strong', 'em']);
const MEDIA_TAGS = new Set(['img', 'video']);
export const isMediaTag = (tag: string) => MEDIA_TAGS.has(tag);
export const isContentTag = (tag: string) => TEXT_TAGS.has(tag) || MEDIA_TAGS.has(tag);

const CODE = /[{}]/;
const MARKUP = /</;

const bodyOf = (inner: string): Body => (CODE.test(inner) ? Body.Code : MARKUP.test(inner) ? Body.Markup : Body.Plain);

type Seen = Pick<Spot, 'tag' | 'inner' | 'attributes' | 'expressions'>;

const mediaOf = ({ attributes, expressions }: Seen): Editability => (attributes.src !== undefined && !expressions.includes('src') ? Editability.Media : Editability.CodeMedia);

export function editabilityOf(spot: Seen, instances: number): Editability {
  const media = MEDIA_TAGS.has(spot.tag);
  if (!media && !TEXT_TAGS.has(spot.tag)) {
    return Editability.None;
  }
  if (instances > 1) {
    return media ? Editability.CodeMedia : Editability.CodeText;
  }
  if (media) {
    return mediaOf(spot);
  }

  return spot.inner === null ? Editability.None : BODY_RESULT[bodyOf(spot.inner)];
}
