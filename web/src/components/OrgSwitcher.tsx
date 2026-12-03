"use client";

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Check, ChevronsUpDown, Loader2, Plus, Search } from 'lucide-react';
import { OrgAvatar } from './OrgAvatar';
import { RoleBadge } from './RoleBadge';
import { CreateOrganizationModal } from './CreateOrganizationModal';
import { useT } from '../lib/i18n';

import type { OrgSubscription } from '../lib/portfolio';

/** One row of GET /organizations/mine. `subscription` and `deletionScheduledAt` are only filled for organisations the person owns or administers. */
export type MyOrganization = { id: string; name: string; role: string; memberCount?: number; logoUrl?: string | null; createdAt?: string; customRoleName?: string | null; productAccess?: boolean; subscription?: OrgSubscription; deletionScheduledAt?: string | null };

const SEARCH_THRESHOLD = 5;

export function OrgSwitcher({
  organizations,
  currentOrgId,
  currentOrgName,
  canCreate,
  onSwitch,
  placement = 'below',
}: {
  organizations: MyOrganization[];
  currentOrgId: string;
  currentOrgName: string;
  canCreate: boolean;
  onSwitch: (organizationId: string) => Promise<void>;
  /** Where the panel opens relative to the button: "above" when the switcher sits at the bottom of the sidebar. */
  placement?: 'below' | 'above';
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function openPanel() {
    setSearch('');
    setOpen(true);
    // Autofocus the search box only when it's actually rendered (enough orgs to need it).
    if (organizations.length > SEARCH_THRESHOLD) requestAnimationFrame(() => searchRef.current?.focus());
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return organizations;
    const q = search.trim().toLowerCase();
    return organizations.filter((org) => org.name.toLowerCase().includes(q));
  }, [organizations, search]);

  async function handleSwitch(org: MyOrganization) {
    if (org.id === currentOrgId) {
      setOpen(false);
      return;
    }
    setSwitchingId(org.id);
    try {
      await onSwitch(org.id);
    } finally {
      setSwitchingId(null);
      setOpen(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('Organisation')} : ${currentOrgName}`}
        title={currentOrgName}
        className="group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none transition-colors duration-150 hover:bg-slate-100/70 focus-visible:ring-2 focus-visible:ring-violet-400 aria-expanded:bg-slate-100/70 motion-reduce:transition-none dark:hover:bg-slate-800/70 dark:aria-expanded:bg-slate-800/70"
      >
        <OrgAvatar id={currentOrgId} name={currentOrgName} logoUrl={organizations.find((o) => o.id === currentOrgId)?.logoUrl} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold leading-5 text-slate-900 dark:text-slate-100">{currentOrgName}</span>
          <span className="block text-xs leading-4 text-slate-500 dark:text-slate-400">{t('Organisation')}</span>
        </span>
        <ChevronsUpDown size={15} strokeWidth={1.75} aria-hidden className="shrink-0 text-slate-400 transition-colors group-hover:text-slate-600 motion-reduce:transition-none dark:text-slate-500 dark:group-hover:text-slate-300" />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute left-0 z-30 w-[300px] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl shadow-slate-900/10 ${placement === 'above' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]'}`}
        >
          {organizations.length > SEARCH_THRESHOLD && (
            <div className="border-b border-slate-100 dark:border-slate-800 p-2">
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5">
                <Search size={13} className="shrink-0 text-slate-400 dark:text-slate-500" />
                <input
                  ref={searchRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('Rechercher une organisation…')}
                  className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
          )}

          <div className="max-h-[280px] overflow-y-auto py-1">
            {filtered.length === 0 && <p className="px-3.5 py-4 text-center text-xs text-slate-400 dark:text-slate-500">{t('Aucune organisation trouvée.')}</p>}
            {filtered.map((org) => {
              const isCurrent = org.id === currentOrgId;
              const isSwitching = switchingId === org.id;
              return (
                <button
                  key={org.id}
                  role="menuitem"
                  onClick={() => handleSwitch(org)}
                  disabled={switchingId !== null}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition disabled:cursor-not-allowed ${isCurrent ? 'bg-violet-50/60' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                >
                  <OrgAvatar id={org.id} name={org.name} size="sm" logoUrl={org.logoUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-slate-800 dark:text-slate-200">{org.name}</span>
                  </span>
                  <RoleBadge role={org.role} />
                  <span className="flex w-4 shrink-0 items-center justify-center">
                    {isSwitching ? <Loader2 size={14} className="animate-spin text-violet-600" /> : isCurrent ? <Check size={14} className="text-violet-600" /> : null}
                  </span>
                </button>
              );
            })}
          </div>

          {(canCreate || organizations.length > 1) && (
            <div className="border-t border-slate-100 dark:border-slate-800 p-1.5">
              {canCreate && (
                <button
                  onClick={() => { setOpen(false); setCreateOpen(true); }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500"><Plus size={13} /></span>
                  {t('Créer une organisation')}
                </button>
              )}
              <Link
                href="/organizations"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 dark:text-slate-400"><Building2 size={14} /></span>
                {t('Mes organisations')}
              </Link>
            </div>
          )}
        </div>
      )}

      <CreateOrganizationModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
