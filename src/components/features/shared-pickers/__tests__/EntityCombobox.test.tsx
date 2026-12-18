import '../../groups/__tests__/setup-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EntityCombobox } from '../EntityCombobox';

const options = [
  { value: 'proj-shop', label: 'Shop', description: 'Production storefront' },
  { value: 'proj-stage', label: 'Shop staging', description: 'Test copy' },
];

function open(footnote?: string): void {
  render(
    <EntityCombobox
      aria-label="Project"
      value=""
      options={options}
      onChange={vi.fn()}
      placeholder="Pick a project"
      searchPlaceholder="Search projects"
      footnote={footnote}
    />
  );
  fireEvent.click(screen.getByRole('combobox', { name: 'Project' }));
}

function search(value: string): void {
  fireEvent.change(screen.getByLabelText('Search projects'), {
    target: { value },
  });
}

describe('EntityCombobox', () => {
  it('needs every word of the search in the label, description or value', () => {
    open();

    search('shop production');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent(
      'Production storefront'
    );

    search('proj-stage');
    expect(screen.getByRole('option')).toHaveTextContent('Shop staging');
  });

  it('shows a footnote under the options', () => {
    open('Showing the first 2 of 9 projects, by name.');

    expect(
      screen.getByText('Showing the first 2 of 9 projects, by name.')
    ).toBeInTheDocument();
  });
});
