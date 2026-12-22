import { expect, test } from 'bun:test';
import { chooseLanguage } from './language';

test('the first wanted language with a text is chosen, else the collection\'s own', () => {
  expect(chooseLanguage(['en', 'hu'], [null, 'de', 'hu-HU', 'en'])).toBe('hu');
  expect(chooseLanguage(['en', 'hu'], ['de', 'fr'])).toBe('en');
  expect(chooseLanguage(['pt', 'pt-BR'], ['pt-br'])).toBe('pt-BR');
  expect(chooseLanguage([], ['hu'])).toBe(null);
});
