import React, { useState } from 'react';
import {
  TrendingUp,
  AlertTriangle,
  Users,
  DollarSign,
  Calendar,
  MessageCircle,
  CheckCircle2,
  Clock,
  ArrowRight,
  Filter,
  FileText,
  Building2,
  ShieldCheck,
  Check,
  Sparkles
} from 'lucide-react';
import { Tenant, PaymentRecord, Property, Agent } from '../types';
import { storageService } from '../services/storage';
import { useI18n } from '../services/i18n';

export interface TenantDebtStatus {
  tenant: Tenant;
  totalPaidAmount: number;
  rentPaymentsCount: number;
  monthsElapsed: number;
  unpaidMonthsCount: number;
  totalDebtAmount: number;
  status: 'paid_up' | 'overdue' | 'advance';
  nextDueMonthName: string;
  unpaidMonthsList: string[];
}

export function getMonthsPaidForTenant(
  tenant: Tenant,
  allPayments: PaymentRecord[]
): number {
  const tenantRentPayments = allPayments.filter(
    (p) => p.tenantId === tenant.id && p.type === 'rent'
  );
  const monthlyRent = Number(tenant.rentAmount) || Number(tenant.monthlyRpcFee) || 0;

  return tenantRentPayments.reduce((totalMonths, p) => {
    if (p.isInitialEntry || (p.escrowReference && p.escrowReference.startsWith('ENTRY-'))) {
      return totalMonths + (p.monthsCovered || 1);
    }
    if (typeof p.monthsCovered === 'number' && p.monthsCovered > 0) {
      return totalMonths + p.monthsCovered;
    }
    if (monthlyRent > 0 && Number(p.amount) > 0) {
      return totalMonths + Math.max(1, Math.round(Number(p.amount) / monthlyRent));
    }
    return totalMonths + 1;
  }, 0);
}

export function calculateTenantDebt(
  tenant: Tenant,
  allPayments: PaymentRecord[],
  currentDate: Date = new Date(),
  lang: string = 'fr'
): TenantDebtStatus {
  const tenantRentPayments = allPayments.filter(
    (p) => p.tenantId === tenant.id && p.type === 'rent'
  );
  const rentPaymentsCount = getMonthsPaidForTenant(tenant, allPayments);
  const totalPaidAmount = tenantRentPayments.reduce(
    (sum, p) => sum + (Number(p.amount) || 0),
    0
  );
  const monthlyRent = Number(tenant.rentAmount) || Number(tenant.monthlyRpcFee) || 0;

  // Safe parse start date
  let startYear = currentDate.getFullYear();
  let startMonth = currentDate.getMonth(); // 0-indexed
  if (tenant.startDate) {
    const parts = tenant.startDate.split('-');
    if (parts.length >= 2) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (!isNaN(y) && !isNaN(m)) {
        startYear = y;
        startMonth = m;
      }
    }
  }

  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  // Total months elapsed from start date up to and including the current month
  let monthsElapsed = (currentYear - startYear) * 12 + (currentMonth - startMonth) + 1;
  if (monthsElapsed < 0) {
    monthsElapsed = 0; // future lease
  }

  const unpaidMonthsCount = Math.max(0, monthsElapsed - rentPaymentsCount);
  const totalDebtAmount = unpaidMonthsCount * monthlyRent;

  const locale = lang === 'fr' ? 'fr-FR' : 'en-US';

  // Compute next due month name
  const nextDueDate = new Date(startYear, startMonth + rentPaymentsCount, 1);
  const nextDueMonthName = nextDueDate.toLocaleString(locale, {
    month: 'long',
    year: 'numeric',
  });

  // Compute list of specific overdue month names
  const unpaidMonthsList: string[] = [];
  for (let i = 0; i < unpaidMonthsCount; i++) {
    const mDate = new Date(startYear, startMonth + rentPaymentsCount + i, 1);
    unpaidMonthsList.push(
      mDate.toLocaleString(locale, { month: 'long', year: 'numeric' })
    );
  }

  let status: 'paid_up' | 'overdue' | 'advance' = 'paid_up';
  if (unpaidMonthsCount > 0) {
    status = 'overdue';
  } else if (rentPaymentsCount > monthsElapsed) {
    status = 'advance';
  }

  return {
    tenant,
    totalPaidAmount,
    rentPaymentsCount,
    monthsElapsed,
    unpaidMonthsCount,
    totalDebtAmount,
    status,
    nextDueMonthName,
    unpaidMonthsList,
  };
}

