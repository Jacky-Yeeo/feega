export const snippetOf = (feega: string) => `<script src="${feega}/feega-site.js" defer></script>`;

export const FRAME_ANCESTORS_HEADER = (feega: string) => `Content-Security-Policy: frame-ancestors ${feega}`;
