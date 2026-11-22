import { translate, type Vars } from './i18n';

/** What the pure `employee-*` helpers word their sentences with. They default to French (their tests read French); screens pass their own `t`. */
export type Translator = (key: string, vars?: Vars) => string;
export const inFrench: Translator = (key, vars) => translate('fr', key, vars);
