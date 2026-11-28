import React, { useState } from 'react';
import { X, PhoneCall, Send, CheckCircle2 } from 'lucide-react';
import { useI18n } from '../services/i18n';
import { storageService } from '../services/storage';
import { OnboardingInquiry } from '../types';

interface ContactAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast: (msg: string) => void;
}

export const ContactAdminModal: React.FC<ContactAdminModalProps> = ({
  isOpen,
  onClose,
  onShowToast
}) => {
  const { t, lang } = useI18n();

  const [applicantName, setApplicantName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [requestedAgency, setRequestedAgency] = useState('');
  const [estimatedListings, setEstimatedListings] = useState(3);
  const [experienceNotes, setExperienceNotes] = useState('');
  const [successSent, setSuccessSent] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newInquiry: OnboardingInquiry = {
      id: `inq-${Date.now()}`,
      applicantName,
      email,
      phone,
      requestedAgency,
      estimatedListings: Number(estimatedListings),
      experienceNotes,
      status: 'pending',
      submittedAt: new Date().toISOString()
    };

    storageService.saveInquiry(newInquiry);
    setSuccessSent(true);
    onShowToast(t('inquirySuccess'));
    setTimeout(() => {
      setSuccessSent(false);
      onClose();
    }, 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/40 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-emerald-300 overflow-hidden">
        
        {/* Top Header */}
        <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between border-b border-emerald-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-900 border border-emerald-700 rounded-xl">
              <PhoneCall className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">{t('contactAdminTitle')}</h3>
              <p className="text-[10px] text-emerald-400 uppercase font-semibold tracking-wider">
                {t('verifiedBrokerPartner')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-emerald-300 hover:text-white hover:bg-emerald-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6">
          {successSent ? (
            <div className="py-12 text-center space-y-4 animate-in zoom-in-95">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto border border-emerald-300 shadow-sm">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-xl font-bold text-emerald-950">{t('inquirySuccess')}</h4>
              <p className="text-xs text-emerald-800 max-w-sm mx-auto font-medium">
                {t('inquirySuccessDetail')}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-emerald-800 font-medium bg-emerald-50/60 p-3 rounded-2xl border border-emerald-200/80 leading-relaxed">
                {t('strictlyRegulatesNote')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {t('fullNameLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={applicantName}
                    onChange={(e) => setApplicantName(e.target.value)}
                    placeholder="Robert Sterling"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {t('emailLabel')}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="robert@realty.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Téléphone de Contact' : 'Phone Number'}
                  </label>
                  <input
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+1 (555) 000-0000"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-emerald-950 mb-1">
                    {lang === 'fr' ? 'Nom de l’Agence Souhaitée' : 'Requested Agency Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={requestedAgency}
                    onChange={(e) => setRequestedAgency(e.target.value)}
                    placeholder="Sterling Prime Realty"
                    className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Plafond d’Annonces Souhaité' : 'Estimated Listing Quota'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={estimatedListings}
                  onChange={(e) => setEstimatedListings(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-950 mb-1">
                  {lang === 'fr' ? 'Notes sur l’Expérience / Portfolio' : 'Experience & Portfolio Notes'}
                </label>
                <textarea
                  rows={3}
                  value={experienceNotes}
                  onChange={(e) => setExperienceNotes(e.target.value)}
                  placeholder={lang === 'fr' ? 'Décrivez votre expérience en gestion immobilière...' : 'Describe your real estate portfolio and background...'}
                  className="w-full px-3.5 py-2.5 text-sm border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-emerald-50/30 text-emerald-950 resize-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{lang === 'fr' ? 'Transmettre le Dossier à l’Admin' : 'Submit Onboarding Dossier'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
