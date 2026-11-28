import React, { useState, useMemo } from 'react';
import { AuditLogEntry, Agent } from '../types';
import { storageService } from '../services/storage';
import { useI18n } from '../services/i18n';
import {
  Activity,
  KeyRound,
  Building2,
  DollarSign,
  Wrench,
  Trash2,
  Search,
  Filter,
  Download,
  Calendar,
  CheckCircle2,
  User,
  Shield,
  Clock,
  RefreshCw,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  X,
  ExternalLink,
  Info,
  Phone,
  Home
} from 'lucide-react';

interface ActivityAuditStreamProps {
  agentId?: string; // If provided, limits to this agent's houses/tenants
  isGlobal?: boolean; // If true, shows full admin controls and all agents
  agents?: Agent[];
  title?: string;
  maxItems?: number; // Optional limit (undefined = unlimited)
}

type CategoryType = 'all' | 'leases' | 'payments' | 'tickets' | 'updates' | 'departures';
type TimeFilterType = 'all' | 'today' | 'week' | 'month';

function formatRelativeTime(dateString: string, lang: string): string {
  try {
    const now = new Date().getTime();
    const then = new Date(dateString).getTime();
    const diffSec = Math.floor((now - then) / 1000);

    if (diffSec < 60) return lang === 'fr' ? 'À l’instant' : 'Just now';
    if (diffSec < 3600) {
      const min = Math.floor(diffSec / 60);
      return lang === 'fr' ? `Il y a ${min} min` : `${min}m ago`;
    }
    if (diffSec < 86400) {
      const hours = Math.floor(diffSec / 3600);
      return lang === 'fr' ? `Il y a ${hours} h` : `${hours}h ago`;
    }
    const days = Math.floor(diffSec / 86400);
    if (days === 1) return lang === 'fr' ? 'Hier' : 'Yesterday';
    if (days < 7) return lang === 'fr' ? `Il y a ${days} jours` : `${days}d ago`;
    if (days < 30) {
      const weeks = Math.floor(days / 7);
      return lang === 'fr' ? `Il y a ${weeks} sem.` : `${weeks}w ago`;
    }
    return new Date(dateString).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US');
  } catch {
    return dateString;
  }
}

function getActionVisuals(actionType: string) {
  switch (actionType) {
    case 'tenant_created':
      return {
        icon: KeyRound,
        bg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        badgeColor: 'text-emerald-800 bg-emerald-50 border-emerald-300',
        labelFr: 'Bail & Provisionnement',
        labelEn: 'Lease Created'
      };
    case 'tenant_updated':
      return {
        icon: User,
        bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        badgeColor: 'text-indigo-700 bg-indigo-50 border-indigo-200',
        labelFr: 'Modification Dossier',
        labelEn: 'Tenant Updated'
      };
    case 'tenant_deleted':
      return {
        icon: Trash2,
        bg: 'bg-rose-100 text-rose-800 border-rose-300',
        badgeColor: 'text-rose-800 bg-rose-50 border-rose-300',
        labelFr: 'Résiliation & Départ',
        labelEn: 'Lease Terminated'
      };
    case 'payment_received':
    case 'receipt_issued':
      return {
        icon: DollarSign,
        bg: 'bg-emerald-500 text-white border-emerald-600',
        badgeColor: 'text-emerald-950 bg-emerald-100 border-emerald-400',
        labelFr: 'Paiement Loyer',
        labelEn: 'Rent Payment'
      };
    case 'ticket_created':
    case 'ticket_updated':
      return {
        icon: Wrench,
        bg: 'bg-amber-100 text-amber-800 border-amber-300',
        badgeColor: 'text-amber-800 bg-amber-50 border-amber-300',
        labelFr: 'Incident & Réparation',
        labelEn: 'Maintenance Ticket'
      };
    case 'property_created':
    case 'property_updated':
    case 'property_deleted':
      return {
        icon: Building2,
        bg: 'bg-blue-50 text-blue-700 border-blue-200',
        badgeColor: 'text-blue-700 bg-blue-50 border-blue-200',
        labelFr: 'Logement & Porte',
        labelEn: 'Property & Door'
      };
    case 'agent_created':
    case 'agent_updated':
    case 'agent_deleted':
      return {
        icon: Building2,
        bg: 'bg-emerald-950 text-emerald-300 border-emerald-700',
        badgeColor: 'text-emerald-950 bg-emerald-100 border-emerald-400',
        labelFr: 'Gestion Agence',
        labelEn: 'Agency Admin'
      };
    case 'subadmin_created':
    case 'subadmin_updated':
    case 'subadmin_deleted':
      return {
        icon: Shield,
        bg: 'bg-amber-100 text-amber-900 border-amber-300',
        badgeColor: 'text-amber-950 bg-amber-100 border-amber-400',
        labelFr: 'Admin Secondaire',
        labelEn: 'Sub-Admin RBAC'
      };
    case 'promo_created':
    case 'promo_updated':
    case 'promo_deleted':
      return {
        icon: Activity,
        bg: 'bg-purple-50 text-purple-800 border-purple-200',
        badgeColor: 'text-purple-800 bg-purple-50 border-purple-200',
        labelFr: 'Bannière Promo',
        labelEn: 'Promo Banner'
      };
    default:
      return {
        icon: Activity,
        bg: 'bg-neutral-100 text-neutral-700 border-neutral-300',
        badgeColor: 'text-neutral-700 bg-neutral-100 border-neutral-200',
        labelFr: 'Opération Système',
        labelEn: 'System Action'
      };
  }
}

