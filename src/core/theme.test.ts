import { describe, expect, test } from 'bun:test';
import { themeOf } from './content';

const logo = async (path: string) => `/assets/${path}`;

describe('collection theme', () => {
  test('missing: the default look', async () => {
    expect(await themeOf(undefined, 'books.md', logo)).toEqual({ font: null, accent: null, logo: null, footer: { bookmd: true, text: '', links: [] } });
  });
  test('every setting', async () => {
    const theme = await themeOf({ font: 'Source Sans 3', accent: '#1D4ED8', logo: 'logo.svg', footer: { bookmd: false, text: '© PTE MIK', links: [{ label: 'Kapcsolat', url: 'mailto:a@b.hu' }] } }, 'books.md', logo);
    expect(theme).toEqual({ font: 'Source Sans 3', accent: '#1d4ed8', logo: '/assets/logo.svg', footer: { bookmd: false, text: '© PTE MIK', links: [{ label: 'Kapcsolat', url: 'mailto:a@b.hu' }] } });
  });
  test('an https logo stays as it is', async () => {
    expect((await themeOf({ logo: 'https://example.com/l.png' }, 'books.md', async l => (/^https:/.test(l) ? l : 'x'))).logo).toBe('https://example.com/l.png');
  });
  test('mistakes are build errors', async () => {
    for (const value of [{ colour: '#fff' }, { accent: 'red' }, { font: 'Inter; x' }, { footer: { bookmd: 'no' } }, { footer: { links: [{ label: 'x', url: 'javascript:alert(1)' }] } }, 'Inter'])
      await expect(themeOf(value, 'books.md', logo)).rejects.toThrow('Invalid theme in books.md');
  });
});
