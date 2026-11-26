import { Component, input } from '@angular/core';
import { Classification } from '../api.service';

@Component({
  selector: 'app-chip',
  template: `@if (c(); as c) { <span class="chip" [style.background]="c.cor"><span class="material-symbols-outlined">{{ c.icone }}</span>{{ c.nome }}</span> }`,
})
export class Chip { c = input<Pick<Classification, 'nome' | 'cor' | 'icone'> | undefined>(); }
