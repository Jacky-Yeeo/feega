import { FieldType } from './field-types';

export enum ChangeKind {
  Text = 'text',
  Image = 'image',
  Link = 'link',
  DataWrite = 'data-write',
  NewBlock = 'new-block'
}

export enum Decision {
  Auto = 'auto',
  Approval = 'approval'
}

export type PublishPolicy = Record<ChangeKind, Decision>;

export type PublishConfig = { deploy?: string; policy?: Partial<PublishPolicy> };

export type ParsedPublish = { ok: true; config: PublishConfig | undefined } | { ok: false; problems: string[] };

export const DEFAULT_POLICY: PublishPolicy = {
  [ChangeKind.Text]: Decision.Auto,
  [ChangeKind.Link]: Decision.Auto,
  [ChangeKind.Image]: Decision.Approval,
  [ChangeKind.NewBlock]: Decision.Approval,
  [ChangeKind.DataWrite]: Decision.Approval
};

const KIND_OF_FIELD: Record<FieldType, ChangeKind> = {
  [FieldType.Text]: ChangeKind.Text,
  [FieldType.Paragraph]: ChangeKind.Text,
  [FieldType.Price]: ChangeKind.Text,
  [FieldType.Link]: ChangeKind.Link,
  [FieldType.Image]: ChangeKind.Image
};

const KINDS = Object.values(ChangeKind);
const DECISIONS = Object.values(Decision);

export const kindOfField = (type: FieldType): ChangeKind => KIND_OF_FIELD[type];

export const policyOf = (config?: PublishConfig): PublishPolicy => ({ ...DEFAULT_POLICY, ...config?.policy });

export function sorted<T>(changes: T[], kindOf: (change: T) => ChangeKind, policy: PublishPolicy): { auto: T[]; gated: T[] } {
  const auto = changes.filter((c) => policy[kindOf(c)] === Decision.Auto);

  return { auto, gated: changes.filter((c) => !auto.includes(c)) };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function policyProblems(policy: Record<string, unknown>): string[] {
  return Object.entries(policy).flatMap(([kind, decision]) => {
    if (!KINDS.includes(kind as ChangeKind)) {
      return [`publish.policy: "${kind}" is not one of ${KINDS.join(', ')}`];
    }

    return DECISIONS.includes(decision as Decision) ? [] : [`publish.policy.${kind}: "${String(decision)}" must be ${DECISIONS.join(' or ')}`];
  });
}

export function parsePublish(raw: unknown): ParsedPublish {
  if (raw === undefined) {
    return { ok: true, config: undefined };
  }
  if (!isRecord(raw)) {
    return { ok: false, problems: ['publish must be an object'] };
  }
  const problems: string[] = [];
  if (raw.deploy !== undefined && (typeof raw.deploy !== 'string' || !raw.deploy.trim())) {
    problems.push('publish.deploy must be a branch name');
  }
  if (raw.policy !== undefined) {
    problems.push(...(isRecord(raw.policy) ? policyProblems(raw.policy) : ['publish.policy must be an object']));
  }
  if (problems.length) {
    return { ok: false, problems };
  }

  return { ok: true, config: { ...(raw.deploy !== undefined && { deploy: raw.deploy as string }), ...(raw.policy !== undefined && { policy: raw.policy as Partial<PublishPolicy> }) } };
}
