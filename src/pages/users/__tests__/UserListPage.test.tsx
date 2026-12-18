import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserListPage } from '../UserListPage';
import type { User } from '@/types/auth.types';
import type { PaginationResponse } from '@/types/api.types';
import type { UseUsersOptions } from '@/hooks/useUsers';

const users = vi.hoisted(() => ({
  list: [] as User[],
  /** Rows per request, when the page matters; `list` otherwise. */
  listFor: null as ((options: UseUsersOptions) => User[]) | null,
  pagination: null as PaginationResponse | null,
  error: null as string | null,
  options: null as UseUsersOptions | null,
}));

vi.mock('@/hooks', () => ({
  useAuth: () => ({ user: { user_hash: 'usr-root', username: 'root' } }),
  useToast: () => ({ showToast: vi.fn() }),
  useUserActions: () => ({ pending: null }),
  useUserType: () => ({
    userType: 'root',
    isRoot: true,
    isAdminOrHigher: true,
  }),
  useUsers: (options: UseUsersOptions) => {
    users.options = options;
    return {
      users: users.listFor ? users.listFor(options) : users.list,
      pagination: users.pagination ?? {
        limit: 25,
        offset: 0,
        total: users.list.length,
        has_more: false,
      },
      isLoading: false,
      isRefreshing: false,
      error: users.error,
      refetch: vi.fn(),
    };
  },
}));
vi.mock('@/components/features/shared-pickers', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/features/shared-pickers')
  >()),
  useProjectOptions: () => ({
    options: [{ value: 'proj-crm', label: 'CRM' }],
    isLoading: false,
    error: null,
    truncated: false,
  }),
}));

beforeEach(() => {
  users.list = [];
  users.listFor = null;
  users.pagination = null;
  users.error = null;
  users.options = null;
});

function user(overrides: Partial<User>): User {
  return {
    user_hash: 'usr-1',
    username: 'ana',
    email: 'ana@example.com',
    user_type: 'consumer',
    created_at: '2026-01-01T00:00:00Z',
    is_active: true,
    groups: [],
    projects: [],
    ...overrides,
  };
}

function row(username: string): HTMLElement {
  const cell = screen.getByRole('link', { name: new RegExp(`^${username}`) });
  const tableRow = cell.closest('tr');
  if (!tableRow) throw new Error(`No row for ${username}`);
  return tableRow;
}

function LocationProbe(): React.JSX.Element {
  return <output data-testid="location">{useLocation().search}</output>;
}

function renderPage(entry = '/users'): void {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <UserListPage />
      <LocationProbe />
    </MemoryRouter>
  );
}

describe('UserListPage', () => {
  it('shows root as reaching every project, whatever its groups grant', () => {
    users.list = [
      user({
        user_hash: 'usr-root',
        username: 'root',
        user_type: 'root',
        // The list joins group access only, so root shows a partial set.
        groups: [{ group_hash: 'UG-1', group_name: 'admin_crm' }],
        projects: [{ project_hash: 'proj-crm', project_name: 'CRM' }],
      }),
      user({
        projects: [{ project_hash: 'proj-crm', project_name: 'CRM' }],
      }),
      user({ user_hash: 'usr-2', username: 'bob', projects: [] }),
    ];

    renderPage();

    const rootRow = within(row('root'));
    expect(rootRow.getByText('Every project')).toBeInTheDocument();
    expect(rootRow.queryByText('CRM')).not.toBeInTheDocument();
    expect(within(row('ana')).getByText('CRM')).toBeInTheDocument();
    expect(within(row('bob')).getByText('No access')).toBeInTheDocument();
  });

  it('says a user without a verified primary email has none verified', () => {
    users.list = [user({ email: null })];

    renderPage();

    expect(
      within(row('ana')).getByText('No verified email')
    ).toBeInTheDocument();
    expect(screen.queryByText('No email')).not.toBeInTheDocument();
  });

  it('counts every match of a search and filters by project from the URL', () => {
    users.list = [user({}), user({ user_hash: 'usr-2', username: 'anabel' })];
    users.pagination = { limit: 25, offset: 0, total: 60, has_more: true };

    renderPage('/users?q=ana&project=proj-crm');

    expect(users.options).toEqual(
      expect.objectContaining({ search: 'ana', projectFilter: 'proj-crm' })
    );
    expect(
      screen.getByText('60 accounts with access to CRM matching “ana”')
    ).toBeInTheDocument();
    expect(screen.getByText(/Showing 1–2 of 60 users/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(
      screen.getByRole('combobox', { name: 'Filter by project' })
    ).toHaveTextContent('CRM');
  });

  it('searches by username, email or user hash', () => {
    renderPage();

    expect(
      screen.getByPlaceholderText('Search by username, email or user hash')
    ).toBeInTheDocument();
    expect(users.options?.projectFilter).toBeUndefined();
  });

  it('keeps the rows and says so when a refresh fails', () => {
    users.list = [user({})];
    users.error = 'Gateway timeout';

    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The list could not be refreshed: Gateway timeout'
    );
    expect(row('ana')).toBeInTheDocument();
  });

  it('goes back to the last page when the page is past the end', async () => {
    users.pagination = { limit: 25, offset: 0, total: 30, has_more: false };
    users.listFor = (options) =>
      options.offset === 25 ? [user({ username: 'zoe' })] : [];

    renderPage('/users?page=4&q=a');

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('?page=2&q=a')
    );
    expect(users.options?.offset).toBe(25);
    expect(row('zoe')).toBeInTheDocument();
  });

  it('caps the search at the 200 characters the API accepts', () => {
    renderPage(`/users?q=${'b'.repeat(250)}`);

    expect(users.options?.search).toBe('b'.repeat(200));
    const input = screen.getByPlaceholderText(
      'Search by username, email or user hash'
    );
    fireEvent.change(input, { target: { value: 'c'.repeat(250) } });
    expect(input).toHaveValue('c'.repeat(200));
  });
});
