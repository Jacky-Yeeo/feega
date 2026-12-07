import { describe, expect, it } from 'vitest';
import { FieldType, Input, Write, ruleOf, refusalFor } from './field-types';

const field = (type: FieldType, max?: number) => ({ type, max });

describe('field type table', () => {
  it('declares how every type is entered and written', () => {
    expect(Object.values(FieldType).map((t) => [t, ruleOf(t).input, ruleOf(t).write])).toEqual([
      [FieldType.Text, Input.Line, Write.Text],
      [FieldType.Paragraph, Input.Area, Write.Text],
      [FieldType.Price, Input.Line, Write.Text],
      [FieldType.Link, Input.Url, Write.Href],
      [FieldType.Image, Input.Image, Write.Src]
    ]);
  });
});

describe('refusalFor', () => {
  it('accepts a normal headline', () => {
    expect(refusalFor(field(FieldType.Text), 'Plan your launch')).toBeNull();
  });

  it('refuses an empty value', () => {
    expect(refusalFor(field(FieldType.Text), '   ')).not.toBeNull();
  });

  it('refuses markup and template characters in text', () => {
    for (const value of ['<script>x</script>', 'a {b}', '</h1>']) {
      expect(refusalFor(field(FieldType.Text), value)).not.toBeNull();
    }
  });

  it('keeps a single line single', () => {
    expect(refusalFor(field(FieldType.Text), 'a\nb')).not.toBeNull();
    expect(refusalFor(field(FieldType.Paragraph), 'a\nb')).toBeNull();
  });

  it('holds the declared maximum, else the type default', () => {
    expect(refusalFor(field(FieldType.Text, 5), '123456')).toMatch(/5/);
    expect(refusalFor(field(FieldType.Text, 5), '12345')).toBeNull();
    expect(refusalFor(field(FieldType.Text), 'x'.repeat(121))).not.toBeNull();
  });

  it('accepts prices that carry a number', () => {
    expect(refusalFor(field(FieldType.Price), '€29 / month')).toBeNull();
    expect(refusalFor(field(FieldType.Price), 'free')).not.toBeNull();
  });

  it('accepts safe link targets only', () => {
    for (const value of ['https://example.com/a', '/pricing', '#contact', 'mailto:hi@example.com', 'tel:+39021234']) {
      expect(refusalFor(field(FieldType.Link), value)).toBeNull();
    }
    for (const value of ['javascript:alert(1)', 'data:text/html,x', 'JaVaScRiPt:1', '//evil.com', 'ftp://x']) {
      expect(refusalFor(field(FieldType.Link), value)).not.toBeNull();
    }
  });

  it('accepts images by path or https url, with no quotes or spaces', () => {
    for (const value of ['/hero.jpg', 'assets/team.png', 'https://cdn.example.com/a.webp']) {
      expect(refusalFor(field(FieldType.Image), value)).toBeNull();
    }
    for (const value of ['/hero.exe', '/a b.png', '/a".png', 'javascript:x.png', '../../etc/x.png', '//evil.example/a.png']) {
      expect(refusalFor(field(FieldType.Image), value)).not.toBeNull();
    }
  });
});
