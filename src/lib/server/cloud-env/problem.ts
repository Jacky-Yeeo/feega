export enum EnvProblemKind {
  KeyMissing = 'env_key_missing',
  Unreadable = 'env_unreadable'
}

export class EnvProblem extends Error {
  constructor(
    readonly kind: EnvProblemKind,
    readonly key?: string
  ) {
    super(key ? `${kind}: ${key}` : kind);
  }
}
