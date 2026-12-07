const EDITOR_LINE = /(?:editor ready on|Open Feega\s*→)\s+(https?:\/\/\S+)\s/

export function editorUrl(output: string): string | undefined {
  return output.match(EDITOR_LINE)?.[1]
}
