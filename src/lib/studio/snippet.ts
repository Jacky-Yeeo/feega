export const snippetOf = (feega: string) => `<script src="${feega}/feega-site.js" defer></script>`;

export const FRAME_ANCESTORS = (feega: string) => `frame-ancestors ${feega}`;

export const FRAME_ANCESTORS_HEADER = (feega: string) => `Content-Security-Policy: ${FRAME_ANCESTORS(feega)}`;
