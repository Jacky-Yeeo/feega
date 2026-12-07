import { describe, expect, it } from 'vitest';
import { FieldType } from './field-types';
import { ChangeKind, DEFAULT_POLICY, Decision, kindOfField, parsePublish, policyOf, sorted } from './publish-policy';

describe('publish policy', () => {
  it('auto-publishes text and links, asks approval for images, new blocks and data', () => {
    expect(DEFAULT_POLICY).toEqual({
      [ChangeKind.Text]: Decision.Auto,
      [ChangeKind.Link]: Decision.Auto,
      [ChangeKind.Image]: Decision.Approval,
      [ChangeKind.NewBlock]: Decision.Approval,
      [ChangeKind.DataWrite]: Decision.Approval
    });
  });

  it('maps every field type to one change kind', () => {
    expect([FieldType.Text, FieldType.Paragraph, FieldType.Price].map(kindOfField)).toEqual([ChangeKind.Text, ChangeKind.Text, ChangeKind.Text]);
    expect(kindOfField(FieldType.Link)).toBe(ChangeKind.Link);
    expect(kindOfField(FieldType.Image)).toBe(ChangeKind.Image);
  });

  it('lets the agency override single kinds and keeps the rest', () => {
    const policy = policyOf({ policy: { [ChangeKind.Image]: Decision.Auto } });

    expect(policy[ChangeKind.Image]).toBe(Decision.Auto);
    expect(policy[ChangeKind.Text]).toBe(Decision.Auto);
    expect(policy[ChangeKind.NewBlock]).toBe(Decision.Approval);
  });

  it('splits changes into those that publish and those that wait', () => {
    const changes = [{ id: 'a', kind: ChangeKind.Text }, { id: 'b', kind: ChangeKind.Image }, { id: 'c', kind: ChangeKind.Link }];

    const { auto, gated } = sorted(changes, (c) => c.kind, DEFAULT_POLICY);

    expect(auto.map((c) => c.id)).toEqual(['a', 'c']);
    expect(gated.map((c) => c.id)).toEqual(['b']);
  });

  it('refuses unknown kinds and decisions in the manifest', () => {
    expect(parsePublish({ policy: { poem: 'auto' } })).toEqual({ ok: false, problems: ['publish.policy: "poem" is not one of text, image, link, data-write, new-block'] });
    expect(parsePublish({ policy: { text: 'maybe' } })).toEqual({ ok: false, problems: ['publish.policy.text: "maybe" must be auto or approval'] });
    expect(parsePublish({ deploy: '' })).toEqual({ ok: false, problems: ['publish.deploy must be a branch name'] });
  });

  it('accepts a missing publish block', () => {
    expect(parsePublish(undefined)).toEqual({ ok: true, config: undefined });
  });
});
