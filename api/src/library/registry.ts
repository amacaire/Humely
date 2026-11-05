import type { LibraryTemplateDefinition, TemplateContext } from './types';
import { build as t01 } from './templates/01-cloud-session';
import { build as t02 } from './templates/02-document-partage';
import { build as t03 } from './templates/03-signature-electronique';
import { build as t04 } from './templates/04-dossier-partage';
import { build as t05 } from './templates/05-rh-document';
import { build as t06 } from './templates/06-facture-fournisseur';
import { build as t07 } from './templates/07-colis-livraison';
import { build as t08 } from './templates/08-it-acces';
import { build as t09 } from './templates/09-reunion-visio';
import { build as t10 } from './templates/10-crm-notification';

/** The platform template library, in display order. Add a template = add a file and register it here. */
const FACTORIES = [t01, t02, t03, t04, t05, t06, t07, t08, t09, t10];

export const buildLibrary = (ctx: TemplateContext): LibraryTemplateDefinition[] => FACTORIES.map((factory) => factory(ctx));
