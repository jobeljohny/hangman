import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { SITE } from '../../core/config/site.config';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { AuthDialogService } from '../auth/auth-dialog.service';
import { LegalPageComponent, LegalSection } from './legal-page.component';

const EMAIL = SITE.contactEmail;

const SECTIONS: readonly LegalSection[] = [
  {
    id: 'how',
    title: 'How deletion works',
    items: [
      'Sign in and use the "Delete my account" button above. Google will ask you to confirm it is you.',
      'Your data is erased immediately and your sign-in is removed. There is nothing further to do.',
      `Cannot sign in, or prefer email? Write to ${EMAIL} from the address linked to your Google account with the subject "Account deletion" and your username. We verify ownership and delete your data without undue delay and within 30 days at most.`,
    ],
    after: ['Deletion is permanent. We cannot restore an account, its stats or its achievements afterwards.'],
  },
  {
    id: 'deleted',
    title: 'Data we delete',
    items: [
      'Your profile: username, first name and last name.',
      'Your gameplay data: highscore, rounds won, games played, streaks, achievements and titles.',
      'Your leaderboard entry. Your username disappears from the public leaderboard.',
      'Any game you have in progress and your list of recently played movies.',
      'Your sign-in identity in Firebase Authentication, including the email address, display name, profile photo URL and Google user ID we received from Google Sign-In.',
    ],
  },
  {
    id: 'retained',
    title: 'Data we may keep',
    paragraphs: [
      'Our hosting and API providers keep routine server logs (such as IP address and request metadata) for a short period for security and abuse prevention, and routine backups are overwritten on their normal cycle. This data is not used to identify you or rebuild your account.',
      'We may also keep the minimum information needed to comply with a legal obligation, to resolve a dispute or to prevent a banned account from returning. If we do, we will tell you what and why.',
    ],
  },
  {
    id: 'guests',
    title: 'Playing as a guest',
    paragraphs: [
      'Guests have no account and we hold no personal data about them, so there is nothing to delete on our servers. The settings (theme, sound, vibration) and keyboard preference saved on your device can be removed by clearing site data in your browser or device settings.',
    ],
  },
  {
    id: 'google',
    title: 'Your Google account',
    paragraphs: [
      'Deleting your Hangman Online account does not delete or affect your Google account. You can also remove the app’s access to it at any time in your Google Account settings under security and third-party access.',
    ],
  },
  {
    id: 'other-rights',
    title: 'Other privacy requests',
    paragraphs: [
      `You can use the same address to ask for a copy of your data, to correct it or to object to how it is used. See the Privacy Policy for details. If you are unhappy with our response, you may complain to your local data-protection authority.`,
    ],
  },
];

@Component({
  selector: 'app-delete-account-page',
  imports: [LegalPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-legal-page
      title="Delete your account"
      updated="2 December 2026"
      intro="You can delete your Hangman Online account and the personal data we hold about you at any time. This page explains how, and exactly what is removed."
      [sections]="sections"
      otherRoute="/privacy"
      otherLabel="Privacy Policy"
    >
      <section class="card action" aria-labelledby="delete-title">
        @if (!auth.isSignedIn()) {
          <h2 id="delete-title">Sign in to delete</h2>
          <p>Sign in with the Google account you play with, then you can delete it here.</p>
          <div class="buttons">
            <button type="button" class="btn btn--primary" (click)="signIn()">Sign in</button>
            <a class="btn btn--secondary" [href]="mailto()">Request deletion by email</a>
          </div>
        } @else if (!confirming()) {
          <h2 id="delete-title">Delete my account</h2>
          <p>
            Signed in as <strong>{{ who() }}</strong
            >. This permanently deletes your profile, stats, achievements and leaderboard entry.
          </p>
          <div class="buttons">
            <button type="button" class="btn btn--danger" (click)="confirming.set(true)">Delete my account</button>
            <a class="btn btn--ghost" [href]="mailto()">Request by email instead</a>
          </div>
        } @else {
          <h2 id="delete-title">Are you sure?</h2>
          <p>
            This cannot be undone. You will be asked to confirm with Google, then your account and all of its data
            will be erased.
          </p>
          <div class="buttons">
            <button type="button" class="btn btn--danger" [disabled]="busy()" (click)="confirmDelete()">
              {{ busy() ? 'Deleting…' : 'Yes, permanently delete' }}
            </button>
            <button type="button" class="btn btn--secondary" [disabled]="busy()" (click)="confirming.set(false)">
              Cancel
            </button>
          </div>
        }
      </section>
    </app-legal-page>
  `,
  styles: `
    .action {
      margin-bottom: var(--space-6);
      padding: var(--space-5);

      h2 {
        margin-bottom: var(--space-2);
        font-size: 1.6rem;
      }

      p {
        color: var(--text-muted);
      }

      strong {
        color: var(--text);
        overflow-wrap: anywhere;
      }
    }

    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin-top: var(--space-4);
    }
  `,
})
export class DeleteAccountPageComponent {
  protected readonly auth = inject(AuthService);
  private readonly dialogs = inject(AuthDialogService);
  private readonly notify = inject(NotificationService);

  protected readonly sections = SECTIONS;
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);

  protected readonly who = computed(() => this.auth.username() || this.auth.user()?.email || 'your account');

  protected readonly mailto = computed(() => {
    const username = this.auth.username();
    const body = `Please delete my ${SITE.name} account and all associated data.${username ? `\n\nUsername: ${username}` : ''}`;
    return `mailto:${EMAIL}?subject=${encodeURIComponent('Account deletion')}&body=${encodeURIComponent(body)}`;
  });

  protected signIn() {
    this.dialogs.openLogin();
  }

  protected async confirmDelete() {
    this.busy.set(true);
    try {
      await this.auth.deleteAccount();
      this.confirming.set(false);
    } catch (err) {
      this.notify.authError(err);
      if (!(err as { code?: string })?.code) this.notify.adminError('Could not delete your account. Please try again or email us.');
    } finally {
      this.busy.set(false);
    }
  }
}
