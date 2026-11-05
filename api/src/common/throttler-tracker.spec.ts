import { IP_THROTTLER, throttlerTrackerKey, trustProxyHops } from './throttler-tracker';

describe('rate limit trackers', () => {
  it('counts a token route per token, so people behind one address never share a budget', () => {
    expect(throttlerTrackerKey('default', 'abc', '10.0.0.1')).toBe('token:abc');
    expect(throttlerTrackerKey('default', 'abc', '10.0.0.1')).toBe(throttlerTrackerKey('default', 'abc', '10.0.0.2'));
    expect(throttlerTrackerKey('default', 'abc', '10.0.0.1')).not.toBe(throttlerTrackerKey('default', 'def', '10.0.0.1'));
  });

  it('keeps the address cap on a token route, so trying many tokens stays bounded', () => {
    expect(throttlerTrackerKey(IP_THROTTLER, 'abc', '10.0.0.1')).toBe('ip:10.0.0.1');
    expect(throttlerTrackerKey(IP_THROTTLER, 'abc', '10.0.0.1')).toBe(throttlerTrackerKey(IP_THROTTLER, 'def', '10.0.0.1'));
  });

  it('counts per address when the route has no token', () => {
    expect(throttlerTrackerKey('default', null, '10.0.0.1')).toBe('ip:10.0.0.1');
  });

  it('believes a forwarded address only when proxies are declared', () => {
    expect(trustProxyHops(undefined)).toBeNull();
    expect(trustProxyHops('')).toBeNull();
    expect(trustProxyHops('0')).toBeNull();
    expect(trustProxyHops('true')).toBeNull();
    expect(trustProxyHops('1')).toBe(1);
    expect(trustProxyHops(' 2 ')).toBe(2);
  });
});
