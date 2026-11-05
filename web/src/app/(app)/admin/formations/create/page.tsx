"use client";

import { useAuth } from '../../../../../lib/auth-context';
import { PLATFORM_SCOPE } from '../../../../../lib/training-scope';
import { AccessDenied } from '../../../../../components/training/AccessDenied';
import { CreateTrainingForm } from '../../../../../components/training/CreateTrainingForm';

/** The very same "Créer une formation" form as /formations/create, writing to Humely's platform catalogue. */
export default function AdminCreateTrainingPage() {
  const { user } = useAuth();
  if (!user?.isPlatformAdmin) return <AccessDenied message={PLATFORM_SCOPE.editDeniedMessage} />;
  return <CreateTrainingForm scope={PLATFORM_SCOPE} />;
}
