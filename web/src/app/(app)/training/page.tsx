import { redirect } from 'next/navigation';

// The training list moved to /formations. A course's own /training/:id pages remain (the earlier content editor).
export default function TrainingIndexRedirect() {
  redirect('/formations');
}
