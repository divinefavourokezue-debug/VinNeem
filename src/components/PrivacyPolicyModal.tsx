import React, { useState } from 'react';
import { useI18n } from '../services/i18n';
import { X, ShieldCheck, Lock, FileText, CheckCircle2, Building2, UserCheck, KeyRound, ArrowRight } from 'lucide-react';

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({ isOpen, onClose }) => {
  const { lang, setLang } = useI18n();
  const [activeSection, setActiveSection] = useState<'all' | 'overview' | 'roles' | 'data' | 'security' | 'rights'>('all');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-3xl shadow-2xl border border-gray-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden text-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 sm:px-8 border-b border-gray-200 flex items-center justify-between bg-neutral-50/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-black text-white flex items-center justify-center font-bold shadow-sm">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-black tracking-tight">
                {lang === 'fr' ? 'Politique de Confidentialité VinNeem' : 'VinNeem Privacy Policy'}
              </h2>
              <p className="text-xs text-gray-500 font-medium">
                {lang === 'fr' 
                  ? 'Gouvernance des données, protection de la vie privée & architecture de séquestre' 
                  : 'Data governance, privacy protection & escrow custody architecture'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Lang switch */}
            <button
              onClick={() => setLang(lang === 'en' ? 'fr' : 'en')}
              className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-800 hover:bg-gray-100 transition-colors shadow-2xs"
            >
              {lang === 'en' ? 'FR' : 'EN'}
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white border border-gray-200 text-gray-500 hover:text-black hover:bg-gray-100 flex items-center justify-center transition-colors shadow-2xs"
              title="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 px-6 py-2.5 bg-gray-100/70 border-b border-gray-200 overflow-x-auto no-scrollbar text-xs font-bold">
          <button
            onClick={() => setActiveSection('all')}
            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 ${
              activeSection === 'all' ? 'bg-black text-white shadow-xs' : 'text-gray-600 hover:text-black'
            }`}
          >
            {lang === 'fr' ? 'Vue Intégrale' : 'Full Policy'}
          </button>
          <button
            onClick={() => setActiveSection('overview')}
            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 ${
              activeSection === 'overview' ? 'bg-black text-white shadow-xs' : 'text-gray-600 hover:text-black'
            }`}
          >
            {lang === 'fr' ? '1. Présentation & Rôle' : '1. Overview & Scope'}
          </button>
          <button
            onClick={() => setActiveSection('roles')}
            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 ${
              activeSection === 'roles' ? 'bg-black text-white shadow-xs' : 'text-gray-600 hover:text-black'
            }`}
          >
            {lang === 'fr' ? '2. Architecture RBAC' : '2. RBAC Architecture'}
          </button>
          <button
            onClick={() => setActiveSection('data')}
            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 ${
              activeSection === 'data' ? 'bg-black text-white shadow-xs' : 'text-gray-600 hover:text-black'
            }`}
          >
            {lang === 'fr' ? '3. Données & Séquestre' : '3. Data & Escrow'}
          </button>
          <button
            onClick={() => setActiveSection('security')}
            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 ${
              activeSection === 'security' ? 'bg-black text-white shadow-xs' : 'text-gray-600 hover:text-black'
            }`}
          >
            {lang === 'fr' ? '4. Sécurité & Chiffrement' : '4. Security & Isolation'}
          </button>
          <button
            onClick={() => setActiveSection('rights')}
            className={`px-3 py-1.5 rounded-lg transition-all shrink-0 ${
              activeSection === 'rights' ? 'bg-black text-white shadow-xs' : 'text-gray-600 hover:text-black'
            }`}
          >
            {lang === 'fr' ? '5. Droits & Contact' : '5. Your Rights'}
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-8 text-sm leading-relaxed text-gray-700">
          
          {/* Key Summary Notice */}
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row items-start gap-3.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="font-bold text-emerald-950 text-sm">
                {lang === 'fr' 
                  ? 'Engagement de Confidentialité & Sécurité de Séquestre VinNeem' 
                  : 'VinNeem Privacy & Escrow Custody Commitment'}
              </h4>
              <p className="text-xs text-emerald-900/90 leading-relaxed font-medium">
                {lang === 'fr'
                  ? 'VinNeem n’exploite, ne commercialise et ne partage aucune de vos données personnelles ou financières à des tiers publicitaires. Toutes les transactions de séquestre, dossiers d’agences et baux de résidents sont régis par une isolation stricte des accès et une conformité rigoureuse.'
                  : 'VinNeem does not sell, monetize, or disclose your personal or financial records to third-party ad networks. All escrow transfers, agency credentials, and resident lease ledgers are strictly governed by role isolation and rigorous protection.'}
              </p>
            </div>
          </div>

          {/* Section 1: Overview & Scope */}
          {(activeSection === 'all' || activeSection === 'overview') && (
            <section className="space-y-3 border-b border-gray-100 pb-6">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-black text-white text-xs font-bold flex items-center justify-center">1</span>
                <h3 className="text-lg font-black text-black">
                  {lang === 'fr' ? 'Présentation de la Plateforme & Champ d’Application' : 'Platform Overview & Scope'}
                </h3>
              </div>
              <p>
                {lang === 'fr' ? (
                  <>
                    La présente <strong>Politique de Confidentialité</strong> s’applique à l’ensemble de l’écosystème numérique <strong>VinNeem</strong> (ci-après « la Plateforme », « le Service » ou « Nous »). VinNeem est une infrastructure technologique immobilière de pointe dédiée à la gestion, au courtage vérifié, au séquestre financier des loyers et aux relations locatives sécurisées.
                  </>
                ) : (
                  <>
                    This <strong>Privacy Policy</strong> governs the entirety of the <strong>VinNeem</strong> digital ecosystem (hereinafter &ldquo;the Platform&rdquo;, &ldquo;the Service&rdquo;, or &ldquo;We&rdquo;). VinNeem is an advanced property management infrastructure dedicated to verified brokerage, rent escrow custody, and authenticated resident-tenant relations.
                  </>
                )}
              </p>
              <p>
                {lang === 'fr' ? (
                  <>
                    Le Responsable du traitement des données est <strong>Systèmes VinNeem Immobiliers S.A.</strong>. Pour toute question relative à l’application des présentes dispositions, vous pouvez joindre l’Administration Générale par courrier électronique à <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs text-black font-mono">admin@vinneem.com</code> ou via la passerelle d’assistance directe sécurisée.
                  </>
                ) : (
                  <>
                    The Data Controller is <strong>VinNeem Real Estate Systems Inc.</strong>. For inquiries concerning privacy operations, the General Administration can be reached directly via <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs text-black font-mono">admin@vinneem.com</code> or through the verified administration support gateway.
                  </>
                )}
              </p>
            </section>
          )}

          {/* Section 2: Hierarchical RBAC Architecture */}
          {(activeSection === 'all' || activeSection === 'roles') && (
            <section className="space-y-4 border-b border-gray-100 pb-6">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-black text-white text-xs font-bold flex items-center justify-center">2</span>
                <h3 className="text-lg font-black text-black">
                  {lang === 'fr' ? 'Architecture Hiérarchique & Contrôle d’Accès (RBAC)' : 'Hierarchical Governance & RBAC Architecture'}
                </h3>
              </div>
              <p>
                {lang === 'fr'
                  ? 'Pour garantir l’intégrité du marché et prévenir toute usurpation d’identité ou fraude locative, VinNeem applique une architecture de gouvernance à 3 niveaux fondamentaux :'
                  : 'To prevent real-estate fraud, unauthorized property postings, and credential forgery, VinNeem implements a multi-tier security architecture:'}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
                <div className="p-4 rounded-2xl border border-gray-200 bg-neutral-50 space-y-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-extrabold uppercase tracking-wide text-black">
                      {lang === 'fr' ? 'Niveau 1 · Administrateur' : 'Tier 1 · Master Admin'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium">
                    {lang === 'fr'
                      ? 'Détient le contrôle souverain des coffres de séquestre, valide les dossiers des agences de courtage, attribue les quotas d’annonces et révoque les accès en cas d’infraction.'
                      : 'Holds sovereign oversight of escrow accounts, audits brokerage agency dossiers, allocates listing quotas, and revokes credentials upon compliance violations.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-gray-200 bg-neutral-50 space-y-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    <span className="text-xs font-extrabold uppercase tracking-wide text-black">
                      {lang === 'fr' ? 'Niveau 2 · Agences & Agents' : 'Tier 2 · Verified Agents'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium">
                    {lang === 'fr'
                      ? 'Les agents ne peuvent pas s’auto-inscrire. Ils doivent recevoir un Code d’Accès cryptographique délivré par l’Admin pour gérer leur portefeuille et provisionner leurs locataires.'
                      : 'Broker agents cannot self-register without administrator vetting. They operate with unique security access codes to manage assigned portfolios and onboard tenants.'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-gray-200 bg-neutral-50 space-y-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-extrabold uppercase tracking-wide text-black">
                      {lang === 'fr' ? 'Niveau 3 · Locataires Résidents' : 'Tier 3 · Resident Tenants'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed font-medium">
                    {lang === 'fr'
                      ? 'Chaque résident accède à son portail privatif au moyen d’un Code Locataire unique. Il consulte ses quittances scellées, règle ses loyers en séquestre et soumet des requêtes d’entretien.'
                      : 'Each verified resident authenticates with a unique Tenant Token to inspect sealed escrow receipts, submit maintenance requests, and track lease lifecycles.'}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Section 3: Categories of Data Collected & Escrow Operations */}
          {(activeSection === 'all' || activeSection === 'data') && (
            <section className="space-y-3 border-b border-gray-100 pb-6">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-black text-white text-xs font-bold flex items-center justify-center">3</span>
                <h3 className="text-lg font-black text-black">
                  {lang === 'fr' ? 'Données Collectées & Opérations de Séquestre' : 'Data Collected & Escrow Accounting'}
                </h3>
              </div>
              <p>
                {lang === 'fr'
                  ? 'Dans le cadre de l’exécution du service immobilier, VinNeem collecte strictement les catégories d’informations suivantes :'
                  : 'Within the scope of real estate property governance, VinNeem strictly collects the following categories:'}
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700">
                <li>
                  <strong>{lang === 'fr' ? 'Identifiants & Profils d’Utilisateurs :' : 'Identity & User Profiles:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'Noms complets, adresses email professionnelles et personnelles, numéros de téléphone pour notifications urgentes, rôle attribué.'
                    : 'Full names, email addresses, emergency phone/WhatsApp contact identifiers, assigned organizational roles.'}
                </li>
                <li>
                  <strong>{lang === 'fr' ? 'Biens Immobiliers & Fiches Techniques :' : 'Property Catalog & Specifications:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'Localisation géographique, superficie (m²), nombre de chambres/bains, loyer mensuel, photographies vérifiées et statut d’occupation.'
                    : 'Geographical location, square footage, bedroom/bathroom layouts, monthly rental rates, verified architectural photography, and occupancy flags.'}
                </li>
                <li>
                  <strong>{lang === 'fr' ? 'Registres de Séquestre & Quittances Numériques :' : 'Escrow Ledgers & Sealed Receipts:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'Numéros de quittances horodatées (ex: REC-2026-XXXX), montants payés en Francs CFA, mode de règlement (Mobile Money, Virement, Carte), et horodatage de garde en séquestre.'
                    : 'Timestamped official receipt tokens (e.g. REC-2026-XXXX), CFA payment valuations, settlement gateways, and verified escrow custody seals.'}
                </li>
                <li>
                  <strong>{lang === 'fr' ? 'Incidents & Tickets de Maintenance :' : 'Maintenance Incident Tickets:'}</strong>{' '}
                  {lang === 'fr'
                    ? 'Descriptions des anomalies techniques signalées par les résidents (plomberie, électricité, menuiserie), niveau d’urgence et historique de résolution par l’agence.'
                    : 'Technical work order logs filed by residents, urgency prioritization, and dispatch resolution histories.'}
                </li>
              </ul>
            </section>
          )}

          {/* Section 4: Security, Encryption & Technical Isolation */}
          {(activeSection === 'all' || activeSection === 'security') && (
            <section className="space-y-3 border-b border-gray-100 pb-6">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-black text-white text-xs font-bold flex items-center justify-center">4</span>
                <h3 className="text-lg font-black text-black">
                  {lang === 'fr' ? 'Sécurité Technique & Isolation des Données' : 'Technical Security & Data Isolation'}
                </h3>
              </div>
              <p>
                {lang === 'fr'
                  ? 'La sécurité constitue la pierre angulaire de VinNeem. Nous mettons en œuvre des mesures techniques et organisationnelles de premier ordre :'
                  : 'Security is foundational to VinNeem. We deploy enterprise-grade safeguards across every transaction:'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-gray-200 bg-white shadow-2xs space-y-1">
                  <span className="font-bold text-black block">
                    {lang === 'fr' ? 'Chiffrement & Protocoles TLS' : 'TLS In-Transit Encryption'}
                  </span>
                  <p className="text-gray-600">
                    {lang === 'fr'
                      ? 'Toutes les communications entre votre navigateur et l’application sont protégées par un chiffrement TLS 1.3 de haute intensité.'
                      : 'All communications between client devices and platform nodes are strictly safeguarded with high-grade TLS 1.3.'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-gray-200 bg-white shadow-2xs space-y-1">
                  <span className="font-bold text-black block">
                    {lang === 'fr' ? 'Cloisonnement par Agence' : 'Broker Agency Sandboxing'}
                  </span>
                  <p className="text-gray-600">
                    {lang === 'fr'
                      ? 'Chaque agence n’a accès qu’à ses propres annonces et locataires. Aucune fuite de données inter-agences n’est possible.'
                      : 'Each brokerage agency is cryptographically restricted to its designated property inventory and resident tenants.'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-gray-200 bg-white shadow-2xs space-y-1">
                  <span className="font-bold text-black block">
                    {lang === 'fr' ? 'Protection des Quittances de Séquestre' : 'Tamper-Proof Escrow Receipts'}
                  </span>
                  <p className="text-gray-600">
                    {lang === 'fr'
                      ? 'Les reçus de paiement émis comportent une signature numérique horodatée interdisant toute modification rétroactive.'
                      : 'Issued payment receipts embed immutable verification hashes preventing retroactive ledger tampering.'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-gray-200 bg-white shadow-2xs space-y-1">
                  <span className="font-bold text-black block">
                    {lang === 'fr' ? 'Authentification Sécurisée par Clé' : 'Keyed Credential Safeguards'}
                  </span>
                  <p className="text-gray-600">
                    {lang === 'fr'
                      ? 'Les mots de passe et codes de sécurité sont soumis à des contrôles de complexité stricts et conservés de façon protégée.'
                      : 'Credentials and administrative gate tokens are validated through rigorous structural complexity checks.'}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Section 5: User Rights & Contact Administration */}
          {(activeSection === 'all' || activeSection === 'rights') && (
            <section className="space-y-3 pb-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-black text-white text-xs font-bold flex items-center justify-center">5</span>
                <h3 className="text-lg font-black text-black">
                  {lang === 'fr' ? 'Vos Droits Légaux & Contact Officiel' : 'Your Rights & Official Contact'}
                </h3>
              </div>
              <p>
                {lang === 'fr'
                  ? 'Conformément aux normes internationales de protection des données à caractère personnel (notamment les principes RGPD et les lois sur le commerce électronique), vous disposez à tout moment des droits suivants :'
                  : 'In compliance with modern personal data protection standards and e-commerce consumer laws, you maintain the following rights at all times:'}
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-gray-700">
                <li><strong>{lang === 'fr' ? 'Droit d’Accès & de Rectification :' : 'Right of Access & Rectification:'}</strong> {lang === 'fr' ? 'Obtenir une copie intégrale de vos informations et rectifier toute erreur.' : 'Request full disclosure of your records and correct inaccuracies.'}</li>
                <li><strong>{lang === 'fr' ? 'Droit à l’Effacement (« Oubli Numérique ») :' : 'Right to Erasure:'}</strong> {lang === 'fr' ? 'Demander la suppression de votre compte une fois vos baux échus et les comptes de séquestre clôturés.' : 'Request account removal upon complete lease expiration and escrow reconciliation.'}</li>
                <li><strong>{lang === 'fr' ? 'Droit à la Portabilité :' : 'Data Portability:'}</strong> {lang === 'fr' ? 'Exporter l’historique de vos quittances de loyer sous format numérique certifié.' : 'Export payment records and official receipts in certified format.'}</li>
              </ul>

              <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-200 mt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="font-extrabold text-black text-xs block">
                    {lang === 'fr' ? 'Bureau de la Protection des Données VinNeem' : 'VinNeem Data Protection Officer'}
                  </span>
                  <span className="text-xs text-gray-600">Email : admin@vinneem.com · Tél / WhatsApp : +226 02 56 96 46</span>
                </div>
                <a
                  href={`https://wa.me/22602569646?text=${encodeURIComponent(lang === 'fr' ? 'Bonjour Administration VinNeem concernant la Politique de Confidentialité' : 'Hello VinNeem Administration regarding Privacy Policy')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-black text-white hover:bg-neutral-800 text-xs font-bold transition-all shadow-xs shrink-0 flex items-center gap-1.5"
                >
                  <span>{lang === 'fr' ? 'Contacter l’Administration' : 'Contact Administration'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </section>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 sm:px-8 border-t border-gray-200 bg-neutral-50 flex items-center justify-between text-xs">
          <span className="text-gray-500 font-medium">
            {lang === 'fr' ? 'Version 2.4 · Entrée en vigueur : Janvier 2026' : 'Version 2.4 · Effective Date: January 2026'}
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-5 py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-white font-bold transition-colors shadow-xs"
            >
              {lang === 'fr' ? 'Fermer' : 'Close'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
