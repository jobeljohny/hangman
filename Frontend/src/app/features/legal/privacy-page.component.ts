import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SITE } from '../../core/config/site.config';
import { LegalPageComponent, LegalSection } from './legal-page.component';

const EMAIL = SITE.contactEmail;

const SECTIONS: readonly LegalSection[] = [
  {
    id: 'overview',
    title: 'Who we are',
    paragraphs: [
      `${SITE.name} ("we", "us") is a free movie-title Hangman game available at ${SITE.url} and, where offered, as a mobile app (together, the "Service"). This policy explains what personal data the Service collects, why, who processes it and what choices you have.`,
      'You can play as a guest without giving us any personal information. Data is collected only if you choose to sign in.',
    ],
  },
  {
    id: 'collect',
    title: 'Information we collect',
    paragraphs: ['If you play as a guest, we collect no account data. If you sign in with Google, we handle:'],
    items: [
      'Google account details: your Google user ID, email address, display name and profile photo URL, supplied by Google Sign-In through Firebase Authentication. We do not receive your Google password.',
      'Profile details: the username you choose, and your first and last name (taken from your Google display name). Your username is shown publicly on the leaderboard.',
      'Gameplay data: highscore, rounds won, games played, streaks, unlocked achievements, titles, and the state of any game in progress (current movie, round, score, lives and guessed letters).',
      'Recently played movies, so that we avoid repeating titles.',
    ],
    after: [
      'Technical data: like any web service, our hosting and API providers process your IP address, device/browser type and request metadata in server logs for security, abuse prevention and reliability. We do not use this data to build advertising profiles.',
      'We do not collect your precise location, contacts, photos, microphone or camera data, and we do not knowingly collect any payment information (the Service is free).',
    ],
  },
  {
    id: 'use',
    title: 'How we use information',
    items: [
      'To provide the game: run rounds, validate guesses and calculate scores.',
      'To authenticate you and keep your progress, stats and achievements across devices.',
      'To operate the public leaderboard and rank players.',
      'To prevent cheating, abuse and spam, and to keep the Service secure.',
      'To diagnose bugs and improve the game.',
      'To respond to your messages, feedback and privacy requests.',
    ],
    after: [
      'We do not sell your personal data, and we do not share it for third-party advertising. The Service currently shows no ads.',
    ],
  },
  {
    id: 'public',
    title: 'What is public',
    paragraphs: [
      'The leaderboard publicly displays your username together with your highscore, best round and streak statistics. Please do not use your real name or other personal information as your username. Your email address, first name and last name are never shown to other players.',
    ],
  },
  {
    id: 'processors',
    title: 'Service providers',
    paragraphs: ['We use trusted providers to run the Service. They process data on our behalf under their own security and privacy terms:'],
    items: [
      'Google Firebase Authentication (Google LLC): sign-in and account identity.',
      'Cloudflare, Inc.: website hosting, the API (Cloudflare Workers) and the database (Cloudflare D1) that stores profiles and stats.',
    ],
    after: [
      'These providers may process data in countries other than your own, including the United States and India. We do not otherwise disclose your data, except where required by law, to protect our rights and users, or as part of a business transfer.',
    ],
  },
  {
    id: 'storage',
    title: 'Cookies and local storage',
    paragraphs: [
      'We do not use advertising or cross-site tracking cookies. The Service stores a small amount of data on your device that is needed for it to work or to remember your choices:',
    ],
    items: [
      'Your settings (theme, sound, volume, vibration, motion and on-screen keyboard), saved in your browser’s local storage.',
      'Firebase Authentication keeps your sign-in session in your browser (local storage / IndexedDB) so you stay signed in.',
    ],
    after: ['You can clear this data at any time in your browser or device settings; doing so may sign you out.'],
  },
  {
    id: 'retention',
    title: 'Retention and deletion',
    paragraphs: [
      `We keep your profile and gameplay data for as long as your account exists. You can delete your account and associated data yourself at any time (see "Your rights and choices"). Once deleted, your profile, stats, achievements, leaderboard entry and any in-progress game are permanently removed from our database, and your sign-in identity is removed from Firebase Authentication. Backups and server logs are purged on their normal short cycles.`,
    ],
  },
  {
    id: 'rights',
    title: 'Your rights and choices',
    paragraphs: [
      `Depending on where you live (for example under the EU/UK GDPR, India’s Digital Personal Data Protection Act, 2023, or US state privacy laws), you may have the right to access, correct, delete or export your personal data, to withdraw consent and to object to or restrict certain processing. You can edit your profile details in the app.`,
      `You can delete your account yourself at any time, instantly, from our account deletion page. For any other right, or if you cannot sign in, email us at ${EMAIL} from the address linked to your account with the subject "Privacy request" or "Account deletion", and include your username. We will verify your identity and respond within 30 days. You may also complain to your local data-protection authority.`,
    ],
    cta: { label: 'Delete my account', route: '/delete-account' },
  },
  {
    id: 'children',
    title: 'Children',
    paragraphs: [
      'The Service is a general-audience game that is not directed at children under 13 (or under the minimum age in your country for consenting to data processing, such as 16 in parts of the EU, or 18 where required in India without parental consent). We do not knowingly collect personal data from them. Children may play as guests; creating an account requires meeting the minimum age. If you believe a child has given us personal data, contact us and we will delete it.',
    ],
  },
  {
    id: 'security',
    title: 'Security',
    paragraphs: [
      'Data is transmitted over HTTPS and stored with reputable infrastructure providers. Game logic and scoring are validated on our servers. No method of transmission or storage is completely secure, so we cannot guarantee absolute security.',
    ],
  },
  {
    id: 'mobile',
    title: 'Mobile app',
    paragraphs: [
      'If you use our mobile app, this policy applies to it too. The app uses the same Google sign-in and servers as the website, requires internet access to play, and does not request device permissions such as location, contacts, camera or microphone. Apps distributed on Google Play are also subject to Google’s own privacy practices for the Play Store.',
    ],
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    paragraphs: [
      'We may update this policy from time to time. The "Last updated" date above shows the latest version, and for material changes we will give a more prominent notice in the Service. Continued use after a change means you accept the updated policy.',
    ],
  },
  {
    id: 'contact',
    title: 'Contact us',
    paragraphs: [
      `Questions or requests about privacy: ${EMAIL}. General feedback and bug reports: ${SITE.feedbackUrl}.`,
    ],
  },
];

@Component({
  selector: 'app-privacy-page',
  imports: [LegalPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-legal-page
      title="Privacy Policy"
      updated="2 December 2026"
      intro="Your privacy matters. Here is plainly what we collect, what we do with it and how you can delete it."
      [sections]="sections"
      otherRoute="/terms"
      otherLabel="Terms of Service"
    />
  `,
})
export class PrivacyPageComponent {
  protected readonly sections = SECTIONS;
}
