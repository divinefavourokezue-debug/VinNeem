import React, { useState } from 'react';
import { Property, CurrentUserSession } from '../types';
import { storageService } from '../services/storage';
import { Building2, Search, MapPin, ArrowRight, ShieldCheck, Tag, ArrowLeft, MessageCircle } from 'lucide-react';
import { useI18n } from '../services/i18n';

interface PropertyDirectoryProps {
  properties: Property[];
  currentSession: CurrentUserSession | null;
  onSelectProperty: (property: Property) => void;
  onOpenContactAdmin: () => void;
  onNavigateHome?: () => void;
}

export const PropertyDirectory: React.FC<PropertyDirectoryProps> = ({
  properties,
  currentSession,
  onSelectProperty,
  onOpenContactAdmin,
  onNavigateHome
}) => {
  const { t, lang } = useI18n();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');

  const filteredProperties = properties.filter((p) => {
    const matchesSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.location.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = selectedType === 'all' || p.type === selectedType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="w-full px-4 sm:px-6 py-10 space-y-8 animate-in fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {t('directoryTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-emerald-200 font-medium mt-1">
            {t('featuredPropertiesSubtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {onNavigateHome && (
            <button
              onClick={onNavigateHome}
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-neutral-100 text-black font-extrabold text-xs border-2 border-black transition-colors shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-black" />
              <span>{lang === 'fr' ? "Retour à l'Accueil" : 'Back to Home'}</span>
            </button>
          )}
          <button
            onClick={onOpenContactAdmin}
            className="px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors shadow-xs flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            <span>{t('contactAdminBtn')}</span>
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-[#059669] p-4 rounded-2xl border-2 border-black shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-emerald-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={lang === 'fr' ? 'Rechercher par titre ou emplacement...' : 'Search by title or location...'}
            className="w-full pl-10 pr-4 py-2 text-sm border-2 border-black rounded-xl focus:outline-none focus:ring-2 focus:ring-white bg-emerald-950 text-white placeholder:text-emerald-300 font-medium"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: lang === 'fr' ? 'Tous' : 'All Types' },
            { id: 'villa', label: lang === 'fr' ? 'Villa' : 'Villa' },
            { id: 'duplex', label: lang === 'fr' ? 'Duplex / R+1' : 'Duplex / R+1' },
            { id: 'apartment', label: lang === 'fr' ? 'Appartement' : 'Apartment' },
            { id: 'celibatorium', label: lang === 'fr' ? 'Célibatorium' : 'Célibatorium' },
            { id: 'studio', label: lang === 'fr' ? 'Studio' : 'Studio' },
            { id: 'penthouse', label: lang === 'fr' ? 'Penthouse' : 'Penthouse' },
            { id: 'commercial', label: lang === 'fr' ? 'Commercial' : 'Commercial' },
            { id: 'ecological', label: lang === 'fr' ? 'Écologique (BTC)' : 'Eco (BTC)' },
          ].map((typeObj) => (
            <button
              key={typeObj.id}
              onClick={() => setSelectedType(typeObj.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all whitespace-nowrap border-2 border-black ${
                selectedType === typeObj.id
                  ? 'bg-black text-white shadow-xs'
                  : 'bg-emerald-900/90 text-white hover:bg-emerald-950'
              }`}
            >
              {typeObj.label}
            </button>
          ))}
        </div>
      </div>

      {/* Property Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProperties.map((prop) => {
          const propAgent = storageService.getAgents().find((a) => a.id === prop.agentId);

          return (
            <div
              key={prop.id}
              className="bg-[#059669] rounded-3xl overflow-hidden border-2 border-black shadow-md hover:shadow-2xl transition-all flex flex-col justify-between group"
            >
              <div>
                <div className="relative h-56 overflow-hidden bg-emerald-950 border-b-2 border-black">
                  <img
                    src={prop.imageUrl}
                    alt={prop.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  {prop.units && prop.units.length > 0 && (
                    <div className="absolute bottom-2.5 left-2.5 bg-black/85 backdrop-blur-md text-emerald-300 border border-emerald-500/60 px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 shadow-xs">
                      <span>🚪 {prop.units.length} {lang === 'fr' ? 'Portes' : 'Units'}</span>
                      <span className="text-white">({prop.units.filter(u => u.status === 'available').length} {lang === 'fr' ? 'dispo' : 'avail'})</span>
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-emerald-100 font-bold">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span className="truncate">{prop.location}</span>
                    </div>
                    {propAgent && (
                      <span className="text-[10px] text-emerald-200 font-medium shrink-0 bg-emerald-950/60 px-2 py-0.5 rounded-md">
                        {propAgent.name}
                      </span>
                    )}
                  </div>

                <h3 className="font-extrabold text-lg text-white group-hover:text-emerald-100 transition-colors">
                  {prop.title}
                </h3>

                <p className="text-xs text-white/95 line-clamp-2 font-medium leading-relaxed">
                  {prop.description}
                </p>


              </div>
            </div>

            <div className="p-5 pt-0">
              <button
                onClick={() => onSelectProperty(prop)}
                className="w-full py-2.5 px-4 bg-emerald-950 hover:bg-black text-white font-black text-xs rounded-xl border-2 border-black transition-colors flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span>{lang === 'fr' ? 'Voir Détails & Séquestre' : 'View Details & Escrow'}</span>
                <ArrowRight className="w-4 h-4 text-emerald-400" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
    </div>
  );
};
