import { ShieldCheck } from 'lucide-react';
import { HIBP_ATTRIBUTION_URL } from '../../../lib/password-health/hibp/hibp-password.constants';

/**
 * What happens to the password, said exactly as the code does it (see PasswordTester): the analysis runs in the page; nothing is sent to Humely; the optional leak check sends
 * the first 5 characters of a SHA-1 fingerprint to Have I Been Pwned, with a padded answer, and compares the rest here. Every line below describes a real mechanism — change
 * the code and this text together, never one alone.
 */
export function TrustNote() {
  return (
    <details className="group rounded-2xl border border-emerald-200 bg-emerald-50/70">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 text-sm text-emerald-950 outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 [&::-webkit-details-marker]:hidden">
        <ShieldCheck size={18} aria-hidden className="shrink-0 text-emerald-700" />
        <span className="min-w-0 flex-1"><strong className="font-semibold">Analysé dans votre navigateur. Jamais transmis à nos serveurs.</strong></span>
        <span className="shrink-0 text-xs font-semibold text-emerald-800 underline underline-offset-2 group-open:hidden">Comment ça marche</span>
        <span className="hidden shrink-0 text-xs font-semibold text-emerald-800 underline underline-offset-2 group-open:inline">Masquer</span>
      </summary>
      <ul className="space-y-2 border-t border-emerald-200 px-5 py-4 text-sm leading-6 text-emerald-950">
        <li><strong className="font-semibold">L’analyse de robustesse est faite sur cette page.</strong> Le mot de passe est lu dans le champ et traité par votre navigateur : il n’est envoyé ni à Humely ni à aucun autre serveur, ni enregistré, ni placé dans l’adresse de la page.</li>
        <li><strong className="font-semibold">La vérification des fuites est facultative.</strong> Elle utilise <a href={HIBP_ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2">Have I Been Pwned</a> : votre navigateur calcule une empreinte SHA-1 du mot de passe et n’en envoie que les <strong className="font-semibold">5 premiers caractères</strong>. Le service renvoie toutes les empreintes qui commencent ainsi, et la comparaison se fait chez vous.</li>
        <li><strong className="font-semibold">Le mot de passe en clair n’est jamais transmis</strong>, pas plus que l’empreinte complète.</li>
        <li>Ce service voit tout de même la demande, avec votre adresse IP. Vous pouvez désactiver cette vérification pour garder l’analyse entièrement locale.</li>
        <li>Par prudence, testez de préférence <strong className="font-semibold">un mot de passe construit comme le vôtre</strong> plutôt que celui d’un compte sensible.</li>
      </ul>
    </details>
  );
}
