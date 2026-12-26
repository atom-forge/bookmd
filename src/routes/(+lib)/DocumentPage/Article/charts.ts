import { mountChart, type ChartOptions, type MountedChart } from '../../../../data/chart';
import type { ChartView } from '../../../../data/data';

/** Draws the charts of an article (`figure.data-chart`, see core/page-data.ts); returns the cleanup. */
export function mountCharts(container: HTMLElement, texts: ChartOptions['texts']): () => void {
  const charts: MountedChart[] = [];
  for (const figure of container.querySelectorAll<HTMLElement>('figure.data-chart')) {
    try { charts.push(mountChart(figure, JSON.parse(figure.dataset.chart!) as ChartView, { locale: figure.dataset.locale || 'en', texts })); }
    // The figure's own table is shown instead.
    catch { figure.classList.add('is-plain'); }
  }
  return () => { for (const chart of charts) chart.destroy(); };
}
