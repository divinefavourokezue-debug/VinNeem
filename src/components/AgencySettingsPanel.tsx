import React, { useState, useRef } from 'react';
import { Agent, AgencySettings, AgencyThemeColor, AgencyBannerStyle, AgencyCurrency } from '../types';
import { compressImageFile } from '../utils/imageCompressor';
import {
  Building2,
  Upload,
  Sparkles,
  Sliders,
  Check,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Compass,
  Award,
  Crown
} from 'lucide-react';

interface AgencySettingsPanelProps {
  currentAgent: Agent;
  onUpdateAgent: (updatedAgent: Agent) => void;
  onShowToast: (msg: string) => void;
  lang: 'en' | 'fr';
  activeTenantsCount: number;
  propertiesCount: number;
  totalMonthlyRent: number;
}

export const THEME_CONFIGS: Record<AgencyThemeColor, {
  name: { en: string; fr: string };
  bannerBg: string;
  bannerBorder: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  primaryBtn: string;
  activeTab: string;
  tabContainer: string;
  accentText: string;
  cardBorder: string;
  gradientClass: string;
  statCardBg: string;
  statCardBorder: string;
  swatchColor: string;
}> = {
  emerald: {
    name: { en: 'Emerald Prestige', fr: 'Émeraude Prestige' },
    bannerBg: 'bg-emerald-950',
    bannerBorder: 'border-emerald-800',
    badgeBg: 'bg-emerald-900',
    badgeText: 'text-emerald-300',
    badgeBorder: 'border-emerald-700',
    primaryBtn: 'bg-emerald-600 hover:bg-emerald-500 text-white',
    activeTab: 'bg-emerald-950 text-white shadow-xs',
    tabContainer: 'bg-emerald-100/70 border-emerald-200',
    accentText: 'text-emerald-400',
    cardBorder: 'border-emerald-200',
    gradientClass: 'bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950',
    statCardBg: 'bg-emerald-900/80',
    statCardBorder: 'border-emerald-700',
    swatchColor: '#059669'
  },
  sapphire: {
    name: { en: 'Midnight Sapphire', fr: 'Saphir Minuit' },
    bannerBg: 'bg-slate-950',
    bannerBorder: 'border-blue-900',
    badgeBg: 'bg-blue-950',
    badgeText: 'text-blue-300',
    badgeBorder: 'border-blue-800',
    primaryBtn: 'bg-blue-600 hover:bg-blue-500 text-white',
    activeTab: 'bg-blue-950 text-white shadow-xs',
    tabContainer: 'bg-blue-100/70 border-blue-200',
    accentText: 'text-blue-400',
    cardBorder: 'border-blue-200',
    gradientClass: 'bg-gradient-to-r from-slate-950 via-blue-950 to-slate-900',
    statCardBg: 'bg-blue-950/80',
    statCardBorder: 'border-blue-800',
    swatchColor: '#2563eb'
  },
  obsidian: {
    name: { en: 'Obsidian & Gold', fr: 'Obsidienne & Or' },
    bannerBg: 'bg-neutral-950',
    bannerBorder: 'border-amber-900/60',
    badgeBg: 'bg-amber-950/80',
    badgeText: 'text-amber-300',
    badgeBorder: 'border-amber-700/80',
    primaryBtn: 'bg-amber-500 hover:bg-amber-400 text-black font-extrabold',
    activeTab: 'bg-stone-900 text-amber-400 shadow-xs',
    tabContainer: 'bg-amber-100/70 border-amber-200',
    accentText: 'text-amber-400',
    cardBorder: 'border-amber-200',
    gradientClass: 'bg-gradient-to-r from-neutral-950 via-stone-900 to-neutral-950',
    statCardBg: 'bg-stone-900/90',
    statCardBorder: 'border-amber-800/60',
    swatchColor: '#d97706'
  },
  amethyst: {
    name: { en: 'Imperial Amethyst', fr: 'Améthyste Impériale' },
    bannerBg: 'bg-purple-950',
    bannerBorder: 'border-purple-800',
    badgeBg: 'bg-purple-900',
    badgeText: 'text-purple-300',
    badgeBorder: 'border-purple-700',
    primaryBtn: 'bg-purple-600 hover:bg-purple-500 text-white',
    activeTab: 'bg-purple-950 text-white shadow-xs',
    tabContainer: 'bg-purple-100/70 border-purple-200',
    accentText: 'text-purple-400',
    cardBorder: 'border-purple-200',
    gradientClass: 'bg-gradient-to-r from-purple-950 via-fuchsia-950 to-purple-900',
    statCardBg: 'bg-purple-900/80',
    statCardBorder: 'border-purple-700',
    swatchColor: '#9333ea'
  },
  crimson: {
    name: { en: 'Bordeaux Crimson', fr: 'Bordeaux Écarlate' },
    bannerBg: 'bg-rose-950',
    bannerBorder: 'border-rose-900',
    badgeBg: 'bg-rose-950',
    badgeText: 'text-rose-300',
    badgeBorder: 'border-rose-800',
    primaryBtn: 'bg-rose-600 hover:bg-rose-500 text-white',
    activeTab: 'bg-rose-950 text-white shadow-xs',
    tabContainer: 'bg-rose-100/70 border-rose-200',
    accentText: 'text-rose-400',
    cardBorder: 'border-rose-200',
    gradientClass: 'bg-gradient-to-r from-stone-950 via-rose-950 to-stone-900',
    statCardBg: 'bg-rose-950/80',
    statCardBorder: 'border-rose-800',
    swatchColor: '#e11d48'
  },
  amber: {
    name: { en: 'Warm Terracotta', fr: 'Terre Cuite & Cognac' },
    bannerBg: 'bg-orange-950',
    bannerBorder: 'border-orange-900',
    badgeBg: 'bg-orange-950',
    badgeText: 'text-orange-300',
    badgeBorder: 'border-orange-800',
    primaryBtn: 'bg-orange-600 hover:bg-orange-500 text-white',
    activeTab: 'bg-orange-950 text-white shadow-xs',
    tabContainer: 'bg-orange-100/70 border-orange-200',
    accentText: 'text-orange-400',
    cardBorder: 'border-orange-200',
    gradientClass: 'bg-gradient-to-r from-orange-950 via-amber-950 to-orange-900',
    statCardBg: 'bg-orange-900/80',
    statCardBorder: 'border-orange-800',
    swatchColor: '#ea580c'
  }
};

