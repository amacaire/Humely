"use client";

import { FileStack } from 'lucide-react';
import { TemplateGalleryPage } from '../../../components/template-gallery/TemplateGalleryPage';
import { PAGE_VOCAB } from '../../../components/template-gallery/gallery-vocab';

export default function PageTemplatesLibrary() {
  return <TemplateGalleryPage config={{ base: '/page-templates', kind: 'page', title: 'Pages de simulation', intro: 'La page qui s’affiche juste après un clic dans une simulation, avant la révélation pédagogique. Tout formulaire y est neutralisé.', vocab: PAGE_VOCAB, Icon: FileStack }} />;
}
