import { Component } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

@Component({
    selector: 'app-num-warn',
    template: `
    <div matTooltip="digits present">
      <img src="assets/nums-block.svg" alt="" />
    </div>
  `,
    styles: [
        `
      @use '../../Styles/palette' as *;
      div {
        img {
          width: 30px;
          filter: $svg-filter;
        }
        &:hover {
          cursor: pointer;
        }
      }
    `,
    ],
    imports: [MatTooltip]
})
export class NumWarnComponent {}