interface AgencyFinanceTrackerProps {
  currentAgent: Agent;
  tenants: Tenant[];
  payments: PaymentRecord[];
  properties: Property[];
  onConfirmPayment: (tenant: Tenant, months: number) => void;
  onShowToast: (msg: string) => void;
  onOpenReceipt?: (payment: PaymentRecord) => void;
  onEditTenant?: (tenant: Tenant) => void;
}

export const AgencyFinanceTracker: React.FC<AgencyFinanceTrackerProps> = ({
  currentAgent,
  tenants,
  payments,
  properties,
  onConfirmPayment,
  onShowToast,
  onOpenReceipt,
  onEditTenant,
}) => {
  const { lang } = useI18n();
  const [filterMode, setFilterMode] = useState<'all' | 'overdue' | 'paid_up'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMonthsToPay, setSelectedMonthsToPay] = useState<Record<string, number>>({});

  // Filter tenants and payments specific to this agent
  const agentTenants = tenants.filter((t) => t.agentId === currentAgent.id);
  const agentPayments = payments.filter((p) =>
    agentTenants.some((t) => t.id === p.tenantId)
  );

  // Total collected money across all tenants
  const totalCollectedMoney = agentPayments
    .filter((p) => p.type === 'rent')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  // Compute live debt status for every tenant based on current date
  const now = new Date();
  const tenantDebtStatuses: TenantDebtStatus[] = agentTenants.map((t) =>
    calculateTenantDebt(t, agentPayments, now, lang)
  );

  // Overdue tenants
  const overdueStatuses = tenantDebtStatuses.filter((s) => s.unpaidMonthsCount > 0);
  const totalDebtAmount = overdueStatuses.reduce(
    (sum, s) => sum + s.totalDebtAmount,
    0
  );
  const paidUpCount = tenantDebtStatuses.filter((s) => s.status === 'paid_up' || s.status === 'advance').length;

  // Collection health rate
  const totalExpected = totalCollectedMoney + totalDebtAmount;
  const collectionRate = totalExpected > 0 ? Math.round((totalCollectedMoney / totalExpected) * 100) : 100;

  // Management Fee & R.P.C. Commission Breakdown calculation
  const defaultAgencyRate = currentAgent.agencySettings?.managementFeeRate ?? 10;
  const agentProperties = properties.filter((p) => p.agentId === currentAgent.id || !p.agentId);
  const displayProperties = agentProperties.length > 0 ? agentProperties : properties;

  const propertyRpcBreakdown = displayProperties.map((prop) => {
    const rate = prop.managementFeeRate ?? defaultAgencyRate;
    const propPayments = agentPayments.filter((p) => {
      if (p.type !== 'rent') return false;
      const matchedTenant = agentTenants.find((tn) => tn.id === p.tenantId);
      if (matchedTenant) {
        return (
          matchedTenant.propertyTitle.trim().toLowerCase() === prop.title.trim().toLowerCase() ||
          (prop.mId && matchedTenant.propertyTitle.toUpperCase().startsWith(prop.mId.toUpperCase()))
        );
      }
      return (
        p.propertyTitle.trim().toLowerCase() === prop.title.trim().toLowerCase() ||
        (prop.mId && p.propertyTitle.toUpperCase().startsWith(prop.mId.toUpperCase()))
      );
    });

    const grossRent = propPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const agencyFee = Math.round(grossRent * (rate / 100));
    const netLandlord = Math.max(0, grossRent - agencyFee);

    return {
      property: prop,
      rate,
      grossRent,
      agencyFee,
      netLandlord,
      paymentsCount: propPayments.length
    };
  });

  const totalGrossRentAllProps = propertyRpcBreakdown.reduce((sum, b) => sum + b.grossRent, 0);
  const totalAgencyRpcFeeAllProps = propertyRpcBreakdown.reduce((sum, b) => sum + b.agencyFee, 0);
  const totalNetLandlordAllProps = propertyRpcBreakdown.reduce((sum, b) => sum + b.netLandlord, 0);

  // Filtered list based on user search and tabs
  const filteredList = tenantDebtStatuses.filter((s) => {
    const matchesFilter =
      filterMode === 'all'
        ? true
        : filterMode === 'overdue'
        ? s.unpaidMonthsCount > 0
        : s.unpaidMonthsCount === 0;

    const term = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !term ||
      s.tenant.name.toLowerCase().includes(term) ||
      s.tenant.propertyTitle.toLowerCase().includes(term) ||
      (s.tenant.doorNumber && s.tenant.doorNumber.toLowerCase().includes(term)) ||
      (s.tenant.tenantCode && s.tenant.tenantCode.toLowerCase().includes(term));

    return matchesFilter && matchesSearch;
  });

  // Generate WhatsApp reminder link
  const handleSendWhatsAppReminder = (debtStatus: TenantDebtStatus) => {
    const t = debtStatus.tenant;
    const cleanPhone = (t.phone || '').replace(/[^0-9]/g, '');
    const monthsText = debtStatus.unpaidMonthsList.join(', ');

    const message =
      lang === 'fr'
        ? `Bonjour ${t.name},\n\nRappel amical de l'agence ${currentAgent.agency} concernant votre logement (${t.propertyTitle}${t.doorNumber ? ' - ' + t.doorNumber : ''}).\n\nVotre loyer de ${debtStatus.totalDebtAmount.toLocaleString()} CFA (${debtStatus.unpaidMonthsCount} mois : ${monthsText}) est actuellement en attente.\n\nMerci de bien vouloir régulariser votre paiement via Orange Money ou directement à l'agence.\n\nCordialement,\n${currentAgent.name}`
        : `Hello ${t.name},\n\nFriendly reminder from ${currentAgent.agency} regarding your residence (${t.propertyTitle}${t.doorNumber ? ' - ' + t.doorNumber : ''}).\n\nYour rent of ${debtStatus.totalDebtAmount.toLocaleString()} CFA (${debtStatus.unpaidMonthsCount} month(s): ${monthsText}) is currently pending.\n\nPlease proceed with your payment via Orange Money or at our agency office.\n\nBest regards,\n${currentAgent.name}`;

    const encoded = encodeURIComponent(message);
    const url = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onShowToast(
      lang === 'fr'
        ? `Relance WhatsApp préparée pour ${t.name} !`
        : `WhatsApp reminder prepared for ${t.name}!`
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. EXECUTIVE FINANCIAL KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Money Collected */}
        <div className="bg-white p-5 rounded-3xl border border-emerald-200 shadow-sm space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              {lang === 'fr' ? 'Total Encaissé (Collecté)' : 'Total Rent Collected'}
            </span>
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <DollarSign className="w-5 h-5 text-emerald-700" />
            </div>
          </div>
          <div className="pt-1">
            <span className="text-2xl sm:text-3xl font-black text-emerald-950 font-mono tracking-tight block">
              {totalCollectedMoney.toLocaleString()} <span className="text-sm font-bold text-emerald-700">CFA</span>
            </span>
            <p className="text-[11px] text-emerald-700 font-semibold pt-1">
              {agentPayments.filter((p) => p.type === 'rent').length} {lang === 'fr' ? 'quittances validées en séquestre' : 'verified rent receipts'}
            </p>
          </div>
          <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-emerald-50 rounded-full pointer-events-none -z-0" />
        </div>

        {/* Card 2: Total Outstanding Debt */}
        <div className={`bg-white p-5 rounded-3xl border shadow-sm space-y-2 relative overflow-hidden ${
          totalDebtAmount > 0 ? 'border-amber-300 bg-amber-50/20' : 'border-emerald-200'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
              {lang === 'fr' ? 'Dette Totale (Impayés)' : 'Total Outstanding Debt'}
            </span>
            <div className={`p-2 rounded-xl ${totalDebtAmount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
              <AlertTriangle className="w-5 h-5 text-amber-600" />
            </div>
          </div>
          <div className="pt-1">
            <span className={`text-2xl sm:text-3xl font-black font-mono tracking-tight block ${
              totalDebtAmount > 0 ? 'text-amber-950' : 'text-emerald-950'
            }`}>
              {totalDebtAmount.toLocaleString()} <span className="text-sm font-bold text-amber-700">CFA</span>
            </span>
            <p className="text-[11px] text-amber-800 font-semibold pt-1">
              {lang === 'fr' ? 'Calculé selon la date du jour' : 'Based on current date'}
            </p>
          </div>
          <div className="absolute -bottom-6 -right-6 w-24 h-24 bg-amber-50 rounded-full pointer-events-none -z-0" />
        </div>

        {/* Card 3: Overdue Tenants Count */}
        <div className="bg-white p-5 rounded-3xl border border-emerald-200 shadow-sm space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              {lang === 'fr' ? 'Locataires en Retard' : 'Overdue Residents'}
            </span>
            <div className="p-2 rounded-xl bg-rose-100 text-rose-800">
              <Users className="w-5 h-5 text-rose-700" />
            </div>
          </div>
          <div className="pt-1 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-rose-950 font-mono">
              {overdueStatuses.length}
            </span>
            <span className="text-xs text-neutral-500 font-bold">
              / {agentTenants.length} {lang === 'fr' ? 'locataires' : 'residents'}
            </span>
          </div>
          <p className="text-[11px] text-neutral-600 font-semibold">
            {paidUpCount} {lang === 'fr' ? 'locataires sont à jour' : 'residents are paid up'}
          </p>
        </div>

        {/* Card 4: Collection Rate */}
        <div className="bg-white p-5 rounded-3xl border border-emerald-200 shadow-sm space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              {lang === 'fr' ? 'Taux de Recouvrement' : 'Collection Rate'}
            </span>
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <TrendingUp className="w-5 h-5 text-emerald-700" />
            </div>
          </div>
          <div className="pt-1">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-emerald-950 font-mono">
                {collectionRate}%
              </span>
              <span className="text-xs font-bold text-emerald-700">
                {collectionRate >= 80 ? (lang === 'fr' ? 'Optimal' : 'Healthy') : (lang === 'fr' ? 'Relances requises' : 'Action needed')}
              </span>
            </div>
            <div className="w-full bg-neutral-100 h-2 rounded-full overflow-hidden mt-2">
              <div
                className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.min(collectionRate, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 1.5 MANAGEMENT FEE & R.P.C. COMMISSION BREAKDOWN */}
      <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-950 text-white p-6 sm:p-7 rounded-3xl border border-emerald-800 shadow-lg space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-800/80">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-800/80 border border-emerald-700 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{lang === 'fr' ? 'Transparence & Prestation de Collecte' : 'Agency Commission & Escrow Ledger'}</span>
            </div>
            <h3 className="font-extrabold text-xl text-white tracking-tight">
              {lang === 'fr' ? 'Bilan des Pourcentages (%) & Parts Propriétaires' : 'Agency Percentage (%) & Landlord Shares'}
            </h3>
            <p className="text-xs text-emerald-300 font-medium mt-1">
              {lang === 'fr'
                ? 'Calcul automatique des pourcentages prélevés par l’agence (taux par défaut ' + defaultAgencyRate + '% ou personnalisé par maison) et des montants nets à reverser aux propriétaires.'
                : 'Automatic breakdown of agency percentages (default ' + defaultAgencyRate + '% or per-house rate) and net amounts owed to property owners.'}
            </p>
          </div>

          <div className="flex items-center gap-2 bg-emerald-900/90 border border-emerald-700 px-4 py-3 rounded-2xl shrink-0">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 block">
                {lang === 'fr' ? 'Pourcentage Moyen Agence' : 'Average Agency Percentage'}
              </span>
              <span className="text-xl font-black text-amber-400 font-mono">{defaultAgencyRate}%</span>
            </div>
          </div>
        </div>

        {/* 3 Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white/10 border border-white/10 space-y-1">
            <span className="text-[10px] font-extrabold text-emerald-300 uppercase block tracking-wider">
              {lang === 'fr' ? '1. Loyers Bruts Collectés' : '1. Total Gross Rent Collected'}
            </span>
            <span className="text-xl sm:text-2xl font-black font-mono text-white block">
              {totalGrossRentAllProps.toLocaleString()} <span className="text-xs text-emerald-300">CFA</span>
            </span>
            <span className="text-[11px] text-white/70 block">
              {lang === 'fr' ? 'Total des encaissements enregistrés' : 'Total payments received from tenants'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-amber-500/20 border border-amber-400/40 space-y-1">
            <span className="text-[10px] font-extrabold text-amber-300 uppercase block tracking-wider">
              {lang === 'fr' ? '2. Gains Agence (Pourcentage)' : '2. Agency Earnings (Percentage)'}
            </span>
            <span className="text-xl sm:text-2xl font-black font-mono text-amber-300 block">
              {totalAgencyRpcFeeAllProps.toLocaleString()} <span className="text-xs text-amber-200">CFA</span>
            </span>
            <span className="text-[11px] text-amber-200/80 block">
              {lang === 'fr' ? 'Frais de prestation conservés par l’agence' : 'Management fees retained by agency'}
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 space-y-1">
            <span className="text-[10px] font-extrabold text-emerald-300 uppercase block tracking-wider">
              {lang === 'fr' ? '3. Solde Net Propriétaires (Reversé)' : '3. Net Landlord Payout (To Transfer)'}
            </span>
            <span className="text-xl sm:text-2xl font-black font-mono text-emerald-300 block">
              {totalNetLandlordAllProps.toLocaleString()} <span className="text-xs text-emerald-200">CFA</span>
            </span>
            <span className="text-[11px] text-emerald-200/80 block">
              {lang === 'fr' ? 'Montant net disponible à verser aux bailleurs' : 'Net rent due to property landlords'}
            </span>
          </div>
        </div>

        {/* Per-House Breakdown Table */}
        <div className="space-y-3 pt-2">
          <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center justify-between">
            <span>{lang === 'fr' ? 'Décomposition par Pourcentage (%) Par Maison :' : 'Per-House Percentage (%) Breakdown:'}</span>
            <span className="text-[10px] font-mono text-emerald-400 font-bold">{propertyRpcBreakdown.length} {lang === 'fr' ? 'Maisons' : 'Properties'}</span>
          </h4>

          <div className="divide-y divide-emerald-800/80 rounded-2xl border border-emerald-800/80 overflow-hidden bg-white/5">
            {propertyRpcBreakdown.length === 0 ? (
              <p className="text-xs text-emerald-400 p-4 text-center">
                {lang === 'fr' ? 'Aucune maison enregistrée.' : 'No properties registered.'}
              </p>
            ) : (
              propertyRpcBreakdown.map((b) => (
                <div key={b.property.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-emerald-950 font-mono font-black text-xs shrink-0 shadow-2xs">
                      {b.property.mId || 'M1'}
                    </span>
                    <div className="min-w-0">
                      <p className="font-extrabold text-white truncate">{b.property.title}</p>
                      <p className="text-[11px] text-emerald-300 font-medium truncate">
                        {b.property.location} · {b.property.totalDoors || b.property.units?.length || 1} {lang === 'fr' ? 'portes' : 'doors'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-right shrink-0 font-mono">
                    <div className="text-right">
                      <span className="text-[10px] text-amber-300 uppercase font-extrabold block mb-0.5">
                        {lang === 'fr' ? 'Pourcentage (%)' : 'Percentage (%)'}
                      </span>
                      <div className="flex items-center gap-1 justify-end bg-emerald-950/80 px-2 py-1 rounded-xl border border-amber-400/60">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={b.rate}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(100, Number(e.target.value)));
                            const updatedProp: Property = {
                              ...b.property,
                              managementFeeRate: val
                            };
                            storageService.saveProperty(updatedProp);
                            onShowToast(
                              lang === 'fr'
                                ? `Pourcentage mis à jour pour ${b.property.mId || b.property.title} : ${val}%`
                                : `Percentage updated for ${b.property.mId || b.property.title}: ${val}%`
                            );
                          }}
                          className="w-14 text-xs font-black font-mono text-center bg-transparent text-amber-300 focus:outline-none focus:ring-1 focus:ring-amber-400 rounded cursor-pointer"
                          title={lang === 'fr' ? 'Modifier le pourcentage pour cette maison' : 'Edit percentage for this house'}
                        />
                        <span className="font-black text-amber-300 text-xs">%</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-400 uppercase font-bold block">{lang === 'fr' ? 'Loyer Encaisse' : 'Gross Rent'}</span>
                      <span className="font-bold text-white">{b.grossRent.toLocaleString()} CFA</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-amber-300 uppercase font-bold block">{lang === 'fr' ? 'Gains Agence' : 'Agency Fee'}</span>
                      <span className="font-bold text-amber-300">{b.agencyFee.toLocaleString()} CFA</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-300 uppercase font-bold block">{lang === 'fr' ? 'Part Proprietaire' : 'Net Landlord'}</span>
                      <span className="font-bold text-emerald-300">{b.netLandlord.toLocaleString()} CFA</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <div className="bg-white p-6 sm:p-7 rounded-3xl border border-emerald-200 shadow-md space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-emerald-100">
          <div>
            <h3 className="font-extrabold text-base sm:text-lg text-emerald-950 flex items-center gap-2">
              <span>{lang === 'fr' ? 'Suivi Détaillé des Loyers & Impayés en Temps Réel' : 'Real-Time Rent Arrears & Debt Tracker'}</span>
              {overdueStatuses.length > 0 && (
                <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300">
                  {overdueStatuses.length} {lang === 'fr' ? 'en retard' : 'overdue'}
                </span>
              )}
            </h3>
            <p className="text-xs text-emerald-700 font-medium">
              {lang === 'fr'
                ? 'Calcul dynamique basé sur la date d’entrée de chaque résident par rapport à la date d’aujourd’hui.'
                : 'Dynamic computation matching entry date against current date.'}
            </p>
          </div>

          {/* Filter Buttons */}
          <div className="flex items-center gap-1.5 p-1 bg-emerald-50 rounded-xl border border-emerald-200">
            <button
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterMode === 'all' ? 'bg-emerald-800 text-white shadow-2xs' : 'text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              {lang === 'fr' ? 'Tous' : 'All'} ({tenantDebtStatuses.length})
            </button>
            <button
              onClick={() => setFilterMode('overdue')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                filterMode === 'overdue' ? 'bg-rose-700 text-white shadow-2xs' : 'text-rose-900 hover:bg-rose-100'
              }`}
            >
              <AlertTriangle className="w-3 h-3" />
              <span>{lang === 'fr' ? 'Impayés' : 'Overdue'} ({overdueStatuses.length})</span>
            </button>
            <button
              onClick={() => setFilterMode('paid_up')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterMode === 'paid_up' ? 'bg-emerald-700 text-white shadow-2xs' : 'text-emerald-900 hover:bg-emerald-100'
              }`}
            >
              {lang === 'fr' ? 'À jour' : 'Paid Up'} ({paidUpCount})
            </button>
          </div>
        </div>

        {/* Search input */}
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={lang === 'fr' ? 'Rechercher par nom, maison, porte ou code...' : 'Search by name, house, door, or code...'}
            className="w-full max-w-md px-3.5 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Residents Cards List */}
        <div className="space-y-3.5">
          {filteredList.length === 0 ? (
            <div className="p-8 text-center bg-emerald-50/40 rounded-2xl border border-emerald-100">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              <p className="text-xs font-bold text-emerald-950">
                {lang === 'fr' ? 'Aucun locataire ne correspond aux critères.' : 'No resident matches the selected filter.'}
              </p>
            </div>
          ) : (
            filteredList.map((st) => {
              const t = st.tenant;
              const isOverdue = st.unpaidMonthsCount > 0;
              const selectedMonths = selectedMonthsToPay[t.id] ?? 1;

              return (
                <div
                  key={t.id}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all space-y-3 ${
                    isOverdue
                      ? 'bg-amber-50/30 border-amber-300 hover:border-amber-400'
                      : 'bg-white border-emerald-200 hover:border-emerald-300'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Left: Resident Info, Door, Entry Date */}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-black text-emerald-950 text-base">{t.name}</h4>
                        {t.doorNumber && (
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg bg-emerald-700 text-white font-mono shadow-2xs">
                            🚪 {t.doorNumber}
                          </span>
                        )}
                        <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                          isOverdue
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        }`}>
                          {isOverdue ? (lang === 'fr' ? `⚠️ En retard (${st.unpaidMonthsCount} mois)` : `⚠️ Overdue (${st.unpaidMonthsCount} mo)`) : (lang === 'fr' ? '✅ À jour' : '✅ Up to Date')}
                        </span>
                      </div>

                      <p className="text-xs font-bold text-emerald-800 flex flex-wrap items-center gap-1.5">
                        <span className="text-emerald-950 font-extrabold">{t.propertyTitle}</span>
                        <span className="text-emerald-400">·</span>
                        <span className="text-emerald-700 font-mono">{t.rentAmount.toLocaleString()} CFA{lang === 'fr' ? '/mois' : '/mo'}</span>
                        <span className="text-emerald-400">·</span>
                        <span className="font-mono text-emerald-900 bg-white px-1.5 py-0.5 rounded border border-emerald-300 text-[10px]">
                          {t.tenantCode}
                        </span>
                      </p>

                      {/* Entry Date & Months Paid */}
                      <div className="flex flex-wrap items-center gap-3 text-xs pt-0.5">
                        <div className="flex items-center gap-1 text-emerald-900 font-semibold">
                          <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{lang === 'fr' ? 'Entrée :' : 'Move-in:'} <strong className="font-bold">{t.startDate || '2026-11-05'}</strong></span>
                        </div>
                        <div className="flex items-center gap-1 text-emerald-900 font-semibold">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{lang === 'fr' ? 'Mois payés :' : 'Paid:'} <strong className="font-bold">{st.rentPaymentsCount}</strong> {lang === 'fr' ? 'mois' : 'months'}</span>
                        </div>
                        {onEditTenant && (
                          <button
                            type="button"
                            onClick={() => onEditTenant(t)}
                            className="text-[11px] text-emerald-700 hover:text-emerald-950 underline font-bold cursor-pointer"
                          >
                            {lang === 'fr' ? 'Modifier date' : 'Edit date'}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Middle: Debt and Next Due Month */}
                    <div className="p-3 rounded-xl bg-white border border-emerald-200/80 shadow-2xs space-y-1 min-w-[210px]">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-neutral-500 font-semibold">
                          {isOverdue ? (lang === 'fr' ? 'Dette Actuelle :' : 'Current Debt:') : (lang === 'fr' ? 'Prochain Échéancier :' : 'Next Due:')}
                        </span>
                        <span className={`font-mono font-black text-sm ${
                          isOverdue ? 'text-rose-700' : 'text-emerald-800'
                        }`}>
                          {isOverdue ? `${st.totalDebtAmount.toLocaleString()} CFA` : '0 CFA'}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-neutral-700 flex items-center justify-between pt-0.5 border-t border-neutral-100">
                        <span>{lang === 'fr' ? 'Prochain mois dû :' : 'Next due month:'}</span>
                        <span className="uppercase text-emerald-900 font-black">{st.nextDueMonthName}</span>
                      </div>
                      {isOverdue && st.unpaidMonthsList.length > 0 && (
                        <p className="text-[10px] text-rose-700 font-bold leading-tight pt-1">
                          {lang === 'fr' ? 'Mois dus :' : 'Due months:'} {st.unpaidMonthsList.join(', ')}
                        </p>
                      )}
                    </div>

                    {/* Right Actions: WhatsApp Reminder + Payment Validation */}
                    <div className="flex flex-wrap lg:flex-col items-center lg:items-end gap-2 shrink-0">
                      {isOverdue && (
                        <button
                          type="button"
                          onClick={() => handleSendWhatsAppReminder(st)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                          title="Envoyer un rappel de loyer WhatsApp au résident"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{lang === 'fr' ? 'Relance WhatsApp' : 'WhatsApp Reminder'}</span>
                        </button>
                      )}

                      {/* Payment approval controls */}
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedMonths}
                          onChange={(e) =>
                            setSelectedMonthsToPay((prev) => ({
                              ...prev,
                              [t.id]: Number(e.target.value),
                            }))
                          }
                          className="px-2 py-1.5 border border-emerald-300 rounded-lg text-xs font-bold bg-white text-emerald-950 focus:ring-2 focus:ring-emerald-500"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                            <option key={m} value={m}>
                              {m} {lang === 'fr' ? (m === 1 ? 'mois' : 'mois') : (m === 1 ? 'mo' : 'mos')} ({(t.rentAmount * m).toLocaleString()} CFA)
                            </option>
                          ))}
                          {isOverdue && st.unpaidMonthsCount > 12 && (
                            <option value={st.unpaidMonthsCount}>
                              {lang === 'fr' ? `Tous les impayés (${st.unpaidMonthsCount} mois - ${st.totalDebtAmount.toLocaleString()} CFA)` : `All arrears (${st.unpaidMonthsCount} mo - ${st.totalDebtAmount.toLocaleString()} CFA)`}
                            </option>
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={() => onConfirmPayment(t, selectedMonths)}
                          className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-black shadow-2xs transition-colors cursor-pointer"
                          title="Encaisser et enregistrer ce paiement en séquestre"
                        >
                          {lang === 'fr' ? 'Encaisser' : 'Collect'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
