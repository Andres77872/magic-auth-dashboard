import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DataView } from '../DataView';
import type { DataViewColumn } from '../DataView.types';

interface Row {
  hash: string;
  name: string;
  code: string;
  category: string;
}

const rows: Row[] = [
  {
    hash: 'p-1',
    name: 'Billing read',
    code: 'billing_read',
    category: 'finance',
  },
  {
    hash: 'p-2',
    name: 'Billing write',
    code: 'billing_write',
    category: 'finance',
  },
  { hash: 'p-3', name: 'Read users', code: 'read_users', category: 'people' },
];

const columns: DataViewColumn<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'code', header: 'Code' },
];

function renderList(searchKeys?: Array<keyof Row>): void {
  render(
    <DataView<Row>
      data={rows}
      columns={columns}
      keyExtractor={(row) => row.hash}
      showSearch
      enableLocalSearch
      searchKeys={searchKeys}
      searchPlaceholder="Search permissions"
    />
  );
}

function search(value: string): void {
  fireEvent.change(screen.getByPlaceholderText('Search permissions'), {
    target: { value },
  });
}

describe('DataView local search', () => {
  it('needs every word, each in any searched field', () => {
    renderList(['name', 'code', 'category']);

    search('read finance');

    expect(screen.getByText('Billing read')).toBeInTheDocument();
    expect(screen.queryByText('Billing write')).not.toBeInTheDocument();
    expect(screen.queryByText('Read users')).not.toBeInTheDocument();
  });

  it('searches every text field when no keys are given', () => {
    renderList();

    search('people read');

    expect(screen.getByText('Read users')).toBeInTheDocument();
    expect(screen.queryByText('Billing read')).not.toBeInTheDocument();
  });
});
