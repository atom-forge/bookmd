// The look of a collection: kept apart from the content pipeline so that the pages can import it cheaply.

/** The collection's own look (`theme` in its entry file). */
export type Theme = {
  /** A Google Fonts family for the text and the headings; null: the default faces. */
  font: string | null;
  /** The address of the font's stylesheet in the site (the build copies it there); null: load it from Google Fonts. */
  fontCss?: string | null;
  /** The accent colour (`#rrggbb`); null: BookMD's orange. */
  accent: string | null;
  /** The logo's address in place of BookMD's; null: BookMD's logo. */
  logo: string | null;
  /** The foot of the pages: whether it says "Built with BookMD", its own text and links. */
  footer: { bookmd: boolean; text: string; links: { label: string; url: string }[] };
};
export const defaultTheme = (): Theme => ({ font: null, accent: null, logo: null, footer: { bookmd: true, text: '', links: [] } });
