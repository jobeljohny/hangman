import { LucideLogIn, LucidePlus, LucideSwords } from '@lucide/angular';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DEFAULT_DUEL_ROUNDS, DUEL_ROUND_OPTIONS, DuelRounds, ROOM_CODE_LENGTH, duelPath, normalizeRoomCode } from '@hangman/shared';
import { ApiService } from '../../core/services/api.service';
import { NotificationService } from '../../core/services/notification.service';
import { DuelAuthGateComponent } from './components/duel-auth-gate.component';

/** `/duel`: create a room (host picks the rounds) or join one with a code. */
@Component({
  selector: 'app-duel-entry-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DuelAuthGateComponent, LucideSwords, LucidePlus, LucideLogIn],
  template: `
    <div class="page duel">
      <header class="intro">
        <svg lucideSwords class="intro__icon"></svg>
        <h1>Duel</h1>
        <p>Up to 5 friends, the same movies, at the same time. Fastest and cleanest wins.</p>
      </header>

      <app-duel-auth-gate>
        <div class="options">
          <section class="card option">
            <h2>Create a room</h2>
            <p class="label">Rounds</p>
            <div class="segmented" role="radiogroup" aria-label="Rounds">
              @for (n of roundOptions; track n) {
                <button type="button" role="radio" [attr.aria-checked]="rounds() === n" [class.on]="rounds() === n" (click)="rounds.set(n)">
                  {{ n }}
                </button>
              }
            </div>
            <button type="button" class="btn btn--primary btn--block" [disabled]="creating()" (click)="create()">
              <svg lucidePlus></svg> {{ creating() ? 'Creating…' : 'Create room' }}
            </button>
          </section>

          <section class="card option">
            <h2>Join a room</h2>
            <form (submit)="join($event)">
              <label class="field">
                <span class="field__label">Room code</span>
                <input
                  class="field__input code"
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
              <button type="submit" class="btn btn--secondary btn--block" [disabled]="!code().trim()">
                <svg lucideLogIn></svg> Join
              </button>
            </form>
          </section>
        </div>
      </app-duel-auth-gate>
    </div>
  `,
  styles: `
    .duel {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
      max-width: 720px;
      margin: 0 auto;
    }
    .intro {
      text-align: center;

      &__icon {
        width: 40px;
        height: 40px;
        color: var(--accent);
      }
      h1 {
        margin: var(--space-1) 0;
        font-family: var(--font-display);
        font-size: 3rem;
        letter-spacing: 0.06em;
      }
      p {
        margin: 0 auto;
        max-width: 420px;
        color: var(--text-muted);
      }
    }
    .options {
      display: grid;
      gap: var(--space-4);
      width: 100%;

      @media (min-width: 640px) {
        grid-template-columns: 1fr 1fr;
      }
    }
    .option {
      display: flex;
      flex-direction: column;
      padding: var(--space-5);

      h2 {
        margin: 0 0 var(--space-4);
        font-size: 1.1rem;
      }
      form {
        display: flex;
        flex-direction: column;
        flex: 1;
        justify-content: space-between;
        gap: var(--space-4);
      }
    }
    .label {
      margin: 0 0 var(--space-2);
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
    }
    .segmented {
      margin-bottom: var(--space-4);
    }
    .code {
      font-family: var(--font-display);
      font-size: 1.6rem;
      letter-spacing: 0.2em;
      text-align: center;
      text-transform: uppercase;
    }
  `,
})
export class DuelEntryPageComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotificationService);

  protected readonly roundOptions = DUEL_ROUND_OPTIONS;
  protected readonly codeLength = ROOM_CODE_LENGTH;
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