export const ActivityAuditStream: React.FC<ActivityAuditStreamProps> = ({
  agentId,
  isGlobal = false,
  agents = [],
  title,
  maxItems
}) => {
  const { lang } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryType>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilterType>('all');
  const [selectedAgentFilter, setSelectedAgentFilter] = useState<string>('all');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [limitCount, setLimitCount] = useState<number>(maxItems || (isGlobal ? 60 : 30));

  // Retrieve complete dynamic and persisted audit records for this agent
  const rawLogs = storageService.getAuditLogs(isGlobal && selectedAgentFilter !== 'all' ? selectedAgentFilter : agentId);

  // Compute category counts for tab badges
  const categoryCounts = useMemo(() => {
    const counts = {
      all: rawLogs.length,
      leases: 0,
      payments: 0,
      tickets: 0,
      updates: 0,
      departures: 0
    };
    rawLogs.forEach((l) => {
      if (l.actionType === 'tenant_created') counts.leases++;
      else if (l.actionType.includes('payment') || l.actionType.includes('receipt')) counts.payments++;
      else if (l.actionType.startsWith('ticket_')) counts.tickets++;
      else if (l.actionType === 'tenant_updated') counts.updates++;
      else if (l.actionType === 'tenant_deleted') counts.departures++;
    });
    return counts;
  }, [rawLogs]);

  // Filtered logs
  const filteredLogs = useMemo(() => {
    let result = rawLogs;

    // 1. Category Filter
    if (categoryFilter === 'leases') {
      result = result.filter((l) => l.actionType === 'tenant_created');
    } else if (categoryFilter === 'payments') {
      result = result.filter((l) => l.actionType.includes('payment') || l.actionType.includes('receipt'));
    } else if (categoryFilter === 'tickets') {
      result = result.filter((l) => l.actionType.startsWith('ticket_'));
    } else if (categoryFilter === 'updates') {
      result = result.filter((l) => l.actionType === 'tenant_updated');
    } else if (categoryFilter === 'departures') {
      result = result.filter((l) => l.actionType === 'tenant_deleted');
    }

    // 2. Time-Span Filter
    if (timeFilter !== 'all') {
      const now = new Date();
      result = result.filter((l) => {
        try {
          const logDate = new Date(l.timestamp);
          if (timeFilter === 'today') {
            return (
              logDate.getDate() === now.getDate() &&
              logDate.getMonth() === now.getMonth() &&
              logDate.getFullYear() === now.getFullYear()
            );
          } else if (timeFilter === 'week') {
            const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            return logDate >= sevenDaysAgo;
          } else if (timeFilter === 'month') {
            return logDate.getMonth() === now.getMonth() && logDate.getFullYear() === now.getFullYear();
          }
          return true;
        } catch {
          return true;
        }
      });
    }

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter((l) => {
        return (
          l.title.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q) ||
          (l.tenantName && l.tenantName.toLowerCase().includes(q)) ||
          (l.tenantCode && l.tenantCode.toLowerCase().includes(q)) ||
          (l.propertyTitle && l.propertyTitle.toLowerCase().includes(q)) ||
          (l.doorNumber && l.doorNumber.toLowerCase().includes(q)) ||
          (l.reference && l.reference.toLowerCase().includes(q)) ||
          (l.actorName && l.actorName.toLowerCase().includes(q)) ||
          (l.badge && l.badge.toLowerCase().includes(q))
        );
      });
    }

    return result;
  }, [rawLogs, categoryFilter, timeFilter, searchQuery]);

  const displayedLogs = useMemo(() => {
    if (isGlobal && !maxItems) {
      return filteredLogs.slice(0, limitCount);
    }
    if (maxItems) {
      return filteredLogs.slice(0, maxItems);
    }
    return filteredLogs.slice(0, limitCount);
  }, [filteredLogs, isGlobal, maxItems, limitCount]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await storageService.refreshFromCloud();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Date & Heure (ISO)',
      'Date',
      'Heure',
      'Catégorie Action',
      'Titre Opération',
      'Locataire',
      'Code Locataire',
      'Logement / Propriété',
      'Porte',
      'Montant (CFA)',
      'Référence Séquestre',
      'Auteur / Rôle',
      'Description Complète'
    ];

    const rows = filteredLogs.map((l) => {
      const d = new Date(l.timestamp);
      return [
        `"${l.timestamp}"`,
        `"${d.toLocaleDateString('fr-FR')}"`,
        `"${d.toLocaleTimeString('fr-FR')}"`,
        `"${l.actionType}"`,
        `"${(l.title || '').replace(/"/g, '""')}"`,
        `"${(l.tenantName || '').replace(/"/g, '""')}"`,
        `"${l.tenantCode || ''}"`,
        `"${(l.propertyTitle || '').replace(/"/g, '""')}"`,
        `"${l.doorNumber || ''}"`,
        `"${l.amount !== undefined ? l.amount : ''}"`,
        `"${l.reference || ''}"`,
        `"${l.actorName || ''} (${l.actorRole || ''})"`,
        `"${(l.description || '').replace(/"/g, '""')}"`
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historique-locataires-${agentId ? `agent-${agentId}` : 'global'}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const jsonStr = JSON.stringify(filteredLogs, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historique-locataires-${agentId ? `agent-${agentId}` : 'global'}-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white p-5 sm:p-7 rounded-3xl border-2 border-emerald-300 shadow-lg space-y-5">
      {/* 1. Header Bar: Title, Counts, and Sync / Export Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-emerald-100 gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-emerald-600 text-white shadow-md shrink-0">
            <Activity className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display font-extrabold text-emerald-950 text-base sm:text-lg tracking-tight">
                {title ||
                  (isGlobal
                    ? (lang === 'fr' ? 'Historique Global des Locataires & Opérations' : 'Global Resident Audit & Operations Log')
                    : (lang === 'fr' ? 'Historique Exhaustif des Locataires de l’Agence' : 'Resident History & Audit Log for this Agency'))}
              </h3>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300">
                {filteredLogs.length} {lang === 'fr' ? 'évènements' : 'events'}
              </span>
            </div>
            <p className="text-xs text-emerald-700 font-medium mt-0.5">
              {lang === 'fr'
                ? 'Traçabilité intégrale, dates et heures exactes de tous les baux, paiements, modifications et départs de vos locataires.'
                : 'Accurate chronological history with exact dates and timestamps for all resident leases, payments, and actions.'}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            title={lang === 'fr' ? 'Rafraîchir depuis Firestore' : 'Refresh from Firestore'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-700 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? (lang === 'fr' ? 'Sync...' : 'Syncing...') : (lang === 'fr' ? 'Actualiser' : 'Refresh')}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            title={lang === 'fr' ? 'Télécharger le rapport au format Excel / CSV' : 'Export history as CSV'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-900 font-bold text-xs transition-colors cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            title={lang === 'fr' ? 'Exporter au format JSON' : 'Export as JSON'}
            className="p-1.5 rounded-xl border border-emerald-200 bg-white hover:bg-neutral-100 text-emerald-800 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Categorization & Division Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">
            {lang === 'fr' ? '📂 Catégories d’Événements :' : '📂 Event Divisions:'}
          </span>
          <span className="text-[11px] text-emerald-700 font-bold">
            {categoryCounts.all} {lang === 'fr' ? 'total enregistrés' : 'total recorded'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* TAB 1: ALL */}
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
              categoryFilter === 'all'
                ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm'
                : 'bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 border-emerald-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Tous les Événements' : 'All Events'}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              categoryFilter === 'all' ? 'bg-white/20 text-white' : 'bg-white text-emerald-900 border border-emerald-200'
            }`}>
              {categoryCounts.all}
            </span>
          </button>

          {/* TAB 2: LEASES & PROVISIONING */}
          <button
            type="button"
            onClick={() => setCategoryFilter('leases')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
              categoryFilter === 'leases'
                ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm'
                : 'bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 border-emerald-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 text-emerald-500" />
            <span>{lang === 'fr' ? 'Baux & Provisionnements' : 'Leases & Move-Ins'}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              categoryFilter === 'leases' ? 'bg-white/20 text-white' : 'bg-white text-emerald-900 border border-emerald-200'
            }`}>
              {categoryCounts.leases}
            </span>
          </button>

          {/* TAB 3: PAYMENTS & RENT */}
          <button
            type="button"
            onClick={() => setCategoryFilter('payments')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
              categoryFilter === 'payments'
                ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm'
                : 'bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 border-emerald-200'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>{lang === 'fr' ? 'Paiements & Loyers' : 'Rent Payments'}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              categoryFilter === 'payments' ? 'bg-white/20 text-white' : 'bg-white text-emerald-900 border border-emerald-200'
            }`}>
              {categoryCounts.payments}
            </span>
          </button>

          {/* TAB 4: TICKETS & REPAIRS */}
          <button
            type="button"
            onClick={() => setCategoryFilter('tickets')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
              categoryFilter === 'tickets'
                ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm'
                : 'bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 border-emerald-200'
            }`}
          >
            <Wrench className="w-3.5 h-3.5 text-amber-500" />
            <span>{lang === 'fr' ? 'Pannes & Incidents' : 'Maintenance'}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              categoryFilter === 'tickets' ? 'bg-white/20 text-white' : 'bg-white text-emerald-900 border border-emerald-200'
            }`}>
              {categoryCounts.tickets}
            </span>
          </button>

          {/* TAB 5: UPDATES */}
          <button
            type="button"
            onClick={() => setCategoryFilter('updates')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
              categoryFilter === 'updates'
                ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm'
                : 'bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 border-emerald-200'
            }`}
          >
            <User className="w-3.5 h-3.5 text-indigo-400" />
            <span>{lang === 'fr' ? 'Modifications' : 'Updates'}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              categoryFilter === 'updates' ? 'bg-white/20 text-white' : 'bg-white text-emerald-900 border border-emerald-200'
            }`}>
              {categoryCounts.updates}
            </span>
          </button>

          {/* TAB 6: DEPARTURES */}
          <button
            type="button"
            onClick={() => setCategoryFilter('departures')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer border ${
              categoryFilter === 'departures'
                ? 'bg-emerald-950 text-white border-emerald-950 shadow-sm'
                : 'bg-emerald-50/70 hover:bg-emerald-100/70 text-emerald-900 border-emerald-200'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            <span>{lang === 'fr' ? 'Départs & Libérations' : 'Departures'}</span>
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
              categoryFilter === 'departures' ? 'bg-white/20 text-white' : 'bg-white text-emerald-900 border border-emerald-200'
            }`}>
              {categoryCounts.departures}
            </span>
          </button>
        </div>
      </div>

      {/* 3. Search Bar and Time Filter Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 bg-emerald-50/60 rounded-2xl border border-emerald-200 items-center">
        {/* Search input */}
        <div className="md:col-span-7 relative">
          <Search className="w-4 h-4 text-emerald-700 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'fr'
                ? 'Rechercher par nom de locataire, code, porte, réf séquestre, montant...'
                : 'Search by resident name, code, door, escrow ref, amount...'
            }
            className="w-full pl-9 pr-8 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-bold text-emerald-950 placeholder-emerald-700/60 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all shadow-2xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Time filters */}
        <div className="md:col-span-5 flex items-center justify-between sm:justify-end gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTimeFilter('all')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
              timeFilter === 'all'
                ? 'bg-emerald-900 text-white'
                : 'bg-white text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            {lang === 'fr' ? 'Toutes dates' : 'All Time'}
          </button>
          <button
            type="button"
            onClick={() => setTimeFilter('today')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
              timeFilter === 'today'
                ? 'bg-emerald-900 text-white'
                : 'bg-white text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            {lang === 'fr' ? 'Aujourd’hui' : 'Today'}
          </button>
          <button
            type="button"
            onClick={() => setTimeFilter('week')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
              timeFilter === 'week'
                ? 'bg-emerald-900 text-white'
                : 'bg-white text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            {lang === 'fr' ? '7 jours' : '7 Days'}
          </button>
          <button
            type="button"
            onClick={() => setTimeFilter('month')}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
              timeFilter === 'month'
                ? 'bg-emerald-900 text-white'
                : 'bg-white text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            {lang === 'fr' ? 'Ce mois' : 'This Month'}
          </button>
        </div>
      </div>

      {/* 4. Results Count Cue */}
      <div className="flex items-center justify-between text-xs text-emerald-800 px-1 font-medium">
        <span>
          {lang === 'fr'
            ? `Affichage de ${displayedLogs.length} sur ${filteredLogs.length} évènements trouvés`
            : `Showing ${displayedLogs.length} of ${filteredLogs.length} events`}
        </span>
        {searchQuery && (
          <span className="text-emerald-900 font-bold">
            {lang === 'fr' ? `Filtre actif : "${searchQuery}"` : `Filtered by: "${searchQuery}"`}
          </span>
        )}
      </div>

      {/* 5. Activity Event Timeline */}
      <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
        {displayedLogs.length === 0 ? (
          <div className="py-12 text-center bg-emerald-50/40 rounded-2xl border border-dashed border-emerald-200 space-y-3">
            <Clock className="w-10 h-10 text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-emerald-950">
              {lang === 'fr' ? 'Aucune activité ne correspond à vos critères' : 'No records found matching your filters'}
            </p>
            <p className="text-xs text-emerald-700 max-w-md mx-auto">
              {lang === 'fr'
                ? 'Chaque action (provisionnement de locataire, paiement, modification de bail, incident technique ou résiliation) est enregistrée avec précision et s’affiche ici en direct.'
                : 'Every action (provisioning a resident, rent receipt, ticket, lease update, or termination) is tracked with exact date and time.'}
            </p>
            {(searchQuery || categoryFilter !== 'all' || timeFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setTimeFilter('all');
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                {lang === 'fr' ? 'Réinitialiser les filtres' : 'Reset Filters'}
              </button>
            )}
          </div>
        ) : (
          displayedLogs.map((log) => {
            const visual = getActionVisuals(log.actionType);
            const Icon = visual.icon;
            const logDate = new Date(log.timestamp);
            const formattedDate = logDate.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', {
              day: '2-digit',
              month: 'short',
              year: 'numeric'
            });
            const formattedTime = logDate.toLocaleTimeString(lang === 'fr' ? 'fr-FR' : 'en-US', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            });
            const relativeTime = formatRelativeTime(log.timestamp, lang);
            const isExpanded = expandedLogId === log.id;

            return (
              <div
                key={log.id}
                className={`border rounded-2xl transition-all duration-200 overflow-hidden ${
                  isExpanded
                    ? 'border-emerald-500 bg-emerald-50/40 shadow-md ring-1 ring-emerald-400'
                    : 'border-emerald-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/20 shadow-2xs'
                }`}
              >
                {/* Main Row */}
                <div
                  onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                  className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                >
                  {/* Left: Icon, Title, and Resident Cue */}
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`p-2.5 rounded-xl border shrink-0 ${visual.bg} shadow-2xs mt-0.5`}>
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded-md border ${visual.badgeColor}`}>
                          {lang === 'fr' ? visual.labelFr : visual.labelEn}
                        </span>
                        {log.tenantCode && (
                          <span className="text-[10px] font-mono font-bold bg-neutral-100 text-neutral-800 px-1.5 py-0.5 rounded border border-neutral-200">
                            {log.tenantCode}
                          </span>
                        )}
                        {log.doorNumber && (
                          <span className="text-[10px] font-bold bg-amber-50 text-amber-900 border border-amber-200 px-1.5 py-0.5 rounded">
                            🚪 {log.doorNumber}
                          </span>
                        )}
                      </div>

                      <h4 className="font-display font-extrabold text-emerald-950 text-sm tracking-tight truncate">
                        {log.title}
                      </h4>

                      <p className="text-xs text-emerald-800/90 font-medium line-clamp-1">
                        {log.description}
                      </p>
                    </div>
                  </div>

                  {/* Right: Amount, Time Badge & Timestamp */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-emerald-100">
                    {log.amount !== undefined && log.amount > 0 ? (
                      <span className="font-mono font-black text-emerald-950 text-sm">
                        {log.amount.toLocaleString()} CFA
                      </span>
                    ) : log.reference ? (
                      <span className="font-mono font-bold text-xs text-emerald-800">
                        {log.reference}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-700">
                        {relativeTime}
                      </span>
                    )}

                    {/* Accurate Date & Time Block */}
                    <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-emerald-900 mt-0.5">
                      <Calendar className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>{formattedDate}</span>
                      <span className="text-emerald-400">·</span>
                      <Clock className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="text-emerald-950 font-black">{formattedTime}</span>
                    </div>

                    <div className="sm:hidden text-emerald-600">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </div>
                </div>

                {/* Expanded Details Drawer */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-emerald-200/60 bg-white space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 text-xs">
                      <div>
                        <span className="block text-[10px] uppercase font-bold text-emerald-700">
                          {lang === 'fr' ? 'Horodatage Précis' : 'Exact Timestamp'}
                        </span>
                        <span className="font-mono font-bold text-emerald-950">
                          {formattedDate} à {formattedTime}
                        </span>
                        <span className="block text-[10px] text-emerald-600 font-mono">
                          {relativeTime}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase font-bold text-emerald-700">
                          {lang === 'fr' ? 'Résident Concerné' : 'Resident'}
                        </span>
                        <span className="font-bold text-emerald-950 block truncate">
                          {log.tenantName || 'N/A'}
                        </span>
                        <span className="text-[10px] font-mono text-emerald-700">
                          {log.tenantCode || 'Sans code'}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase font-bold text-emerald-700">
                          {lang === 'fr' ? 'Bien & Porte' : 'Property & Door'}
                        </span>
                        <span className="font-bold text-emerald-950 block truncate">
                          {log.propertyTitle || 'N/A'}
                        </span>
                        <span className="text-[10px] font-bold text-amber-900">
                          {log.doorNumber ? `Porte: ${log.doorNumber}` : 'Porte libre'}
                        </span>
                      </div>

                      <div>
                        <span className="block text-[10px] uppercase font-bold text-emerald-700">
                          {lang === 'fr' ? 'Auteur de l’Action' : 'Logged By'}
                        </span>
                        <span className="font-bold text-emerald-950 block truncate">
                          {log.actorName || 'Système'}
                        </span>
                        <span className="text-[10px] uppercase text-emerald-700 font-bold">
                          Rôle: {log.actorRole}
                        </span>
                      </div>
                    </div>

                    <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-1">
                      <span className="text-[10px] uppercase font-black text-neutral-600 tracking-wider">
                        {lang === 'fr' ? 'Détail de l’Opération :' : 'Full Operation Log :'}
                      </span>
                      <p className="text-neutral-900 font-medium leading-relaxed">
                        {log.description}
                      </p>
                      {log.reference && (
                        <p className="text-[11px] font-mono text-emerald-800 font-bold pt-1">
                          {lang === 'fr' ? 'Référence de Séquestre / Quittance : ' : 'Escrow / Receipt Ref: '}
                          <span className="bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-300">
                            {log.reference}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 6. Pagination Load More */}
      {filteredLogs.length > displayedLogs.length && (
        <div className="pt-2 text-center border-t border-emerald-100 flex items-center justify-between">
          <span className="text-xs text-emerald-800 font-medium">
            {lang === 'fr'
              ? `Affichage de ${displayedLogs.length} sur ${filteredLogs.length} évènements`
              : `Showing ${displayedLogs.length} of ${filteredLogs.length} events`}
          </span>
          <button
            type="button"
            onClick={() => setLimitCount((prev) => prev + 30)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            {lang === 'fr' ? 'Charger plus d’activités...' : 'Load more events...'}
          </button>
        </div>
      )}
    </div>
  );
};
