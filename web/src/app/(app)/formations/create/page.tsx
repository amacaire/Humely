"use client";

import { useAuth } from '../../../../lib/auth-context';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { CreateTrainingForm } from '../../../../components/training/CreateTrainingForm';

export default function CreateTrainingPage() {
  const { hasPermission } = useAuth();
  if (!hasPermission('training.create')) return <AccessDenied message="La création de formations est réservée aux personnes qui gèrent les formations de l’organisation." />;
  return <CreateTrainingForm />;
}
