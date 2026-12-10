import { AUTH } from './auth';
import { CAMPAIGNS } from './campaigns';
import { CAMPAIGN_REPORT } from './campaignReport';
import { CAMPAIGN_WIZARD } from './campaignWizard';
import { COMMON } from './common';
import { DASHBOARD } from './dashboard';
import { EMPLOYEES } from './employees';
import { INTEGRATIONS } from './integrations';
import { LIBRARY } from './library';
import { SETTINGS } from './settings';
import { SHARED_REPORT } from './sharedReport';
import { SETTINGS_ACCOUNT } from './settingsAccount';
import { SETTINGS_ORG_A } from './settingsOrgA';
import { SETTINGS_ORG_B } from './settingsOrgB';
import { SETTINGS_OTHER } from './settingsOther';
import { SHELL } from './shell';
import { TOUR } from './tour';
import { POSTURE } from './posture';
import { QUICKSTART } from './quickstart';
import { REPORTS_PERIODIC } from './reportsPeriodic';
import { SIMULATION_RESULTS } from './simulationResults';
import { UI } from './ui';

/** One file per area, so that areas are translated side by side without touching each other. The coverage test rejects a key defined twice. */
export const EN_PARTS: Record<string, Record<string, string>> = {
  common: COMMON, shell: SHELL, ui: UI, auth: AUTH,
  settings: SETTINGS, settingsAccount: SETTINGS_ACCOUNT, settingsOrgA: SETTINGS_ORG_A, settingsOrgB: SETTINGS_ORG_B, settingsOther: SETTINGS_OTHER,
  dashboard: DASHBOARD, campaigns: CAMPAIGNS, campaignReport: CAMPAIGN_REPORT, campaignWizard: CAMPAIGN_WIZARD, sharedReport: SHARED_REPORT, employees: EMPLOYEES, integrations: INTEGRATIONS, library: LIBRARY, simulationResults: SIMULATION_RESULTS, posture: POSTURE, quickstart: QUICKSTART, reportsPeriodic: REPORTS_PERIODIC, tour: TOUR,
};

export const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_PARTS));
