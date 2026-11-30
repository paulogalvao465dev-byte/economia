import { afterNextRender, Component, effect, ElementRef, input, OnDestroy, viewChild } from '@angular/core';
import { Chart, ChartConfiguration } from 'chart.js/auto';

export const brlShort = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const css = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** Wrapper fino do Chart.js. Recria o gráfico quando `config` muda e se adapta ao tema claro/escuro. */
@Component({
  selector: 'app-chart',
  template: `<div [style.height.px]="height()" style="position:relative"><canvas #c></canvas></div>`,
})
export class ChartView implements OnDestroy {
  config = input.required<ChartConfiguration>();
  height = input(260);
  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private chart?: Chart;
  private ready = false;

  constructor() {
    afterNextRender(() => { this.ready = true; this.draw(); });
    effect(() => { this.config(); if (this.ready) this.draw(); });
  }

  private draw() {
    this.chart?.destroy();
    const ink = css('--mut', '#6b7280'), line = css('--line', '#e5e7eb');
    Chart.defaults.color = ink;
    Chart.defaults.borderColor = line;
    Chart.defaults.font.family = 'system-ui, sans-serif';
    this.chart = new Chart(this.canvas().nativeElement, { ...this.config(), options: { responsive: true, maintainAspectRatio: false, ...this.config().options } });
  }
  ngOnDestroy() { this.chart?.destroy(); }
}
