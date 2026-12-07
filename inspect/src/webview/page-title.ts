const HOME = 'Home';
const DYNAMIC = /^\[.*\]$/;
const HTML_EXTENSION = /\.html$/;

const words = (segment: string) => {
  const text = segment.replace(/[-_]+/g, ' ').trim();

  return text.charAt(0).toUpperCase() + text.slice(1);
};

export function pageTitle(route: string): string {
  const segments = route.replace(HTML_EXTENSION, '').split('/').filter(Boolean);
  const last = segments.at(-1);
  if (!last) {
    return HOME;
  }
  if (!DYNAMIC.test(last)) {
    return words(last);
  }
  const parent = segments.at(-2);

  return parent ? `${words(parent)} page` : 'Page';
}
