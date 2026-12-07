import { describe, expect, it } from 'vitest';
import { ColumnType, type Row } from '../host/data/data-model';
import { RowInput, rowFields } from './row-fields';

const columns = ['id', 'name', 'bio', 'plan_id', 'active', 'joined', 'avatar_url', 'meta'];
const rows: Row[] = [
  { id: 1, name: 'Ada', bio: 'x'.repeat(120), plan_id: 3, active: true, joined: '2026-12-07', avatar_url: 'https://x.test/a.png', meta: '{"a":1}' }
];
const write = { table: 't', key: 'id', columns: ['name', 'bio', 'active'], types: { joined: ColumnType.Date } };

describe('rowFields', () => {
  const fields = rowFields(rows[0], columns, rows, write);
  const of = (name: string) => fields.find((f) => f.column === name)!;

  it('picks an input for the value it holds', () => {
    expect(of('name').input).toBe(RowInput.Line);
    expect(of('bio').input).toBe(RowInput.Area);
    expect(of('plan_id').input).toBe(RowInput.Number);
    expect(of('active').input).toBe(RowInput.Switch);
    expect(of('joined').input).toBe(RowInput.Date);
    expect(of('avatar_url').input).toBe(RowInput.Image);
    expect(of('meta').input).toBe(RowInput.Code);
  });

  it('lets only the declared columns be edited and shows the rest disabled', () => {
    expect(fields.filter((f) => f.editable).map((f) => f.column)).toEqual(['name', 'bio', 'active']);
  });

  it('keeps every column, in order', () => {
    expect(fields.map((f) => f.column)).toEqual(columns);
  });

  it('is read only when the view cannot write', () => {
    expect(rowFields(rows[0], columns, rows, null).some((f) => f.editable)).toBe(false);
  });
});
