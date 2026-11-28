import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  User,
  Phone,
  Mail,
  Building2,
  KeyRound,
  Lock,
  RefreshCw,
  Check,
  Copy,
  Eye,
  EyeOff,
  Save,
  AlertCircle
} from 'lucide-react';
import { Tenant, Property } from '../types';
import { useI18n } from '../services/i18n';
import { storageService } from '../services/storage';
import { isPasswordHashed } from '../utils/security';

interface EditTenantModalProps {
  isOpen: boolean;
  tenant: Tenant | null;
  properties: Property[];
  onClose: () => void;
  onSave: (updatedTenant: Tenant) => Promise<void> | void;
}

export const EditTenantModal: React.FC<EditTenantModalProps> = ({
  isOpen,
  tenant,
  properties,
  onClose,
  onSave,
}) => {
  const { lang } = useI18n();

  // Form states initialized from tenant
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [secondaryPhone, setSecondaryPhone] = useState('');
  const [scPhone, setScPhone] = useState('');
  const [rentCaution, setRentCaution] = useState<number>(0);
  const [oneaCaution, setOneaCaution] = useState<number>(0);
  const [cautionCollectionDate, setCautionCollectionDate] = useState('');
  const [email, setEmail] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [leaseYear, setLeaseYear] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [doorNumber, setDoorNumber] = useState('');
  const [rentAmount, setRentAmount] = useState<number>(0);
  const [status, setStatus] = useState<Tenant['status']>('active');
  const [tenantCode, setTenantCode] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state whenever active tenant changes or modal opens
  useEffect(() => {
    if (tenant) {
      setName(tenant.name || '');
      setPhone(tenant.phone || '');
      setSecondaryPhone(tenant.secondaryPhone || '');
      setScPhone(tenant.scPhone || '');
      setRentCaution(tenant.rentCaution ? Number(tenant.rentCaution) : 0);
      setOneaCaution(tenant.oneaCaution ? Number(tenant.oneaCaution) : 0);
      setCautionCollectionDate(tenant.cautionCollectionDate || tenant.startDate || '');
      setEmail(tenant.email || '');
      setStartDate(tenant.startDate || '');
      setEndDate(tenant.endDate || '');
      setLeaseYear(tenant.year ? String(tenant.year) : (tenant.startDate ? tenant.startDate.slice(0, 4) : '2026'));
      setPropertyTitle(tenant.propertyTitle || '');
      setDoorNumber(tenant.doorNumber || '');
      setRentAmount(Number(tenant.rentAmount) || Number(tenant.monthlyRpcFee) || 0);
      setStatus(tenant.status || 'active');
      setTenantCode(tenant.tenantCode || '');
      setTempPassword(isPasswordHashed(tenant.tempPassword) ? '' : (tenant.tempPassword || ''));
      setShowPassword(false);
      setErrorMsg(null);
    }
  }, [tenant, isOpen]);

  if (!isOpen || !tenant) return null;

  const currentProperty = properties.find((p) => p.title === propertyTitle);
  const availableUnits = currentProperty?.units || [];

  const handleCopy = (text: string, field: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const generateNewPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setTempPassword(code);
  };

  const generateNewCode = () => {
    const num = Math.floor(100000 + Math.random() * 900000);
    setTenantCode(`TNT-${num}`);
  };

  // Helper to set end date to exactly 1 year from the start date
  const handleSetOneYearLease = () => {
    if (!startDate) return;
    try {
      const d = new Date(startDate);
      d.setFullYear(d.getFullYear() + 1);
      setEndDate(d.toISOString().split('T')[0]);
    } catch {
      // ignore
    }
  };

  // Helper to quickly pick Today or 1st of month
  const handleQuickStartDate = (type: 'today' | 'firstOfThisMonth' | 'firstOfNextMonth') => {
    const now = new Date();
    let target = new Date();
    if (type === 'today') {
      target = now;
    } else if (type === 'firstOfThisMonth') {
      target = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (type === 'firstOfNextMonth') {
      target = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    }

    const iso = target.toISOString().split('T')[0];
    setStartDate(iso);
    setLeaseYear(String(target.getFullYear()));

    // Also auto-adjust end date to 1 year later
    const end = new Date(target);
    end.setFullYear(end.getFullYear() + 1);
    setEndDate(end.toISOString().split('T')[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg(lang === 'fr' ? 'Le nom du résident est obligatoire.' : 'Resident name is required.');
      return;
    }

    if (!startDate) {
      setErrorMsg(lang === 'fr' ? 'La date d’entrée est obligatoire.' : 'Move-in / Entry date is required.');
      return;
    }

    setIsSaving(true);
    try {
      // Calculate end date fallback if blank
      let finalEndDate = endDate;
      if (!finalEndDate && startDate) {
        const d = new Date(startDate);
        d.setFullYear(d.getFullYear() + 1);
        finalEndDate = d.toISOString().split('T')[0];
      }

      const matchedProp = properties.find((p) => p.title === (propertyTitle || tenant.propertyTitle));
      if (matchedProp?.units && matchedProp.units.length > 0) {
        const chosenUnit = matchedProp.units.find(
          (u) => u.doorNumber === doorNumber || u.doorCode === doorNumber
        );
        if (
          chosenUnit &&
          chosenUnit.status === 'rented' &&
          chosenUnit.tenantId &&
          chosenUnit.tenantId !== tenant.id
        ) {
          setErrorMsg(
            lang === 'fr'
              ? `La porte ${chosenUnit.doorNumber} est déjà occupée par ${chosenUnit.tenantName || 'un autre résident'}.`
              : `Door ${chosenUnit.doorNumber} is already occupied by ${chosenUnit.tenantName || 'another resident'}.`
          );
          setIsSaving(false);
          return;
        }
      }

      const updatedTenant: Tenant = {
        ...tenant,
        name: cleanName,
        email: email.trim() || tenant.email,
        phone: phone.trim() || tenant.phone,
        secondaryPhone: secondaryPhone.trim() || undefined,
        scPhone: scPhone.trim() || undefined,
        propertyId: matchedProp?.id || tenant.propertyId,
        landlordId: matchedProp?.landlordId || tenant.landlordId,
        rentCaution: Number(rentCaution) || 0,
        oneaCaution: Number(oneaCaution) || 0,
        cautionCollectionDate: cautionCollectionDate || startDate,
        startDate: startDate,
        endDate: finalEndDate,
        year: leaseYear || (startDate ? startDate.slice(0, 4) : tenant.year || '2026'),
        propertyTitle: propertyTitle || tenant.propertyTitle,
        doorNumber: doorNumber || tenant.doorNumber,
        rentAmount: Number(rentAmount) || 0,
        monthlyRpcFee: Number(rentAmount) || 0,
        status: status,
        tenantCode: tenantCode || tenant.tenantCode,
        tempPassword: tempPassword.trim() || tenant.tempPassword,
      };

      await onSave(updatedTenant);

      storageService.recordActivity({
        actionType: 'tenant_updated',
        title: lang === 'fr' ? `Dossier Résident Modifié : ${cleanName}` : `Resident Record Updated: ${cleanName}`,
        description: `${propertyTitle || tenant.propertyTitle} · ${doorNumber || tenant.doorNumber || 'Porte'} (Entrée: ${startDate})`,
        actorRole: 'agent',
        actorName: 'Agent',
        agentId: tenant.agentId,
        tenantId: tenant.id,
        tenantName: cleanName,
        tenantCode: tenantCode || tenant.tenantCode,
        propertyTitle: propertyTitle || tenant.propertyTitle,
        doorNumber: doorNumber || tenant.doorNumber,
        badge: tenantCode || tenant.tenantCode
      });

      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || (lang === 'fr' ? 'Erreur lors de la mise à jour.' : 'Error while updating.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-emerald-200 relative animate-in zoom-in-95 duration-200 overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-emerald-100 flex items-center justify-between bg-gradient-to-r from-emerald-900 to-[#02281a] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/10 text-emerald-300">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg leading-tight">
                {lang === 'fr' ? 'Modifier les Infos du Résident' : 'Edit Resident Tenant Info'}
              </h3>
              <p className="text-[11px] text-emerald-200/90 font-medium">
                {tenant.name} · {tenant.tenantCode}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-emerald-200 hover:text-white transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 sm:p-6 space-y-5 text-emerald-950 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* SECTION 1: CRITICAL LEASE DATES (Date of Entry & End Date) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/70 border-2 border-emerald-300/80 space-y-3.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-950">
                <Calendar className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-black uppercase tracking-wider">
                  {lang === 'fr' ? '📅 Date d’Entrée & Période du Bail (Editable)' : '📅 Move-in Date & Lease Period (Editable)'}
                </span>
              </div>
              <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-200/70 px-2 py-0.5 rounded-md">
                {lang === 'fr' ? 'Synchronisé sans perte' : 'Flawless Sync'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Date of Entry */}
              <div>
                <label className="block text-xs font-extrabold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Date d’entrée dans les lieux *' : 'Move-in / Entry Date *'}
                </label>
                <div className="relative">
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStartDate(val);
                      if (val) {
                        setLeaseYear(val.slice(0, 4));
                        // Auto-adjust end date + 1 year if empty or user wants
                        if (!endDate) {
                          const d = new Date(val);
                          d.setFullYear(d.getFullYear() + 1);
                          setEndDate(d.toISOString().split('T')[0]);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-xs font-bold border-2 border-emerald-400 rounded-xl bg-white text-emerald-950 focus:ring-2 focus:ring-emerald-600 shadow-2xs"
                  />
                </div>
                {/* Quick Date Presets */}
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => handleQuickStartDate('today')}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    {lang === 'fr' ? "Aujourd'hui" : 'Today'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickStartDate('firstOfThisMonth')}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    {lang === 'fr' ? '1er de ce mois' : '1st of this month'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickStartDate('firstOfNextMonth')}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    {lang === 'fr' ? '1er mois prochain' : '1st of next month'}
                  </button>
                </div>
              </div>

              {/* End of Lease Date */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-extrabold text-emerald-950">
                    {lang === 'fr' ? 'Date d’expiration du bail' : 'Lease Expiry Date'}
                  </label>
                  <button
                    type="button"
                    onClick={handleSetOneYearLease}
                    className="text-[10px] font-extrabold text-emerald-700 hover:text-emerald-950 underline cursor-pointer"
                  >
                    {lang === 'fr' ? '+1 An auto' : '+1 Year auto'}
                  </button>
                </div>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-white text-emerald-950 focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                />
                <p className="text-[10px] text-emerald-700 font-medium mt-1">
                  {lang === 'fr' ? 'Généralement 1 an après la date d’entrée.' : 'Typically 1 year after the move-in date.'}
                </p>
              </div>
            </div>

            {/* Year & Status */}
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-emerald-200/60">
              <div>
                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Année de Référence (Bail)' : 'Reference Year'}
                </label>
                <input
                  type="text"
                  value={leaseYear}
                  onChange={(e) => setLeaseYear(e.target.value)}
                  placeholder="2026"
                  className="w-full px-3 py-1.5 text-xs font-bold border border-emerald-300 rounded-xl bg-white text-emerald-950 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Statut du Résident' : 'Resident Status'}
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as Tenant['status'])}
                  className="w-full px-3 py-1.5 text-xs font-bold border border-emerald-300 rounded-xl bg-white text-emerald-950"
                >
                  <option value="active">{lang === 'fr' ? '✅ Actif' : '✅ Active'}</option>
                  <option value="pending">{lang === 'fr' ? '⏳ En Attente' : '⏳ Pending'}</option>
                  <option value="suspended">{lang === 'fr' ? '⛔ Suspendu' : '⛔ Suspended'}</option>
                </select>
              </div>
            </div>
          </div>

          {/* SECTION 2: RESIDENT IDENTITY & CONTACT */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-emerald-700" />
              <span>{lang === 'fr' ? 'Identité & Coordonnées du Résident' : 'Resident Identity & Contact'}</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Nom complet *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Téléphone Principal / WhatsApp *' : 'Primary Phone / WhatsApp *'}
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? '2ème Téléphone' : 'Second Phone Number'}
                </label>
                <input
                  type="text"
                  value={secondaryPhone}
                  onChange={(e) => setSecondaryPhone(e.target.value)}
                  placeholder="+226 76 00 00 00"
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Téléphone S.C (Sous-couvert)' : 'Phone Number S.C (Sous-couvert)'}
                </label>
                <input
                  type="text"
                  value={scPhone}
                  onChange={(e) => setScPhone(e.target.value)}
                  placeholder="+226 78 00 00 00"
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-emerald-950 mb-1">
                {lang === 'fr' ? 'Email de Connexion' : 'Login Email'}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* SECTION 3: ASSIGNED PROPERTY & DOOR UNIT & RENT */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>{lang === 'fr' ? 'Propriété & Porte Attribuée' : 'Assigned House & Door Unit'}</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Maison / Propriété' : 'Property'}
                </label>
                <select
                  value={propertyTitle}
                  onChange={(e) => {
                    const sel = e.target.value;
                    setPropertyTitle(sel);
                    const matched = properties.find((p) => p.title === sel);
                    if (matched?.units && matched.units.length > 0) {
                      const avail = matched.units.find((u) => u.status === 'available') || matched.units[0];
                      setDoorNumber(avail.doorNumber);
                      setRentAmount(avail.price);
                    } else if (matched) {
                      setRentAmount(matched.price);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950"
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.title}>
                      {p.title} ({p.location})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Porte / Sous-logement #' : 'Door / Sub-unit #'}
                </label>
                {availableUnits.length > 0 ? (
                  <select
                    value={doorNumber}
                    onChange={(e) => {
                      const selDoor = e.target.value;
                      setDoorNumber(selDoor);
                      const matchedU = availableUnits.find((u) => u.doorNumber === selDoor || u.doorCode === selDoor);
                      if (matchedU) {
                        setRentAmount(matchedU.price);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950"
                  >
                    {availableUnits.map((u) => {
                      const isCurrent =
                        (u.tenantId && u.tenantId === tenant.id) ||
                        (!u.tenantId && u.doorNumber === tenant.doorNumber && propertyTitle === tenant.propertyTitle);
                      const isOccupiedByOther = u.status === 'rented' && !isCurrent;
                      return (
                        <option key={u.id} value={u.doorNumber} disabled={isOccupiedByOther}>
                          {u.doorNumber} ({u.doorCode}) · {u.price.toLocaleString()} CFA{' '}
                          {isCurrent
                            ? (lang === 'fr' ? '[Actuelle]' : '[Current]')
                            : isOccupiedByOther
                            ? `❌ [${lang === 'fr' ? 'Occupée' : 'Occupied'}${u.tenantName ? `: ${u.tenantName}` : ''}]`
                            : `✅ [${lang === 'fr' ? 'Dispo' : 'Avail'}]`}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={doorNumber}
                    onChange={(e) => setDoorNumber(e.target.value)}
                    placeholder="Porte 1"
                    className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Loyer Mensuel (CFA)' : 'Monthly Rent (CFA)'}
                </label>
                <input
                  type="number"
                  value={rentAmount}
                  onChange={(e) => setRentAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Date de collecte caution' : 'Caution Date'}
                </label>
                <input
                  type="date"
                  value={cautionCollectionDate}
                  onChange={(e) => setCautionCollectionDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Caution loyer (CFA)' : 'Rent Caution (CFA)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={rentCaution || ''}
                  onChange={(e) => setRentCaution(Number(e.target.value))}
                  placeholder="Ex: 70000"
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Caution eau (ONEA) (CFA)' : 'Water Caution (CFA)'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={oneaCaution || ''}
                  onChange={(e) => setOneaCaution(Number(e.target.value))}
                  placeholder="Ex: 25000"
                  className="w-full px-3 py-2 text-xs font-bold border border-emerald-300 rounded-xl bg-emerald-50/20 text-emerald-950 font-mono"
                />
              </div>
            </div>
          </div>

          {/* SECTION 4: RESIDENT CREDENTIALS (CODE & PASSWORD) */}
          <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-neutral-800 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-neutral-600" />
                <span>{lang === 'fr' ? 'Code d’Accès & Mot de Passe' : 'Security Credentials'}</span>
              </span>
              <span className="text-[10px] text-neutral-500">
                {lang === 'fr' ? 'Préservés ou modifiables' : 'Preserved or Regenerated'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Resident Code */}
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 mb-1">
                  {lang === 'fr' ? 'Code Client' : 'Resident Code'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={tenantCode}
                    onChange={(e) => setTenantCode(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono font-bold border border-neutral-300 rounded-lg bg-white text-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(tenantCode, 'code')}
                    className="p-1.5 rounded-lg border border-neutral-300 hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                    title="Copy code"
                  >
                    {copiedField === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={generateNewCode}
                    className="p-1.5 rounded-lg bg-neutral-200 hover:bg-neutral-300 text-neutral-800 cursor-pointer"
                    title="Regenerate code"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Password */}
              <div>
                <label className="block text-[11px] font-bold text-neutral-700 mb-1">
                  {lang === 'fr' ? 'Mot de passe' : 'Password'}
                  {isPasswordHashed(tenant.tempPassword) && (
                    <span className="ml-1.5 text-[10px] font-semibold text-emerald-700">
                      ({lang === 'fr' ? '🔒 Chiffré' : '🔒 Encrypted'})
                    </span>
                  )}
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={tempPassword}
                      onChange={(e) => setTempPassword(e.target.value)}
                      placeholder={
                        isPasswordHashed(tenant.tempPassword)
                          ? (lang === 'fr' ? 'Laisser vide pour conserver' : 'Leave blank to keep current')
                          : ''
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-bold border border-neutral-300 rounded-lg bg-white text-neutral-900 pr-8"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(tempPassword, 'pass')}
                    className="p-1.5 rounded-lg border border-neutral-300 hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                    title="Copy password"
                  >
                    {copiedField === 'pass' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={generateNewPassword}
                    className="p-1.5 rounded-lg bg-neutral-200 hover:bg-neutral-300 text-neutral-800 cursor-pointer"
                    title="Regenerate password"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-emerald-100 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-700 text-xs font-bold transition-colors cursor-pointer"
            >
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{lang === 'fr' ? 'Enregistrement...' : 'Saving...'}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{lang === 'fr' ? 'Enregistrer les Modifications' : 'Save Changes'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
