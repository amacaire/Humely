"use client";

import { Suspense } from 'react';
import { EmailCreator } from '../../../../components/email-creator/EmailCreator';

/** `?mode=ai|visual|code` picks the way to start (AI by default); the page itself is the `EmailCreator` component. */
export default function NewEmailTemplate() {
  return <Suspense fallback={null}><EmailCreator /></Suspense>;
}
