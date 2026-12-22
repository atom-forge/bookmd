import { describe, expect, test } from 'bun:test';
import { analyticsOf } from './analytics';

const umami = '1f0c3a52-7c1e-4b7e-9d53-0a2b4c6d8e10';

describe('collection analytics', () => {
  test('missing: nothing is measured', () => {
    expect(analyticsOf(undefined, 'books.md')).toBeNull();
    expect(analyticsOf(null, 'books.md')).toBeNull();
  });
  test('each service', () => {
    expect(analyticsOf({ google: 'g-ab12cd34ef' }, 'books.md')).toEqual({ provider: 'google', id: 'G-AB12CD34EF', host: null });
    expect(analyticsOf({ plausible: 'pa-AbC123xyz' }, 'books.md')).toEqual({ provider: 'plausible', id: 'pa-AbC123xyz', host: 'https://plausible.io' });
    expect(analyticsOf({ plausible: 'books.example.com' }, 'books.md')).toEqual({ provider: 'plausible', id: 'books.example.com', host: 'https://plausible.io' });
    expect(analyticsOf({ umami }, 'books.md')).toEqual({ provider: 'umami', id: umami, host: 'https://cloud.umami.is' });
  });
  test('a self-hosted service', () => {
    expect(analyticsOf({ umami, host: 'https://stats.example.com/umami/' }, 'books.md')?.host).toBe('https://stats.example.com/umami');
  });
  test('mistakes are build errors', () => {
    for (const value of ['G-AB12CD34EF', {}, { google: 'UA-12345-1' }, { google: 'G-AB12CD34EF', umami }, { googel: 'G-AB12CD34EF' }, { google: 'G-AB12CD34EF', host: 'https://a.hu' },
      { plausible: 'x"><script>' }, { umami: 'abc' }, { umami, host: 'http://stats.example.com' }, { umami, host: 'https://a.hu/"x' }])
      expect(() => analyticsOf(value, 'books.md')).toThrow('Invalid analytics in books.md');
  });
});
