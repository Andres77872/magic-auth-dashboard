import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/utils/error-handler';
import type { User } from '@/types/auth.types';
import { UserActionsMenu } from '../UserActionsMenu';
import { UserResetDialog } from '../UserResetDialog';

const m = vi.hoisted(() => ({
  operator: { user_hash: 'root-id', user_type: 'root', username: 'operator' },
  reset: vi.fn(),
  signIn: vi.fn(),
  toast: vi.fn(),
  profile: vi.fn(),
}));
vi.mock('@/hooks', () => ({
  useAuth: () => ({ user: m.operator, reauthenticate: m.signIn }),
  useUserType: () => ({ userType: m.operator.user_type }),
  useUserActions: () => ({ resetPassword: m.reset }),
  useToast: () => ({ showToast: m.toast }),
}));
vi.mock('@/services/user.service', () => ({
  userService: { getUserByHash: m.profile },
}));
vi.mock('../EditUserDialog', () => ({ EditUserDialog: () => null }));
vi.mock('../ChangeUserTypeDialog', () => ({
  ChangeUserTypeDialog: () => null,
}));

const target: User = {
  user_hash: 't1',
  username: 'recipient',
  user_type: 'consumer',
  email: null,
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
};
const reply = (
  has: unknown,
  expires: unknown = null
): Record<string, unknown> => ({
  success: true,
  user: { user_hash: 't1' },
  reset_data: {
    delivery_status: 'accepted',
    has_delivery_target: has,
    expires_at: expires,
  },
});

beforeEach(() => {
  vi.resetAllMocks();
  m.operator.user_hash = 'root-id';
  m.operator.user_type = 'root';
});

function open(): void {
  render(<UserResetDialog target={target} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send link' }));
}

it.each([
  [
    reply(true, '2026-12-31T20:00:00Z'),
    /accepted for delivery.*expires/i,
    'success',
  ],
  [reply(true, 'invalid'), /accepted for delivery to recipient\.$/i, 'success'],
  [reply(false, '2026-12-31T20:00:00Z'), /no verified address/i, 'warning'],
  [reply(undefined), /could not be confirmed/i, 'error'],
  [reply(1), /could not be confirmed/i, 'error'],
  [{ success: true }, /could not be confirmed/i, 'error'],
  [
    { ...reply(true), user: { user_hash: 'other' } },
    /could not be confirmed/i,
    'error',
  ],
] as const)(
  'reports confirmed delivery eligibility %#',
  async (body, text, tone) => {
    m.reset.mockResolvedValue(body);
    open();
    await waitFor(() =>
      expect(m.toast).toHaveBeenCalledWith(expect.stringMatching(text), tone)
    );
    if (tone !== 'success')
      expect(String(m.toast.mock.calls[0][0])).not.toMatch(
        /expires|link sent/i
      );
  }
);

it.each([400, 403, 404, 409, 429, 503])(
  'presents a safe error for %i',
  async (status) => {
    const error = new ApiError('private', status);
    error.retryAfterSeconds = 27;
    m.reset.mockRejectedValue(error);
    open();
    await waitFor(() => expect(m.toast).toHaveBeenCalledOnce());
    expect(String(m.toast.mock.calls[0][0])).not.toContain('private');
    if (status === 429)
      expect(String(m.toast.mock.calls[0][0])).toContain('27 seconds');
    expect(m.reset).toHaveBeenCalledOnce();
  }
);

it('waits for the same operator and a deliberate second confirmation after AUTH_1008', async () => {
  m.reset
    .mockRejectedValueOnce(new ApiError('reauth', 401, 'AUTH_1008'))
    .mockResolvedValueOnce(reply(true));
  m.signIn.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  open();
  const password = await screen.findByLabelText('Current operator password');
  fireEvent.change(password, { target: { value: 'first' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    /could not verify/i
  );
  expect(password).toHaveValue('');
  fireEvent.change(password, { target: { value: 'second' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }));
  const again = await screen.findByRole('button', {
    name: 'Confirm and send link',
  });
  expect(m.reset).toHaveBeenCalledTimes(1);
  fireEvent.click(again);
  await waitFor(() =>
    expect(m.reset.mock.calls).toEqual([
      ['t1', 'root-id'],
      ['t1', 'root-id'],
    ])
  );
});

it('does not enable an unknown target until the matching profile confirms activity', async () => {
  let resolve!: (value: unknown) => void;
  m.profile.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  const row = (user: User): React.JSX.Element => (
    <MemoryRouter>
      <UserActionsMenu user={user} trigger="button" />
    </MemoryRouter>
  );
  const view = render(
    row({ ...target, is_active: undefined } as unknown as User)
  );
  fireEvent.keyDown(screen.getByRole('button', { name: 'Actions' }), {
    key: 'Enter',
  });
  expect(
    await screen.findByText('Checking account status…')
  ).toBeInTheDocument();
  expect(screen.queryByText('Send password reset')).toBeNull();
  resolve({ success: true, user: target });
  fireEvent.click(await screen.findByText('Send password reset'));
  expect(
    await screen.findByRole('button', { name: 'Send link' })
  ).toBeVisible();
  m.operator.user_hash = 'another-operator';
  view.rerender(row(target));
  expect(screen.queryByRole('button', { name: 'Send link' })).toBeNull();
  expect(m.reset).not.toHaveBeenCalled();
});
