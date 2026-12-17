import { afterEach, expect, it, vi } from 'vitest';
import { userService } from '../user.service';

afterEach(() => {
  vi.unstubAllGlobals();
});
const response = (payload: unknown, status: number): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const accepted = {
  success: true,
  user: { user_hash: 'usr-x' },
  reset_data: { delivery_status: 'accepted', has_delivery_target: true },
};

it('sends no body or dashboard destination, with cookies and the expected operator', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(response(accepted, 200));
  vi.stubGlobal('fetch', send);
  await userService.resetUserPassword('usr-x', 'root-id');
  const [address, init] = send.mock.calls[0];
  expect(address instanceof Request ? address.url : address.toString()).toMatch(
    /\/users\/usr-x\/reset-password$/
  );
  expect(init?.method).toBe('POST');
  expect(init?.credentials).toBe('include');
  expect(init?.body).toBeUndefined();
  const headers = new Headers(init?.headers);
  expect(headers.get('X-Expected-Operator')).toBe('root-id');
  expect(headers.has('X-Public-Base-Url')).toBe(false);
});

it.each([
  [200, {}],
  [200, { ...accepted, user: { user_hash: 'unrelated' } }],
  [202, accepted],
  [
    401,
    {
      status: 'error',
      error: { code: 'AUTH_1008', message: 'recent authentication' },
    },
  ],
  [503, { status: 'error', error: { code: 'INT_7003' } }],
] as const)(
  'does not retry or confirm a failure or malformed response %#',
  async (status, payload) => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(payload, status));
    vi.stubGlobal('fetch', send);
    await expect(
      userService.resetUserPassword('usr-x', 'root-id')
    ).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(1);
  }
);
