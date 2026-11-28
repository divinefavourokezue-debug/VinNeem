import React from 'react';
import { Property } from '../types';
import { storageService } from '../services/storage';
import { X, MapPin, ShieldCheck, PhoneCall } from 'lucide-react';
import { useI18n } from '../services/i18n';
import { sanitizeUrl } from '../utils/security';

interface PropertyDetailModalProps {
  property: Property | null;
  onClose: () => void;
  onOpenContactAdmin: () => void;
}

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  property,
  onClose,
  onOpenContactAdmin
}) => {
  const { t, lang } = useI18n();

  if (!property) return null;

  const safeImageUrl = sanitizeUrl(
    property.imageUrl,
    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80'
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden my-8">
        
        {/* Top Image Banner */}
        <div className="relative h-72 sm:h-80 bg-emerald-950">
          <img
            src={safeImageUrl}
            alt={property.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/95 via-emerald-950/30 to-transparent" />
          
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-2xl bg-white/80 hover:bg-white text-emerald-950 transition-colors shadow-lg"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-6 left-6 right-6 space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-800/80 border border-emerald-600 text-emerald-200 text-xs font-bold uppercase tracking-wider backdrop-blur-sm">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t('heldInEscrowNote')}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              {property.title}
            </h2>
            <div className="flex items-center gap-2 text-emerald-200 text-xs font-semibold">
              <MapPin className="w-4 h-4 text-emerald-400" />
              <span>{property.location}</span>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-emerald-50 rounded-2xl border border-emerald-200">
            <div>
              <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider block">
                {lang === 'fr' ? 'Loyer Mensuel' : 'Monthly Rent'}
              </span>
              {property.price > 0 ? (
                <span className="text-2xl font-extrabold text-emerald-950">
                  {property.price.toLocaleString()} CFA <span className="text-xs font-semibold text-emerald-700">{lang === 'fr' ? '/mois' : '/mo'}</span>
                </span>
              ) : property.units && property.units.length > 0 ? (
                (() => {
                  const prices = property.units.map(u => u.price).filter(p => p > 0);
                  if (prices.length === 0) {
                    return <span className="text-lg font-bold text-emerald-950">{property.units.length} {lang === 'fr' ? 'Portes' : 'Doors'}</span>;
                  }
                  const min = Math.min(...prices);
                  const max = Math.max(...prices);
                  return (
                    <span className="text-2xl font-extrabold text-emerald-950">
                      {min === max ? `${min.toLocaleString()} CFA` : `${min.toLocaleString()} - ${max.toLocaleString()} CFA`}{' '}
                      <span className="text-xs font-semibold text-emerald-700">{lang === 'fr' ? '/mois' : '/mo'}</span>
                    </span>
                  );
                })()
              ) : (
                <span className="text-lg font-extrabold text-emerald-950">
                  {lang === 'fr' ? 'Selon porte' : 'Per door'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  onClose();
                  onOpenContactAdmin();
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors shadow-xs flex items-center gap-2"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{t('contactAdminBtn')}</span>
              </button>
            </div>
          </div>


          {/* Sub-Doors / Units Breakdown */}
          {property.units && property.units.length > 0 && (
            <div className="space-y-3 p-4 bg-emerald-50/80 rounded-2xl border border-emerald-200">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h4 className="font-extrabold text-emerald-950 text-sm flex items-center gap-1.5">
                  <span>🚪</span>
                  <span>{lang === 'fr' ? 'Portes & Logements Disponibles' : 'Doors & Available Units'}</span>
                </h4>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-emerald-800 bg-white border border-emerald-300 px-2.5 py-1 rounded-full font-mono shadow-2xs">
                    {property.units.filter(u => u.status === 'available').length} / {property.units.length} {lang === 'fr' ? 'disponibles' : 'available'}
                  </span>
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 active:bg-red-200 border border-red-200 rounded-xl transition-all shadow-2xs cursor-pointer"
                    title={lang === 'fr' ? 'Fermer / Quitter' : 'Exit / Close'}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? 'Quitter' : 'Exit'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {property.units.map((u) => (
                  <div key={u.id} className="p-3 bg-white rounded-xl border border-emerald-200 flex items-center justify-between text-xs">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-emerald-950">{u.doorNumber}</span>
                        <span className="font-mono text-[10px] text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                          {u.doorCode}
                        </span>
                      </div>
                      {u.type && <span className="text-[11px] text-emerald-700 font-medium">{u.type}</span>}
                    </div>

                    <div className="text-right">
                      <span className="font-black text-emerald-950 block">{u.price.toLocaleString()} CFA{lang === 'fr' ? '/mois' : '/mo'}</span>
                      <span className={`text-[10px] font-bold uppercase ${u.status === 'available' ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {u.status === 'available' ? (lang === 'fr' ? '● Disponible' : '● Available') : (lang === 'fr' ? 'Occupé / Loué' : 'Occupied / Rented')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="space-y-2">
            <h4 className="font-bold text-emerald-950 text-sm">
              {lang === 'fr' ? 'Description de la Résidence' : 'Residence Description'}
            </h4>
            <p className="text-xs text-emerald-800 font-medium leading-relaxed">
              {property.description}
            </p>
          </div>

          {/* Managing Agent & Agency Branding */}
          {(() => {
            const agent = storageService.getAgents().find((a) => a.id === property.agentId);
            const agencySettings = agent?.agencySettings;
            const logo = agencySettings?.logoUrl;
            const agencyTitle = agent?.agency || 'VinNeem Verified Agency';

            return (
              <div className="pt-4 border-t border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-emerald-950/10 border border-emerald-200 shrink-0 flex items-center justify-center">
                    {logo ? (
                      <img src={logo} alt={agencyTitle} className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-bold text-emerald-800 text-xs">{property.agentName.charAt(0)}</span>
                    )}
                  </div>
                  <div>
                    <h5 className="font-extrabold text-emerald-950 text-sm leading-tight">
                      {agencyTitle}
                    </h5>
                    <p className="text-[11px] text-emerald-700">
                      {lang === 'fr' ? 'Mandataire :' : 'Managing Principal:'} <span className="font-semibold text-emerald-900">{property.agentName}</span>
                      {agencySettings?.accentBadge && (
                        <> · <span className="text-emerald-800 font-bold">{agencySettings.accentBadge}</span></>
                      )}
                    </p>
                  </div>
                </div>

                {agencySettings?.supportPhone && agencySettings?.showWhatsappLead !== false && (
                  <a
                    href={`https://wa.me/${agencySettings.supportPhone.replace(/[^0-9]/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-colors shrink-0"
                  >
                    <span>{lang === 'fr' ? 'WhatsApp Agence' : 'Agency WhatsApp'}</span>
                  </a>
                )}
              </div>
            );
          })()}

          {/* Modal Footer Exit Action */}
          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 active:bg-gray-300 text-gray-700 font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 border border-gray-300 shadow-2xs cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Fermer / Quitter' : 'Exit / Close'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
