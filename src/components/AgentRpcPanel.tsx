import React, { useMemo, useState } from 'react';
import { Tenant, Property, Landlord } from '../types';
import { useI18n } from '../services/i18n';
import { Home, Users, Calendar, Droplets, Banknote, Search, Building2, Pencil } from 'lucide-react';

interface AgentRpcPanelProps {
  tenants: Tenant[];
  properties: Property[];
  landlords: Landlord[];
  onEditTenant?: (tenant: Tenant) => void;
}

interface TenantCautionRow {
  tenant: Tenant;
  collectionDate: string;
  cautionLoyer: number;
  cautionEau: number;
  total: number;
}

interface HouseRpcGroup {
  key: string;
  property?: Property;
  houseName: string;
  mId?: string;
  location?: string;
  landlordId?: string;
  landlordName?: string;
  rows: TenantCautionRow[];
  totalCautionLoyer: number;
  totalCautionEau: number;
  totalGeneral: number;
}

interface OwnerRpcGroup {
  key: string;
  landlord?: Landlord;
  ownerName: string;
  phone?: string;
  email?: string;
  houses: HouseRpcGroup[];
  totalCautionLoyer: number;
  totalCautionEau: number;
  totalGeneral: number;
}

export const AgentRpcPanel: React.FC<AgentRpcPanelProps> = ({
  tenants,
  properties,
  landlords,
  onEditTenant
}) => {
  const { lang } = useI18n();
  const [rpcView, setRpcView] = useState<'general' | 'owner'>('general');
  const [searchTerm, setSearchTerm] = useState('');

  // Single source of truth: deduplicate tenants strictly by ID to prevent double-counting
  const uniqueTenants = useMemo(() => {
    const map = new Map<string, Tenant>();
    tenants.forEach((t) => {
      if (t && t.id && !map.has(t.id)) {
        map.set(t.id, t);
      }
    });
    return Array.from(map.values());
  }, [tenants]);

  // Group all unique tenants by house/property so every tenant caution is counted strictly once
  const { houseGroups, overallTotals } = useMemo(() => {
    const landlordById = new Map<string, Landlord>();
    landlords.forEach((l) => {
      if (l && l.id) landlordById.set(l.id, l);
    });

    const assignedTenantIds = new Set<string>();
    const groups: HouseRpcGroup[] = [];

    const matchTenantToProperty = (t: Tenant, prop: Property): boolean => {
      if (t.propertyId && prop.id && t.propertyId === prop.id) return true;
      const tTitle = (t.propertyTitle || '').trim().toLowerCase();
      const pTitle = (prop.title || '').trim().toLowerCase();
      if (tTitle && pTitle && tTitle === pTitle) return true;
      if (prop.mId && tTitle.startsWith(prop.mId.trim().toLowerCase() + ' ')) return true;
      if (prop.mId && tTitle.startsWith(prop.mId.trim().toLowerCase() + '-')) return true;
      return false;
    };

    const buildRow = (t: Tenant): TenantCautionRow => {
      const cautionLoyer = Math.max(0, Number(t.rentCaution) || 0);
      const cautionEau = Math.max(0, Number(t.oneaCaution) || 0);
      return {
        tenant: t,
        collectionDate: t.cautionCollectionDate || t.startDate || (t.createdAt ? t.createdAt.slice(0, 10) : '—'),
        cautionLoyer,
        cautionEau,
        total: cautionLoyer + cautionEau
      };
    };

    // 1. Registered properties
    properties.forEach((prop) => {
      const matchedTenants: Tenant[] = [];
      uniqueTenants.forEach((t) => {
        if (!assignedTenantIds.has(t.id) && matchTenantToProperty(t, prop)) {
          assignedTenantIds.add(t.id);
          matchedTenants.push(t);
        }
      });

      const rows = matchedTenants.map(buildRow);
      const totalCautionLoyer = rows.reduce((sum, r) => sum + r.cautionLoyer, 0);
      const totalCautionEau = rows.reduce((sum, r) => sum + r.cautionEau, 0);
      const matchedLandlord = prop.landlordId ? landlordById.get(prop.landlordId) : undefined;

      groups.push({
        key: prop.id,
        property: prop,
        houseName: prop.title,
        mId: prop.mId,
        location: prop.location,
        landlordId: prop.landlordId,
        landlordName: matchedLandlord?.name,
        rows,
        totalCautionLoyer,
        totalCautionEau,
        totalGeneral: totalCautionLoyer + totalCautionEau
      });
    });

    // 2. Any remaining tenants whose house title doesn't match a current property object
    const unassignedByHouseTitle = new Map<string, Tenant[]>();
    uniqueTenants.forEach((t) => {
      if (!assignedTenantIds.has(t.id)) {
        assignedTenantIds.add(t.id);
        const keyTitle = (t.propertyTitle || (lang === 'fr' ? 'Maison non spécifiée' : 'Unspecified House')).trim();
        const list = unassignedByHouseTitle.get(keyTitle) || [];
        list.push(t);
        unassignedByHouseTitle.set(keyTitle, list);
      }
    });

    unassignedByHouseTitle.forEach((list, title) => {
      const rows = list.map(buildRow);
      const totalCautionLoyer = rows.reduce((sum, r) => sum + r.cautionLoyer, 0);
      const totalCautionEau = rows.reduce((sum, r) => sum + r.cautionEau, 0);
      const firstLandlordId = list.find((t) => t.landlordId)?.landlordId;
      const matchedLandlord = firstLandlordId ? landlordById.get(firstLandlordId) : undefined;

      groups.push({
        key: `legacy-house-${title}`,
        houseName: title,
        landlordId: firstLandlordId,
        landlordName: matchedLandlord?.name,
        rows,
        totalCautionLoyer,
        totalCautionEau,
        totalGeneral: totalCautionLoyer + totalCautionEau
      });
    });

    const grandLoyer = groups.reduce((sum, g) => sum + g.totalCautionLoyer, 0);
    const grandEau = groups.reduce((sum, g) => sum + g.totalCautionEau, 0);

    return {
      houseGroups: groups,
      overallTotals: {
        cautionLoyer: grandLoyer,
        cautionEau: grandEau,
        totalGeneral: grandLoyer + grandEau
      }
    };
  }, [uniqueTenants, properties, landlords, lang]);

  // Group houses strictly by property owner so each owner combines all their houses with zero double-counting
  const ownerGroups = useMemo(() => {
    const groups: OwnerRpcGroup[] = [];
    const assignedHouseKeys = new Set<string>();

    landlords.forEach((landlord) => {
      const ownerHouses = houseGroups.filter((hg) => hg.landlordId === landlord.id);
      ownerHouses.forEach((hg) => assignedHouseKeys.add(hg.key));

      // Deduplicate tenant rows across all houses of this owner as an extra safeguard
      const seenTenants = new Set<string>();
      let totalCautionLoyer = 0;
      let totalCautionEau = 0;

      ownerHouses.forEach((hg) => {
        hg.rows.forEach((r) => {
          if (!seenTenants.has(r.tenant.id)) {
            seenTenants.add(r.tenant.id);
            totalCautionLoyer += r.cautionLoyer;
            totalCautionEau += r.cautionEau;
          }
        });
      });

      groups.push({
        key: landlord.id,
        landlord,
        ownerName: landlord.name,
        phone: landlord.phone,
        email: landlord.email,
        houses: ownerHouses,
        totalCautionLoyer,
        totalCautionEau,
        totalGeneral: totalCautionLoyer + totalCautionEau
      });
    });

    const unassignedHouses = houseGroups.filter((hg) => !assignedHouseKeys.has(hg.key));
    if (unassignedHouses.length > 0) {
      const seenTenants = new Set<string>();
      let totalCautionLoyer = 0;
      let totalCautionEau = 0;

      unassignedHouses.forEach((hg) => {
        hg.rows.forEach((r) => {
          if (!seenTenants.has(r.tenant.id)) {
            seenTenants.add(r.tenant.id);
            totalCautionLoyer += r.cautionLoyer;
            totalCautionEau += r.cautionEau;
          }
        });
      });

      groups.push({
        key: 'unassigned-owner',
        ownerName: lang === 'fr' ? 'Maisons sans propriétaire assigné' : 'Houses Without Assigned Owner',
        houses: unassignedHouses,
        totalCautionLoyer,
        totalCautionEau,
        totalGeneral: totalCautionLoyer + totalCautionEau
      });
    }

    return groups;
  }, [landlords, houseGroups, lang]);

  const queryTerm = searchTerm.trim().toLowerCase();

  const filteredHouseGroups = useMemo(() => {
    if (!queryTerm) return houseGroups;
    return houseGroups.filter(
      (hg) =>
        hg.houseName.toLowerCase().includes(queryTerm) ||
        (hg.landlordName && hg.landlordName.toLowerCase().includes(queryTerm)) ||
        hg.rows.some((r) => r.tenant.name.toLowerCase().includes(queryTerm))
    );
  }, [houseGroups, queryTerm]);

  const filteredOwnerGroups = useMemo(() => {
    if (!queryTerm) return ownerGroups;
    return ownerGroups.filter(
      (og) =>
        og.ownerName.toLowerCase().includes(queryTerm) ||
        og.houses.some(
          (hg) =>
            hg.houseName.toLowerCase().includes(queryTerm) ||
            hg.rows.some((r) => r.tenant.name.toLowerCase().includes(queryTerm))
        )
    );
  }, [ownerGroups, queryTerm]);

  return (
    <div className="space-y-6">
      {/* Header & Global Summary */}
      <div className="bg-emerald-950 text-white rounded-3xl p-6 sm:p-7 border border-emerald-800 shadow-lg space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              {lang === 'fr' ? 'Registre RPC — Suivi des Cautions' : 'RPC Ledger — Caution Deposits'}
            </h2>
            <p className="text-xs text-emerald-300 font-medium mt-1">
              {lang === 'fr'
                ? 'Synchronisé automatiquement avec les enregistrements des locataires (source unique, sans doublon).'
                : 'Automatically synced with tenant registrations (single source of truth, zero double-counting).'}
            </p>
          </div>

          {/* 2-Tab View Switcher: RPC GÉNÉRAL / RPC PAR PROPRIÉTAIRE */}
          <div className="inline-flex p-1 bg-emerald-900/90 border border-emerald-700 rounded-2xl self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setRpcView('general')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                rpcView === 'general'
                  ? 'bg-amber-400 text-emerald-950 shadow-sm'
                  : 'text-emerald-200 hover:text-white'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              <span>RPC GÉNÉRAL</span>
            </button>
            <button
              type="button"
              onClick={() => setRpcView('owner')}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 ${
                rpcView === 'owner'
                  ? 'bg-amber-400 text-emerald-950 shadow-sm'
                  : 'text-emerald-200 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>RPC PAR PROPRIÉTAIRE</span>
            </button>
          </div>
        </div>

        {/* Global Portfolio Caution Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white/10 border border-white/10 space-y-1">
            <span className="text-[10px] font-extrabold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
              <Banknote className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Total Caution Loyer' : 'Total Rent Caution'}</span>
            </span>
            <p className="text-xl sm:text-2xl font-black font-mono text-white">
              {overallTotals.cautionLoyer.toLocaleString()} <span className="text-xs text-emerald-300">CFA</span>
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-sky-500/20 border border-sky-400/40 space-y-1">
            <span className="text-[10px] font-extrabold text-sky-300 uppercase tracking-wider flex items-center gap-1.5">
              <Droplets className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Total Caution Eau' : 'Total Water Caution'}</span>
            </span>
            <p className="text-xl sm:text-2xl font-black font-mono text-sky-200">
              {overallTotals.cautionEau.toLocaleString()} <span className="text-xs text-sky-300">CFA</span>
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-amber-400/20 border border-amber-400/50 space-y-1">
            <span className="text-[10px] font-extrabold text-amber-300 uppercase tracking-wider block">
              TOTAL GÉNÉRAL ({uniqueTenants.length} {lang === 'fr' ? 'locataires' : 'tenants'})
            </span>
            <p className="text-xl sm:text-2xl font-black font-mono text-amber-300">
              {overallTotals.totalGeneral.toLocaleString()} <span className="text-xs text-amber-200">CFA</span>
            </p>
          </div>
        </div>
      </div>

      {/* Quick Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              rpcView === 'general'
                ? (lang === 'fr' ? 'Rechercher une maison ou un locataire...' : 'Search house or tenant...')
                : (lang === 'fr' ? 'Rechercher un propriétaire ou une maison...' : 'Search owner or house...')
            }
            className="w-full pl-9 pr-3.5 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-white text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <span className="text-xs font-bold text-emerald-800">
          {rpcView === 'general'
            ? `${filteredHouseGroups.length} ${lang === 'fr' ? 'maisons affichées' : 'houses displayed'}`
            : `${filteredOwnerGroups.length} ${lang === 'fr' ? 'propriétaires affichés' : 'owners displayed'}`}
        </span>
      </div>

      {/* VIEW 1: RPC GÉNÉRAL (Grouped by House) */}
      {rpcView === 'general' && (
        <div className="space-y-6">
          {filteredHouseGroups.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-emerald-200 text-neutral-500 text-sm font-medium">
              {lang === 'fr' ? 'Aucune maison enregistrée pour le moment.' : 'No registered houses yet.'}
            </div>
          ) : (
            filteredHouseGroups.map((group) => (
              <div
                key={group.key}
                className="bg-white rounded-3xl border border-emerald-200 shadow-md overflow-hidden"
              >
                {/* House Heading */}
                <div className="px-6 py-4 bg-emerald-50/90 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-emerald-900 text-amber-300 shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-black text-emerald-950 text-base truncate">
                          {group.houseName}
                        </h3>
                        {group.mId && (
                          <span className="bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full text-[10px] font-mono font-black">
                            {group.mId}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-emerald-700 font-semibold flex flex-wrap items-center gap-2">
                        {group.location && <span>{group.location}</span>}
                        {group.landlordName && (
                          <span>
                            · {lang === 'fr' ? 'Propriétaire :' : 'Owner:'}{' '}
                            <strong className="text-emerald-950">{group.landlordName}</strong>
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <span className="px-3 py-1 rounded-full bg-white border border-emerald-300 text-xs font-extrabold text-emerald-900">
                    {group.rows.length} {lang === 'fr' ? (group.rows.length > 1 ? 'locataires' : 'locataire') : 'tenants'}
                  </span>
                </div>

                {/* House Tenants Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-emerald-900/5 border-b border-emerald-200 text-emerald-950 uppercase tracking-wider text-[11px] font-extrabold">
                        <th className="py-3 px-5">Nom du locataire</th>
                        <th className="py-3 px-4">Date de collecte</th>
                        <th className="py-3 px-4 text-right">Caution loyer</th>
                        <th className="py-3 px-4 text-right">Caution eau</th>
                        <th className="py-3 px-5 text-right">TOTAL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-100">
                      {group.rows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-5 px-5 text-center text-neutral-400 font-medium">
                            {lang === 'fr'
                              ? 'Aucun locataire enregistré dans cette maison.'
                              : 'No tenants registered in this house.'}
                          </td>
                        </tr>
                      ) : (
                        group.rows.map((row) => (
                          <tr key={row.tenant.id} className="hover:bg-emerald-50/40 transition-colors">
                            <td className="py-3 px-5 font-bold text-emerald-950">
                              <div className="flex items-center gap-2">
                                <span>{row.tenant.name}</span>
                                {row.tenant.doorNumber && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                                    {row.tenant.doorNumber}
                                  </span>
                                )}
                                {onEditTenant && (
                                  <button
                                    type="button"
                                    onClick={() => onEditTenant(row.tenant)}
                                    className="p-1 text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer"
                                    title={lang === 'fr' ? 'Modifier ce locataire' : 'Edit tenant'}
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono font-semibold text-neutral-700">
                              <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                                {row.collectionDate}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-900">
                              {row.cautionLoyer.toLocaleString()} CFA
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-sky-800">
                              {row.cautionEau.toLocaleString()} CFA
                            </td>
                            <td className="py-3 px-5 text-right font-mono font-black text-emerald-950">
                              {row.total.toLocaleString()} CFA
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>

                    {/* Summary Footer Row for the House */}
                    <tfoot>
                      <tr className="bg-emerald-950 text-white border-t-2 border-emerald-800">
                        <td colSpan={2} className="py-3.5 px-5 font-black uppercase tracking-wider text-[11px] text-amber-300">
                          {lang === 'fr' ? 'Résumé de la maison' : 'House Summary'} — {group.houseName}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-extrabold text-emerald-200">
                          <span className="block text-[9px] uppercase text-emerald-400">Total caution loyer</span>
                          {group.totalCautionLoyer.toLocaleString()} CFA
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-extrabold text-sky-200">
                          <span className="block text-[9px] uppercase text-sky-400">Total caution eau</span>
                          {group.totalCautionEau.toLocaleString()} CFA
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-black text-amber-300 text-sm">
                          <span className="block text-[9px] uppercase text-amber-200">TOTAL GÉNÉRAL</span>
                          {group.totalGeneral.toLocaleString()} CFA
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* VIEW 2: RPC PAR PROPRIÉTAIRE (Grouped by Property Owner) */}
      {rpcView === 'owner' && (
        <div className="space-y-6">
          {filteredOwnerGroups.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 text-center border border-emerald-200 text-neutral-500 text-sm font-medium">
              {lang === 'fr' ? 'Aucun propriétaire enregistré.' : 'No property owners registered.'}
            </div>
          ) : (
            filteredOwnerGroups.map((owner) => (
              <div
                key={owner.key}
                className="bg-white rounded-3xl border border-emerald-200 shadow-md overflow-hidden"
              >
                {/* Owner Header */}
                <div className="px-6 py-4 bg-emerald-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-amber-400 text-emerald-950 font-black flex items-center justify-center text-base shrink-0">
                      {owner.ownerName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                        Nom du propriétaire
                      </span>
                      <h3 className="font-black text-lg text-white leading-tight">{owner.ownerName}</h3>
                      {(owner.phone || owner.email) && (
                        <p className="text-xs text-emerald-300 font-medium">
                          {[owner.phone, owner.email].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-3.5 py-2 rounded-2xl bg-emerald-900 border border-emerald-700 text-xs font-extrabold text-emerald-200 self-start sm:self-auto">
                    {owner.houses.length} {lang === 'fr' ? (owner.houses.length > 1 ? 'maisons associées' : 'maison associée') : 'linked properties'}
                  </div>
                </div>

                {/* Owner Details: List of Houses + Overall Totals */}
                <div className="p-6 space-y-5">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-900 block mb-2.5">
                      {lang === 'fr' ? 'Maisons appartenant au propriétaire :' : 'Houses Belonging to Owner:'}
                    </span>

                    {owner.houses.length === 0 ? (
                      <p className="text-xs text-neutral-500 italic bg-neutral-50 p-3 rounded-xl border border-neutral-200">
                        {lang === 'fr'
                          ? 'Aucune maison n’est encore rattachée à ce propriétaire.'
                          : 'No houses are currently assigned to this owner.'}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {owner.houses.map((house) => (
                          <div
                            key={house.key}
                            className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                {house.mId && (
                                  <span className="bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-md text-[10px] font-mono font-black">
                                    {house.mId}
                                  </span>
                                )}
                                <p className="font-extrabold text-emerald-950 text-xs truncate">{house.houseName}</p>
                              </div>
                              <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                                {house.rows.length} {lang === 'fr' ? 'locataire(s)' : 'tenant(s)'}
                                {house.location ? ` · ${house.location}` : ''}
                              </p>
                            </div>
                            <div className="text-right font-mono shrink-0">
                              <span className="text-[10px] font-bold text-emerald-700 block">
                                {lang === 'fr' ? 'Sous-total maison' : 'House subtotal'}
                              </span>
                              <span className="text-xs font-black text-emerald-950">
                                {house.totalGeneral.toLocaleString()} CFA
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Owner Overall Totals Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-emerald-100">
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 block">
                        Total caution loyer
                      </span>
                      <span className="text-lg sm:text-xl font-black font-mono text-emerald-950 mt-1 block">
                        {owner.totalCautionLoyer.toLocaleString()} CFA
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800 block">
                        Total caution eau
                      </span>
                      <span className="text-lg sm:text-xl font-black font-mono text-sky-950 mt-1 block">
                        {owner.totalCautionEau.toLocaleString()} CFA
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-400">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900 block">
                        TOTAL GÉNÉRAL
                      </span>
                      <span className="text-lg sm:text-xl font-black font-mono text-emerald-950 mt-1 block">
                        {owner.totalGeneral.toLocaleString()} CFA
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
