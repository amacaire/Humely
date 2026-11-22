export type EmployeeDetail = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: 'ACTIVE' | 'INACTIVE';
  groups: Array<{ id: string; name: string }>;
  createdAt: string;
  externalId?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  company?: string | null;
  /** Google Workspace organisational unit ("/Ventes/Paris"), read from the directory. */
  orgUnitPath?: string | null;
  avatarUrl?: string | null;
  remindersEnabled?: boolean;
  source?: string | null;
  lastSyncedAt?: string | null;
};
/** `departmentRule` set: an automatic group — membership follows the department, it is shown but never toggled here. */
export type GroupOption = { id: string; name: string; departmentRule?: string | null };
