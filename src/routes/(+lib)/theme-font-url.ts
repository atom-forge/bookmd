/** Google's stylesheet of a family, in the weights the pages use (the same address the build copies the font from). */
export const googleFontCss = (family: string) =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700;800;900&display=swap`;
