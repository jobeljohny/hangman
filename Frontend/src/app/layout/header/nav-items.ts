import { ChartNoAxesColumn, Crown, House, ShieldUser } from 'lucide';
import { AppIcon, iconSet } from '../../core/lucide';

const ICONS = iconSet({ ChartNoAxesColumn, Crown, House, ShieldUser });

export interface NavItem {
  readonly label: string;
  readonly route: string;
  readonly icon: AppIcon;
  readonly exact?: boolean;
  readonly adminOnly?: boolean;
}

/** Primary destinations: the desktop nav bar and the big words of the mobile menu. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Home', route: '/', icon: ICONS.House, exact: true },
  { label: 'Leaderboard', route: '/leaderboard', icon: ICONS.Crown },
  { label: 'Stats', route: '/stats', icon: ICONS.ChartNoAxesColumn },
  { label: 'Admin', route: '/admin', icon: ICONS.ShieldUser, adminOnly: true },
];
