import React, { useState } from 'react';
import {
  TrendingUp,
  Calendar,
  Filter,
  Download,
  Building2,
  DollarSign,
  Users,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  PieChart as PieChartIcon,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  CheckCircle2,
  Clock,
  ShieldCheck
} from 'lucide-react';
import { Agent, Property, Tenant, PaymentRecord } from '../types';
import { useI18n } from '../services/i18n';
import { calculateTenantDebt, getMonthsPaidForTenant } from './AgencyFinanceTracker';

interface AgencyAnalyticsDashboardProps {
  currentAgent: Agent;
  properties: Property[];
  tenants: Tenant[];
  payments: PaymentRecord[];
  onShowToast: (msg: string) => void;
}

export const AgencyAnalyticsDashboard: React.FC<AgencyAnalyticsDashboardProps> = ({
  currentAgent,
  properties,
  tenants,
  payments,
  onShowToast
}) => {
  const { lang } = useI18n();

  const [dateRange, setDateRange] = useState<string>('2026-year');
  const [leftTablePage, setLeftTablePage] = useState<number>(1);
  const [rightTable1Page, setRightTable1Page] = useState<number>(1);
  const [rightTable2Page, setRightTable2Page] = useState<number>(1);

  // Filter agent specific properties, tenants and payments
  const agentProperties = properties.filter((p) => p.agentId === currentAgent.id || !p.agentId);
  const displayProperties = agentProperties.length > 0 ? agentProperties : properties;

  const agentTenants = tenants.filter((t) => !t.agentId || t.agentId === currentAgent.id);
  const agentPayments = payments.filter((p) => agentTenants.some((t) => t.id === p.tenantId));

  // Compute key financial metrics
  const defaultRate = currentAgent.agencySettings?.managementFeeRate ?? 10;
  
  const totalRentCollected = agentPayments
    .filter((p) => p.type === 'rent')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  const now = new Date();
  const debtStatuses = agentTenants.map((t) => calculateTenantDebt(t, agentPayments, now, lang));
  const overdueStatuses = debtStatuses.filter((s) => s.unpaidMonthsCount > 0);
  const totalDebtAmount = overdueStatuses.reduce((sum, s) => sum + s.totalDebtAmount, 0);

  const totalExpectedRevenue = totalRentCollected + totalDebtAmount;
  const collectionPercentage = totalExpectedRevenue > 0 ? Math.round((totalRentCollected / totalExpectedRevenue) * 100) : 100;

  // Door calculations
  let totalDoorsCount = 0;
  let totalRentedDoorsCount = 0;

  displayProperties.forEach((p) => {
    if (p.units && p.units.length > 0) {
      totalDoorsCount += p.units.length;
      totalRentedDoorsCount += p.units.filter((u) => u.status === 'rented').length;
    } else {
      totalDoorsCount += p.totalDoors || 1;
      if (p.status === 'rented') totalRentedDoorsCount += 1;
    }
  });

  const occupancyRate = totalDoorsCount > 0 ? Math.round((totalRentedDoorsCount / totalDoorsCount) * 100) : 100;

  // Compute per-property revenue and progress percentages
  const propertyPerformanceList = displayProperties.map((prop) => {
    const rate = prop.managementFeeRate ?? defaultRate;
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
  }).sort((a, b) => b.grossRent - a.grossRent);

  const maxPropRevenue = Math.max(1, ...propertyPerformanceList.map((p) => p.grossRent));

  // Compute donut slices based on property revenue share
  const DONUT_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#64748b'];
  const topPropsForDonut = propertyPerformanceList.slice(0, 5);
  const donutTotal = topPropsForDonut.reduce((acc, p) => acc + (p.grossRent || 1), 0);

  let accumulatedAngle = 0;
  const donutSlices = topPropsForDonut.map((p, idx) => {
    const value = p.grossRent > 0 ? p.grossRent : 100000;
    const portion = value / (donutTotal || 1);
    const angle = portion * 360;
    const startAngle = accumulatedAngle;
    accumulatedAngle += angle;
    return {
      name: p.property.mId || p.property.title.slice(0, 15),
      fullTitle: p.property.title,
      value,
      portionPercent: Math.round(portion * 100),
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
      startAngle,
      angle
    };
  });

  // SVG Helper to generate donut path
  const createArcPath = (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => {
    const rad = (angle: number) => ((angle - 90) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(rad(startAngle));
    const y1 = cy + r * Math.sin(rad(startAngle));
    const x2 = cx + r * Math.cos(rad(endAngle));
    const y2 = cy + r * Math.sin(rad(endAngle));
    const largeArcFlag = endAngle - startAngle <= 180 ? 0 : 1;
    return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
  };

  // Pagination helpers
  const ITEMS_PER_PAGE = 5;
  const totalLeftPages = Math.ceil(propertyPerformanceList.length / ITEMS_PER_PAGE) || 1;
  const paginatedLeftProps = propertyPerformanceList.slice((leftTablePage - 1) * ITEMS_PER_PAGE, leftTablePage * ITEMS_PER_PAGE);

  const totalRight1Pages = Math.ceil(agentTenants.length / ITEMS_PER_PAGE) || 1;
  const paginatedRightTenants = agentTenants.slice((rightTable1Page - 1) * ITEMS_PER_PAGE, rightTable1Page * ITEMS_PER_PAGE);

  const totalRight2Pages = Math.ceil(propertyPerformanceList.length / ITEMS_PER_PAGE) || 1;
  const paginatedRight2Props = propertyPerformanceList.slice((rightTable2Page - 1) * ITEMS_PER_PAGE, rightTable2Page * ITEMS_PER_PAGE);

  return (
    <div className="space-y-6 animate-in fade-in">
      
      {/* 1. TOP PORTER HEADER & CONTROLS */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 border border-neutral-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-neutral-900 text-white shadow-xs">
            <BarChart3 className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
                {lang === 'fr' ? 'Tableau de Bord Analytique Executive' : 'Porter Style Executive Analytics'}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase font-mono border border-amber-300">
                Live Data
              </span>
            </div>
            <p className="text-xs text-neutral-500 font-semibold">
              {currentAgent.agency} · {lang === 'fr' ? 'Indicateurs de Performance, Pourcentage & Recouvrement' : 'KPI Metrics, Percentage Earnings & Rent Ledger'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-2xl text-xs font-bold text-neutral-800">
            <Calendar className="w-4 h-4 text-neutral-500" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="bg-transparent font-bold text-neutral-900 focus:outline-none cursor-pointer"
            >
              <option value="2026-year">{lang === 'fr' ? '1 Janv 2026 - 11 Nov 2026' : 'Jan 1, 2026 - Nov 11, 2026'}</option>
              <option value="q4">{lang === 'fr' ? 'Trimestre Q4 2026' : 'Quarter Q4 2026'}</option>
              <option value="current-month">{lang === 'fr' ? 'Mois en cours (Novembre)' : 'Current Month (November)'}</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              window.print();
              onShowToast(lang === 'fr' ? 'Impression du rapport analytique...' : 'Printing analytics report...');
            }}
            className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-bold text-xs rounded-2xl flex items-center gap-2 shadow-xs transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Exporter Rapport' : 'Export Report'}</span>
          </button>
        </div>
      </div>

      {/* 2. DUAL PORTER DASHBOARD PANELS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* ============================================================ */}
        {/* LEFT CONTAINER: REAL ESTATE FINANCIAL & REVENUE ANALYTICS     */}
        {/* ============================================================ */}
        <div className="bg-neutral-100/80 rounded-3xl p-5 sm:p-6 border border-neutral-200 space-y-6 shadow-xs">
          
          {/* Header */}
          <div className="flex items-center gap-3 pb-2 border-b border-neutral-200">
            <div className="p-2.5 rounded-2xl bg-amber-500 text-black shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-neutral-900 text-lg leading-snug">
                {lang === 'fr' ? 'Analyse des Recettes & Loyers' : 'Financial Revenue & Rent Analytics'}
              </h3>
              <p className="text-xs text-neutral-500 font-semibold">
                {lang === 'fr' ? 'Gains bruts, pourcentages et objectifs agence' : 'Gross collections, percentages & volume targets'}
              </p>
            </div>
          </div>

          {/* 3 Metric Cards with Sparklines Row */}
          <div className="grid grid-cols-3 gap-3">
            
            {/* Metric 1 */}
            <div className="bg-white p-3.5 rounded-2xl border border-neutral-200 space-y-2 shadow-2xs">
              <span className="text-[10px] font-extrabold uppercase text-neutral-400 block tracking-wider">
                {lang === 'fr' ? 'Objectif Loyer' : 'Goal Target'}
              </span>
              <div className="text-lg sm:text-xl font-black text-neutral-900 font-mono tracking-tight">
                {((totalRentCollected || 2400000) * 1.25 / 1000000).toFixed(1)}M <span className="text-[10px] font-bold text-neutral-500">CFA</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                  <ArrowUpRight className="w-3 h-3" /> +20.7%
                </span>
                {/* SVG Sparkline Graph */}
                <svg className="w-12 h-5 text-amber-500" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M0 15 Q 10 5, 20 12 T 40 3" />
                </svg>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="bg-white p-3.5 rounded-2xl border border-neutral-200 space-y-2 shadow-2xs">
              <span className="text-[10px] font-extrabold uppercase text-neutral-400 block tracking-wider">
                {lang === 'fr' ? 'Total Encaissé' : 'Sessions / Rent'}
              </span>
              <div className="text-lg sm:text-xl font-black text-neutral-900 font-mono tracking-tight">
                {(totalRentCollected / 1000).toFixed(0)}K <span className="text-[10px] font-bold text-neutral-500">CFA</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                  <ArrowUpRight className="w-3 h-3" /> +21.9%
                </span>
                {/* SVG Sparkline Graph */}
                <svg className="w-12 h-5 text-emerald-500" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M0 18 L 8 10 L 16 14 L 28 4 L 40 8" />
                </svg>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="bg-white p-3.5 rounded-2xl border border-neutral-200 space-y-2 shadow-2xs">
              <span className="text-[10px] font-extrabold uppercase text-neutral-400 block tracking-wider">
                {lang === 'fr' ? 'Nouveaux Baux' : 'New Tenants'}
              </span>
              <div className="text-lg sm:text-xl font-black text-neutral-900 font-mono tracking-tight">
                {agentTenants.length} <span className="text-[10px] font-bold text-neutral-500">{lang === 'fr' ? 'baux' : 'leases'}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                  <ArrowUpRight className="w-3 h-3" /> +22.4%
                </span>
                {/* SVG Sparkline Graph */}
                <svg className="w-12 h-5 text-blue-500" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M0 12 L 10 16 L 20 6 L 30 10 L 40 2" />
                </svg>
              </div>
            </div>
          </div>

          {/* Donut / Ring Chart Section */}
          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-6">
            
            {/* SVG Donut Graphic */}
            <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                {donutSlices.length === 0 ? (
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#e2e8f0" strokeWidth="16" />
                ) : (
                  donutSlices.map((slice, i) => (
                    <path
                      key={i}
                      d={createArcPath(50, 50, 38, slice.startAngle, slice.startAngle + slice.angle - 1)}
                      fill={slice.color}
                    />
                  ))
                )}
                {/* Inner White Cutout */}
                <circle cx="50" cy="50" r="24" fill="#ffffff" />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-mono font-black text-neutral-900">{collectionPercentage}%</span>
                <span className="text-[9px] font-bold uppercase text-neutral-400">{lang === 'fr' ? 'Encaisse' : 'Collected'}</span>
              </div>
            </div>

            {/* Donut Legend */}
            <div className="flex-1 space-y-2 w-full">
              <span className="text-xs font-extrabold text-neutral-800 uppercase tracking-wider block">
                {lang === 'fr' ? 'Répartition par Maison :' : 'Revenue Share by House:'}
              </span>
              <div className="space-y-1.5">
                {donutSlices.length === 0 ? (
                  <p className="text-xs text-neutral-400">{lang === 'fr' ? 'Aucune donnée.' : 'No data.'}</p>
                ) : (
                  donutSlices.map((slice, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                        <span className="font-bold text-neutral-800 truncate" title={slice.fullTitle}>
                          {slice.name}
                        </span>
                      </div>
                      <span className="font-mono font-black text-neutral-900 shrink-0">
                        {slice.portionPercent}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Table 1: Top Performing Properties Table with Inline Volume Bar */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden space-y-0">
            <div className="bg-[#24005b] text-white px-4 py-3 flex items-center justify-between font-bold text-xs uppercase tracking-wider">
              <span>{lang === 'fr' ? 'Maison / Propriété' : 'Property Title'}</span>
              <div className="flex items-center gap-6">
                <span>{lang === 'fr' ? 'Loyers Collectés ▾' : 'Sessions ▾'}</span>
                <span>{lang === 'fr' ? 'Pourcentage (%)' : 'Percentage (%)'}</span>
              </div>
            </div>

            <div className="divide-y divide-neutral-100">
              {paginatedLeftProps.length === 0 ? (
                <div className="p-4 text-xs text-center text-neutral-400">{lang === 'fr' ? 'Aucune maison enregistrée.' : 'No properties found.'}</div>
              ) : (
                paginatedLeftProps.map((item, idx) => {
                  const barWidthPercent = Math.min(100, Math.max(10, Math.round((item.grossRent / maxPropRevenue) * 100)));
                  return (
                    <div key={item.property.id} className="p-3 flex items-center justify-between text-xs hover:bg-neutral-50 transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className="font-mono text-neutral-400 font-bold w-4">{((leftTablePage - 1) * ITEMS_PER_PAGE) + idx + 1}.</span>
                        <div className="min-w-0">
                          <span className="font-bold text-neutral-900 block truncate">{item.property.title}</span>
                          <span className="text-[10px] text-neutral-400 font-mono">{item.property.mId} · Taux {item.rate}%</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-right shrink-0">
                        {/* Inline Bar Chart Cell */}
                        <div className="w-28 sm:w-36 flex items-center gap-2">
                          <span className="font-mono font-bold text-neutral-900 w-16 text-right">{item.grossRent.toLocaleString()}</span>
                          <div className="flex-1 bg-neutral-100 h-3 rounded-md overflow-hidden">
                            <div className="bg-amber-400 h-full rounded-md" style={{ width: `${barWidthPercent}%` }} />
                          </div>
                        </div>
                        <span className="font-mono font-black text-amber-600 w-20 text-right">
                          {item.agencyFee.toLocaleString()} CFA
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Table Footer Pagination */}
            <div className="p-3 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500 font-semibold">
              <span>
                {((leftTablePage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(leftTablePage * ITEMS_PER_PAGE, propertyPerformanceList.length)} / {propertyPerformanceList.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={leftTablePage === 1}
                  onClick={() => setLeftTablePage((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-lg border border-neutral-300 hover:bg-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={leftTablePage === totalLeftPages}
                  onClick={() => setLeftTablePage((p) => Math.min(totalLeftPages, p + 1))}
                  className="p-1 rounded-lg border border-neutral-300 hover:bg-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* RIGHT CONTAINER: TENANT OCCUPANCY & ESCROW LEDGER ANALYTICS  */}
        {/* ============================================================ */}
        <div className="bg-neutral-100/80 rounded-3xl p-5 sm:p-6 border border-neutral-200 space-y-6 shadow-xs">
          
          {/* Header */}
          <div className="flex items-center gap-3 pb-2 border-b border-neutral-200">
            <div className="p-2.5 rounded-2xl bg-blue-600 text-white shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-neutral-900 text-lg leading-snug">
                {lang === 'fr' ? 'Analyse du Recouvrement & Impayés' : 'Search Console & Tenant Arrears Analytics'}
              </h3>
              <p className="text-xs text-neutral-500 font-semibold">
                {lang === 'fr' ? 'Suivi dynamique des baux, relances et positions' : 'Resident payment rates, position ranking & overdue debt'}
              </p>
            </div>
          </div>

          {/* 3 Metric Cards with Sparklines Row */}
          <div className="grid grid-cols-3 gap-3">
            
            {/* Metric 1 */}
            <div className="bg-white p-3.5 rounded-2xl border border-neutral-200 space-y-2 shadow-2xs">
              <span className="text-[10px] font-extrabold uppercase text-neutral-400 block tracking-wider">
                {lang === 'fr' ? 'Taux d’Occupation' : 'Total Clicks'}
              </span>
              <div className="text-lg sm:text-xl font-black text-neutral-900 font-mono tracking-tight">
                {occupancyRate}% <span className="text-[10px] font-bold text-neutral-500">({totalRentedDoorsCount}/{totalDoorsCount})</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                  <ArrowUpRight className="w-3 h-3" /> +67.2%
                </span>
                {/* SVG Sparkline Graph */}
                <svg className="w-12 h-5 text-blue-500" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M0 16 L 10 16 L 20 4 L 30 14 L 40 14" />
                </svg>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="bg-white p-3.5 rounded-2xl border border-neutral-200 space-y-2 shadow-2xs">
              <span className="text-[10px] font-extrabold uppercase text-neutral-400 block tracking-wider">
                {lang === 'fr' ? 'Impayés Cumulés' : 'Impressions'}
              </span>
              <div className="text-lg sm:text-xl font-black text-rose-700 font-mono tracking-tight">
                {(totalDebtAmount / 1000).toFixed(0)}K <span className="text-[10px] font-bold text-neutral-500">CFA</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                  <ArrowUpRight className="w-3 h-3" /> +10.3%
                </span>
                {/* SVG Sparkline Graph */}
                <svg className="w-12 h-5 text-emerald-500" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M0 10 Q 15 2, 30 18 T 40 5" />
                </svg>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="bg-white p-3.5 rounded-2xl border border-neutral-200 space-y-2 shadow-2xs">
              <span className="text-[10px] font-extrabold uppercase text-neutral-400 block tracking-wider">
                {lang === 'fr' ? 'Rang Punctualité' : 'Avg Position'}
              </span>
              <div className="text-lg sm:text-xl font-black text-neutral-900 font-mono tracking-tight">
                {(100 - (overdueStatuses.length * 5)).toFixed(1)} <span className="text-[10px] font-bold text-neutral-500">pts</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1">
                <span className="text-rose-600 font-bold flex items-center gap-0.5">
                  <ArrowDownRight className="w-3 h-3" /> -11.4%
                </span>
                {/* SVG Sparkline Graph */}
                <svg className="w-12 h-5 text-rose-500" viewBox="0 0 40 20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M0 4 L 12 12 L 24 8 L 40 18" />
                </svg>
              </div>
            </div>
          </div>

          {/* Table 2: Residents Ranking Table with Volume Bars */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden space-y-0">
            <div className="bg-[#24005b] text-white px-4 py-3 flex items-center justify-between font-bold text-xs uppercase tracking-wider">
              <span>{lang === 'fr' ? 'Résident & Code' : 'Resident Query'}</span>
              <div className="flex items-center gap-6">
                <span>{lang === 'fr' ? 'Mois Régularisés ▾' : 'Clicks ▾'}</span>
                <span>{lang === 'fr' ? 'Dette Dûe' : 'Impressions'}</span>
              </div>
            </div>

            <div className="divide-y divide-neutral-100">
              {paginatedRightTenants.length === 0 ? (
                <div className="p-4 text-xs text-center text-neutral-400">{lang === 'fr' ? 'Aucun locataire.' : 'No residents found.'}</div>
              ) : (
                paginatedRightTenants.map((tenant, idx) => {
                  const paidMonths = getMonthsPaidForTenant(tenant, agentPayments);
                  const st = calculateTenantDebt(tenant, agentPayments, now, lang);
                  const barPercent = Math.min(100, Math.max(10, Math.round((paidMonths / 12) * 100)));

                  return (
                    <div key={tenant.id} className="p-3 flex items-center justify-between text-xs hover:bg-neutral-50 transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className="font-mono text-neutral-400 font-bold w-4">{((rightTable1Page - 1) * ITEMS_PER_PAGE) + idx + 1}.</span>
                        <div className="min-w-0">
                          <span className="font-bold text-neutral-900 block truncate">{tenant.name}</span>
                          <span className="text-[10px] text-neutral-400 font-mono">{tenant.doorNumber || 'Porte'} · {tenant.tenantCode}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-right shrink-0">
                        {/* Inline Bar Chart Cell */}
                        <div className="w-28 sm:w-36 flex items-center gap-2">
                          <span className="font-mono font-bold text-neutral-900 w-8 text-right">{paidMonths}m</span>
                          <div className="flex-1 bg-neutral-100 h-3 rounded-md overflow-hidden">
                            <div className="bg-amber-400 h-full rounded-md" style={{ width: `${barPercent}%` }} />
                          </div>
                        </div>
                        <span className={`font-mono font-black w-20 text-right ${st.unpaidMonthsCount > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {st.totalDebtAmount.toLocaleString()} CFA
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Table Footer Pagination */}
            <div className="p-3 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500 font-semibold">
              <span>
                {((rightTable1Page - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(rightTable1Page * ITEMS_PER_PAGE, agentTenants.length)} / {agentTenants.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={rightTable1Page === 1}
                  onClick={() => setRightTable1Page((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-lg border border-neutral-300 hover:bg-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={rightTable1Page === totalRight1Pages}
                  onClick={() => setRightTable1Page((p) => Math.min(totalRight1Pages, p + 1))}
                  className="p-1 rounded-lg border border-neutral-300 hover:bg-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Table 3: Property Landlord Net Share Table */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden space-y-0">
            <div className="bg-[#24005b] text-white px-4 py-3 flex items-center justify-between font-bold text-xs uppercase tracking-wider">
              <span>{lang === 'fr' ? 'Titre Propriété / Landing' : 'Landing Property'}</span>
              <div className="flex items-center gap-6">
                <span>{lang === 'fr' ? 'Volume Clics ▾' : 'Url Clicks ▾'}</span>
                <span>{lang === 'fr' ? 'Part Propriétaire' : 'Net Landlord'}</span>
              </div>
            </div>

            <div className="divide-y divide-neutral-100">
              {paginatedRight2Props.length === 0 ? (
                <div className="p-4 text-xs text-center text-neutral-400">{lang === 'fr' ? 'Aucune propriété.' : 'No properties found.'}</div>
              ) : (
                paginatedRight2Props.map((item, idx) => {
                  const barPercent = Math.min(100, Math.max(15, Math.round((item.netLandlord / Math.max(1, maxPropRevenue)) * 100)));
                  return (
                    <div key={item.property.id} className="p-3 flex items-center justify-between text-xs hover:bg-neutral-50 transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className="font-mono text-neutral-400 font-bold w-4">{((rightTable2Page - 1) * ITEMS_PER_PAGE) + idx + 1}.</span>
                        <div className="min-w-0">
                          <span className="font-bold text-neutral-900 block truncate">{item.property.location}</span>
                          <span className="text-[10px] text-neutral-400 font-mono">{item.property.title}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-right shrink-0">
                        {/* Inline Bar Chart Cell */}
                        <div className="w-28 sm:w-36 flex items-center gap-2">
                          <span className="font-mono font-bold text-neutral-900 w-16 text-right">{item.paymentsCount} baux</span>
                          <div className="flex-1 bg-neutral-100 h-3 rounded-md overflow-hidden">
                            <div className="bg-amber-400 h-full rounded-md" style={{ width: `${barPercent}%` }} />
                          </div>
                        </div>
                        <span className="font-mono font-black text-emerald-700 w-20 text-right">
                          {item.netLandlord.toLocaleString()} CFA
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Table Footer Pagination */}
            <div className="p-3 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500 font-semibold">
              <span>
                {((rightTable2Page - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(rightTable2Page * ITEMS_PER_PAGE, propertyPerformanceList.length)} / {propertyPerformanceList.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={rightTable2Page === 1}
                  onClick={() => setRightTable2Page((p) => Math.max(1, p - 1))}
                  className="p-1 rounded-lg border border-neutral-300 hover:bg-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={rightTable2Page === totalRight2Pages}
                  onClick={() => setRightTable2Page((p) => Math.min(totalRight2Pages, p + 1))}
                  className="p-1 rounded-lg border border-neutral-300 hover:bg-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
