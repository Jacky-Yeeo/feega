export const ROW_PAGE = 200;
export const ROW_MAX = 5000;

export enum SourceKind {
  Postgres = 'postgres',
  Http = 'http',
  Files = 'files'
}

export enum Shape {
  Table = 'table',
  Cards = 'cards',
  List = 'list',
  Number = 'number',
  Chart = 'chart'
}

export enum ChartType {
  Line = 'line',
  Bar = 'bar'
}

export enum Audience {
  Agency = 'agency',
  Client = 'client'
}

export enum ViewMode {
  Read = 'read',
  Write = 'write'
}

export enum FileFormat {
  Json = 'json',
  Csv = 'csv',
  Markdown = 'markdown',
  Ts = 'ts'
}

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export type ShowSpec = {
  shape: Shape;
  columns?: string[];
  title?: string;
  subtitle?: string;
  body?: string;
  badge?: string;
  value?: string;
  label?: string;
  x?: string;
  y?: string;
  chart?: ChartType;
  sort?: string;
};

export enum ColumnType {
  Text = 'text',
  Number = 'number',
  Boolean = 'boolean',
  Date = 'date'
}

export type WriteSpec = { table: string; key: string; columns: string[]; types?: Record<string, ColumnType> };

export type SourceSpec =
  | { kind: SourceKind.Postgres; urlEnv: string; query: string }
  | { kind: SourceKind.Http; url: string; headers: Record<string, string>; path?: string }
  | { kind: SourceKind.Files; path: string; format: FileFormat; at?: string };

export type HighlightSpec = { selector: string; column: string };

export type ViewSpec = { title: string; description: string; source: SourceSpec; show: ShowSpec; mode: ViewMode; audience: Audience; write?: WriteSpec; highlight?: HighlightSpec };

export type DataSummary = { id: string; title: string; description: string; shape: Shape; source: SourceKind; mode: ViewMode; audience: Audience; problem?: string };

export type DataResult = {
  id: string;
  title: string;
  description: string;
  shape: Shape;
  show: ShowSpec;
  mode: ViewMode;
  audience: Audience;
  source: SourceKind;
  rows: Row[];
  total: number;
  at: number;
  write?: WriteSpec;
  highlight?: HighlightSpec;
  error?: string;
};
