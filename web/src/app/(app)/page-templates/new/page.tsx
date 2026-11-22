"use client";

import { Suspense } from 'react';
import { PageCreator } from '../../../../components/page-creator/PageCreator';

/** `?mode=ai|visual|code` picks the way to start (AI by default); the page itself is the `PageCreator` component. */
export default function NewPageTemplate() {
  return <Suspense fallback={null}><PageCreator /></Suspense>;
}
