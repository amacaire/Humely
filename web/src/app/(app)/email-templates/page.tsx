"use client";

import { Mail } from 'lucide-react';
import { TemplateGalleryPage } from '../../../components/template-gallery/TemplateGalleryPage';
import { EMAIL_VOCAB } from '../../../components/template-gallery/gallery-vocab';

export default function EmailTemplatesLibrary() {
  return <TemplateGalleryPage config={{ base: '/email-templates', kind: 'email', title: 'Modèles d’e-mails', intro: 'Les e-mails de simulation que vous pouvez utiliser dans une campagne, seuls ou à la place de celui d’un modèle de campagne.', vocab: EMAIL_VOCAB, Icon: Mail }} />;
}
