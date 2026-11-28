import React, { useState, useEffect } from 'react';
import { Tenant, Property, PaymentRecord, MaintenanceTicket, CurrentUserSession } from '../types';
import { storageService } from '../services/storage';
import { useI18n } from '../services/i18n';
import {
  KeyRound,
  ShieldCheck,
  Banknote,
  FileText,
  Wrench,
  ShoppingBag,
  Plus,
  CheckCircle2,
  Lock,
  PhoneCall,
  ArrowLeft,
  Trash2
} from 'lucide-react';
import { getMonthsPaidForTenant } from './AgencyFinanceTracker';

interface TenantPortalProps {
  currentSession: CurrentUserSession;
  tenants: Tenant[];
  properties: Property[];
  payments: PaymentRecord[];
  tickets: MaintenanceTicket[];
  onShowToast: (msg: string) => void;
  onOpenReceipt: (payment: PaymentRecord) => void;
  onNavigateHome?: () => void;
}

export const TenantPortal: React.FC<TenantPortalProps> = ({
  currentSession,
  tenants,
  properties,
  payments,
  tickets,
  onShowToast,
  onOpenReceipt,
  onNavigateHome
}) => {
  const { t, lang } = useI18n();

  const [activeTab, setActiveTab] = useState<'lease' | 'maintenance'>('lease');

  const currentTenant =
    currentSession.tenantDetails ||
    tenants.find((t) => t.id === currentSession.id) ||
    storageService.getTenants().find((t) => t.id === currentSession.id) ||
    tenants[0];

  const assignedProperty =
    properties.find((p) =>
      p.title.toLowerCase() === currentTenant?.propertyTitle?.toLowerCase() ||
      (p.mId && currentTenant?.propertyTitle && currentTenant.propertyTitle.toLowerCase().includes(p.mId.toLowerCase()))
    ) || properties[0];

  const tenantPayments = payments
    .filter((p) => p.tenantId === currentTenant?.id)
    .sort((a, b) => {
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      if (timeA !== timeB) {
        return timeB - timeA;
      }
      return b.id.localeCompare(a.id);
    });
  const tenantTickets = tickets.filter((t) => t.tenantId === currentTenant?.id);

  // Calculate unpaid/next due month based on start date and previous rent payments
  const rentPaymentsCount = currentTenant ? getMonthsPaidForTenant(currentTenant, tenantPayments) : 0;

  let startYear = new Date().getFullYear();
  let startMonth = new Date().getMonth();
  if (currentTenant?.startDate) {
    const parts = currentTenant.startDate.split('-');
    if (parts.length >= 2) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (!isNaN(y) && !isNaN(m)) {
        startYear = y;
        startMonth = m;
      }
    }
  }

  const nextDueDateObj = new Date(startYear, startMonth + rentPaymentsCount, 1);
  const nextDueMonthName = nextDueDateObj.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { month: 'long', year: 'numeric' });

  const upcomingMonthsList = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(startYear, startMonth + rentPaymentsCount + i, 1);
    return {
      index: rentPaymentsCount + i + 1,
      name: d.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { month: 'long', year: 'numeric' }),
      amount: currentTenant?.rentAmount || 0
    };
  });

  const assignedAgent = currentTenant?.agentId
    ? storageService.getAgents().find((a) => a.id === currentTenant.agentId)
    : undefined;

  // Rent Payment Modal State
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedMonthsCount, setSelectedMonthsCount] = useState(1);
  const [payPhone, setPayPhone] = useState(currentTenant?.phone || '');
  const [pushStatus, setPushStatus] = useState<'idle' | 'pushing' | 'awaiting_confirmation' | 'verifying'>('idle');
  const [pushTimer, setPushTimer] = useState(120);
  const [activeOmRef, setActiveOmRef] = useState<string>('');
  const [activePaymentUrl, setActivePaymentUrl] = useState<string | null>(null);
  const [omGatewayInfo, setOmGatewayInfo] = useState<{ mode: 'production' | 'unconfigured'; configured: boolean; merchantCodeMasked: string }>({
    mode: 'unconfigured',
    configured: false,
    merchantCodeMasked: ''
  });

  useEffect(() => {
    if (!payModalOpen) return;
    fetch('/api/payments/orange-money/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.ok) {
          setOmGatewayInfo({
            mode: data.mode === 'production' ? 'production' : 'unconfigured',
            configured: Boolean(data.configured),
            merchantCodeMasked: data.merchantCodeMasked || ''
          });
        }
      })
      .catch(() => {});
  }, [payModalOpen]);

  // Countdown timer for live Orange Money confirmation
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (pushStatus === 'awaiting_confirmation' && pushTimer > 0) {
      interval = setInterval(() => {
        setPushTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [pushStatus, pushTimer]);

  const handleLaunchOrangeMoneyPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!omGatewayInfo.configured) {
      onShowToast(
        lang === 'fr'
          ? 'Veuillez régler directement auprès de votre agence pour recevoir votre quittance.'
          : 'Please remit payment directly to your agency to receive your official receipt.'
      );
      return;
    }
    const safeMonths = Math.max(1, selectedMonthsCount);
    const totalPayAmount = currentTenant.rentAmount * safeMonths;
    setPushStatus('pushing');
    try {
      const res = await fetch('/api/payments/orange-money/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: payPhone || currentTenant.phone,
          amount: totalPayAmount,
          monthsCount: safeMonths,
          tenantId: currentTenant.id
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPushStatus('idle');
        onShowToast(data.error || (lang === 'fr' ? 'Échec de l’initialisation Orange Money.' : 'Failed to initiate Orange Money payment.'));
        return;
      }
      setActiveOmRef(data.reference || '');
      setActivePaymentUrl(data.paymentUrl || null);
      setPushStatus('awaiting_confirmation');
      setPushTimer(120);
    } catch {
      setPushStatus('idle');
      onShowToast(lang === 'fr' ? 'Serveur de paiement indisponible.' : 'Payment server unavailable.');
    }
  };

  const handleVerifyLiveOrangeMoneyPayment = async () => {
    const safeMonths = Math.max(1, selectedMonthsCount);
    const totalPayAmount = currentTenant.rentAmount * safeMonths;

    setPushStatus('verifying');
    try {
      const res = await fetch('/api/payments/orange-money/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: activeOmRef
        })
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setPushStatus('awaiting_confirmation');
        onShowToast(data.error || (lang === 'fr' ? 'Paiement non encore confirmé par Orange Money.' : 'Payment not yet confirmed by Orange Money.'));
        return;
      }

      const verifiedRef = data.reference || activeOmRef;
      const newPayment: PaymentRecord = {
        id: `pay-${Date.now()}`,
        tenantId: currentTenant.id,
        tenantName: currentTenant.name,
        propertyTitle: currentTenant.propertyTitle,
        doorNumber: currentTenant.doorNumber,
        amount: totalPayAmount,
        date: new Date().toISOString().split('T')[0],
        type: 'rent',
        status: 'verified',
        escrowReference: verifiedRef,
        monthsCovered: safeMonths
      };

      storageService.savePayment(newPayment);

      storageService.recordActivity({
        actionType: 'payment_received',
        title: lang === 'fr'
          ? `Loyer Orange Money Encaissé : ${totalPayAmount.toLocaleString()} CFA`
          : `Orange Money Rent Paid: ${totalPayAmount.toLocaleString()} CFA`,
        description: `${currentTenant.name} · ${safeMonths} ${lang === 'fr' ? 'mois' : 'month(s)'} (${currentTenant.propertyTitle}${currentTenant.doorNumber ? ' · ' + currentTenant.doorNumber : ''}) · Réf: ${verifiedRef}`,
        actorRole: 'tenant',
        actorName: currentTenant.name,
        agentId: currentTenant.agentId,
        tenantId: currentTenant.id,
        tenantName: currentTenant.name,
        propertyTitle: currentTenant.propertyTitle,
        doorNumber: currentTenant.doorNumber,
        amount: totalPayAmount,
        reference: verifiedRef,
        badge: `${totalPayAmount.toLocaleString()} CFA`
      });

      setPushStatus('idle');
      setActiveOmRef('');
      setActivePaymentUrl(null);
      setPayModalOpen(false);
      onOpenReceipt(newPayment);
      onShowToast(
        lang === 'fr'
          ? `Paiement Orange Money de ${totalPayAmount.toLocaleString()} CFA (${safeMonths} mois) validé avec succès !`
          : `Orange Money payment of ${totalPayAmount.toLocaleString()} CFA (${safeMonths} months) verified successfully!`
      );
    } catch {
      setPushStatus('awaiting_confirmation');
      onShowToast(lang === 'fr' ? 'Erreur de vérification du paiement.' : 'Payment verification failed.');
    }
  };

  const handleDeleteReceipt = async (pay: PaymentRecord) => {
    const confirmed = window.confirm(
      lang === 'fr'
        ? `Supprimer définitivement la quittance ${pay.escrowReference} (${pay.amount.toLocaleString()} CFA) ?`
        : `Permanently delete receipt ${pay.escrowReference} (${pay.amount.toLocaleString()} CFA)?`
    );
    if (confirmed) {
      await storageService.deletePayment(pay.id);

      storageService.recordActivity({
        actionType: 'receipt_deleted',
        title: lang === 'fr' ? `Quittance Supprimée : ${pay.escrowReference}` : `Receipt Deleted: ${pay.escrowReference}`,
        description: `${currentTenant.name} · ${pay.amount.toLocaleString()} CFA · ${pay.propertyTitle}`,
        actorRole: 'tenant',
        actorName: currentTenant.name,
        agentId: currentTenant.agentId,
        tenantId: currentTenant.id,
        tenantName: currentTenant.name,
        propertyTitle: pay.propertyTitle,
        doorNumber: pay.doorNumber,
        amount: pay.amount,
        reference: pay.escrowReference,
        badge: 'SUPPRIMÉ'
      });

      onShowToast(
        lang === 'fr'
          ? `Quittance ${pay.escrowReference} supprimée avec succès.`
          : `Receipt ${pay.escrowReference} deleted successfully.`
      );
    }
  };

  // Maintenance Form State
  const [issueTitle, setIssueTitle] = useState('');
  const [category, setCategory] = useState<'plumbing' | 'electrical' | 'hvac' | 'security' | 'other'>('plumbing');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle) return;

    const newTicket: MaintenanceTicket = {
      id: `tkt-${Date.now()}`,
      tenantId: currentTenant.id,
      tenantName: currentTenant.name,
      propertyTitle: currentTenant.propertyTitle,
      issueTitle,
      category,
      priority,
      status: 'submitted',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    storageService.saveTicket(newTicket);

    storageService.recordActivity({
      actionType: 'ticket_created',
      title: lang === 'fr' ? `Incident Signalé : ${issueTitle}` : `Maintenance Ticket Logged: ${issueTitle}`,
      description: `${currentTenant.name} · ${category.toUpperCase()} · ${currentTenant.propertyTitle}`,
      actorRole: 'tenant',
      actorName: currentTenant.name,
      agentId: currentTenant.agentId,
      tenantId: currentTenant.id,
      tenantName: currentTenant.name,
      propertyTitle: currentTenant.propertyTitle,
      doorNumber: currentTenant.doorNumber,
      badge: priority.toUpperCase()
    });

    onShowToast(lang === 'fr' ? 'Ticket de maintenance transmis à la conciergerie.' : 'Maintenance ticket transmitted to concierge.');
    setIssueTitle('');
  };

  return (
    <div className="w-full px-4 sm:px-6 py-10 space-y-6 animate-in fade-in">
      
      {/* Back to Home Button */}
      {onNavigateHome && (
        <div className="flex items-center justify-between">
          <button
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-neutral-100 text-black font-extrabold text-xs border-2 border-black shadow-xs transition-all cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-black" />
            <span>{lang === 'fr' ? "← Retour à l'Accueil" : '← Back to Home Page'}</span>
          </button>
        </div>
      )}

      {/* Resident Banner */}
      <div className="bg-emerald-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-emerald-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-900 border border-emerald-700 text-emerald-300 text-xs font-bold uppercase tracking-wider">
            <KeyRound className="w-4 h-4 text-emerald-400" />
            <span>{currentTenant.propertyTitle}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {currentTenant.name}
          </h1>
          <p className="text-xs sm:text-sm text-emerald-200 font-medium">
            {lang === 'fr' ? 'Code d’Accès Résident :' : 'Resident Access Code:'} <span className="font-mono text-emerald-400 font-bold">{currentTenant.tenantCode}</span> · {lang === 'fr' ? 'Loyer Mensuel :' : 'Monthly Rent:'} {currentTenant.rentAmount.toLocaleString()} CFA
          </p>
          <p className="text-xs text-orange-300 font-bold">
            {lang === 'fr' ? 'Prochain mois dû :' : 'Next Rent Due:'} <span className="uppercase bg-orange-900/50 px-2 py-0.5 rounded">{nextDueMonthName}</span>
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setPayModalOpen(true)}
            className="px-6 py-3.5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-extrabold text-xs transition-all shadow-lg flex items-center gap-2.5 cursor-pointer"
          >
            <Banknote className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Payer le Loyer (Orange Money)' : 'Pay Rent via Orange Money'}</span>
          </button>
        </div>
      </div>


      {/* Tabs */}
      <div className="flex p-1 bg-emerald-100/70 rounded-2xl border border-emerald-200 max-w-md">
        <button
          onClick={() => setActiveTab('lease')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
            activeTab === 'lease'
              ? 'bg-emerald-950 text-white shadow-xs'
              : 'text-emerald-900 hover:text-emerald-950'
          }`}
        >
          {lang === 'fr' ? 'Détails du Bail & Quittances' : 'Lease Details & Receipts'}
        </button>
        <button
          onClick={() => setActiveTab('maintenance')}
          className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
            activeTab === 'maintenance'
              ? 'bg-emerald-950 text-white shadow-xs'
              : 'text-emerald-900 hover:text-emerald-950'
          }`}
        >
          {lang === 'fr' ? 'Maintenance & Conciergerie' : 'Concierge & Maintenance'}
        </button>

      </div>

      {/* TAB 1: LEASE */}
      {activeTab === 'lease' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-4 lg:col-span-1">
            <h3 className="font-bold text-emerald-950 text-base pb-3 border-b border-emerald-100">
              {lang === 'fr' ? 'Résumé du Bail' : 'Lease Summary'}
            </h3>
            <div className="space-y-3 text-xs">
              {currentTenant.doorNumber && (
                <div className="flex justify-between py-1 border-b border-emerald-100">
                  <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Porte / Logement :' : 'Door / Unit:'}</span>
                  <span className="font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded-md font-mono">{currentTenant.doorNumber}</span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-emerald-100">
                <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Début du Bail :' : 'Lease Start:'}</span>
                <span className="font-bold text-emerald-950">{currentTenant.startDate}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-emerald-100">
                <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Fin du Bail :' : 'Lease Expiry:'}</span>
                <span className="font-bold text-emerald-950">{currentTenant.endDate}</span>
              </div>
              {Boolean(currentTenant.rentCaution) && (
                <div className="flex justify-between py-1 border-b border-emerald-100">
                  <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Caution Loyer (Garantie) :' : 'Rent Caution:'}</span>
                  <span className="font-bold text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded font-mono">
                    {Number(currentTenant.rentCaution).toLocaleString()} CFA
                  </span>
                </div>
              )}
              {Boolean(currentTenant.oneaCaution) && (
                <div className="flex justify-between py-1 border-b border-emerald-100">
                  <span className="text-emerald-800 font-semibold">{lang === 'fr' ? 'Caution ONEA (Eau) :' : 'ONEA Caution:'}</span>
                  <span className="font-bold text-sky-900 bg-sky-50 px-2 py-0.5 rounded font-mono">
                    {Number(currentTenant.oneaCaution).toLocaleString()} CFA
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-4 lg:col-span-2">
            <h3 className="font-bold text-emerald-950 text-base pb-3 border-b border-emerald-100">
              {lang === 'fr' ? 'Quittances de Loyer & Séquestre' : 'Verified Rent Receipts'}
            </h3>
            <div className="space-y-3">
              {tenantPayments.map((pay) => {
                const isInitial = Boolean(
                  pay.isInitialEntry ||
                  (pay.escrowReference && pay.escrowReference.startsWith('ENTRY-')) ||
                  (pay.rentCaution && pay.rentCaution > 0) ||
                  (pay.oneaCaution && pay.oneaCaution > 0)
                );
                return (
                  <div key={pay.id} className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-emerald-950 text-sm block">
                          {pay.amount.toLocaleString()} CFA
                        </span>
                        {isInitial ? (
                          <span className="text-[10px] font-black text-emerald-900 bg-emerald-200 border border-emerald-300 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                            {lang === 'fr' ? 'ENTRÉE & CAUTIONS' : 'MOVE-IN & CAUTIONS'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full uppercase">
                            {pay.type.toUpperCase()}
                          </span>
                        )}
                        {pay.monthsCovered && pay.monthsCovered > 1 && !isInitial && (
                          <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            {pay.monthsCovered} {lang === 'fr' ? 'mois' : 'months'}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-emerald-700 font-mono block mt-0.5">
                        {pay.escrowReference} · {pay.date}
                        {isInitial && (
                          <span className="ml-1.5 text-emerald-800 font-sans font-semibold">
                            ({lang === 'fr' ? '1er mois + cautions' : '1st month + cautions'})
                          </span>
                        )}
                      </span>
                    </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onOpenReceipt(pay)}
                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{lang === 'fr' ? 'Voir Quittance' : 'View Receipt'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReceipt(pay)}
                      className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl transition-colors cursor-pointer"
                      title={lang === 'fr' ? 'Supprimer cette quittance' : 'Delete this receipt'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MAINTENANCE */}
      {activeTab === 'maintenance' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-4 lg:col-span-1">
            <h3 className="font-bold text-emerald-950 text-base pb-3 border-b border-emerald-100">
              {lang === 'fr' ? 'Signaler un Incident' : 'Request Maintenance'}
            </h3>
            <form onSubmit={handleCreateTicket} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Titre de l’Incident' : 'Issue Title'}
                </label>
                <input
                  type="text"
                  required
                  value={issueTitle}
                  onChange={(e) => setIssueTitle(e.target.value)}
                  placeholder="Ex: HVAC climate control check"
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Catégorie' : 'Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-medium"
                >
                  <option value="plumbing">Plumbing</option>
                  <option value="electrical">Electrical</option>
                  <option value="hvac">HVAC Climate</option>
                  <option value="security">Smart Security</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 mt-2"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'fr' ? 'Envoyer à la Conciergerie' : 'Transmit Ticket'}</span>
              </button>
            </form>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md space-y-4 lg:col-span-2">
            <h3 className="font-bold text-emerald-950 text-base pb-3 border-b border-emerald-100">
              {lang === 'fr' ? 'Historique des Tickets' : 'Ticket History'}
            </h3>
            <div className="space-y-3">
              {tenantTickets.length === 0 ? (
                <p className="text-xs text-emerald-700 font-medium text-center py-8">
                  {lang === 'fr' ? 'Aucun ticket de maintenance enregistré.' : 'No maintenance tickets logged.'}
                </p>
              ) : (
                tenantTickets.map((tkt) => (
                  <div key={tkt.id} className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-emerald-950 text-sm">{tkt.issueTitle}</h4>
                      <p className="text-xs text-emerald-700 font-semibold capitalize">{tkt.category} · <span className="text-emerald-900">{tkt.status}</span></p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-200 text-emerald-900 uppercase">
                      {tkt.priority}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* RENT PAYMENT MODAL (ORANGE MONEY & BULK MONTHS) */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/50 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-orange-300 overflow-hidden my-8">
            <div className="px-6 py-5 bg-orange-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Banknote className="w-5 h-5 text-orange-200" />
                <h3 className="font-bold text-base">
                  {lang === 'fr' ? 'Paiement Sécurisé Orange Money (USSD Push)' : 'Secure Orange Money Payment (USSD Push)'}
                </h3>
              </div>
              <button
                onClick={() => {
                  setPayModalOpen(false);
                  setPushStatus('idle');
                }}
                className="p-1.5 rounded-xl text-orange-100 hover:text-white hover:bg-orange-700 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {pushStatus === 'awaiting_confirmation' || pushStatus === 'verifying' ? (
              /* LIVE ORANGE MONEY PAYMENT CONFIRMATION */
              <div className="p-6 space-y-5 text-center animate-in zoom-in-95">
                <div className="p-5 rounded-3xl bg-neutral-900 text-white border-2 border-orange-500 shadow-2xl space-y-4">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
                    <span className="text-[10px] font-mono text-orange-400 font-bold uppercase tracking-wider">
                      ORANGE MONEY · {activeOmRef}
                    </span>
                    <span className="text-xs font-mono font-black text-amber-300 px-2 py-0.5 rounded bg-orange-950/80 border border-orange-800">
                      {pushTimer}s
                    </span>
                  </div>

                  <div className="py-2 space-y-2">
                    <h4 className="font-black text-lg text-amber-300">
                      {(currentTenant.rentAmount * selectedMonthsCount).toLocaleString()} CFA
                    </h4>
                    <p className="text-xs text-neutral-300 font-medium leading-relaxed max-w-xs mx-auto">
                      {lang === 'fr'
                        ? 'Finalisez la validation Orange Money puis cliquez sur Vérifier le Paiement pour émettre votre quittance.'
                        : 'Complete your Orange Money authorization, then click Verify Payment to issue your official receipt.'}
                    </p>
                  </div>

                  {activePaymentUrl && (
                    <a
                      href={activePaymentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 bg-white text-neutral-950 font-black text-xs rounded-xl inline-flex items-center justify-center gap-2 hover:bg-neutral-100 transition-colors"
                    >
                      <span>{lang === 'fr' ? 'Ouvrir le Portail Orange Money' : 'Open Orange Money Checkout'}</span>
                    </a>
                  )}

                  <div className="pt-2 border-t border-neutral-800 space-y-2">
                    <button
                      type="button"
                      disabled={pushStatus === 'verifying'}
                      onClick={handleVerifyLiveOrangeMoneyPayment}
                      className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 disabled:opacity-60 text-white font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {pushStatus === 'verifying'
                          ? (lang === 'fr' ? 'Vérification en cours...' : 'Verifying status...')
                          : (lang === 'fr' ? 'Vérifier la Confirmation Orange Money' : 'Verify Orange Money Payment')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPushStatus('idle');
                        setActiveOmRef('');
                        setActivePaymentUrl(null);
                      }}
                      className="text-[11px] font-bold text-neutral-400 hover:text-white underline cursor-pointer"
                    >
                      {lang === 'fr' ? 'Retour' : 'Back'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* RENT PAYMENT FORM (LIVE GATEWAY OR DIRECT AGENCY SETTLEMENT) */
              <form onSubmit={handleLaunchOrangeMoneyPush} className="p-6 space-y-5">
                <div className="p-4 bg-orange-50 rounded-2xl border border-orange-200 space-y-2">
                  <div className="flex justify-between text-xs font-bold text-orange-950">
                    <span>{lang === 'fr' ? 'Prochain Mois Dû :' : 'Next Due Month:'}</span>
                    <span className="uppercase text-orange-700">{nextDueMonthName}</span>
                  </div>
                  <div className="flex justify-between text-xs font-bold text-orange-950">
                    <span>{lang === 'fr' ? 'Tarif Mensuel Fixe :' : 'Fixed Monthly Rate:'}</span>
                    <span>{currentTenant.rentAmount.toLocaleString()} CFA</span>
                  </div>
                </div>

                {/* Select Duration */}
                <div>
                  <label className="block text-xs font-bold text-neutral-900 mb-1.5">
                    {lang === 'fr' ? 'Nombre de Mois à Régler (Séquentiel)' : 'Number of Month(s) to Pay (Sequential)'}
                  </label>
                  <select
                    value={selectedMonthsCount}
                    onChange={(e) => setSelectedMonthsCount(Number(e.target.value))}
                    className="w-full px-3.5 py-3 text-sm border border-orange-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white text-neutral-900 font-bold"
                  >
                    {upcomingMonthsList.slice(0, 12).map((m) => (
                      <option key={m.index} value={m.index - rentPaymentsCount}>
                        {m.index - rentPaymentsCount === 1
                          ? `${m.name} (${currentTenant.rentAmount.toLocaleString()} CFA)`
                          : `${lang === 'fr' ? 'Du' : 'From'} ${nextDueMonthName} ${lang === 'fr' ? 'au' : 'to'} ${upcomingMonthsList[m.index - rentPaymentsCount - 1]?.name || m.name} (${(currentTenant.rentAmount * (m.index - rentPaymentsCount)).toLocaleString()} CFA - ${m.index - rentPaymentsCount} ${lang === 'fr' ? 'mois' : 'months'})`}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Total CFA Card */}
                <div className="p-4 bg-orange-50 rounded-2xl border border-orange-300 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-extrabold text-orange-900 block">
                      {lang === 'fr' ? 'Total à Régler' : 'Total Amount Due'}
                    </span>
                    <span className="text-2xl font-black text-orange-600 font-mono">
                      {(currentTenant.rentAmount * selectedMonthsCount).toLocaleString()} CFA
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-orange-600 text-white uppercase tracking-wider">
                      {omGatewayInfo.configured ? 'Orange Money Live' : (lang === 'fr' ? 'Règlement Agence' : 'Agency Settlement')}
                    </span>
                  </div>
                </div>

                {omGatewayInfo.configured ? (
                  <>
                    <div>
                      <label className="block text-xs font-extrabold text-neutral-900 mb-1.5">
                        {lang === 'fr' ? 'Numéro de Téléphone Orange Money' : 'Orange Money Mobile Number'}
                      </label>
                      <input
                        type="text"
                        required
                        value={payPhone}
                        onChange={(e) => setPayPhone(e.target.value)}
                        placeholder="+226 70 00 00 00"
                        className="w-full px-3.5 py-2.5 text-sm border-2 border-orange-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white text-neutral-900 font-bold font-mono"
                      />
                    </div>

                    <div className="pt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPayModalOpen(false)}
                        className="flex-1 py-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 font-bold text-xs transition-colors cursor-pointer"
                      >
                        {lang === 'fr' ? 'Annuler' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={pushStatus === 'pushing'}
                        className="flex-1 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Banknote className="w-4 h-4" />
                        <span>
                          {pushStatus === 'pushing'
                            ? (lang === 'fr' ? 'Initialisation...' : 'Initiating...')
                            : (lang === 'fr' ? 'Payer par Orange Money' : 'Pay with Orange Money')}
                        </span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-neutral-950 text-white border border-neutral-800 space-y-2 text-xs">
                      <p className="font-bold text-amber-300">
                        {lang === 'fr'
                          ? 'Règlement direct auprès de votre agence immobilière'
                          : 'Direct Settlement with Your Real Estate Agency'}
                      </p>
                      <p className="text-[11px] text-neutral-300 leading-relaxed">
                        {lang === 'fr'
                          ? 'Effectuez votre règlement auprès de votre agent (espèces, virement ou transfert mobile) afin que votre quittance numérique officielle soit émise et vérifiée.'
                          : 'Submit your payment directly to your managing agent (cash, bank transfer, or mobile transfer) so your verified official rent receipt is recorded on your ledger.'}
                      </p>
                      {assignedAgent && (
                        <div className="pt-2 border-t border-neutral-800 space-y-1 text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-neutral-400">{lang === 'fr' ? 'Agence :' : 'Agency:'}</span>
                            <span className="font-bold text-white">{assignedAgent.agency || assignedAgent.name}</span>
                          </div>
                          {assignedAgent.phone && (
                            <div className="flex justify-between">
                              <span className="text-neutral-400">{lang === 'fr' ? 'Téléphone :' : 'Phone:'}</span>
                              <span className="font-mono font-bold text-emerald-300">{assignedAgent.phone}</span>
                            </div>
                          )}
                          {assignedAgent.payoutBank?.bankName && assignedAgent.payoutBank?.accountNumber && (
                            <div className="flex justify-between">
                              <span className="text-neutral-400">{assignedAgent.payoutBank.bankName} :</span>
                              <span className="font-mono font-bold text-amber-300">{assignedAgent.payoutBank.accountNumber}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPayModalOpen(false)}
                      className="w-full py-3 rounded-xl bg-neutral-900 hover:bg-black text-white font-bold text-xs transition-colors cursor-pointer"
                    >
                      {lang === 'fr' ? 'Fermer' : 'Close'}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
