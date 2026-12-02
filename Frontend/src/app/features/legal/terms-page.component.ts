import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SITE } from '../../core/config/site.config';
import { LegalPageComponent, LegalSection } from './legal-page.component';

const SECTIONS: readonly LegalSection[] = [
  {
    id: 'acceptance',
    title: 'Acceptance of terms',
    paragraphs: [
      `These Terms of Service ("Terms") govern your use of ${SITE.name} at ${SITE.url} and any related mobile app (the "Service"). By using the Service you agree to these Terms and to our Privacy Policy. If you do not agree, please do not use it.`,
    ],
  },
  {
    id: 'service',
    title: 'The Service',
    paragraphs: [
      'Hangman Online is a free, casual game in which you guess movie titles letter by letter. We may add, change, pause or remove features, content, scoring rules, achievements or the whole Service at any time, with or without notice. The Service is provided for entertainment only.',
    ],
  },
  {
    id: 'eligibility',
    title: 'Eligibility',
    paragraphs: [
      'You must be at least 13 years old (or the minimum age required in your country) to create an account, and if you are under the age of majority where you live you need a parent or guardian’s permission. Anyone may play as a guest. By using the Service you confirm that you meet these requirements.',
    ],
  },
  {
    id: 'accounts',
    title: 'Accounts and usernames',
    paragraphs: ['Accounts are created with Google Sign-In. You are responsible for activity on your account and for keeping your Google credentials secure. When you choose a username you agree that it:'],
    items: [
      'is not offensive, hateful, sexual, harassing or discriminatory;',
      'does not impersonate another person, brand or the Service’s staff;',
      'does not contain personal information or infringe anyone’s rights.',
    ],
    after: [
      'We may change, reset or remove usernames and suspend or delete accounts that break these Terms, without notice. You can delete your account at any time by following the steps in the Privacy Policy.',
    ],
  },
  {
    id: 'conduct',
    title: 'Acceptable use',
    paragraphs: ['You agree not to:'],
    items: [
      'cheat, or use bots, scripts, automation, solvers, memory/network tampering or exploits to play or to submit scores;',
      'attack, overload, probe or attempt to gain unauthorised access to the Service, its API or other users’ accounts;',
      'scrape or bulk-collect the movie catalogue, leaderboard or other data;',
      'reverse engineer or copy the Service except where the law or its open-source licence allows;',
      'use the Service for anything unlawful, or to harass others or spread malware or spam.',
    ],
  },
  {
    id: 'leaderboard',
    title: 'Leaderboard and fair play',
    paragraphs: [
      'Scores are calculated and verified on our servers. We may remove scores, reset statistics, revoke achievements or titles, or ban accounts that we believe were obtained unfairly or that violate these Terms. Leaderboard positions, achievements and titles have no monetary value, and we make no guarantee that they will be retained.',
    ],
  },
  {
    id: 'ip',
    title: 'Intellectual property',
    paragraphs: [
      `The Service, including its design, graphics, code (except where published under an open-source licence in our GitHub repository), name and logo, belongs to its owner and is protected by law. We grant you a limited, personal, non-exclusive, revocable licence to use the Service for its intended purpose.`,
      'Movie titles are used only as factual puzzle words to identify films. All film titles and related trademarks belong to their respective owners. The Service is not affiliated with, endorsed by or sponsored by any film studio, distributor or rights holder.',
    ],
  },
  {
    id: 'feedback',
    title: 'Feedback',
    paragraphs: [
      'If you send us ideas or suggestions (for example through our feedback board), you agree that we may use them freely without obligation or compensation to you.',
    ],
  },
  {
    id: 'third-party',
    title: 'Third-party services and links',
    paragraphs: [
      'The Service relies on third parties such as Google (sign-in) and Cloudflare (hosting), and may link to external sites such as our feedback board and GitHub. We do not control them and are not responsible for their content or practices; your use of them is governed by their own terms.',
    ],
  },
  {
    id: 'disclaimer',
    title: 'Disclaimer of warranties',
    paragraphs: [
      'The Service is provided "as is" and "as available", without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, non-infringement, accuracy or uninterrupted, error-free availability. We do not guarantee that your progress, scores or account data will never be lost.',
    ],
  },
  {
    id: 'liability',
    title: 'Limitation of liability',
    paragraphs: [
      'To the fullest extent permitted by law, we are not liable for any indirect, incidental, special, consequential or punitive damages, or for lost data, profits or goodwill, arising from your use of or inability to use the Service. Because the Service is free, our total liability for any claim relating to it is limited to INR 1,000 (or the equivalent in your currency). Nothing in these Terms excludes liability that cannot be excluded by law, and some jurisdictions do not allow the limits above, so they may not apply to you.',
    ],
  },
  {
    id: 'indemnity',
    title: 'Indemnity',
    paragraphs: [
      'You agree to indemnify us against claims, losses and expenses (including reasonable legal fees) arising from your breach of these Terms or your misuse of the Service, to the extent permitted by law.',
    ],
  },
  {
    id: 'termination',
    title: 'Suspension and termination',
    paragraphs: [
      'You may stop using the Service at any time. We may suspend or end your access at any time if you breach these Terms or if we need to protect the Service or other users. Sections that by their nature should survive termination (such as intellectual property, disclaimers, liability and governing law) will survive.',
    ],
  },
  {
    id: 'law',
    title: 'Governing law',
    paragraphs: [
      'These Terms are governed by the laws of India, without regard to conflict-of-law rules. Courts in India have exclusive jurisdiction over any dispute, except that mandatory consumer-protection rights in your country of residence are not affected.',
    ],
  },
  {
    id: 'platform',
    title: 'Mobile app stores',
    paragraphs: [
      'If you obtain our app from Google Play or another app store, these Terms are between you and us, not the store. The store provider has no obligation to provide support or maintenance for the app and is a third-party beneficiary of these Terms to the extent its own terms require.',
    ],
  },
  {
    id: 'changes',
    title: 'Changes to these Terms',
    paragraphs: [
      'We may update these Terms from time to time. The "Last updated" date shows the latest version. If you keep using the Service after a change takes effect, you accept the new Terms.',
    ],
  },
  {
    id: 'contact',
    title: 'Contact us',
    paragraphs: [`Questions about these Terms: ${SITE.contactEmail}. Feedback and bug reports: ${SITE.feedbackUrl}.`],
  },
];

@Component({
  selector: 'app-terms-page',
  imports: [LegalPageComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-legal-page
      title="Terms of Service"
      updated="2 December 2026"
      intro="Please read these terms before playing. They are short, fair and written to keep the game fun for everyone."
      [sections]="sections"
      otherRoute="/privacy"
      otherLabel="Privacy Policy"
    />
  `,
})
export class TermsPageComponent {
  protected readonly sections = SECTIONS;
}
