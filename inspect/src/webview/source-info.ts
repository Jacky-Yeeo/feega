import type { LayerNode } from '../messages';

const PAGE_FILES = new Set(['(html)', '(page)']);

const hasFile = (node: LayerNode): boolean => node.source !== null && !PAGE_FILES.has(node.source.file);

const anywhere = (layers: LayerNode[], test: (node: LayerNode) => boolean): boolean => layers.some((node) => test(node) || anywhere(node.children, test));

const compiled = (node: LayerNode): boolean => hasFile(node) && !node.guessed;

export const hasSourceInfo = (layers: LayerNode[]): boolean => layers.length === 0 || anywhere(layers, compiled);

export const guessedOnly = (layers: LayerNode[]): boolean => anywhere(layers, hasFile) && !anywhere(layers, compiled);

type ServerFacts = { attached: boolean; framework: string };

export const matchedByText = (guessed: boolean, server: ServerFacts | null): boolean => guessed && server !== null && !server.attached && server.framework === 'generic';
