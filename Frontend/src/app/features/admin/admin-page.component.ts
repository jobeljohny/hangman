import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NotificationService } from '../../core/services/notification.service';
import { AdminApiService } from './admin-api.service';

type Pending = 'remove-user' | 'reset-stats' | null;

/** Destructive tools: each action needs a second click to confirm. */
@Component({
  selector: 'app-admin-page',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <h1 class="page-title">Admin tools</h1>

      <section class="card panel">
        <h2>Remove user</h2>
        <p>Deletes the account's profile and statistics.</p>
        <form (ngSubmit)="removeUser()">
          <input class="field__input" name="username" [(ngModel)]="username" placeholder="username" autocomplete="off" />
          <button type="submit" class="btn btn--danger" [disabled]="!username.trim()">
            {{ pending() === 'remove-user' ? 'Click again to confirm' : 'Delete user' }}
          </button>
        </form>
      </section>

      <section class="card panel">
        <h2>Backfill achievements</h2>
        <p>Awards the counter-based achievements existing players already qualify for. Safe to run any time.</p>
        <button type="button" class="btn btn--secondary" [disabled]="backfilling()" (click)="backfill()">
          {{ backfilling() ? 'Working...' : 'Backfill achievements' }}
        </button>
      </section>

      <section class="card panel">
        <h2>Reset statistics</h2>
        <p>Resets every player's statistics. This cannot be undone.</p>
        <button type="button" class="btn btn--danger" (click)="resetStats()">
          {{ pending() === 'reset-stats' ? 'Click again to confirm' : 'Reset all statistics' }}
        </button>
      </section>
    </div>
  `,
  styles: `
    .panel {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);
      max-width: 520px;
      margin-bottom: var(--space-4);
      padding: var(--space-5);

      h2 {
        font-size: 1.5rem;
      }

      p {
        color: var(--text-muted);
        font-size: 0.9rem;
      }
    }

    form {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      width: 100%;

      input {
        flex: 1 1 200px;
        width: auto;
      }
    }
  `,
})
export class AdminPageComponent {
  private readonly api = inject(AdminApiService);
  private readonly notify = inject(NotificationService);

  protected username = '';
  protected readonly pending = signal<Pending>(null);
  protected readonly backfilling = signal(false);
  private confirmTimer?: ReturnType<typeof setTimeout>;

  protected removeUser() {
    const username = this.username.trim();
    if (!username || !this.confirm('remove-user')) return;
    this.api.removeUser(username).subscribe({
      next: () => {
        this.notify.adminSuccess(`Removed ${username}`);
        this.username = '';
      },
      error: (err) => this.fail(err),
    });
  }

  protected backfill() {
    this.backfilling.set(true);
    let users = 0;
    let awarded = 0;
    const page = (after?: string) =>
      this.api.backfillAchievements(after).subscribe({
        next: (res) => {
          users += res.processed;
          awarded += res.awarded;
          if (res.next) {
            page(res.next);
            return;
          }
          this.backfilling.set(false);
          this.notify.adminSuccess(`Backfilled: ${awarded} unlocks across ${users} players`);
        },
        error: (err) => {
          this.backfilling.set(false);
          this.fail(err);
        },
      });
    page();
  }

  protected resetStats() {
    if (!this.confirm('reset-stats')) return;
    this.api.resetStatistics().subscribe({
      next: () => this.notify.adminSuccess('Statistics reset'),
      error: (err) => this.fail(err),
    });
  }

  /** First click arms the action for a few seconds; the second click confirms it. */
  private confirm(action: Exclude<Pending, null>): boolean {
    clearTimeout(this.confirmTimer);
    if (this.pending() === action) {
      this.pending.set(null);
      return true;
    }
    this.pending.set(action);
    this.confirmTimer = setTimeout(() => this.pending.set(null), 4000);
    return false;
  }

  private fail(err: unknown) {
    console.error(err);
    this.notify.adminError();
  }
}