// Curated Luxury Logo Presets
export const LOGO_PRESETS = [
  {
    id: 'preset-tower',
    name: 'VinNeem Official Crest',
    icon: Building2,
    url: 'https://cdn.corenexis.com/f/roBbn0oStjo.png',
    badge: 'Verified Emblem'
  },
  {
    id: 'preset-glass',
    name: 'Prestige Corporate',
    icon: Award,
    url: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=300&q=80',
    badge: 'Metropolitan Group'
  },
  {
    id: 'preset-penthouse',
    name: 'Horizon Penthouse',
    icon: Crown,
    url: 'https://images.unsplash.com/photo-1560179707-f14e90ef3623?auto=format&fit=crop&w=300&q=80',
    badge: 'Architectural Vault'
  },
  {
    id: 'preset-villa',
    name: 'Sanctuary Estate',
    icon: Compass,
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=300&q=80',
    badge: 'Private Residences'
  },
  {
    id: 'preset-crest',
    name: 'Escrow Trust',
    icon: ShieldCheck,
    url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=300&q=80',
    badge: 'Escrow Secured'
  },
  {
    id: 'preset-modern',
    name: 'Apex Modernist',
    icon: Sparkles,
    url: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=300&q=80',
    badge: 'Prime Waterfront'
  }
];

