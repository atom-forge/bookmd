import type { Mermaid } from 'mermaid';

/** A diagram drawn into an element; it follows the element's width. */
export type MountedDiagram = { update(theme: 'light' | 'dark'): Promise<void>; destroy(): void };

/** Renders a Mermaid source into `el` with BookMD's own drawings where it has them, Mermaid's elsewhere. */
export function mountDiagram(
  el: HTMLElement,
  source: string,
  options: { mermaid: Mermaid; theme?: 'light' | 'dark'; wrap?: boolean; expand?: boolean }
): Promise<MountedDiagram>;
