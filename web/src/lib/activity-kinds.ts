import type { CourseItem } from './course-content';

/** The interactive activities Humely designs (api/src/training/course-activity.ts): an organisation picks them from the library, it never edits them. */
export const ADVANCED_ACTIVITY_TYPES = ['EMAIL_HOTSPOT', 'INBOX_INVESTIGATION', 'SCENARIO', 'MATCHING_GAME', 'PASSWORD_SIMULATOR'] as const;
export const isAdvancedActivity = (item: Pick<CourseItem, 'type'>): boolean => (ADVANCED_ACTIVITY_TYPES as readonly string[]).includes(item.type);
