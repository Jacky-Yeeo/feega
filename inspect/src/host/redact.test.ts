import { describe, expect, it } from 'vitest';
import { redactorOf } from './redact';

const PEM = '-----BEGIN KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC\nabcdefghijklmnop\n-----END KEY-----';
const env = {
  FEEGA_APP_ENV_NAMES: 'DATABASE_URL,PEM,SHORT,TOKEN',
  DATABASE_URL: 'postgres://app:s3cr3t pass@db.internal/shop?x=a+b',
  PEM,
  SHORT: 'ab',
  TOKEN: 'tok_live_12345678',
  UNLISTED: 'not-a-project-secret'
};

describe('redactorOf', () => {
  const hide = redactorOf(env);

  it('hides a whole value', () => {
    expect(hide('connect to tok_live_12345678 failed')).toBe('connect to [hidden] failed');
  });

  it('hides the url-encoded form', () => {
    expect(hide(`GET /?u=${encodeURIComponent(env.DATABASE_URL)}`)).toBe('GET /?u=[hidden]');
  });

  it('hides the base64 form', () => {
    expect(hide(`auth ${Buffer.from(env.TOKEN).toString('base64')}`)).toBe('auth [hidden]');
  });

  it('hides each line of a multi-line value on its own', () => {
    expect(hide('MIIEvQIBADANBgkqhkiG9w0BAQEFAASC')).toBe('[hidden]');
    expect(hide('abcdefghijklmnop')).toBe('[hidden]');
  });

  it('hides the password of a url value on its own', () => {
    expect(hide('db says bad password s3cr3t pass')).toBe('db says bad password [hidden]');
  });

  it('hides a value inside a longer chunk of many lines', () => {
    expect(hide('a\nboom tok_live_12345678\nb')).toBe('a\nboom [hidden]\nb');
  });

  it('leaves a value that is too short to hide without mangling every line', () => {
    expect(hide('ab ab ab')).toBe('ab ab ab');
  });

  it('only hides the names the server listed', () => {
    expect(hide('not-a-project-secret')).toBe('not-a-project-secret');
  });

  it('does nothing when the server listed no names', () => {
    expect(redactorOf({ TOKEN: 'tok_live_12345678' })('tok_live_12345678')).toBe('tok_live_12345678');
  });

  it('ignores a listed name that has no value', () => {
    expect(redactorOf({ FEEGA_APP_ENV_NAMES: 'GONE' })('GONE')).toBe('GONE');
  });
});
