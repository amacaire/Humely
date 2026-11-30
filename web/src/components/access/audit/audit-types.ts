export type AuditEntry = {
  id: string;
  actorEmail: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  targetLabel: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};
export type Facets = { actions: Array<{ action: string; count: number }>; actors: Array<{ actor: string; count: number; automatic: boolean }> };
export type AuditLogPage = { items: AuditEntry[]; total: number; page: number; limit: number; retentionDays?: number; facets?: Facets };
