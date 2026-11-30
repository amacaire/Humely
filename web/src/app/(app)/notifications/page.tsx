"use client";

import { Suspense } from 'react';
import { NotificationsSkeleton } from '../../../components/notifications/NotificationsStates';
import { NotificationsView } from '../../../components/notifications/NotificationsView';

/** /notifications — the whole inbox: statuses, type, search, bulk actions and pages. The bell's panel is its quick look; they share rows, rules and cache. */
export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl"><NotificationsSkeleton /></div>}>
      <NotificationsView />
    </Suspense>
  );
}
