import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserProfilePage } from '../UserProfilePage';
import type { User } from '@/types/auth.types';

interface ProfileState {
  user: User | null;
  tab: string;
  viewer: 'root' | 'admin';
}

const state = vi.hoisted(
  (): ProfileState => ({ user: null, tab: 'overview', viewer: 'root' })
);

vi.mock('@/hooks', () => ({
  useAuth: () => ({ user: { user_hash: 'usr-operator', username: 'op' } }),
  useTabParam: () => [state.tab, vi.fn()],
  useUserProfileDetails: () => ({
    user: state.user,
    isLoading: false,
    isRefreshing: false,
    error: null,
    notFound: false,
    refetch: vi.fn(),
  }),
  useUserType: () => ({
    userType: state.viewer,
    isRoot: state.viewer === 'root',
    isAdminOrHigher: true,
  }),
  useAsyncData: () => ({
    data: null,
    error: null,
    isLoading: false,
    isRefreshing: false,
    updatedAt: null,
    refetch: vi.fn(),
  }),
  useToast: () => ({ showToast: vi.fn() }),
  useUserActions: () => ({ pending: null }),
}));
vi.mock('@/hooks/useDebouncedValue', () => ({
  useDebouncedValue: (value: string) => value,
}));
vi.mock('@/contexts', () => ({ useSetBreadcrumbLabel: vi.fn() }));

const PROJECTS = [
  { project_hash: 'proj-crm', project_name: 'CRM', access_groups: [] },
  { project_hash: 'proj-shop', project_name: 'Shop', access_groups: [] },
  { project_hash: 'proj-wiki', project_name: 'Wiki', access_groups: [] },
];

function user(overrides: Partial<User> = {}): User {
  return {
    user_hash: 'usr-root',
    username: 'root',
    email: 'root@example.com',
    user_type: 'root',
    created_at: '2026-01-01T00:00:00Z',
    is_active: true,
    groups: [],
    projects: PROJECTS,
    ...overrides,
  };
}

function renderProfile(): void {
  render(
    <MemoryRouter initialEntries={['/users/usr-root']}>
      <Routes>
        <Route path="/users/:userHash" element={<UserProfilePage />} />
      </Routes>
    </MemoryRouter>
  );
}

function statCard(title: string): HTMLElement {
  const card = screen.getByText(title, { selector: 'span' }).parentElement
    ?.parentElement;
  if (!card) throw new Error(`No "${title}" card`);
  return card;
}

describe('UserProfilePage project access', () => {
  beforeEach(() => {
    state.tab = 'overview';
    state.viewer = 'root';
  });

  it('counts every project for root without claiming they come from groups', () => {
    state.user = user();

    renderProfile();

    const projects = statCard('Projects');
    expect(projects).toHaveTextContent('3');
    expect(projects).toHaveTextContent('Every active project, as root');
    expect(projects).not.toHaveTextContent('Reachable through groups');
  });

  it('keeps the group wording for everyone else', () => {
    state.user = user({
      user_hash: 'usr-ana',
      username: 'ana',
      user_type: 'consumer',
      projects: PROJECTS.slice(0, 1),
    });

    renderProfile();

    expect(statCard('Projects')).toHaveTextContent('Reachable through groups');
  });

  it('explains on the access tab that root needs no group', () => {
    state.tab = 'access';
    state.user = user();

    renderProfile();

    expect(
      screen.getByText('Root can sign in to every active project')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Root needs no group to reach a project.')
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Without a group this user can't reach any project.")
    ).not.toBeInTheDocument();
    expect(screen.getAllByText('Root access')).toHaveLength(3);
  });

  it('says the account has no verified email rather than no email', () => {
    state.user = user({ email: null });

    renderProfile();

    expect(screen.getByText(/^No verified email · Joined/)).toBeInTheDocument();
    expect(screen.queryByText(/No contact email/)).not.toBeInTheDocument();
  });
});

describe('UserProfilePage permissions', () => {
  beforeEach(() => {
    state.tab = 'overview';
    state.viewer = 'root';
  });

  function consumer(permissions: string[]): User {
    return user({
      user_hash: 'usr-ana',
      username: 'ana',
      user_type: 'consumer',
      projects: PROJECTS.map((project) => ({
        ...project,
        effective_permissions: permissions,
      })),
    });
  }

  it('says the list is hidden from an admin instead of counting 0', () => {
    state.viewer = 'admin';
    state.user = consumer([]);

    renderProfile();

    const card = statCard('Permissions');
    expect(card).toHaveTextContent('Hidden');
    expect(card).toHaveTextContent('Only root can see them');
    expect(card).not.toHaveTextContent('0');
  });

  it('explains the hidden list on the permissions tab', () => {
    state.viewer = 'admin';
    state.tab = 'permissions';
    state.user = consumer([]);

    renderProfile();

    expect(
      screen.getByText(/Hidden\. Only root and the user themself can see/)
    ).toBeInTheDocument();
  });

  it('shows root the global list once instead of under every project', () => {
    state.tab = 'permissions';
    state.user = consumer(['orders:read', 'orders:write']);

    renderProfile();

    expect(
      screen.getByText('The same in all 3 projects the user can reach')
    ).toBeInTheDocument();
    expect(screen.getAllByText('orders:read')).toHaveLength(1);
    expect(screen.queryByText('CRM')).not.toBeInTheDocument();
  });

  it('keeps one list per project when the lists differ', () => {
    state.tab = 'permissions';
    state.user = user({
      user_hash: 'usr-ana',
      username: 'ana',
      user_type: 'consumer',
      projects: [
        { ...PROJECTS[0], effective_permissions: ['orders:read'] },
        { ...PROJECTS[1], effective_permissions: ['cart:read'] },
      ],
    });

    renderProfile();

    expect(
      screen.getByText('Effective permissions by project')
    ).toBeInTheDocument();
    expect(screen.getByText('CRM')).toBeInTheDocument();
    expect(screen.getByText('Shop')).toBeInTheDocument();
  });
});
