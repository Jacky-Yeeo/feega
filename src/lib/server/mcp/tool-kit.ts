import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { Access, guardedPath } from '../../../../packages/share-protocol/src/file-path';
import { ToolRefusal, type Caller, type McpPorts, type ProjectInfo } from './ports';

export type Part = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

export type Outcome = Part[];

export type Tool = {
  name: string;
  title: string;
  description: string;
  hints: ToolAnnotations;
  input: z.ZodRawShape;
  run: (ports: McpPorts, caller: Caller, input: any) => Promise<Outcome>;
};

export const WRITES_FEEGA: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const READS_FEEGA: ToolAnnotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };
export const READS_GITHUB: ToolAnnotations = { readOnlyHint: true, idempotentHint: true, openWorldHint: true };
export const WRITES_GITHUB: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true };

export const MAX_READ_CHARS = 200_000;

export const projectField = z.string().describe('Project name or id');

export const text = (value: string): Outcome => [{ type: 'text', text: value }];

export const json = (value: unknown): Outcome => text(JSON.stringify(value, null, 2));

export function mustEdit({ editOrgIds }: Caller, { orgId }: ProjectInfo): void {
  if (!editOrgIds.includes(orgId)) {
    throw new ToolRefusal('You do not have permission to edit this project. Ask a team owner or admin for the member role.');
  }
}

export async function projectOf({ projects }: McpPorts, { orgIds }: Caller, ref: string): Promise<ProjectInfo> {
  const found = orgIds.length ? await projects.find(orgIds, ref) : null;
  if (!found || !orgIds.includes(found.orgId)) {
    throw new ToolRefusal(`Project "${ref}" not found in your teams.`);
  }

  return found;
}

export function pathOf(path: string, access: Access): string {
  const guarded = guardedPath(path, access);
  if (!guarded.ok) {
    throw new ToolRefusal(guarded.reason);
  }

  return guarded.path;
}

export function replaced(source: string, oldText: string, newText: string): string {
  const first = source.indexOf(oldText);
  if (first < 0) {
    throw new ToolRefusal('old_text was not found in the file. Read the file again and copy the snippet exactly.');
  }
  if (source.indexOf(oldText, first + 1) >= 0) {
    throw new ToolRefusal('old_text appears more than once. Include more surrounding lines so it is unique.');
  }

  return source.slice(0, first) + newText + source.slice(first + oldText.length);
}
