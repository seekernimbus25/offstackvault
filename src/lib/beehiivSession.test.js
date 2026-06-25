import { normalizeBeehiivSessionValue, decodeBeehiivJwtPayload } from './beehiivSession.js';

describe('beehiivSession', () => {
  it('accepts raw JWT', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig';
    expect(normalizeBeehiivSessionValue(jwt)).toBe(jwt);
  });

  it('accepts token= prefix', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig';
    expect(normalizeBeehiivSessionValue(`token=${jwt}`)).toBe(jwt);
  });

  it('decodes publication_id from JWT payload', () => {
    const payload = Buffer.from(
      JSON.stringify({ publication_id: '92855c78-bedb-495e-8250-a39d9e2b2c4f' })
    ).toString('base64url');
    const jwt = `hdr.${payload}.sig`;
    expect(decodeBeehiivJwtPayload(jwt)?.publication_id).toBe(
      '92855c78-bedb-495e-8250-a39d9e2b2c4f'
    );
  });
});