export const AgencySettingsPanel: React.FC<AgencySettingsPanelProps> = ({
  currentAgent,
  onUpdateAgent,
  onShowToast,
  lang,
  activeTenantsCount,
  propertiesCount,
  totalMonthlyRent
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State initialized from agent & agencySettings
  const [agencyName, setAgencyName] = useState(currentAgent.agency || 'Vance Prestige Realty Group');
  const [agentName, setAgentName] = useState(currentAgent.name);
  const [tagline, setTagline] = useState(
    currentAgent.agencySettings?.tagline || 'High-Value Escrow & Architectural Portfolio Advisory'
  );
  const [logoUrl, setLogoUrl] = useState(currentAgent.agencySettings?.logoUrl || '');
  const [themeColor, setThemeColor] = useState<AgencyThemeColor>(
    currentAgent.agencySettings?.themeColor || 'emerald'
  );
  const [bannerStyle, setBannerStyle] = useState<AgencyBannerStyle>(
    currentAgent.agencySettings?.bannerStyle || 'gradient'
  );
  const [accentBadge, setAccentBadge] = useState(
    currentAgent.agencySettings?.accentBadge || 'Prestige Certified Brokerage'
  );
  const [currency, setCurrency] = useState<AgencyCurrency>(
    currentAgent.agencySettings?.currency || 'CFA'
  );
  const [showRevenueWidget, setShowRevenueWidget] = useState(
    currentAgent.agencySettings?.showRevenueWidget !== false
  );
  const [showQuotaWidget, setShowQuotaWidget] = useState(
    currentAgent.agencySettings?.showQuotaWidget !== false
  );
  const [showQuickProvision, setShowQuickProvision] = useState(
    currentAgent.agencySettings?.showQuickProvision !== false
  );
  const [showActivityLog, setShowActivityLog] = useState(
    currentAgent.agencySettings?.showActivityLog !== false
  );
  const [showWhatsappLead, setShowWhatsappLead] = useState(
    currentAgent.agencySettings?.showWhatsappLead !== false
  );
  const [customNotice, setCustomNotice] = useState(
    currentAgent.agencySettings?.customNotice || ''
  );
  const [supportPhone, setSupportPhone] = useState(
    currentAgent.agencySettings?.supportPhone || currentAgent.phone || '+1 (555) 234-8891'
  );
  const [officeAddress, setOfficeAddress] = useState(
    currentAgent.agencySettings?.officeAddress || '742 Fifth Avenue, Suite 1800, New York, NY'
  );
  const [receiptStamp, setReceiptStamp] = useState(
    currentAgent.agencySettings?.receiptStamp || `Official Seal · ${currentAgent.agency} Escrow Division`
  );
  const [managementFeeRate, setManagementFeeRate] = useState<number>(
    currentAgent.agencySettings?.managementFeeRate ?? 10
  );


  // Handle Logo Upload via File Reader
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImageFile(file, 400, 400, 0.85);
      setLogoUrl(compressed);
      onShowToast(
        lang === 'fr' ? 'Logo optimisé et chargé avec succès !' : 'Logo optimized and uploaded successfully!'
      );
    } catch (err) {
      console.error('Logo compression failed:', err);
      onShowToast(
        lang === 'fr' ? 'Erreur lors du traitement du logo.' : 'Failed to process logo.'
      );
    }
  };

  const handleSaveSettings = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const updatedSettings: AgencySettings = {
      logoUrl,
      tagline,
      themeColor,
      bannerStyle,
      accentBadge,
      currency,
      managementFeeRate: Number(managementFeeRate) || 10,
      showRevenueWidget,
      showQuotaWidget,
      showQuickProvision,
      showActivityLog,
      showWhatsappLead,
      customNotice,
      supportPhone,
      officeAddress,
      receiptStamp
    };

    const updatedAgent: Agent = {
      ...currentAgent,
      agency: agencyName,
      name: agentName,
      phone: supportPhone,
      agencySettings: updatedSettings
    };

    onUpdateAgent(updatedAgent);
    onShowToast(
      lang === 'fr'
        ? 'Paramètres et personnalisation de l’agence enregistrés !'
        : 'Agency customization and settings saved successfully!'
    );
  };

  const handleResetDefaults = () => {
    if (
      confirm(
        lang === 'fr'
          ? 'Réinitialiser les paramètres par défaut de l’agence ?'
          : 'Reset agency settings to default values?'
      )
    ) {
      setLogoUrl(
        'https://images.unsplash.com/photo-1560179707-f14e90ef3623?auto=format&fit=crop&w=300&q=80'
      );
      setTagline('High-Value Escrow & Architectural Portfolio Advisory');
      setThemeColor('emerald');
      setBannerStyle('gradient');
      setAccentBadge('Prestige Certified Brokerage');
      setCurrency('CFA');
      setShowRevenueWidget(true);
      setShowQuotaWidget(true);
      setShowQuickProvision(true);
      setShowActivityLog(true);
      setShowWhatsappLead(true);
      setCustomNotice('Q4 Escrow Audits in progress. Ensure tenant deposit references match bank vouchers.');
      onShowToast(
        lang === 'fr' ? 'Paramètres réinitialisés !' : 'Settings restored to defaults!'
      );
    }
  };

  const currentTheme = THEME_CONFIGS[themeColor] || THEME_CONFIGS.emerald;

  return (
    <div className="space-y-8 animate-in fade-in">
      
      {/* Top Header Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-100 text-neutral-800 text-xs font-bold uppercase tracking-wider">
            <Sliders className="w-3.5 h-3.5 text-neutral-600" />
            <span>{lang === 'fr' ? 'Configuration de Marque & Studio' : 'Brand Identity & Studio Setup'}</span>
          </div>
          <h2 className="text-2xl font-black text-neutral-900 tracking-tight">
            {lang === 'fr' ? 'Personnalisation du Tableau de Bord Agence' : 'Agency Dashboard Customization'}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 font-medium max-w-2xl">
            {lang === 'fr'
              ? 'Personnalisez le logo officiel de votre agence, les palettes de couleurs, les bannières, les indicateurs clés et l’affichage des annonces.'
              : 'Customize your official agency logo, color palette, hero banners, summary widgets, and client-facing branding.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-neutral-500" />
            <span>{lang === 'fr' ? 'Valeurs par défaut' : 'Reset Defaults'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveSettings()}
            className={`px-5 py-2.5 rounded-xl font-black text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer ${currentTheme.primaryBtn}`}
          >
            <Check className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Enregistrer les Modifications' : 'Save All Changes'}</span>
          </button>
        </div>
      </div>

      {/* Customization Controls Form */}
      <div className="max-w-4xl mx-auto space-y-6">
          
          {/* SECTION 1: LOGO & BRAND IDENTITY */}
          <div className="bg-white rounded-3xl p-6 sm:p-7 border border-neutral-200 shadow-xs space-y-6">
            <div className="flex items-center gap-2.5 pb-4 border-b border-neutral-100">
              <div className="p-2 rounded-xl bg-neutral-100 text-neutral-800">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-neutral-900 text-base">
                  {lang === 'fr' ? 'Logo & Identité Visuelle de l’Agence' : 'Agency Logo & Visual Identity'}
                </h3>
                <p className="text-xs text-neutral-500 font-medium">
                  {lang === 'fr'
                    ? 'Ajoutez le logo officiel de votre agence ou choisissez parmi les emblèmes de prestige.'
                    : 'Add your official agency logo via file upload, web URL, or choose a prestige emblem.'}
                </p>
              </div>
            </div>

            {/* Logo Upload & Preview Zone */}
            <div className="space-y-4">
              <label className="block text-xs font-bold text-neutral-900">
                {lang === 'fr' ? 'Logo Officiel de l’Agence' : 'Official Agency Logo'}
              </label>

              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 bg-neutral-50/80 rounded-2xl border border-neutral-200">
                {/* Logo Display Box */}
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-white border-2 border-neutral-300 flex items-center justify-center shrink-0 shadow-xs relative group">
                  {logoUrl ? (
                    <>
                      <img
                        src={logoUrl}
                        alt="Agency Logo"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          // Fallback on broken image
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setLogoUrl('')}
                        title={lang === 'fr' ? 'Supprimer le logo' : 'Remove logo'}
                        className="absolute top-1 right-1 p-1 bg-black/70 hover:bg-red-600 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-neutral-400 p-2 text-center">
                      <Building2 className="w-8 h-8 mb-1 text-neutral-300" />
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {lang === 'fr' ? 'Aucun logo' : 'No Logo'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Upload & Actions */}
                <div className="flex-1 space-y-3 w-full">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{lang === 'fr' ? 'Télécharger depuis l’appareil' : 'Upload from Device'}</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />

                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl('')}
                        className="px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                      >
                        {lang === 'fr' ? 'Effacer' : 'Remove'}
                      </button>
                    )}
                  </div>

                  {/* URL Input */}
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-500 mb-1">
                      {lang === 'fr' ? 'Ou collez une URL d’image web :' : 'Or paste a web image URL:'}
                    </label>
                    <input
                      type="text"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="https://example.com/agency-logo.png"
                      className="w-full px-3 py-1.5 text-xs border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                    />
                  </div>
                  <p className="text-[11px] text-neutral-400">
                    {lang === 'fr'
                      ? 'Format recommandé : PNG ou SVG carré avec fond transparent ou clair (min 200x200 px).'
                      : 'Recommended format: Square PNG, JPG or SVG (min 200x200 px).'}
                  </p>
                </div>
              </div>

              {/* Preset Logos Gallery */}
              <div className="space-y-2 pt-2">
                <span className="text-xs font-bold text-neutral-700 block">
                  {lang === 'fr' ? 'Ou choisissez un emblème de prestige pré-configuré :' : 'Or select a curated luxury emblem preset:'}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {LOGO_PRESETS.map((preset) => {
                    const isSelected = logoUrl === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setLogoUrl(preset.url);
                          onShowToast(
                            lang === 'fr'
                              ? `Emblème sélectionné : ${preset.name}`
                              : `Emblem selected: ${preset.name}`
                          );
                        }}
                        className={`p-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-neutral-900 bg-neutral-900 text-white shadow-xs'
                            : 'border-neutral-200 bg-white hover:border-neutral-400 text-neutral-800'
                        }`}
                      >
                        <div className="w-9 h-9 rounded-xl overflow-hidden shrink-0 border border-neutral-200 bg-neutral-100 flex items-center justify-center">
                          <img
                            src={preset.url}
                            alt={preset.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-bold block truncate">{preset.name}</span>
                          <span
                            className={`text-[10px] block truncate ${
                              isSelected ? 'text-neutral-300' : 'text-neutral-500'
                            }`}
                          >
                            {preset.badge}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Agency Info Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-bold text-neutral-900 mb-1">
                  {lang === 'fr' ? 'Nom Officiel de l’Agence' : 'Agency Legal Name'}
                </label>
                <input
                  type="text"
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  placeholder="e.g. Vance Prestige Realty Group"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-900 mb-1">
                  {lang === 'fr' ? 'Badge d’Accréditation' : 'Accreditation Badge Text'}
                </label>
                <input
                  type="text"
                  value={accentBadge}
                  onChange={(e) => setAccentBadge(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  placeholder="e.g. Prestige Certified Brokerage"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-neutral-900 mb-1">
                  {lang === 'fr' ? 'Slogan & Devise de l’Agence' : 'Agency Tagline & Mission Slogan'}
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  placeholder="e.g. High-Value Escrow & Architectural Portfolio Advisory"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-900 mb-1">
                  {lang === 'fr' ? 'Nom du Courtier / Mandataire' : 'Managing Agent / Principal Name'}
                </label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-900 mb-1">
                  {lang === 'fr' ? 'Ligne Téléphonique Agence / WhatsApp' : 'Agency Support & Concierge Line'}
                </label>
                <input
                  type="text"
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-neutral-900 mb-1">
                  {lang === 'fr' ? 'Adresse du Siège de l’Agence' : 'Agency Headquarters / Office Address'}
                </label>
                <input
                  type="text"
                  value={officeAddress}
                  onChange={(e) => setOfficeAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-neutral-300 rounded-xl bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                />
              </div>
            </div>
          </div>

          {/* SECTION: FRAIS DE PRESTATION DE COLLECTE (R.P.C.) */}
          <div className="bg-white rounded-3xl p-6 sm:p-7 border-2 border-emerald-300 shadow-xs space-y-5">
            <div className="flex items-center gap-2.5 pb-4 border-b border-emerald-100">
              <div className="p-2.5 rounded-2xl bg-emerald-100 text-emerald-900">
                <Sparkles className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <h3 className="font-black text-emerald-950 text-base">
                  {lang === 'fr' ? 'Pourcentage Agence (%)' : 'Agency Percentage (%)'}
                </h3>
                <p className="text-xs text-neutral-500 font-medium">
                  {lang === 'fr'
                    ? 'Définissez le pourcentage de frais de gestion / prestation conservé par l’agence sur les loyers encaissés.'
                    : 'Configure the default agency management commission percentage retained on rent payments.'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-center">
              <div>
                <label className="block text-xs font-extrabold text-emerald-950 mb-1.5">
                  {lang === 'fr' ? 'Taux de Commission Agence Par Défaut (%)' : 'Default Agency Commission Rate (%)'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={managementFeeRate}
                    onChange={(e) => setManagementFeeRate(Number(e.target.value))}
                    className="w-full pl-4 pr-12 py-3 border-2 border-emerald-300 rounded-2xl bg-emerald-50/50 text-emerald-950 font-black text-xl focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span className="absolute right-4 top-3.5 text-lg font-black text-emerald-700">%</span>
                </div>
                <p className="text-[11px] text-neutral-500 font-medium mt-1">
                  {lang === 'fr'
                    ? 'Ex: 10% (Taux standard en Afrique de l’Ouest). Modifiable au cas par cas par maison.'
                    : 'E.g. 10% (standard West African management fee). Can be overridden per house.'}
                </p>
              </div>

              {/* Explainer Box */}
              <div className="p-4 rounded-2xl bg-emerald-900 text-white space-y-2 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-300 pb-1.5 border-b border-emerald-800">
                  <span>{lang === 'fr' ? 'Aperçu Commission (' + managementFeeRate + '%)' : 'Commission Preview (' + managementFeeRate + '%)'}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-800 text-emerald-200">
                    EXEMPLE 100.000 CFA
                  </span>
                </div>
                <div className="text-xs space-y-1.5 font-medium">
                  <div className="flex justify-between text-white/80">
                    <span>{lang === 'fr' ? 'Loyer Brut Encaisse :' : 'Gross Rent Collected:'}</span>
                    <span className="font-mono font-bold text-white">100.000 CFA</span>
                  </div>
                  <div className="flex justify-between text-emerald-300 font-extrabold">
                    <span>{lang === 'fr' ? 'Gains Agence (' + managementFeeRate + '%) :' : 'Agency Percentage (' + managementFeeRate + '%):'}</span>
                    <span className="font-mono">{Math.round(100000 * (managementFeeRate / 100)).toLocaleString()} CFA</span>
                  </div>
                  <div className="flex justify-between text-emerald-200 font-black pt-1 border-t border-emerald-800/80">
                    <span>{lang === 'fr' ? 'Net pour le Propriétaire :' : 'Net Landlord Share:'}</span>
                    <span className="font-mono text-amber-300">{Math.round(100000 * (1 - managementFeeRate / 100)).toLocaleString()} CFA</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
    </div>
  );
};
