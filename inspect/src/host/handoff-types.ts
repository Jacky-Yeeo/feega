export enum Code {
  Installed = 'installed',
  Missing = 'missing'
}

export type HandoffFacts = { site: string | null; studio: string | null; role: string | null; code: Code; keyNames: string[] };
