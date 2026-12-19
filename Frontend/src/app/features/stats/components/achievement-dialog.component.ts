import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { LucideDynamicIcon } from '@lucide/angular';
import { Lock, X } from 'lucide';
import { iconSet } from '../../../core/lucide';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AchievementDef } from '../achievements.data';

const ICONS = iconSet({ Lock, X });

export interface AchievementDialogData {
  def: AchievementDef;
  /** Epoch ms, or null while locked. */
  unlockedAt: number | null;
  progress: { value: number; target: number; ratio: number } | null;
}

@Component({
  selector: 'app-achievement-dialog',
  imports: [DatePipe, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card" [class.unlocked]="data.unlockedAt !== null">
      <button type="button" class="close" aria-label="Close" (click)="ref.close()"><svg [lucideIcon]="icons.X"></svg></button>
      <span class="badge">
        <svg [lucideIcon]="data.def.icon"></svg>
        @if (data.unlockedAt === null) {
          <i class="lock"><svg [lucideIcon]="icons.Lock"></svg></i>
        }
      </span>
      <span class="cat">{{ data.def.cat }}</span>
      <h2>{{ data.def.title }}</h2>
      <p class="desc">{{ data.def.desc }}</p>

      @if (data.unlockedAt !== null) {
        <p class="status status--done">Unlocked {{ data.unlockedAt | date: 'mediumDate' }}</p>
      } @else if (data.progress; as p) {
        <div class="meter" role="progressbar" [attr.aria-valuenow]="p.ratio * 100" aria-valuemin="0" aria-valuemax="100">
          <span [style.width.%]="p.ratio * 100"></span>
        </div>
        <p class="status">{{ p.value.toLocaleString() }} / {{ p.target.toLocaleString() }}</p>
      } @else {
        <p class="status">Locked. Keep playing!</p>
      }
    </div>
  `,
  styles: `
    .card {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      padding: var(--space-6) var(--space-5) var(--space-5);
      text-align: center;
      background: linear-gradient(180deg, var(--surface-sunken), transparent 55%);
    }
    .card.unlocked {
      background: linear-gradient(180deg, var(--accent-soft), transparent 60%);
    }
    .close {
      position: absolute;
      top: var(--space-3);
      right: var(--space-3);
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--text-muted);
      cursor: pointer;
    }
    .close:hover {
      background: var(--surface-sunken);
      color: var(--text);
    }
    .close svg {
      width: 18px;
      height: 18px;
    }
    .badge {
      position: relative;
      display: grid;
      place-items: center;
      width: 88px;
      height: 88px;
      margin-bottom: var(--space-2);
      border-radius: 50%;
      background: var(--surface-sunken);
      color: var(--text-faint);
      box-shadow: 0 0 0 3px var(--bg), 0 0 0 5px var(--border-strong);
    }
    .unlocked .badge {
      background: var(--accent);
      color: var(--on-accent);
      box-shadow: 0 0 0 3px var(--bg), 0 0 0 5px var(--accent);
    }
    .badge > svg {
      width: 42px;
      height: 42px;
    }
    .lock {
      position: absolute;
      right: -2px;
      bottom: -2px;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background: var(--surface);
      color: var(--text-muted);
      border: 1px solid var(--border-strong);
    }
    .lock svg {
      width: 14px;
      height: 14px;
    }
    .cat {
      color: var(--text-muted);
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    h2 {
      font-size: clamp(1.7rem, 6vw, 2.2rem);
      line-height: 1.05;
    }
    .desc {
      max-width: 34ch;
      margin: 0;
      color: var(--text-muted);
    }
    .meter {
      width: min(260px, 80%);
      height: 8px;
      margin-top: var(--space-3);
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-pill);
      background: var(--surface-sunken);
    }
    .meter span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--accent), var(--accent-strong));
    }
    .status {
      margin: var(--space-2) 0 0;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    .status--done {
      padding: 2px var(--space-3);
      border-radius: var(--radius-pill);
      background: var(--accent);
      color: var(--on-accent);
      letter-spacing: 0.04em;
    }
  `,
})
export class AchievementDialogComponent {
  protected readonly icons = ICONS;
  protected readonly ref = inject(DialogRef);
  protected readonly data = inject<AchievementDialogData>(DIALOG_DATA);
}
