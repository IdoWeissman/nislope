import type { Translation } from '../translation';
/** Words inside formatted values (rules §1.7): relative times. */
const en = {
  justNow: 'Just now',
  minutesAgo: (n: number) => `${n}m ago`,
  hoursAgo: (n: number) => `${n}h ago`,
  yesterday: 'Yesterday',
};

const he: Translation<typeof en> = {
  justNow: 'עכשיו',
  minutesAgo: (n: number) => `לפני ${n} דק׳`,
  hoursAgo: (n: number) => (n === 1 ? 'לפני שעה' : `לפני ${n} שע׳`),
  yesterday: 'אתמול',
};

export default { en, he };
