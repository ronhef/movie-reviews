import { parseEnv } from '../../src/config/env';

const valid = { MONGO_URI: 'mongodb://localhost/test', JWT_SECRET: 'secret' };

describe('parseEnv', () => {
  it('applies defaults when only the required variables are set', () => {
    expect(parseEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      PORT: 3000,
      JWT_EXPIRES_IN: '1d',
      AUTH_RATE_LIMIT_MAX: 20,
      AUTH_RATE_LIMIT_WINDOW_MS: 900_000,
      ANALYZER: 'llm-improved',
      RETRIEVER: 'none',
    });
  });

  it('coerces numeric strings', () => {
    const env = parseEnv({ ...valid, PORT: '8080', AUTH_RATE_LIMIT_MAX: '5' });
    expect(env.PORT).toBe(8080);
    expect(env.AUTH_RATE_LIMIT_MAX).toBe(5);
  });

  it.each(['MONGO_URI', 'JWT_SECRET'])('fails with a clear message when %s is missing', (name) => {
    const source: Record<string, string> = { ...valid };
    delete source[name];
    expect(() => parseEnv(source)).toThrow(name);
  });

  it('rejects an empty required variable', () => {
    expect(() => parseEnv({ ...valid, JWT_SECRET: '' })).toThrow('JWT_SECRET is required');
  });

  it('lists every problem in one error', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT[\s\S]*MONGO_URI[\s\S]*JWT_SECRET/);
  });

  it('rejects an OLLAMA_URL without http', () => {
    expect(() => parseEnv({ ...valid, OLLAMA_URL: 'localhost:11434' })).toThrow('OLLAMA_URL');
  });

  it.each(['ANALYZER', 'RETRIEVER'])('rejects an unknown %s', (name) => {
    expect(() => parseEnv({ ...valid, [name]: 'magic' })).toThrow(name);
  });

  it.each(['abc', '3600', '1 day', ''])('rejects JWT_EXPIRES_IN="%s"', (value) => {
    expect(() => parseEnv({ ...valid, JWT_EXPIRES_IN: value })).toThrow('JWT_EXPIRES_IN');
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: 'staging' })).toThrow('NODE_ENV');
  });
});
