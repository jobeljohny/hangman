import { LucideBinary } from '@lucide/angular';
import { Component } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

@Component({
    selector: 'app-num-warn',
    template: `
    <div matTooltip="digits present">
      <svg lucideBinary></svg>
    </div>
  `,
    styles: [
        `
      @use '../../Styles/palette' as *;
      div {
        svg {
          width: 30px;
          height: 30px;
          color: $theme-foreground;
        }
        &:hover {
          cursor: pointer;
        }
      }
    `,
    ],
    imports: [MatTooltip, LucideBinary]
})
export class NumWarnComponent {}
