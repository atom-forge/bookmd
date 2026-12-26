import { stlToGlb } from '../../../../data/stl';

/**
 * Turns the links to 3D models (`span.model-3d`) into viewers. The viewer is about 1 MB, so it is loaded only when the
 * first model comes near the screen. It knows only .glb, so an .stl is converted here; returns the cleanup.
 */
export function mountModels(container: HTMLElement, failedText: string): () => void {
  const boxes = container.querySelectorAll<HTMLElement>('span.model-3d');
  if (!boxes.length) return () => {};
  let cancelled = false;
  const urls: string[] = [];
  async function show(box: HTMLElement) {
    const link = box.querySelector('a');
    if (!link) return;
    const failed = () => { if (!cancelled) box.replaceChildren(`${failedText} `, link); };
    let src = link.href;
    try {
      const [, converted] = await Promise.all([import('../../../../lib/model-viewer/model-viewer.js'), box.dataset.format === 'stl' ? glbOf(src) : null]);
      if (cancelled) return;
      if (converted) urls.push(src = URL.createObjectURL(converted));
    } catch { failed(); return; }
    const viewer = document.createElement('model-viewer');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const [name, value] of Object.entries({ src, alt: link.textContent || '', 'camera-controls': '', 'touch-action': 'pan-y', 'shadow-intensity': '1', 'interaction-prompt': 'none', ...(still ? {} : { 'auto-rotate': '' }) })) viewer.setAttribute(name, value);
    viewer.addEventListener('error', failed);
    box.replaceChildren(viewer);
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { observer.unobserve(entry.target); void show(entry.target as HTMLElement); }
  }, { rootMargin: '600px' });
  for (const box of boxes) observer.observe(box);
  return () => { cancelled = true; observer.disconnect(); for (const url of urls) URL.revokeObjectURL(url); };
}

async function glbOf(address: string): Promise<Blob> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Blob([stlToGlb(await response.arrayBuffer())], { type: 'model/gltf-binary' });
}
