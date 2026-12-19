import { LucideArrowRight, LucideFilm, LucidePlus, LucideSwords, LucideTrophy, LucideUsers } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  DEFAULT_DUEL_ROUNDS,
  DUEL_ROUND_OPTIONS,
  DuelRounds,
  MAX_DUEL_PLAYERS,
  ROOM_CODE_LENGTH,
  duelPath,
  normalizeRoomCode,
} from '@hangman/shared';
import { ApiService } from '../../core/services/api.service';
import { NotificationService } from '../../core/services/notification.service';
import { DuelAuthGateComponent } from './components/duel-auth-gate.component';

/** `/duel`: create a room (host picks the rounds) or join one with a code. */
@Component({
  selector: 'app-duel-entry-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAuthGateComponent, LucideSwords, LucidePlus, LucideArrowRight, LucideUsers, LucideFilm, LucideTrophy],
  template: `
    <div class="page duel">
      <header class="head">
        <h1 class="page-title"><svg lucideSwords></svg> Duel</h1>
        <p class="lead">Race your friends through the same movies, at the same time.</p>
      </header>

      <app-duel-auth-gate>
        <div class="panels">
          <section class="panel" aria-labelledby="create-title">
            <p class="kicker">Host</p>
            <h2 id="create-title">Create a room</h2>
            <p class="sub">Pick the length, then share the code with up to {{ maxGuests }} friends.</p>
            <div class="rounds">
              <span class="rounds__label" id="rounds-label">Rounds</span>
              <div class="segmented" role="radiogroup" aria-labelledby="rounds-label">
                @for (n of roundOptions; track n) {
                  <button type="button" role="radio" [attr.aria-checked]="rounds() === n" [class.on]="rounds() === n" (click)="rounds.set(n)">
                    {{ n }}
                  </button>
                }
              </div>
            </div>
            <button type="button" class="btn btn--primary btn--block cta" [disabled]="creating()" (click)="create()">
              <svg lucidePlus></svg> {{ creating() ? 'Creating…' : 'Create room' }}
            </button>
          </section>

          <div class="or" aria-hidden="true"><span>or</span></div>

          <section class="panel" aria-labelledby="join-title">
            <p class="kicker">Guest</p>
            <h2 id="join-title">Join a room</h2>
            <p class="sub">Got a code from a friend? Type it in.</p>
            <form (submit)="join($event)">
              <label class="code">
                <span class="sr-only">Room code</span>
                <input
                  name="code"
                  autocomplete="off"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="K7QX2M"
                  [maxLength]="codeLength + 2"
                  [value]="code()"
                  (input)="code.set($any($event.target).value)"
                />
              </label>
              <button type="submit" class="btn btn--secondary btn--block cta" [disabled]="!code().trim()">
                Join <svg lucideArrowRight></svg>
              </button>
            </form>
          </section>
        </div>

        <ol class="how" aria-label="How a duel works">
          <li><svg lucideUsers></svg><span><strong>2 to {{ maxPlayers }} players</strong>Everyone joins with the code</span></li>
          <li><svg lucideFilm></svg><span><strong>Same movies</strong>Same 60 seconds, same six lives</span></li>
          <li><svg lucideTrophy></svg><span><strong>Fastest wins</strong>Points for speed and lives left</span></li>
        </ol>
      </app-duel-auth-gate>
    </div>
  `,
  styles: `
    @use 'breakpoints' as bp;

    .duel {
      max-width: 920px;
    }
    .head {
      margin-bottom: var(--space-6);

      .page-title {
        margin-bottom: var(--space-2);
      }
    }
    .lead {
      max-width: 46ch;
      color: var(--text-muted);
    }

    // Two open columns split by a hairline and an "or" badge: no boxes.
    .panels {
      display: grid;
      gap: var(--space-5);

      @include bp.up(md) {
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
        gap: var(--space-6);
      }
    }
    .panel {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      min-width: 0;

      h2 {
        font-size: clamp(1.9rem, 4vw, 2.4rem);
      }
      form {
        display: flex;
        flex-direction: column;
        flex: 1;
        gap: var(--space-3);
      }
    }
    .kicker {
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--accent);
    }
    .sub {
      margin-top: calc(var(--space-2) * -1);
      font-size: 0.92rem;
      color: var(--text-muted);
    }
    .rounds {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      margin: var(--space-2) 0;

      &__label {
        font-size: 0.7rem;
        font-weight: 600;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--text-muted);
      }
      .segmented {
        flex: 1;
      }
    }
    .cta {
      min-height: 52px;
      margin-top: auto;
      font-family: var(--font-display);
      font-weight: 400;
      font-size: 1.35rem;
      letter-spacing: 0.1em;
    }

    // The code is typed onto hangman-style underlines.
    .code input {
      width: 100%;
      margin: var(--space-2) 0;
      padding: var(--space-1) 0 var(--space-2);
      border: 0;
      border-bottom: 3px solid var(--border-strong);
      background: transparent;
      font-family: var(--font-display);
      font-size: clamp(2.2rem, 8vw, 2.8rem);
      line-height: 1;
      letter-spacing: 0.3em;
      text-align: center;
      text-transform: uppercase;
      color: var(--accent);
      transition: border-color var(--duration-fast);

      &::placeholder {
        color: var(--text-faint);
        opacity: 0.45;
      }
      &:focus {
        outline: none;
        border-bottom-color: var(--accent);
      }
    }

    .or {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      color: var(--text-faint);
      font-size: 0.72rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;

      &::before,
      &::after {
        content: '';
        flex: 1;
        height: 1px;
        background: var(--border);
      }

      @include bp.up(md) {
        flex-direction: column;

        &::before,
        &::after {
          width: 1px;
          height: auto;
        }
      }
    }

    .how {
      display: grid;
      gap: var(--space-3);
      margin: var(--space-7) 0 0;
      padding: var(--space-5) 0 0;
      border-top: 1px solid var(--border);
      list-style: none;

      @include bp.up(md) {
        grid-template-columns: repeat(3, 1fr);
        gap: var(--space-5);
      }

      li {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }
      svg {
        box-sizing: content-box;
        flex: none;
        width: 18px;
        height: 18px;
        padding: 9px;
        border-radius: 12px;
        background: linear-gradient(145deg, var(--accent-soft), transparent);
        box-shadow: inset 0 0 0 1px var(--accent-soft);
        color: var(--accent);
      }
      span {
        display: flex;
        flex-direction: column;
        font-size: 0.82rem;
        line-height: 1.3;
        color: var(--text-muted);
      }
      strong {
        font-family: var(--font-display);
        font-size: 1.15rem;
        font-weight: 400;
        letter-spacing: 0.06em;
        color: var(--text);
      }
    }
  `,
})
export class DuelEntryPageComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  protected readonly roundOptions = DUEL_ROUND_OPTIONS;
  protected readonly codeLength = ROOM_CODE_LENGTH;
  protected readonly maxPlayers = MAX_DUEL_PLAYERS;
  protected readonly maxGuests = MAX_DUEL_PLAYERS - 1;
  protected readonly rounds = signal<DuelRounds>(DEFAULT_DUEL_ROUNDS);
  protected readonly code = signal('');
  protected readonly creating = signal(false);

  protected async create() {
    this.creating.set(true);
    try {
      const { code } = await firstValueFrom(this.api.createDuel({ rounds: this.rounds() }));
      await this.router.navigateByUrl(duelPath(code));
    } catch {
      this.notify.duelCreateFailed();
    } finally {
      this.creating.set(false);
    }
  }

  protected join(event: Event) {
    event.preventDefault();
    const code = normalizeRoomCode(this.code());
    if (!code) return this.notify.invalidRoomCode();
    void this.router.navigateByUrl(duelPath(code));
  }
}
