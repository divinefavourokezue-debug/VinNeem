import React, { useState } from 'react';
import { Landlord, CurrentUserSession, Property } from '../types';
import { storageService, subscribeToStore } from '../services/storage';
import { Trash2, Plus, Building2, Eye, X, MapPin } from 'lucide-react';

interface LandlordManagementPanelProps {
  currentSession: CurrentUserSession;
  onShowToast: (msg: string) => void;
  lang: 'en' | 'fr';
  onRegisterProperty: (landlordId: string) => void;
  properties: Property[];
}

export const LandlordManagementPanel: React.FC<LandlordManagementPanelProps> = ({
  currentSession,
  onShowToast,
  lang,
  onRegisterProperty,
  properties
}) => {
  const currentAgent =
    currentSession.agentDetails ||
    storageService.getAgents().find((a) =>
      a.id === currentSession.id ||
      a.id === currentSession.id?.replace(/^user-/, '') ||
      (currentSession.email && a.email.toLowerCase() === currentSession.email.toLowerCase()) ||
      (currentSession.name && (a.name.toLowerCase() === currentSession.name.toLowerCase() || a.agency.toLowerCase() === currentSession.name.toLowerCase()))
    ) ||
    storageService.getAgents().find((a) => a.agency.toLowerCase().includes('asica')) ||
    storageService.getAgents()[0];

  const getFilteredLandlords = () => {
    const all = storageService.getLandlords();
    if (!currentAgent) return all;
    return all.filter((l) => l.agentId === currentAgent.id || !l.agentId);
  };

  const [landlords, setLandlords] = useState<Landlord[]>(getFilteredLandlords);

  React.useEffect(() => {
    setLandlords(getFilteredLandlords());
    const unsub = subscribeToStore(() => {
      setLandlords(getFilteredLandlords());
    });
    return () => {
      unsub();
    };
  }, [currentAgent]);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [selectedLandlordModal, setSelectedLandlordModal] = useState<Landlord | null>(null);

  const handleAddLandlord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;

    const newLandlord: Landlord = {
      id: `landlord-${Date.now()}`,
      name,
      phone,
      email,
      agentId: currentAgent ? currentAgent.id : (currentSession.id || 'default-agent'),
      createdAt: new Date().toISOString()
    };

    storageService.saveLandlord(newLandlord);
    setLandlords(prev => [...prev, newLandlord]);
    setName('');
    setPhone('');
    setEmail('');
    onShowToast(lang === 'fr' ? 'Propriétaire ajouté !' : 'Landlord added!');
  };

  const handleDeleteLandlord = (id: string) => {
    storageService.deleteLandlord(id);
    setLandlords(landlords.filter(l => l.id !== id));
    onShowToast(lang === 'fr' ? 'Propriétaire supprimé' : 'Landlord removed');
  };

  const agentProperties = currentAgent
    ? properties.filter((p) => p.agentId === currentAgent.id || !p.agentId)
    : properties;

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md">
        <h3 className="font-bold text-emerald-950 text-base mb-4">
          {lang === 'fr' ? 'Ajouter un Nouveau Propriétaire' : 'Add New Landlord'}
        </h3>
        <form onSubmit={handleAddLandlord} className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={lang === 'fr' ? 'Nom du Propriétaire' : 'Landlord Name'}
            className="md:col-span-1 px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-medium"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={lang === 'fr' ? 'Téléphone (Optionnel)' : 'Phone (Optional)'}
            className="px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-medium"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={lang === 'fr' ? 'Email (Optionnel)' : 'Email (Optional)'}
            className="px-3 py-2 text-xs border border-emerald-300 rounded-xl bg-emerald-50/30 text-emerald-950 font-medium"
          />
          <button type="submit" className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer">
            <Plus className="w-4 h-4" /> {lang === 'fr' ? 'Ajouter' : 'Add'}
          </button>
        </form>
      </div>

      <div className="bg-white p-6 rounded-3xl border border-emerald-200 shadow-md">
        <h3 className="font-bold text-emerald-950 text-base mb-4">
          {lang === 'fr' ? 'Propriétaires Enregistrés' : 'Registered Landlords'}
        </h3>
        <div className="space-y-3">
          {landlords.length === 0 ? (
            <p className="text-xs text-emerald-700 font-medium py-4 text-center">
              {lang === 'fr' ? 'Aucun propriétaire enregistré.' : 'No landlords registered yet.'}
            </p>
          ) : (
            landlords.map(l => {
              const landlordProps = agentProperties.filter(p => p.landlordId === l.id);
              return (
                <div
                  key={l.id}
                  className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-emerald-400 transition-all"
                >
                  <div className="space-y-1 cursor-pointer" onClick={() => setSelectedLandlordModal(l)}>
                    <div className="flex items-center gap-2.5">
                      <h4 className="font-extrabold text-emerald-950 text-sm">{l.name}</h4>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-900 text-[10px] font-extrabold flex items-center gap-1 shadow-2xs">
                        <Building2 className="w-3 h-3 text-emerald-700" />
                        <span>{landlordProps.length} {lang === 'fr' ? (landlordProps.length > 1 ? 'Maisons' : 'Maison') : (landlordProps.length > 1 ? 'Houses' : 'House')}</span>
                      </span>
                    </div>
                    <p className="text-xs text-emerald-700 font-medium">{l.phone || 'No phone'} · {l.email || 'No email'}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedLandlordModal(l)}
                      className="px-3 py-2 bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-300 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{lang === 'fr' ? 'Détails Maisons' : 'View Houses'}</span>
                    </button>
                    <button
                      onClick={() => onRegisterProperty(l.id)}
                      className="px-3 py-2 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-emerald-700" /> {lang === 'fr' ? 'Propriété' : 'Property'}
                    </button>
                    <button onClick={() => handleDeleteLandlord(l.id)} className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Landlord Houses Details Modal */}
      {selectedLandlordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/50 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden my-8">
            <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-bold text-base">
                    {lang === 'fr' ? `Maisons de ${selectedLandlordModal.name}` : `Houses Registered Under ${selectedLandlordModal.name}`}
                  </h3>
                  <p className="text-xs text-emerald-300 font-medium">
                    {agentProperties.filter(p => p.landlordId === selectedLandlordModal.id).length} {lang === 'fr' ? 'propriété(s) enregistrée(s)' : 'registered property(ies)'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLandlordModal(null)}
                className="p-1.5 rounded-xl text-emerald-300 hover:text-white hover:bg-emerald-900 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto bg-emerald-50/20">
              {agentProperties.filter(p => p.landlordId === selectedLandlordModal.id).length === 0 ? (
                <div className="text-center py-10 space-y-3">
                  <Building2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <p className="text-sm font-bold text-emerald-950">
                    {lang === 'fr' ? 'Aucune maison enregistrée sous ce propriétaire' : 'No houses registered under this landlord yet'}
                  </p>
                  <button
                    onClick={() => {
                      setSelectedLandlordModal(null);
                      onRegisterProperty(selectedLandlordModal.id);
                    }}
                    className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-xs hover:bg-emerald-500 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Ajouter une propriété maintenant' : 'Add property now'}</span>
                  </button>
                </div>
              ) : (
                agentProperties
                  .filter(p => p.landlordId === selectedLandlordModal.id)
                  .map(prop => (
                    <div key={prop.id} className="bg-white rounded-2xl border border-emerald-200 overflow-hidden shadow-sm p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="bg-amber-400 text-emerald-950 px-2.5 py-0.5 rounded-full text-xs font-mono font-black shadow-2xs">
                              {prop.mId || prop.title.match(/^M\d+/i)?.[0] || 'M1'}
                            </span>
                            <h4 className="font-extrabold text-emerald-950 text-base">{prop.title}</h4>
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>{prop.location}</span>
                          </div>
                        </div>

                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          prop.status === 'available' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'
                        }`}>
                          {prop.status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-emerald-100 text-xs text-emerald-900 font-medium">
                        <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-200">
                          <span className="text-[10px] text-emerald-700 block">{lang === 'fr' ? 'Type' : 'Type'}</span>
                          <span className="font-bold uppercase">{prop.type}</span>
                        </div>
                        <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-200">
                          <span className="text-[10px] text-emerald-700 block">{lang === 'fr' ? 'Loyer de base' : 'Base Rent'}</span>
                          <span className="font-bold">{prop.price.toLocaleString()} CFA</span>
                        </div>
                        <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-200">
                          <span className="text-[10px] text-emerald-700 block">{lang === 'fr' ? 'Chambres / Bains' : 'Beds / Baths'}</span>
                          <span className="font-bold">{prop.bedrooms} Bed · {prop.bathrooms} Bath</span>
                        </div>
                        <div className="bg-emerald-50/60 p-2 rounded-xl border border-emerald-200">
                          <span className="text-[10px] text-emerald-700 block">{lang === 'fr' ? 'Portes / Unités' : 'Units'}</span>
                          <span className="font-bold">{prop.units?.length || 1} {lang === 'fr' ? 'Porte(s)' : 'Door(s)'}</span>
                        </div>
                      </div>

                      {prop.units && prop.units.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <span className="text-[11px] font-bold text-emerald-900 block">
                            {lang === 'fr' ? 'Identification détaillée des portes :' : 'Detailed Unit Identifiers:'}
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {prop.units.map(u => (
                              <div key={u.id} className="p-2 rounded-xl bg-emerald-50/40 border border-emerald-200 flex items-center justify-between text-[11px]">
                                <span className="font-mono font-bold text-emerald-950">{u.doorCode} - {u.doorNumber}</span>
                                <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase ${u.status === 'available' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                                  {u.status === 'available' ? (lang === 'fr' ? 'Dispo' : 'Avail') : (u.tenantName || 'Loué')}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))
              )}
            </div>

            <div className="px-6 py-4 bg-white border-t border-emerald-200 flex items-center justify-end">
              <button
                onClick={() => setSelectedLandlordModal(null)}
                className="px-4 py-2 bg-emerald-950 hover:bg-black text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                {lang === 'fr' ? 'Fermer' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
