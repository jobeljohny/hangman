/**
 * Icons used by shared content (tiers, achievements, instructions), referenced by their Lucide component name
 * without prefix. Each app maps a name to its own component: `Lucide${name}` from
 * `@lucide/angular` on the web and `${name}` from `lucide-react-native` on mobile. The maps are
 * typed `Record<IconName, ...>`, so adding a name here without mapping it fails to compile.
 */
export const ICON_NAMES = [
  'Activity', 'AlarmClockOff', 'Anchor', 'Aperture', 'ArrowDownAZ', 'Award', 'BadgeCheck', 'BadgeDollarSign',
  'Basketball', 'BedDouble', 'Bomb', 'Brain', 'BrainCircuit', 'Cake', 'Calculator', 'Calendar', 'CalendarCheck',
  'CalendarDays', 'Camera', 'ChartNoAxesColumn', 'ChartNoAxesColumnIncreasing', 'ChevronsRight', 'CircleOff', 'Clapperboard', 'Clock', 'CloudSun',
  'Coins', 'Crown', 'Dices', 'DoorOpen', 'Droplets', 'Eraser', 'Eye', 'EyeOff', 'Film', 'Fingerprint', 'Fish', 'Flame',
  'Frown', 'GalleryVerticalEnd', 'Gavel', 'Gem', 'Ghost', 'Glasses', 'GraduationCap', 'Hand', 'Heart', 'HeartCrack',
  'HeartPulse', 'Hourglass', 'Image', 'Infinity', 'Keyboard', 'Lamp', 'Landmark', 'Layers', 'Leaf', 'Library',
  'MapPin', 'Martini', 'Medal', 'Megaphone', 'Mic', 'Minimize2', 'Moon', 'MoonStar', 'MountainSnow', 'Music',
  'Newspaper', 'Orbit', 'PiggyBank', 'Play', 'Popcorn', 'Quote', 'Rabbit', 'Repeat', 'Ribbon', 'Rocket', 'Route',
  'Ruler', 'Scissors', 'Scroll', 'ScrollText', 'Shield', 'ShieldCheck', 'Skull', 'Snowflake', 'Sofa', 'Sparkles',
  'Sprout', 'Star', 'Sunrise', 'Swords', 'Target', 'ThumbsUp', 'Ticket', 'TicketCheck', 'Timer', 'TrendingDown',
  'TrendingUp', 'Trophy', 'Users', 'Video', 'Volume2', 'WandSparkles', 'Wind', 'Zap',
] as const;

export type IconName = (typeof ICON_NAMES)[number];
