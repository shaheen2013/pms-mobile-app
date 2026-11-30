import { act, renderHook } from '@testing-library/react-native';
import { afterEach, beforeEach, expect, jest, test } from '@jest/globals';
import { useCountdown } from '@/features/auth/use-countdown';

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('OTP cooldown reaches zero without becoming negative and can restart', async () => {
  const { result } = await renderHook(() => useCountdown(60));
  expect(result.current.formatted).toBe('01:00');
  await act(() => jest.advanceTimersByTime(61000));
  expect(result.current.seconds).toBe(0);
  expect(result.current.formatted).toBe('00:00');
  await act(() => result.current.restart());
  expect(result.current.seconds).toBe(60);
});

test('clock jump while backgrounded expires the code cooldown on the next tick', async () => {
  const { result, unmount } = await renderHook(() => useCountdown(60));
  jest.setSystemTime(Date.now() + 120000);
  await act(() => jest.advanceTimersByTime(1000));
  expect(result.current.seconds).toBe(0);
  await unmount();
});

test('unmount clears the active cooldown interval', async () => {
  const intervals = jest.spyOn(globalThis, 'setInterval');
  const clear = jest.spyOn(globalThis, 'clearInterval');
  const { unmount } = await renderHook(() => useCountdown(60));
  const owned = intervals.mock.results[0].value as ReturnType<typeof setInterval>;
  await unmount();
  expect(clear).toHaveBeenCalledWith(owned);
  intervals.mockRestore(); clear.mockRestore();
});
