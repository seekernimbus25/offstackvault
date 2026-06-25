import { detectPlatform } from './platformClient.js';

describe('detectPlatform', () => {
  it('detects substack hosts', () => {
    expect(detectPlatform('https://foo.substack.com/p/x')).toBe('substack');
  });

  it('detects beehiiv hosts', () => {
    expect(detectPlatform('https://newsletter.beehiiv.com/p/x')).toBe('beehiiv');
  });

  it('returns null for ambiguous custom domains', () => {
    expect(detectPlatform('https://www.growthunhinged.com/p/x')).toBeNull();
  });

  it('respects override', () => {
    expect(detectPlatform('https://www.growthunhinged.com/', 'beehiiv')).toBe('beehiiv');
  });
});
