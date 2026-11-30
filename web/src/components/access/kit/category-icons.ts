import { BarChart3, BookOpen, GraduationCap, KeyRound, LayoutTemplate, LineChart, Mail, Radar, Repeat, Settings2, ShieldAlert, Target, Trophy, UserRound, UsersRound, type LucideIcon } from 'lucide-react';

/** One consistent icon per module of the permission catalogue (the API sends an emoji for each; these replace them on screen, with a neutral fallback). */
export const CATEGORY_ICON: Record<string, LucideIcon> = {
  users: UsersRound, campaigns: Target, gamification: Trophy, templates: LayoutTemplate, reports: BarChart3, programs: Repeat, analytics: LineChart, smtp: Mail,
  organization: Settings2, employees: UserRound, groups: UsersRound, training: GraduationCap, knowledge_base: BookOpen, risk: ShieldAlert, sentinel: Radar, administration: KeyRound,
};
export const categoryIcon = (key: string): LucideIcon => CATEGORY_ICON[key] ?? Settings2;
