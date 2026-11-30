import { redirect } from 'next/navigation';

/** The badge catalogue is a tab of the Cyber League page: this address stays for old links and leads there. */
export default function AchievementsRedirect() {
  redirect('/gamification?vue=badges');
}
