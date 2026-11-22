"use client";

import { useParams } from 'next/navigation';
import { EmailTemplateDetail } from '../../../../components/email-template-detail/EmailTemplateDetail';

/** The page of one e-mail template; see `EmailTemplateDetail`. */
export default function EmailTemplatePage() {
  const params = useParams<{ templateId: string }>();
  return <EmailTemplateDetail id={params.templateId} />;
}
