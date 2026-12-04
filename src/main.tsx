
import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { formatDateOnly } from './dateOnly';
import { bogotaToday, followUpDateToIso } from './followUpDate';
import { canAccessRoute, canManageUsers as navCanManageUsers, canUseCommercialView, canViewTenders as navCanViewTenders, canWriteGoals, effectiveNavProfile, getVisibleNavGroups, isInitialAppHash, isManagementRole as navIsManagementRole, isReadOnlyProfile, preferredLandingRoute, type NavViewMode } from './navPermissions';
import { api, apiDownload, exitTenderOpportunity, setApiAccessToken, setApiTokenProvider } from './apiClient';
import { isModulePermissionEligible } from '../module-access.js';
import { agt002UnavailableMessage } from '../verticales/licitaciones/agt002-reanalysis-error-message.js';
import { REGIONAL_OPTIONS, isValidRegionalOption } from './regional-options.js';
import { SiioDashboard } from './siio/SiioDashboard';
import { CotizadorModelos } from './siio/CotizadorModelos';
import { AvisoIngreso, IngresoMarca } from './shell/IngresoMarca';
import { CabeceraMarca, LogoCincuentaAnos } from './shell/MarcoMarca';
import { escucharInstalacion } from './pwa/instalacion';
import { AvisoActualizacion } from './pwa/AvisoActualizacion';
import { ChevronRight, Lock, Mail, Menu as MenuIcon } from 'lucide-react';
import { AgentsView } from './platform/AgentsView';
import { EstudiosSeguridadView } from './estudios-seguridad/EstudiosSeguridadView';
import { ProgramacionView } from './programacion/app/App';
import { ProgramacionNav } from './programacion/app/ProgramacionNav';
import { TendersModule } from './tenders/TendersModule';
import { TenderAnalysisSection } from './tenders/components/TenderAnalysisSection';
import { TenderDetailNavigation, requestTenderDetailSection, resolveInitialTenderDetailSection, resolveTenderPhaseChangeNotices, resolveTenderSourceUrl } from './tenders/components/TenderDetailNavigation';
import { TenderDocumentSection } from './tenders/components/TenderDocumentSection';
import { TenderDecisionExperience } from './tenders/components/TenderDecisionExperience';
import { TenderManualReanalysis } from './tenders/workspace/TenderManualReanalysis';
import { TenderVigiaChannel } from './tenders/workspace/TenderVigiaChannel';
import { TenderOwnDocuments } from './tenders/workspace/TenderOwnDocuments';
import { TenderMiDia, type TenderMiDiaResumen } from './tenders/components/TenderMiDia';
import { classifyOpportunityStage } from './tenders/opportunityStage';
import { alCambiarSesion, configSecurityOps, confirmarCodigo, empezarInscripcionCodigo, entrarConSecurityOps, enviarCorreoDeClave, FaltaCodigo, retomarSesion, salirDeSecurityOps, sesionGuardada, terminarInscripcionCodigo, tokenVigente, type PendienteCodigo, type SesionSecurityOps } from './accesoSecurityOps';
import QRCode from 'qrcode';
import { VigiaDock } from './vigia/VigiaDock';
import { TenderMyDayOfferReminder } from './tenders/components/TenderMyDayOfferReminder';
import { TenderCompanyDocumentBridgePanel } from './tenders/components/TenderCompanyDocumentBridgePanel';
import { TenderComplianceMatrixPanel } from './tenders/components/TenderComplianceMatrixPanel';
import { TenderOfferPackagePanel } from './tenders/components/TenderOfferPackagePanel';
import { TenderDossierWorkspacePanel } from './tenders/components/TenderDossierWorkspacePanel';
import { TenderModuleNavigation } from './tenders/components/TenderModuleNavigation';
import { TenderDecideView, TenderNextStep, TenderPrepareView, TenderWorkspaceHeader, TenderWorkspaceTabs, tenderWorkspaceMoment, useTenderOfferStatus, type TenderWorkspaceTab } from './tenders/workspace/TenderWorkspace';
import { TenderClosureActa } from './tenders/workspace/TenderClosureActa';
import { TenderGoNoGoDecisionPanel } from './tenders/components/TenderGoNoGoDecisionPanel';
import { NavIcon, UserMenu } from './shell/UserMenu';
import { TenderOfferStatusPanel } from './tenders/components/TenderOfferStatusPanel';
import { TenderOfferRecordPanel } from './tenders/components/TenderOfferRecordPanel';
import { TenderAllyCandidates } from './tenders/components/TenderAllyCandidates';
import { TenderProcessParticipants } from './tenders/components/TenderProcessParticipants';
import { TenderFilingFolder } from './tenders/components/TenderFilingFolder';
import { TenderExperiencePlan } from './tenders/components/TenderExperiencePlan';
import { canApproveTenderGoNoGo } from './tenders/permissions';
import { tenderAnalysisMethodLabel } from './tenders/tenderDecisionBrief';
import { createTenderQuestionResponseActions } from './tenders/tenderQuestionResponseActions';
import { loadTenderGoNoGoDecision, loadTenderOfferStatus, loadTrackingEvents, postActuation } from './tenders/api';
import type { TenderDetailSectionId, TenderDetailStatusSnapshot, TenderDocumentNavigationValue, TenderFollowUpNavigationValue, TenderPanelState, TenderPreparationNavigationValue } from './tenders/detailNavigationState';
import { isTenderProcessingActive, shouldReloadTenderArtifacts, tenderAnalysisCompletionMessage } from './tenders/processingStatus';
import { AGT002_REANALYSIS_MAX_POLLS, AGT002_REANALYSIS_POLL_INTERVAL_MS, classifyAgt002ReanalysisPoll } from './tenders/agt002ReanalysisPolling';
import { parseAgt002InitialAnalysisProjection, type Agt002InitialAnalysisProjection } from './tenders/agt002InitialAnalysisProjection';
import { parseAgt002InitialReportResponse, type Agt002InitialReport } from './tenders/agt002InitialReportProjection';
import { useAgt002InitialReport } from './tenders/useAgt002InitialReport';
import { agt002GovernedRunStateFromReanalysisJob, type Agt002GovernedAnalysisRunState } from './tenders/governedWorksetSelection';
import type { Agt002GovernedDocumentWorksetFreezeResponse, Agt002GovernedWorksetMemberInput, Agt002ReanalysisJob, TenderDocumentAnalysis, TenderDocumentOrigin, TenderDocumentRefreshResult, TenderDocumentsPayload, TenderGoNoGoDecision, TenderModuleView, TenderOfferStatus, TenderOfferStatusTransition, TenderProcessingStatus, TenderQuestionResponse, TenderQuestionResponseInput, TenderTrackingEvent } from './tenders/types';
import { focusDocumentReviewArea, normalizeTenderModuleView } from './tenders/viewUtils';
import { type AccessAssignment } from './profileAccessState';
import { EMPTY_TABS_ACCESS, PROFILE_TEMPLATES, PROGRAMACION_PERMISSION, accessFromTabs, tabsFromProfile, tabsSummary, templateAccess, type DerivedAccess, type ProfileTabCode, type TabsAccess } from '../profile-tabs.js';
import { supabaseBrowser } from './supabaseBrowser';
import { VigiaCommercial } from './vigia/VigiaCommercial';
import { VigiaOpportunityCopilot } from './vigia/VigiaOpportunityCopilot';
import { EVENTO_CORREO_ENVIADO } from './vigia/abrir-en-outlook.js';
import { PSI_AGENT_ROUTER_NAME, VIGIA_VISIBLE_NAMES } from './vigia/agentIdentity';
import { canRenderOpportunityCopilot } from './vigia/opportunity-copilot-state';
import { buildFollowUpHistory } from './opportunity-followup-presentation.js';
import { decisionMakerCardState, expectedCloseCardState, followUpAgeLabel, nextActionCardState, presentFollowUpEntry } from './vigia/opportunity-ficha-presentation';
import { buildMyDayQueue, futureDayPhrase, type MyDayAlert } from './vigia/my-day-presentation';
import { stageStaleness, stalledInStage } from './vigia/stage-staleness.js';
import { ClosureFormPanel } from './vigia/ClosureFormPanel';
import { NEXT_ACTION_MAX_DAYS, hasLiveNextAction } from './vigia/next-action-rule.js';
import { lossBreakdown } from './vigia/loss-report';
import { meetingBrief } from './vigia/meeting-brief';
import { parseVigiaDashboardFilters } from './vigia/dashboard-link-filters.js';
import { prioritiesHashFromDashboard } from './vigia/priority-filters.js';
import { AGT002_TENDER_SERVICE_TYPE, isAgt003CommercialOpportunity, splitByAgentDomain } from './vigia/commercial-scope.js';
import { CLIENT_DEAL_TYPES, clientDealLabel, CUSTOMER_SEGMENT_FILTER_OPTIONS, matchesCustomerSegmentFilter, profileCompleteness, type ClientDealType } from './vigia/client-profile.js';
import { CLOSURE_FORM_REQUIRED_TO_WIN } from './vigia/closure-form.js';
import { competitorContractsDue, renewalsDue } from './vigia/renewal-alerts.js';
import { dealMix } from './vigia/deal-mix.js';
import { AvancysCollectionPanel } from './vigia/AvancysCollectionPanel';
import { AvancysCommissionsPanel } from './vigia/AvancysCommissionsPanel';
import { ContratosClientesPanel } from './vigia/ContratosClientesPanel';
import { MiSemana } from './vigia/MiSemana';
import { OpportunityQuotes, QuotesSection } from './vigia/QuotesSection';
import { bogotaDay, decisionQuota, type DecisionQuota, DELETE_PERMISSION, isDeleteRequested, isFrozen, isOutOfActivePipeline, isPendingDecision, pendingDecisions } from './vigia/opportunity-decision-rules.js';
import { bogotaMonth, monthlyGoalCompliance, type BehaviorReport, type BehaviorStatus } from './vigia/commercial-behavior.js';
import { LeadAnalysisPanel } from './vigia/LeadAnalysisPanel';
import { VigiaChatRegistro } from './vigia/VigiaChatRegistro';
import { DeleteRequestsPanel, NextConversation, NowQueue, OpportunityDecisionForm, TodayDone, WeekList, RenewalsDue } from './vigia/OpportunityDecision';
import { commercialHealthScore, compliancePct as ownerCompliancePct, dataQualitySummary, elapsedQuarters, HEALTH_SCORE_EXPLANATION, namesSummary, ownerRegionalMap, regionalOf } from './vigia/commercial-dashboard-model';
import { ACTIONS, can, isReadOnlyRole } from '../access-control.js';
import { VincularAvancys } from './clients/VincularAvancys';

type Stage = { code: string; name: string; stage_order: number; close_probability: number; is_terminal: boolean };
type CommercialArea = 'seguridad_fisica' | 'tecnologia' | 'licitacion_publica';
type CustomerSegment = 'cliente_nuevo' | 'cliente_actual';
type AccessCatalog = { areas: Array<{ code: string; name: string }>; subareas: Array<{ code: string; area_code: string; name: string }>; permissions: Array<{ code: string; name: string; description: string }> };
type Profile = { id: string; full_name: string; microsoft_email: string; whatsapp_phone?: string | null; role: string; active: boolean; identity_type?: 'human' | 'agent' | null; is_commercial?: boolean; can_own_opportunities?: boolean; commercial_area?: CommercialArea | null; can_edit_customer_segment?: boolean; areas?: AccessAssignment[]; permissions?: string[]; ai_usage_profile?: string | null; last_seen_at?: string | null };
type ServiceType = { code: string; name: string };
type LossReason = { code: string; name: string };
type SummaryRow = { stage_code: string; stage_name: string; stage_order: number; opportunities_count: number; total_offer_value: number; weighted_pipeline_value: number };
type Opportunity = {
  id: string; owner_id: string | null; client_id: string | null; company_name: string; owner_name: string | null; owner_email: string | null;
  stage_code: string; stage_name: string; stage_order: number; service_type_code: string | null; service_type_name: string | null;
  offer_value: number; weighted_pipeline_value: number; regional_nombre: string | null; sede: string | null;
  tipo_producto_original: string | null; quote_city: string | null; quote_date: string | null; expected_close_date: string | null;
  last_interaction_at: string | null; next_action_at: string | null; prioritization_date: string | null; observaciones: string | null;
  economic_sector: string | null; decision_maker_name: string | null; decision_maker_email: string | null; decision_maker_phone: string | null;
  legacy_excel_id: string | null; excel_hoja_origen: string | null; estado_pipeline_original: string | null; valor_servicio: number | null; valor_proyecto: number | null;
  loss_reason_code: string | null; loss_reason_name: string | null; loss_notes: string | null; commission_rate: number | null; company_website?: string | null; company_nit?: string | null; decision_maker_title?: string | null; decision_maker_linkedin?: string | null; current_security_provider?: string | null; current_security_provider_none?: boolean | null; current_contract_end_date?: string | null; created_at: string; updated_at: string; approved_at?: string | null;
  customer_segment?: CustomerSegment | null; client_deal_type?: ClientDealType | null; owner_commercial_area?: CommercialArea | null; owner_can_edit_customer_segment?: boolean | null; source_url?: string | null; tender_offer_status?: TenderOfferStatus | null;
  frozen_until?: string | null; frozen_reason?: string | null; delete_requested_at?: string | null; delete_request_reason?: string | null;
  lost_at?: string | null; discarded_at?: string | null;
  stage_entered_at?: string | null; stage_entered_at_measured?: boolean | null; staleness_days?: number | null;
  competitor_id?: string | null; competitor_name?: string | null;
};
type Competitor = { id: string; name: string };
type Interaction = { id: string; opportunity_id: string; interaction_type: string; notes: string | null; occurred_at: string; created_at: string; created_by: string | null; psi_sales_profiles?: { full_name?: string } | null };
type MonthlyKpi = { owner_id?: string | null; owner_name: string | null; period_month: string; prospectos: number; cotizaciones: number; ventas_aprobadas: number; comision_ganada: number; comision_proyectada: number };
type SalesGoal = { id?: string; user_id: string | null; period_month: string; service_type_code: string | null; regional_nombre?: string | null; operational_unit_target?: number; quote_target: number; prospect_target: number; sales_budget: number; created_at?: string; updated_at?: string };
type Bootstrap = { summary: SummaryRow[]; opportunities: Opportunity[]; profiles: Profile[]; stages: Stage[]; services: ServiceType[]; lossReasons: LossReason[]; competitors?: Competitor[]; topClosing: Opportunity[]; monthlyKpis: MonthlyKpi[]; goals: SalesGoal[]; totals: { count: number; pipeline: number; weighted: number; approved: number }; currentProfile: Profile; decisionsToday?: number; leadAnalysesToday?: string[] };
type ProgramacionAccessValue = { rol: string; ciudad_id: string | null };
type ProgramacionAccessState = { status: 'loading' | 'ready' | 'error'; ciudades: { id: string; nombre: string }[]; byProfile: Record<string, ProgramacionAccessValue> };
const PROGRAMACION_ROLE_LABELS: Record<string, string> = { coordinador: 'Coordinador', nomina: 'Nómina', consulta: 'Consulta', admin: 'Administrador' };
type AiUsageProfileOption = { profile_id: string; display_name: string };
type TenderSection = 'hacer' | 'revisar' | 'prioridad_baja';
type TenderInternalStatus = 'nueva' | 'en_revision' | 'convertida_oportunidad' | 'descartada';
type TenderQuickFilter = 'hacer' | 'en_revision' | 'high_value' | 'convertidas' | null;
type TenderFastFilter = 'hacer' | 'revisar' | 'nuevas' | 'urgentes' | 'alto_valor' | 'alto_encaje' | null;
type TenderPrimaryFilter = 'todas' | TenderSection | Exclude<TenderFastFilter, null>;
type TenderDeadlineFilter = 'todas' | '0_7' | '8_15' | '16_30' | 'vencida' | 'sin_fecha';
type TenderValueFilter = 'todas' | 'sin_valor' | 'lt_50m' | '50m_500m' | '500m_plus' | '1000m_plus';
type TenderScoreFilter = 'todas' | 'alto' | 'medio' | 'bajo';
type TenderSortKey = 'deadline' | 'value' | 'score' | 'entity' | 'source';
type TenderRegionKey = 'todas' | 'bog_cundinamarca' | 'med_antioquia' | 'eje_cafetero' | 'cali_valle' | 'costa_caribe' | 'santanderes' | 'sur_occidente' | 'otros';
type PublicTender = { id: string; stable_key?: string; source: string; section: TenderSection; internal_status?: TenderInternalStatus; converted_opportunity_id?: string | null; reviewed_at?: string | null; detected_at?: string | null; last_seen_at?: string | null; entity: string; dept?: string; city?: string; ref?: string; process_id?: string; title: string; desc?: string; value: number; status?: string; category?: string; published?: string | null; deadline?: string | null; window?: string; days?: number | null; score: number; reasons: string[]; risks: string[]; url?: string };
type TenderOfferPreparationDoc = { key: string; name: string; folder: string; status: string; owner: string; output?: string; reusable?: boolean; title?: string; priority?: string; reason?: string };
type TenderOfferPreparation = { status: string; approved_at: string; approved_by?: string; control_message?: string; sharepoint_folder?: { status: string; provider: string; url?: string | null; root_name?: string; folders?: string[] }; planned_documents?: TenderOfferPreparationDoc[]; auto_generated_documents?: TenderOfferPreparationDoc[]; human_required_items?: TenderOfferPreparationDoc[]; assistant_notes?: string[]; checklist_summary?: { total: number; planned?: number; auto_generated?: number; human_required: number; official_documents: number; has_analysis: boolean } };
type TenderOfferPreparationPayload = { preparation: TenderOfferPreparation | null; preparations: TenderOfferPreparation[]; notes: Array<{ note: string; status?: string; created_at?: string; created_by?: string; created_by_name?: string }>; decision?: { decision?: 'go' | 'no_go' } | null; reason?: string };
type TenderSourceDiagnostic = { source: string; status: 'ok' | 'error' | string; count?: number; message?: string };
type TenderRadarPayload = { generatedAt: string; source?: string; diagnostics?: TenderSourceDiagnostic[]; totals: { all: number; hacer: number; revisar: number; prioridadBaja: number; highValue: number; urgent: number; enRevision?: number; convertidas?: number; descartadas?: number }; tenders: PublicTender[] };
type TenderSearchProfile = { id: string; name: string; description?: string | null; region_key: TenderRegionKey; source_filter: string; section_filter: TenderSection | 'todas'; internal_status_filter: TenderInternalStatus | 'todas'; deadline_filter: TenderDeadlineFilter; value_filter: TenderValueFilter; score_filter: TenderScoreFilter; query_text?: string | null; is_default?: boolean; created_at?: string; updated_at?: string };
type TenderCompanyProfile = { legal_name?: string | null; nit?: string | null; rup_status?: string | null; rup_updated_at?: string | null; rup_unspsc_codes?: string | null; authorized_services?: string | null; supervigilancia_license?: string | null; financial_capacity?: string | null; organizational_capacity?: string | null; experience_summary?: string | null; certifications?: string | null; recurring_documents?: string | null; disqualifications_notes?: string | null; useful_company_info?: string | null; source_document_name?: string | null; rup_import_notes?: string | null; updated_at?: string | null; updated_by_name?: string | null };
type Route = { page: 'home' | 'clients' | 'opportunities' | 'quotes' | 'tenders' | 'detail' | 'new' | 'edit' | 'dashboard' | 'dashboard2' | 'consultant' | 'goals' | 'alerts' | 'centinel' | 'users' | 'siio' | 'modelos' | 'agents' | 'estudios' | 'programacion' | 'invalid'; id?: string };
type DashboardPeriodFilter = '' | 'todos' | 'mes_actual' | 'proximos_30' | 'trimestre_actual' | 'anio_actual';

type OpportunityPayload = Partial<Omit<Opportunity, 'customer_segment' | 'client_deal_type'>> & { company_name?: string; offer_value?: number | string; commission_rate?: number | string; external_source?: string; customer_segment?: CustomerSegment | ''; client_deal_type?: ClientDealType | ''; avancys_nit?: string; };
type ClientSuggestion = { id: string; company_name: string; origen?: 'crm' | 'avancys'; company_nit?: string | null; atendido_por?: string | null; customer_segment: CustomerSegment | null; regional_nombre: string | null; sede: string | null; quote_city: string | null; economic_sector: string | null; decision_maker_name: string | null; decision_maker_email: string | null; decision_maker_phone: string | null };
// Las palabras que cuentan de un nombre de empresa: sin tildes, sin formas societarias ni palabras cortas.
const SOCIETARIAS = new Set(['sa', 'sas', 'ltda', 'ph', 'de', 'del', 'la', 'las', 'los', 'el', 'y', 'cia', 'limitada', 'colombia']);
function palabrasCliente(nombre: string) {
  return nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(p => p.length > 2 && !SOCIETARIAS.has(p));
}
// Un cliente que ya existe y se parece al nombre escrito: comparten las dos primeras palabras que cuentan (o la única).
async function clienteParecido(nombre: string): Promise<ClientSuggestion | null> {
  const escritas = palabrasCliente(nombre).slice(0, 2);
  if (!escritas.length) return null;
  try {
    const sugerencias = await api<ClientSuggestion[]>(`/api/client-typeahead?q=${encodeURIComponent(escritas[0])}`);
    return sugerencias.find(s => { const suyas = palabrasCliente(s.company_name); return escritas.every(p => suyas.includes(p)); }) || null;
  } catch { return null; }
}
const money = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' });
const interactionTypes = ['llamada','correo','reunion','whatsapp','nota','cambio_estado','documento'];

function normalizeClientName(name: string) { return name.trim().replace(/\s+/g, ' ').toLowerCase(); }
function isManagementRole(role?: string | null) { return navIsManagementRole(role); }
function canManageUsers(profile?: Profile | null) { return navCanManageUsers(profile); }
// Sólo gerencia y admin cargan metas (PUT /api/goals); los demás consultan su meta en la misma pantalla.
function canManageGoals(profile?: Profile | null) { return canWriteGoals(profile); }
function canViewTenders(profile?: Profile | null) { return navCanViewTenders(profile); }
// "Puede tener oportunidades propias (vista comercial)" sólo aplica a roles humanos no comerciales y nunca a solo consulta.
const customerSegmentOptions: Array<[CustomerSegment, string]> = [['cliente_nuevo','Cliente Nuevo'], ['cliente_actual','Cliente Actual']];
// Filtro de la lista: la regla y las opciones viven en client-profile.js, compartidas con Vig-IA Comercial.
const customerSegmentFilterOptions = CUSTOMER_SEGMENT_FILTER_OPTIONS.map(([code, label]) => [code, label]);
const commercialAreaOptions: Array<[CommercialArea, string]> = [['seguridad_fisica','Seguridad Física'], ['tecnologia','Tecnología'], ['licitacion_publica','Licitación Pública']];
const PRODUCT_OPERATIONAL_UNITS: Record<string, string> = {
  escoltas: 'Servicios / contratos',
  licitacion_publica: 'Procesos / licitaciones',
  mantenimiento: 'Contratos / servicios',
  monitoreo: 'Cuentas / servicios',
  porteria_virtual: 'Proyectos / sedes',
  proyecto: 'Proyectos',
  seguridad_fisica: 'Puestos 24H',
};
const PRODUCT_OPERATIONAL_UNITS_BY_NAME: Record<string, string> = {
  'escoltas': 'Servicios / contratos',
  'licitación pública': 'Procesos / licitaciones',
  'licitacion publica': 'Procesos / licitaciones',
  'mantenimiento': 'Contratos / servicios',
  'monitoreo': 'Cuentas / servicios',
  'portería virtual': 'Proyectos / sedes',
  'porteria virtual': 'Proyectos / sedes',
  'proyecto': 'Proyectos',
  'seguridad física': 'Puestos 24H',
  'seguridad fisica': 'Puestos 24H',
};
const OPPORTUNITIES_PAGE_SIZE = 25;
const TENDERS_PAGE_SIZE = 24;
const ROLE_LABELS: Record<string, string> = { director: 'Directivo', gerencia: 'Gerencia', admin: 'Administrador', comercial: 'Comercial', colaborador: 'Colaborador', junta: 'Junta', consulta: 'Directivo de solo consulta' };
const REGION_ALIAS_CANONICAL: Record<string, string> = {
  'bogota': 'Bogotá', 'bogotá': 'Bogotá', 'distrito capital de bogota': 'Bogotá', 'distrito capital de bogotá': 'Bogotá',
  'medellin': 'Medellín', 'medellín': 'Medellín',
  'antioquia': 'Antioquia',
  'eje cafetero': 'Eje Cafetero',
  'risaralda': 'Risaralda',
  'valle del cauca': 'Valle del Cauca',
};
function normalizeRegion(value?: string | null): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const stripped = raw.replace(/[.]+$/, '').replace(/\s+/g, ' ').trim();
  const key = stripped.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const canonical = REGION_ALIAS_CANONICAL[key];
  if (canonical) return canonical;
  const lower = stripped.toLocaleLowerCase('es-CO');
  const keepLower = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'el']);
  return lower.split(' ').map((part, index) => index > 0 && keepLower.has(part) ? part : part.charAt(0).toLocaleUpperCase('es-CO') + part.slice(1)).join(' ');
}
function isCommercialProfile(profile: Profile): boolean {
  return Boolean(profile) && (profile.is_commercial === true || (profile.role === 'comercial' && profile.active !== false));
}
function canonicalTenderKey(tender: PublicTender): string {
  const source = String(tender.source || '').trim().toLowerCase();
  const entity = normalizeTenderText(tender.entity || '').replace(/\s+/g, ' ').trim();
  const rawRef = String(tender.ref || tender.process_id || tender.id || '');
  const ref = rawRef
    .replace(/\(presentación de oferta\)/gi, '')
    .replace(/\(presentacion de oferta\)/gi, '')
    .replace(/[.\s]+$/g, '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
  return `${source}|${entity}|${ref}`;
}
function deduplicateTenders(tenders: PublicTender[]): PublicTender[] {
  if (!Array.isArray(tenders)) return [];
  const tenderStatusRank = (tender: PublicTender) => tender.converted_opportunity_id || tender.internal_status === 'convertida_oportunidad' ? 4 : tender.internal_status === 'en_revision' ? 3 : tender.internal_status === 'nueva' ? 2 : tender.internal_status === 'descartada' ? 1 : 0;
  const byKey = new Map<string, PublicTender>();
  const order: string[] = [];
  for (const tender of tenders) {
    const key = canonicalTenderKey(tender);
    if (!byKey.has(key)) { byKey.set(key, tender); order.push(key); continue; }
    const current = byKey.get(key)!;
    const currentDate = String(current.last_seen_at || current.detected_at || current.published || '');
    const nextDate = String(tender.last_seen_at || tender.detected_at || tender.published || '');
    const currentRank = tenderStatusRank(current);
    const nextRank = tenderStatusRank(tender);
    if (nextRank > currentRank || (nextRank === currentRank && nextDate > currentDate)) byKey.set(key, tender);
  }
  return order.map(k => byKey.get(k)!).filter(Boolean);
}
const TENDER_OFFICIAL_SOURCES = ['SECOP I', 'SECOP II', 'TVEC', 'ESU Contratación'];
const TENDER_SN_REGIONS: Array<{ key: TenderRegionKey; label: string; aliases: string[]; focus: string }> = [
  { key: 'todas', label: 'Todas las regiones', aliases: [], focus: 'Sin limitar cobertura' },
  { key: 'bog_cundinamarca', label: 'BOG - Bogotá/Cundinamarca', aliases: ['bogota','bogotá','cundinamarca','soacha','mosquera','chia','chía','funza','facatativa','zipaquira','zipaquirá'], focus: 'Presencia fuerte SN y alto volumen de procesos' },
  { key: 'med_antioquia', label: 'MED - Medellín/Antioquia', aliases: ['medellin','medellín','antioquia','envigado','bello','itagui','itagüí','sabaneta','rio negro','rionegro'], focus: 'Cobertura regional Medellín y Antioquia' },
  { key: 'eje_cafetero', label: 'EJE C - Eje Cafetero', aliases: ['caldas','manizales','risaralda','pereira','quindio','quindío','armenia'], focus: 'Procesos en Caldas, Risaralda y Quindío' },
  { key: 'cali_valle', label: 'CALI - Valle del Cauca', aliases: ['valle del cauca','cali','palmira','yumbo','buenaventura','tulua','tuluá'], focus: 'Presencia en Cali y corredor Valle' },
  { key: 'costa_caribe', label: 'Costa Caribe', aliases: ['atlantico','atlántico','barranquilla','bolivar','bolívar','cartagena','magdalena','santa marta','cesar','cordoba','córdoba','sucre','la guajira'], focus: 'Oportunidades regionales Caribe' },
  { key: 'santanderes', label: 'Santanderes', aliases: ['santander','bucaramanga','norte de santander','cucuta','cúcuta'], focus: 'Santander y Norte de Santander' },
  { key: 'sur_occidente', label: 'Sur occidente', aliases: ['cauca','popayan','popayán','nariño','narino','pasto','huila','neiva','putumayo'], focus: 'Sur occidente y zonas de expansión' },
  { key: 'otros', label: 'Otros / validar cobertura', aliases: [], focus: 'Procesos fuera de plazas principales; validar operación antes de ofertar' },
];
function normalizeTenderText(value?: string | null) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function tenderMatchesRegion(tender: PublicTender, regionKey: TenderRegionKey) {
  if (regionKey === 'todas') return true;
  const haystack = normalizeTenderText(`${tender.dept || ''} ${tender.city || ''} ${tender.entity || ''} ${tender.title || ''}`);
  const knownRegionMatch = TENDER_SN_REGIONS.filter(r => r.key !== 'todas' && r.key !== 'otros').some(region => region.aliases.some(alias => haystack.includes(normalizeTenderText(alias))));
  if (regionKey === 'otros') return !knownRegionMatch;
  return TENDER_SN_REGIONS.find(region => region.key === regionKey)?.aliases.some(alias => haystack.includes(normalizeTenderText(alias))) || false;
}
function placeholderOption(label: string, value = 'todas') { return [value, `${label}: Todas`]; }
function customerSegmentLabel(value?: string | null) { return value === 'cliente_nuevo' ? 'Cliente Nuevo' : value === 'cliente_actual' ? 'Cliente Actual' : 'Pendiente'; }
/** "Cliente Actual · Renovación": la clasificación completa, para la tabla y la ficha. */
function customerSegmentDealLabel(o: Pick<Opportunity, 'customer_segment' | 'client_deal_type'>) {
  const deal = o.customer_segment === 'cliente_actual' ? clientDealLabel(o.client_deal_type) : null;
  return deal ? `${customerSegmentLabel(o.customer_segment)} · ${deal}` : customerSegmentLabel(o.customer_segment);
}
function commercialAreaLabel(value?: string | null) { return value === 'seguridad_fisica' ? 'Seguridad Física' : value === 'tecnologia' ? 'Tecnología' : value === 'licitacion_publica' ? 'Licitación Pública' : 'Sin área'; }
function roleLabel(value?: string | null) { return ROLE_LABELS[value || ''] || (value ? formatDisplayName(value) : 'Cargo pendiente'); }
function productOperationalUnit(serviceCode?: string | null, serviceName?: string | null) {
  const codeKey = String(serviceCode || '').toLowerCase();
  const nameKey = String(serviceName || '').toLowerCase();
  return PRODUCT_OPERATIONAL_UNITS[codeKey] || PRODUCT_OPERATIONAL_UNITS_BY_NAME[nameKey] || 'Unidad comercial';
}
function isApprovedSale(o: Opportunity) { return o.stage_code === 'aprobado'; }
function monthReferenceDate(o: Opportunity) { return o.approved_at || o.created_at || o.quote_date || o.updated_at; }
function canEditOpportunitySegment(current: Profile, opportunity?: Opportunity | null) { return !opportunity || isManagementRole(current.role) || (current.can_edit_customer_segment && opportunity.owner_id === current.id); }

// Vista Admin / Vista Comercial: modo de presentación por persona, guardado sólo en este navegador. El servidor sigue
// autorizando con el perfil real; aquí sólo cambia el menú, la pantalla de llegada y los datos que se muestran.
const VIEW_MODE_STORAGE_PREFIX = 'crm.viewMode.';
function readViewMode(profileId?: string | null): NavViewMode {
  if (!profileId) return 'admin';
  try { return window.localStorage.getItem(`${VIEW_MODE_STORAGE_PREFIX}${profileId}`) === 'comercial' ? 'comercial' : 'admin'; } catch { return 'admin'; }
}
function writeViewMode(profileId: string, mode: NavViewMode) {
  try { window.localStorage.setItem(`${VIEW_MODE_STORAGE_PREFIX}${profileId}`, mode); } catch { /* sin almacenamiento: el modo dura la sesión */ }
}
/** En Vista Comercial la persona ve el CRM como un comercial: sólo sus oportunidades, sus metas y sus KPIs. */
function bootstrapForViewMode(data: Bootstrap, viewMode: NavViewMode): Bootstrap {
  const effective = effectiveNavProfile(data.currentProfile, viewMode);
  if (!effective || effective === data.currentProfile) return data;
  const selfId = data.currentProfile.id;
  // Con Licitaciones en la Vista Comercial, también las licitaciones (están a nombre de quien licita), como las ve ella.
  const tenders = (effective.permissions || []).includes('licitaciones');
  const own = (o: Opportunity) => o.owner_id === selfId || (tenders && o.service_type_code === 'licitacion_publica');
  return {
    ...data,
    currentProfile: effective,
    opportunities: data.opportunities.filter(own),
    topClosing: data.topClosing.filter(o => o.owner_id === selfId),
    monthlyKpis: data.monthlyKpis.filter(k => k.owner_id === selfId),
    goals: data.goals.filter(g => g.user_id === selfId),
  };
}

function parseRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '');
  const [path] = hash.split('?');
  const [page, id] = path.split('/');
  if (!page) return { page: 'dashboard' };
  if (page === 'home') return { page: 'home' };
  if (page === 'clients') return { page: 'clients' };
  if (page === 'opportunities') return { page: 'opportunities' };
  if (page === 'modelos') return { page: 'modelos' };
  if (page === 'cotizar') return id ? { page: 'quotes', id: decodeURIComponent(id) } : { page: 'quotes' };
  if (page === 'tenders') return { page: 'tenders' };
  if (page === 'detail') return id ? { page: 'detail', id: decodeURIComponent(id) } : { page: 'invalid' };
  if (page === 'edit') return id ? { page: 'edit', id: decodeURIComponent(id) } : { page: 'invalid' };
  if (page === 'consultant') return id ? { page: 'consultant', id: decodeURIComponent(id) } : { page: 'invalid' };
  if (page === 'new') return { page: 'new' };
  if (page === 'dashboard') return { page: 'dashboard' };
  if (page === 'dashboard2') return { page: 'dashboard2' };
  if (page === 'siio' || page === 'f2') return { page: 'siio' };
  if (page === 'goals') return { page: 'goals' };
  if (page === 'alerts') return { page: 'alerts' };
  if (page === 'centinel' || page === 'vig-ia') return { page: 'alerts' };
  if (page === 'users') return { page: 'users' };
  if (page === 'agents') return id ? { page: 'agents', id: decodeURIComponent(id) } : { page: 'agents' };
  if (page === 'estudios') return id ? { page: 'estudios', id: decodeURIComponent(id) } : { page: 'estudios' };
  if (page === 'programacion') return { page: 'programacion' };
  return { page: 'invalid' };
}
function go(hash: string) { window.location.hash = hash; }

function fmtMoney(n: number | null | undefined) { return money.format(Number(n || 0)); }
// Mi día: la fecha del encabezado, el día de una gestión próxima y el mes de la meta, todos en Bogotá.
const MY_DAY_DATE = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' });
const MY_DAY_WEEKDAY = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', timeZone: 'America/Bogota' });
const MY_DAY_TIME = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
const MY_DAY_MONTH = new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'America/Bogota' });
/** Días que quedan del mes en curso, contados en Bogotá y sin incluir hoy. */
function daysLeftInMonth(now: Date): number {
  const [year, month, day] = String(bogotaDay(now) || '').split('-').map(Number);
  if (!year || !month || !day) return 0;
  return Math.max(0, new Date(Date.UTC(year, month, 0)).getUTCDate() - day);
}
function fmtMoneyCompact(n: number | null | undefined) {
  const value = Number(n || 0);
  if (Math.abs(value) >= 1_000_000) return `$ ${(value / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 0 })} M`;
  if (Math.abs(value) > 0) return `$ ${(value / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  return '$ 0 M';
}
function fmtDate(value?: string | null) { return value ? dateFmt.format(new Date(value)) : '—'; }
function fmtDateOnly(value?: string | null) { return formatDateOnly(value); }
// La vigencia temporal de la oportunidad se resuelve una sola vez, en TenderDetailNavigation
// (`resolveTenderValidity` → Vigente / Vencida). El Resumen conserva la fecha de cierre oficial y
// no vuelve a imprimir un conteo regresivo capaz de degradar a una segunda alerta de vencimiento.
function formatDisplayName(value?: string | null) {
  const cleaned = String(value || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '—';
  const lower = cleaned.toLocaleLowerCase('es-CO');
  const keepLower = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'el']);
  return lower.split(' ').map((part, index) => index > 0 && keepLower.has(part) ? part : part.charAt(0).toLocaleUpperCase('es-CO') + part.slice(1)).join(' ');
}
function formatRegionalLabel(value?: string | null) {
  const cleaned = String(value || '').trim();
  if (!cleaned || cleaned.toLocaleLowerCase('es-CO') === 'sin regional') return 'Regional pendiente';
  return formatDisplayName(cleaned);
}
function fmtTenderDeadline(value?: string | null) {
  if (!value) return 'sin fecha';
  const target = new Date(value);
  const today = new Date();
  target.setHours(0,0,0,0); today.setHours(0,0,0,0);
  const days = Math.ceil((target.getTime() - today.getTime()) / 86400000);
  if (days < 0) return `vencida · ${fmtDate(value)}`;
  if (days === 0) return `vence hoy · ${fmtDate(value)}`;
  if (days <= 7) return `vence en ${days} día(s) · ${fmtDate(value)}`;
  return fmtDate(value);
}
function tenderDeadlineDays(value?: string | null) {
  if (!value) return null;
  const target = new Date(value); const today = new Date();
  target.setHours(0,0,0,0); today.setHours(0,0,0,0);
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}
function uniq(values: Array<string | null | undefined>) { return Array.from(new Set(values.filter(Boolean) as string[])).sort((a,b) => a.localeCompare(b)); }
function ownerKey(o: Pick<Opportunity, 'owner_id'>) { return o.owner_id || '__sin_comercial__'; }
function ownerRoute(ownerId: string) { return `#/consultant/${encodeURIComponent(ownerId)}`; }
function alertRoute(status: string) { return `#/alerts?status=${encodeURIComponent(status)}`; }
function managerAlertRoute(status: string) { return alertRoute(status); }
function tenderDeepLink(tender: PublicTender) { return `#/tenders?tender=${encodeURIComponent(tender.id)}`; }
function hashQueryParam(name: string) { return new URLSearchParams((window.location.hash.split('?')[1] || '')).get(name) || ''; }
function tenderViewFromHash(): TenderModuleView { return normalizeTenderModuleView(hashQueryParam('view')); }
function isTerminalStage(stageCode?: string | null) { return ['aprobado','perdido','descartado'].includes(stageCode || ''); }
function dashboardOpportunityDate(o: Opportunity) { return o.expected_close_date || o.quote_date || o.approved_at || o.updated_at || o.created_at; }
function matchesDashboardPeriod(o: Opportunity, period: DashboardPeriodFilter) {
  if (!period || period === 'todos') return true;
  const value = dashboardOpportunityDate(o);
  if (!value) return false;
  const d = new Date(value); if (Number.isNaN(d.getTime())) return false;
  const today = startOfToday();
  if (period === 'mes_actual') return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  if (period === 'proximos_30') { const max = new Date(today); max.setDate(max.getDate() + 30); return d >= today && d <= max; }
  if (period === 'trimestre_actual') return d.getFullYear() === today.getFullYear() && Math.floor(d.getMonth()/3) === Math.floor(today.getMonth()/3);
  if (period === 'anio_actual') return d.getFullYear() === today.getFullYear();
  return true;
}
function lastUpdatedLabel(rows: Opportunity[]) {
  const timestamps = rows.map(o => new Date(o.updated_at || o.created_at).getTime()).filter(Number.isFinite);
  return timestamps.length ? fmtDate(new Date(Math.max(...timestamps)).toISOString()) : 'Sin fecha';
}
function todayDateInputValue() { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0,10); }
function startOfToday() { const d = new Date(); d.setHours(0,0,0,0); return d; }
function daysSince(value?: string | null) { if (!value) return null; const diff = startOfToday().getTime() - new Date(value).getTime(); return Math.max(0, Math.floor(diff / 86_400_000)); }
function nextActionStatus(o: Pick<Opportunity, 'stage_code' | 'next_action_at' | 'last_interaction_at' | 'updated_at' | 'created_at'>): TenderFollowUpNavigationValue & { tone: string } {
  if (isTerminalStage(o.stage_code)) return { code: 'closed', label: 'Cerrada', tone: 'success', detail: 'No requiere próxima gestión' };
  if (!o.next_action_at) return { code: 'missing', label: 'Sin agenda', tone: 'danger', detail: 'Programar próxima gestión' };
  const today = startOfToday();
  const next = new Date(o.next_action_at); next.setHours(0,0,0,0);
  const days = Math.round((next.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return { code: 'overdue', label: 'Vencida', tone: 'danger', detail: `${Math.abs(days)} día(s) vencida` };
  if (days === 0) return { code: 'today', label: 'Hoy', tone: 'amber', detail: 'Gestionar hoy' };
  if (days <= 3) return { code: 'soon', label: 'Próxima', tone: 'amber', detail: `En ${days} día(s)` };
  return { code: 'scheduled', label: 'Agendada', tone: 'success', detail: fmtDate(o.next_action_at) };
}

// Cada petición al SIIO usa un token del directorio vigente (se renueva si venció mientras la pestaña dormía).
setApiTokenProvider(forzar => tokenVigente(forzar));

function App() {
  const [route, setRoute] = useState<Route>(parseRoute());
  const [supabaseSession, setSession] = useState<Session | null>(null);
  // Inicio de sesión común (ensayo): sesión con la cuenta del directorio de SecurityOps. Si existe, manda sobre la de Supabase.
  const [sesionSO, setSesionSO] = useState<SesionSecurityOps | null>(null);
  const session = sesionSO
    ? ({ access_token: sesionSO.idToken, user: { email: sesionSO.email } } as unknown as Session)
    : supabaseSession;
  const [authReady, setAuthReady] = useState(false);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Cuenta del directorio común sin perfil en el SIIO (p. ej. un guarda): pantalla «No tienes acceso al SIIO».
  const [sinPerfil, setSinPerfil] = useState(false);
  // Administra el SIIO y entró sin el código de 6 dígitos (todavía no lo ha activado): pantalla para activarlo.
  const [requiereCodigo, setRequiereCodigo] = useState(false);
  const refresh = async () => {
    // Las pantallas de «sin acceso» y «activa el código» se apagan solo cuando el SIIO responde bien: la renovación
    // automática del token no debe desmontar la activación del código a mitad de camino.
    setLoading(true); setError(null);
    try { setData(await api<Bootstrap>('/api/bootstrap')); setSinPerfil(false); setRequiereCodigo(false); }
    catch (e) {
      const codigo = (e as { code?: string })?.code;
      if (codigo === 'SIIO_SIN_PERFIL') setSinPerfil(true);
      else if (codigo === 'SIIO_REQUIERE_2FA') setRequiereCodigo(true);
      else if (codigo === 'SIIO_ENTRAR_DE_NUEVO') { salirDeSecurityOps(); void supabaseBrowser.auth.signOut(); }
      else setError(e instanceof Error ? e.message : String(e));
    }
    finally { setLoading(false); }
  };
  useEffect(() => {
    const dejarDeOir = alCambiarSesion(nueva => {
      setSesionSO(nueva);
      if (nueva) setApiAccessToken(nueva.idToken);
      else void supabaseBrowser.auth.getSession().then(({ data }) => setApiAccessToken(data.session?.access_token || null));
    });
    void retomarSesion().then(retomada => supabaseBrowser.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setApiAccessToken(retomada?.idToken || data.session?.access_token || null);
      setAuthReady(true);
    }));
    const { data: listener } = supabaseBrowser.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      setSession(nextSession);
      if (!(sesionGuardada() !== null)) setApiAccessToken(nextSession?.access_token || null);
      if (!nextSession && !(sesionGuardada() !== null)) { setData(null); setPasswordRecovery(false); }
    });
    return () => { listener.subscription.unsubscribe(); dejarDeOir(); };
  }, []);
  useEffect(() => { if (authReady && session) refresh(); }, [authReady, session?.access_token]);
  useEffect(() => {
    const onHash = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [viewMode, setViewMode] = useState<NavViewMode>('admin');
  useEffect(() => { setViewMode(readViewMode(data?.currentProfile?.id)); }, [data?.currentProfile?.id]);
  const viewData = useMemo(() => data ? bootstrapForViewMode(data, viewMode) : null, [data, viewMode]);
  const changeViewMode = (mode: NavViewMode) => {
    const realProfile = data?.currentProfile;
    if (!realProfile) return;
    writeViewMode(realProfile.id, mode);
    setViewMode(mode);
    go(`#/${preferredLandingRoute(effectiveNavProfile(realProfile, mode))}`);
  };
  useEffect(() => {
    const profile = viewData?.currentProfile;
    if (!profile || !isInitialAppHash(window.location.hash)) return;
    const target = preferredLandingRoute(profile);
    window.location.replace(`${window.location.pathname}${window.location.search}#/${target}`);
  }, [viewData?.currentProfile]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useEffect(() => { setSidebarOpen(false); }, [route.page, route.id]);
  useEffect(() => {
    if (!sidebarOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setSidebarOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sidebarOpen]);
  useEffect(() => {
    document.title = `${titleFor(route, viewData?.currentProfile || null)} | SIIO · Seguridad Nacional`;
  }, [route.page, viewData?.currentProfile]);
  const siioShell = route.page === 'siio';
  if (!authReady) return <div className="app"><main><div className="notice">Verificando sesión…</div></main></div>;
  if (!session) return <LoginScreen siioMode={siioShell} />;
  const salirDeTodo = () => { salirDeSecurityOps(); setSinPerfil(false); setRequiereCodigo(false); setData(null); void supabaseBrowser.auth.signOut(); };
  if (requiereCodigo && sesionSO) return <ActivarCodigo email={sesionSO.email} idToken={sesionSO.idToken} onSalir={salirDeTodo} />;
  if (sinPerfil) return <SinAccesoSiio email={session.user?.email || ''} onSalir={() => { salirDeSecurityOps(); setSinPerfil(false); setData(null); void supabaseBrowser.auth.signOut(); }} />;
  if (passwordRecovery) return <PasswordResetScreen onDone={() => setPasswordRecovery(false)} />;
  const currentProfile = viewData?.currentProfile || null;
  const realProfile = data?.currentProfile || null;
  const closeSidebar = () => setSidebarOpen(false);
  // El marco con la marca de SecurityOps (design/marca-sn.tokens.json): cabecera azul arriba a todo el ancho,
  // menú azul debajo y el título de cada pantalla con su raya amarilla sobre la mesa clara.
  return <div className={`app sn-marco ${sidebarOpen ? 'sidebar-visible' : ''}`}>
    <CabeceraMarca area={areaFor(route)} menu={<button type="button" className="topbar-menu-toggle" aria-label="Abrir menú de navegación" aria-expanded={sidebarOpen} aria-controls="app-sidebar" onClick={() => setSidebarOpen(open => !open)}><MenuIcon aria-hidden="true" /></button>}>
      <UserMenu name={realProfile?.full_name || ''} email={session.user.email || ''} role={realProfile ? roleLabel(realProfile.role) : 'perfil'}
        viewMode={realProfile && canUseCommercialView(realProfile) ? viewMode : undefined} onChangeViewMode={changeViewMode}
        whatsapp={realProfile?.whatsapp_phone || null}
        onSaveWhatsapp={realProfile && realProfile.identity_type !== 'agent' ? async value => { await api('/api/me/whatsapp', { method: 'PUT', body: JSON.stringify({ whatsapp_phone: value }) }); await refresh(); } : undefined}
        onRefresh={() => void refresh()} onSignOut={() => { salirDeSecurityOps(); setData(null); void supabaseBrowser.auth.signOut(); }} />
    </CabeceraMarca>
    {sidebarOpen && <div className="sidebar-backdrop" onClick={closeSidebar} aria-hidden="true" />}
    <aside id="app-sidebar" className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`} aria-label="Navegación principal">
      <div className="sidebar-nav-scroll"><Nav route={route} currentProfile={currentProfile} onNavigate={closeSidebar} /></div>
      {/* Sesión, cambio de vista, Actualizar y Salir viven en el menú de perfil de arriba a la derecha (Juan, 2026-10-13). */}
      <LogoCincuentaAnos />
    </aside>
    <main>
      <header className="topbar">
        <div className="sn-titulo-pagina"><p>{fechaDeHoyBogota()}</p><h1>{titleFor(route, currentProfile)}</h1><span className="sn-raya" aria-hidden="true" /></div>
        <div className="topbar-right">
          {/* Lugar para los controles de la sección abierta (p. ej. la ciudad en Programación), que llegan por portal. */}
          <div id="topbar-seccion" className="topbar-seccion" />
          {areaFor(route) === 'Comercial' && canAccessRoute(currentProfile, 'new') && <NewOpportunityButton data={viewData} />}
        </div>
      </header>
      {loading && <div className="notice">{siioShell ? 'Cargando Torre de Control…' : 'Cargando información comercial…'}</div>}
      {error && <div className="error">{error}</div>}
      {!loading && viewData && <RouterView route={route} data={viewData} refresh={refresh} />}
    </main>
  </div>;
}

function PasswordResetScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState('Define una nueva clave de mínimo 8 caracteres.');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { setStatus('La nueva clave debe tener mínimo 8 caracteres.'); return; }
    if (password !== confirm) { setStatus('Las claves no coinciden.'); return; }
    setStatus('Actualizando clave…');
    const { error } = await supabaseBrowser.auth.updateUser({ password });
    if (error) { setStatus(error.message); return; }
    window.history.replaceState(null, '', window.location.origin);
    setStatus('Clave actualizada. Ya puedes continuar en el CRM.');
    onDone();
  };
  const esError = !['Define una nueva clave de mínimo 8 caracteres.', 'Actualizando clave…', 'Clave actualizada. Ya puedes continuar en el CRM.'].includes(status);
  return <IngresoMarca titulo="Restablecer clave" subtitulo="Ingresa la nueva clave para tu usuario del SIIO.">
    <form onSubmit={submit}>
      {status && <AvisoIngreso tipo={esError ? 'error' : 'info'}>{status}</AvisoIngreso>}
      <label>Nueva clave<span className="sn-ingreso-campo"><Lock aria-hidden="true" /><input type="password" required minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" /></span></label>
      <label>Confirmar clave<span className="sn-ingreso-campo"><Lock aria-hidden="true" /><input type="password" required minLength={8} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} placeholder="Repite la clave" /></span></label>
      <button className="sn-ingreso-entrar">Actualizar clave<ChevronRight aria-hidden="true" /></button>
    </form>
  </IngresoMarca>;
}

function ActivarCodigo({ email, idToken, onSalir }: { email: string; idToken: string; onSalir: () => void }) {
  const [paso, setPaso] = useState<{ secreto: string; sesion: string; qr: string } | null>(null);
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'info'; texto: string } | null>(null);
  const [trabajando, setTrabajando] = useState(false);
  const [listo, setListo] = useState(false);
  const empezar = async () => {
    setAviso(null); setTrabajando(true);
    try { const r = await empezarInscripcionCodigo(idToken); setPaso({ secreto: r.secreto, sesion: r.sesion, qr: await QRCode.toDataURL(r.enlace, { margin: 1, width: 200 }) }); }
    catch (error) { setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : String(error) }); }
    finally { setTrabajando(false); }
  };
  const terminar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paso) return;
    setAviso(null); setTrabajando(true);
    try { await terminarInscripcionCodigo(idToken, paso.sesion, codigo.replace(/\s/g, '')); setListo(true); }
    catch (error) { setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : String(error) }); }
    finally { setTrabajando(false); }
  };
  if (listo) return <IngresoMarca titulo="Código activado" subtitulo="Desde ahora entras con tu clave y el código.">
    <div className="sn-sin-acceso"><AvisoIngreso tipo="info">Listo. Sal y vuelve a entrar: después de la clave, el SIIO te pedirá el código de la aplicación.</AvisoIngreso>
      <button type="button" className="sn-ingreso-entrar" onClick={onSalir}>Salir y volver a entrar<ChevronRight aria-hidden="true" /></button></div>
  </IngresoMarca>;
  return <IngresoMarca titulo="Activa el código de 6 dígitos" subtitulo="Quien administra el SIIO entra con clave y código.">
    <div className="sn-sin-acceso">
      {aviso && <AvisoIngreso tipo={aviso.tipo}>{aviso.texto}</AvisoIngreso>}
      {!paso && <>
        <AvisoIngreso tipo="info">La cuenta <strong>{email}</strong> administra el SIIO. Para protegerla, instala en tu celular una aplicación de autenticación (Google Authenticator o Microsoft Authenticator) y oprime «Empezar».</AvisoIngreso>
        <button type="button" className="sn-ingreso-entrar" disabled={trabajando} onClick={() => void empezar()}>{trabajando ? 'Preparando…' : <>Empezar<ChevronRight aria-hidden="true" /></>}</button>
      </>}
      {paso && <form onSubmit={terminar}>
        <AvisoIngreso tipo="info">Escanea este código con la aplicación. Si no puedes, escribe en ella esta clave: <strong className="sn-codigo-secreto">{paso.secreto}</strong></AvisoIngreso>
        <img src={paso.qr} alt="Código QR para la aplicación de autenticación" width={200} height={200} style={{ display: 'block', margin: '12px auto', background: '#fff', padding: 8 }} />
        <label>Código que muestra la aplicación<span className="sn-ingreso-campo"><Lock aria-hidden="true" /><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required value={codigo} onChange={e=>setCodigo(e.target.value)} placeholder="123 456" /></span></label>
        <button className="sn-ingreso-entrar" disabled={trabajando}>{trabajando ? 'Activando…' : <>Activar<ChevronRight aria-hidden="true" /></>}</button>
      </form>}
      <button type="button" className="sn-ingreso-olvido" onClick={onSalir}>Salir</button>
    </div>
  </IngresoMarca>;
}
function SinAccesoSiio({ email, onSalir }: { email: string; onSalir: () => void }) {
  return <IngresoMarca titulo="No tienes acceso al SIIO" subtitulo="Tu cuenta no tiene un perfil en esta aplicación.">
    <div className="sn-sin-acceso">
      <AvisoIngreso tipo="info">{email ? <>La cuenta <strong>{email}</strong> no tiene acceso al SIIO.</> : 'Esta cuenta no tiene acceso al SIIO.'} Contacta al administrador.</AvisoIngreso>
      <button type="button" className="sn-ingreso-entrar" onClick={onSalir}>Salir<ChevronRight aria-hidden="true" /></button>
    </div>
  </IngresoMarca>;
}
function LoginScreen(_props: { siioMode?: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'info'; texto: string } | null>(null);
  const [ingresando, setIngresando] = useState(false);
  // Doble factor: después de la clave, Google pide el código de 6 dígitos de la aplicación del celular.
  const [pendiente, setPendiente] = useState<PendienteCodigo | null>(null);
  const [codigo, setCodigo] = useState('');
  // Ensayo del inicio de sesión común: solo aparece donde el servidor lo habilita (Google, no Vercel).
  const [eleccionSecurityOps, setConSecurityOps] = useState(false);
  const [securityOpsDisponible, setSecurityOpsDisponible] = useState(false);
  // Cambio definitivo: con modo «directorio» el formulario normal ya es el del directorio común y no hay enlace aparte.
  const [modoDirectorio, setModoDirectorio] = useState(false);
  useEffect(() => { void configSecurityOps().then(cfg => { setSecurityOpsDisponible(cfg.enabled); setModoDirectorio(cfg.enabled && cfg.modo === 'directorio'); }); }, []);
  const conSecurityOps = modoDirectorio || eleccionSecurityOps;
  const normalizedEmail = email.trim().toLowerCase();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAviso(null);
    setIngresando(true);
    if (conSecurityOps) {
      try { await entrarConSecurityOps(normalizedEmail, password); }
      catch (error) {
        if (error instanceof FaltaCodigo) { setPendiente(error.datos); setCodigo(''); setAviso({ tipo: 'info', texto: 'Escribe el código de 6 dígitos de tu aplicación de autenticación.' }); }
        else setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : String(error) });
      }
      finally { setIngresando(false); }
      return;
    }
    const { error } = await supabaseBrowser.auth.signInWithPassword({ email: normalizedEmail, password });
    setIngresando(false);
    if (error) setAviso({ tipo: 'error', texto: error.message === 'Invalid login credentials' ? 'Correo o clave incorrectos.' : error.message });
  };
  const enviarCodigo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendiente) return;
    setAviso(null); setIngresando(true);
    try { await confirmarCodigo(pendiente, codigo.replace(/\s/g, '')); }
    catch (error) { setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : String(error) }); }
    finally { setIngresando(false); }
  };
  const resetPassword = async () => {
    if (!normalizedEmail) { setAviso({ tipo: 'info', texto: 'Escribe tu correo electrónico para enviarte el enlace de recuperación.' }); return; }
    setAviso({ tipo: 'info', texto: 'Enviando recuperación…' });
    if (modoDirectorio) {
      try { await enviarCorreoDeClave(normalizedEmail); setAviso({ tipo: 'info', texto: 'Si el correo tiene cuenta, te llegará un enlace para poner una clave nueva. Revisa tu correo.' }); }
      catch (error) { setAviso({ tipo: 'error', texto: error instanceof Error ? error.message : String(error) }); }
      return;
    }
    const { error } = await supabaseBrowser.auth.resetPasswordForEmail(normalizedEmail, { redirectTo: window.location.origin });
    setAviso(error ? { tipo: 'error', texto: error.message } : { tipo: 'info', texto: 'Te enviamos un enlace para restablecer la clave. Revisa tu correo.' });
  };
  if (pendiente) return <IngresoMarca titulo="Código de verificación" subtitulo="Tu cuenta tiene doble factor.">
    <form onSubmit={enviarCodigo}>
      {aviso && <AvisoIngreso tipo={aviso.tipo}>{aviso.texto}</AvisoIngreso>}
      <label>Código de 6 dígitos<span className="sn-ingreso-campo"><Lock aria-hidden="true" /><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus value={codigo} onChange={e=>setCodigo(e.target.value)} placeholder="123 456" /></span></label>
      <button className="sn-ingreso-entrar" disabled={ingresando}>{ingresando ? 'Verificando…' : <>Entrar<ChevronRight aria-hidden="true" /></>}</button>
      <button type="button" className="sn-ingreso-olvido" onClick={() => { setPendiente(null); setAviso(null); }}>Volver</button>
    </form>
  </IngresoMarca>;
  return <IngresoMarca titulo="Iniciar sesión" subtitulo={conSecurityOps && !modoDirectorio ? 'Con tu correo y la clave de SecurityOps.' : 'Ingresa tus credenciales para continuar.'}>
    <form onSubmit={submit}>
      {aviso && <AvisoIngreso tipo={aviso.tipo}>{aviso.texto}</AvisoIngreso>}
      <label>Correo electrónico<span className="sn-ingreso-campo"><Mail aria-hidden="true" /><input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="usuario@seguridadnacional.co" /></span></label>
      <label>Contraseña<span className="sn-ingreso-campo"><Lock aria-hidden="true" /><input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" /></span></label>
      {(!conSecurityOps || modoDirectorio) && <button type="button" className="sn-ingreso-olvido" onClick={resetPassword}>¿Olvidaste tu contraseña?</button>}
      <button className="sn-ingreso-entrar" disabled={ingresando}>{ingresando ? 'Verificando…' : <>Acceder al sistema<ChevronRight aria-hidden="true" /></>}</button>
      {securityOpsDisponible && !modoDirectorio && <button type="button" className="sn-ingreso-olvido" onClick={() => { setConSecurityOps(on => !on); setAviso(null); }}>
        {conSecurityOps ? 'Entrar con la clave del SIIO' : 'Entrar con la cuenta de SecurityOps'}
      </button>}
    </form>
  </IngresoMarca>;
}
// El rótulo sobre el título de cada pantalla es la fecha de hoy en Bogotá, como en SecurityOps: el área ya la dice la cabecera azul.
function fechaDeHoyBogota() {
  return new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
}
// El área del menú a la que pertenece cada pantalla (decisión de Juan, 2026-10-09); va en la cabecera azul.
function areaFor(route: Route) {
  if (route.page === 'siio' || route.page === 'modelos') return 'Gerencia';
  if (route.page === 'tenders') return 'Licitaciones';
  if (route.page === 'users') return 'Administración';
  if (route.page === 'agents') return 'IT';
  if (route.page === 'estudios') return 'Seguridad';
  if (route.page === 'programacion') return 'Programación';
  return 'Comercial';
}
function titleFor(route: Route, profile?: Profile | null) {
  if (route.page === 'opportunities') return 'Oportunidades';
  if (route.page === 'quotes') return 'Cotizar';
  if (route.page === 'tenders') return 'Licitaciones';
  if (route.page === 'clients') return profile?.role === 'comercial' ? 'Mis clientes' : 'Clientes';
  if (route.page === 'detail') return 'Detalle de oportunidad';
  if (route.page === 'new') return 'Crear oportunidad';
  if (route.page === 'edit') return 'Editar oportunidad';
  if (route.page === 'dashboard') return 'Dashboard';
  if (route.page === 'dashboard2') return 'Dashboard';
  if (route.page === 'siio') return 'Torre de Control';
  if (route.page === 'modelos') return 'Cotizador de modelos';
  if (route.page === 'consultant') return 'Detalle de consultor';
  if (route.page === 'goals') return canWriteGoals(profile) ? 'Cargar metas' : 'Mis metas';
  if (route.page === 'alerts') return 'Prioridades Comerciales';
  if (route.page === 'centinel') return 'Prioridades Comerciales';
  if (route.page === 'users') return 'Usuarios y permisos';
  if (route.page === 'agents') return 'Agentes';
  if (route.page === 'estudios') return 'Estudios de seguridad';
  if (route.page === 'programacion') return 'Programación de turnos';
  return 'Inicio comercial';
}
function Nav({ route, currentProfile, onNavigate }: { route: Route; currentProfile: Profile | null; onNavigate?: () => void }) {
  // Licitaciones tiene una entrada por vista: sólo se marca la vista abierta (Empresa y Lecciones se marcan como Radar).
  const isActiveHref = (href: string) => {
    if (href.startsWith('#/tenders?view=')) {
      if (route.page !== 'tenders') return false;
      const view = tenderViewFromHash();
      return href === `#/tenders?view=${view === 'configuracion' || view === 'lecciones' || view === 'aliados' || view === 'requisitos' ? 'radar' : view}`;
    }
    return href.includes(route.page) || (route.page === 'dashboard' && href === '#/dashboard2');
  };
  const handleNav = () => { if (onNavigate) onNavigate(); };
  return <nav className="nav-domain-groups">
    {getVisibleNavGroups(currentProfile).map(group => <div className="nav-section" key={group.title}><span className="nav-section-title">{group.title}</span>{group.items.map(item => item.page === 'programacion' ? <ProgramacionNav key={item.href} label={item.label} onNavigate={handleNav} /> : item.external ? <a key={item.href} href={item.href} target="_blank" rel="noopener noreferrer"><NavIcon href={item.href} /><span>{item.label}</span></a> : <a key={item.href} onClick={handleNav} className={`${item.page === 'tenders' ? 'nav-parent ' : ''}${isActiveHref(item.href) ? 'active' : ''}`} href={item.href}><NavIcon href={item.href} /><span>{item.label}</span></a>)}</div>)}
  </nav>;
}
function RouterView({ route, data, refresh }: { route: Route; data: Bootstrap; refresh: () => Promise<void> }) {
  if (route.page === 'invalid') return <div className="error">URL inválida o sección no encontrada.</div>;
  if (!canAccessRoute(data.currentProfile, route.page)) return <div className="error">No tienes permiso para ver esta sección.</div>;
  if (route.page === 'clients') return <ClientsView currentProfile={data.currentProfile} />;
  if (route.page === 'opportunities') return <OpportunityList data={data} />;
  if (route.page === 'tenders') return <TendersModule view={tenderViewFromHash()} data={data} refresh={refresh} request={api} navigate={go} />;
  if (route.page === 'detail' && route.id) return <OpportunityDetail id={route.id} data={data} refresh={refresh} />;
  if (route.page === 'new') return <OpportunityForm data={data} refresh={refresh} />;
  if (route.page === 'edit' && route.id) return <OpportunityForm data={data} id={route.id} refresh={refresh} />;
  if (route.page === 'dashboard' || route.page === 'dashboard2') return <ManagerDashboardV2 data={data} refresh={refresh} />;
  if (route.page === 'siio') return <SiioDashboard currentProfile={data.currentProfile} />;
  if (route.page === 'modelos') return <CotizadorModelos />;
  if (route.page === 'consultant' && route.id) return <ConsultantDetail data={data} ownerId={route.id} />;
  if (route.page === 'goals') return <GoalsCompliance data={data} refresh={refresh} />;
  if (route.page === 'alerts') return <VigiaCommercial
    commercialOwners={data.profiles.filter(isCommercialProfile).map(profile => ({ id: profile.id, full_name: profile.full_name }))}
    canOpenOpportunity={isModulePermissionEligible(data.currentProfile.role, 'modulo_oportunidades') && Boolean(data.currentProfile.permissions?.includes('modulo_oportunidades'))}
    dealTypeById={new Map(data.opportunities.map(o => [o.id, o.client_deal_type ?? null]))}
  />;
  if (route.page === 'users') return <UsersAdmin currentProfile={data.currentProfile} />;
  if (route.page === 'agents') return <AgentsView key={route.id || 'agents'} agentId={route.id} />;
  if (route.page === 'estudios') return <EstudiosSeguridadView studyId={route.id} navigate={go} />;
  if (route.page === 'programacion') return <ProgramacionView />;
  if (route.page === 'quotes') return <QuotesSection id={route.id} opportunities={data.opportunities} navigate={go} seller={{ name: data.currentProfile.full_name, email: data.currentProfile.microsoft_email, phone: data.currentProfile.whatsapp_phone || null }} />;
  const hasOpportunities = isModulePermissionEligible(data.currentProfile.role, 'modulo_oportunidades') && Boolean(data.currentProfile.permissions?.includes('modulo_oportunidades'));
  // Quien sólo entra a Programación (u otra pestaña sin Oportunidades) no ve el tablero comercial.
  if (!hasOpportunities) return <NoCommercialHome profile={data.currentProfile} />;
  if (data.currentProfile.role === 'comercial') return <CommercialPersonalDashboard data={data} refresh={refresh} />;
  return <Home data={data} />;
}
function NoCommercialHome({ profile }: { profile: Profile }) {
  const programacion = isModulePermissionEligible(profile.role, 'modulo_programacion') && Boolean(profile.permissions?.includes('modulo_programacion'));
  return <section className="stack">
    <Panel title={`Hola, ${profile.full_name.split(' ')[0] || profile.full_name}`}>
      {programacion
        ? <p>Su trabajo está en Programación de turnos. <a href="#/programacion">Abrir Programación</a></p>
        : profile.role === 'comercial'
          // Un comercial sin el módulo de oportunidades no ve "Mi día" en el menú (navPermissions, isNavItemVisible)
          // y llega aquí. Decirle cuál acceso le falta le ahorra la adivinanza, a él y a quien se lo tiene que dar.
          ? <p>Para entrar a <strong>Mi día</strong> y a su cartera le falta el acceso a <strong>Oportunidades</strong>. Pídaselo a su administrador del SIIO.</p>
          : <p>Use el menú de la izquierda para entrar a sus secciones. Si no ve ninguna, pida acceso a quien administra el SIIO.</p>}
    </Panel>
  </section>;
}
function stageTone(stageCode?: string | null) {
  if (stageCode === 'aprobado') return 'success';
  if (stageCode === 'perdido' || stageCode === 'descartado') return 'danger';
  if (stageCode === 'negociacion' || stageCode === 'sustentacion') return 'amber';
  if (stageCode === 'envio_oferta') return 'purple';
  return 'blue';
}
function Home({ data }: { data: Bootstrap }) {
  const active = data.opportunities.filter(o => !['aprobado','perdido','descartado'].includes(o.stage_code)).length;
  const largestStage = [...data.summary].sort((a,b)=>Number(b.total_offer_value)-Number(a.total_offer_value))[0];
  // Una sola definición de "estancada" en todo el producto: días en la etapa, la misma regla que usa Mi día.
  const stalled = stalledInStage(data.opportunities.filter(o => !isTerminalStage(o.stage_code)));
  return <section className="stack dashboard-home">
    <ExecutiveSummary data={data} active={active} largestStage={largestStage} />
    <div className="grid kpis">
      <Kpi icon="◉" tone="blue" label="Oportunidades activas" value={active.toString()} hint={`${data.totals.count} oportunidades en base`} meta="Gestión comercial vigente" />
      <Kpi icon="$" tone="purple" label="Valor total pipeline" value={fmtMoneyCompact(data.totals.pipeline)} hint="Todas las etapas" meta={fmtMoney(data.totals.pipeline)} />
      <Kpi icon="≈" tone="indigo" label="Valor ponderado" value={fmtMoneyCompact(data.totals.weighted)} hint="Probabilidad por etapa" meta={fmtMoney(data.totals.weighted)} />
      <Kpi icon="✓" tone="green" label="Aprobado / ganado" value={fmtMoneyCompact(data.totals.approved)} hint="Ventas aprobadas" meta={fmtMoney(data.totals.approved)} />
      <Kpi icon={stalled.length ? '!' : '✓'} tone={stalled.length ? 'amber' : 'green'} label="Estancadas" value={stalled.length.toString()} hint="Llevan demasiado en su etapa y sin próxima gestión" meta={stalled.length ? 'Requiere atención' : 'Todo al día'} />
    </div>
    <Panel title="Pipeline por etapa"><StageBars summary={data.summary} /></Panel>
    <div className="grid two dashboard-panels">
      <Panel title="Top oportunidades próximas a cierre"><MiniTable rows={data.topClosing.slice(0, 9)} /></Panel>
      <Panel title="Se están enfriando">{stalled.length ? <MiniTable rows={stalled.slice(0, 9).map(row => row.opportunity)} /> : <EmptyState title="Ninguna estancada" text="Ninguna oportunidad lleva más días en su etapa de los que admite, sin una próxima gestión agendada." />}</Panel>
    </div>
  </section>;
}
function ExecutiveSummary({ data, active, largestStage }: { data: Bootstrap; active: number; largestStage?: SummaryRow }) {
  return <section className="executive-hero">
    <div>
      <span className="eyebrow">Vista ejecutiva comercial</span>
      <h2>Seguimiento de ventas y salud del pipeline</h2>
      <p>Resumen gerencial de oportunidades, valor ponderado, cierres aprobados y alertas operativas para priorizar gestión comercial.</p>
    </div>
    <div className="hero-facts">
      <div><small>Foco actual</small><strong>{active} activas</strong></div>
      <div><small>Etapa dominante</small><strong>{largestStage?.stage_name || '—'}</strong></div>
      <div><small>Base</small><strong>{data.totals.count} registros</strong></div>
    </div>
  </section>;
}
function Kpi({ label, value, hint, tone, icon, meta }: { label: string; value: string; hint: string; tone?: 'warn'|'ok'|'blue'|'purple'|'indigo'|'green'|'amber'; icon?: string; meta?: string }) {
  return <div className={`card kpi ${tone||''}`}>
    <div className="kpi-head"><span className="kpi-icon">{icon || '•'}</span><small>{label}</small></div>
    <strong>{value}</strong>
    <span>{hint}</span>
    {meta && <em>{meta}</em>}
  </div>;
}
function Panel({ title, children, id, className = '' }: { title: string; children: React.ReactNode; id?: string; className?: string }) { return <section id={id} className={`panel${className ? ` ${className}` : ''}`}><h2>{title}</h2>{children}</section>; }
function StageBars({ summary }: { summary: SummaryRow[] }) {
  const max = Math.max(...summary.map(s => Number(s.total_offer_value)), 1);
  const total = summary.reduce((acc, s) => acc + Number(s.total_offer_value || 0), 0) || 1;
  return <div className="bars">{summary.map(s => {
    const pct = Math.round((Number(s.total_offer_value || 0) / total) * 100);
    return <div className={`barrow stage-${stageTone(s.stage_code)}`} key={s.stage_code}>
      <div className="barlabel"><strong>{s.stage_name}</strong><span>{s.opportunities_count} ops · {pct}% del pipeline</span></div>
      <div className="bar"><span style={{ width: `${Math.max(3, (Number(s.total_offer_value)/max)*100)}%` }} /></div>
      <small><b>{fmtMoney(s.total_offer_value)}</b><br/>{fmtMoney(s.weighted_pipeline_value)} ponderado</small>
    </div>;
  })}</div>;
}
function ServicePipelineBreakdown({ rows }: { rows: Array<{ key: string; label: string; count: number; value: number; weighted: number; share: number }> }) {
  if (!rows.length) return <EmptyState title="Sin pipeline activo" text="No hay oportunidades activas para agrupar por servicio." />;
  const max = Math.max(...rows.map(r => r.value), 1);
  return <div className="service-pipeline-list">{rows.map(row => <div className="service-pipeline-row" key={row.key}>
    <div className="service-pipeline-label"><strong>{row.label}</strong><span>{row.count} oportunidades activas · {row.share}% del pipeline activo por servicio</span></div>
    <div className="service-pipeline-track"><span style={{ width: `${Math.max(4, row.value / max * 100)}%` }} /></div>
    <div className="service-pipeline-meta"><strong>{fmtMoneyCompact(row.value)}</strong><span>{fmtMoneyCompact(row.weighted)} forecast</span></div>
  </div>)}</div>;
}
function MiniTable({ rows, empty = 'Sin registros' }: { rows: Opportunity[]; empty?: string }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return <table className="mini-table"><tbody>{rows.map(o => <tr key={o.id} onClick={() => go(`#/detail/${o.id}`)} className="clickable"><td><strong>{o.company_name}</strong><br/><small>{o.owner_name || 'Sin comercial'} · <Badge tone={stageTone(o.stage_code)}>{o.stage_name}</Badge></small></td><td>{fmtMoney(o.offer_value)}</td></tr>)}</tbody></table>;
}
function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><div>✓</div><strong>{title}</strong><p>{text}</p></div>;
}

type SortDirection = 'asc' | 'desc';
type SortConfig<K extends string> = { key: K; direction: SortDirection };
function compareSortValues(a: string | number | null | undefined, b: string | number | null | undefined, direction: SortDirection) {
  const emptyA = a === null || a === undefined || a === '';
  const emptyB = b === null || b === undefined || b === '';
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;
  const result = typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'es', { sensitivity: 'base', numeric: true });
  return direction === 'asc' ? result : -result;
}
function SortableTh<K extends string>({ label, sortKey, sortConfig, onSort }: { label: string; sortKey: K; sortConfig: SortConfig<K>; onSort: (key: K) => void }) {
  const active = sortConfig.key === sortKey;
  return <th aria-sort={active ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" className={`sortable-th ${active ? 'active' : ''}`} onClick={() => onSort(sortKey)} title={`Ordenar por ${label}`}>{label}<span className="sort-indicator">{active ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '↕'}</span></button></th>;
}
function nextSort<K extends string>(current: SortConfig<K>, key: K): SortConfig<K> { return current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: 'asc' }; }
function sortTenderCards(rows: PublicTender[], tenderSortKey: TenderSortKey, tenderSortDirection: SortDirection) {
  const tenderSortValue = (t: PublicTender): string | number => {
    if (tenderSortKey === 'value') return Number(t.value || 0);
    if (tenderSortKey === 'score') return Number(t.score || 0);
    if (tenderSortKey === 'entity') return t.entity || '';
    if (tenderSortKey === 'source') return t.source || '';
    return t.deadline || '';
  };
  return [...rows].sort((a, b) => compareSortValues(tenderSortValue(a), tenderSortValue(b), tenderSortDirection));
}

type ClienteActual = { nombre: string | null; identificacion: { tipo: string | null; numero: string; digito_de_verificacion: string | null } | null; atendido_por: string | null; departamento: string | null; productos: string[]; tipos_de_servicio: string[] };
// Los productos de Avancys vienen como "[MO001] GPRS VIGILANCIA ELECTRONICA + REACCIÓN CON
// VIGILANCIA HUMANA". En una tabla sólo cabe el código; el nombre completo va en el `title`.
function codigoDeProducto(nombre: string) {
  return /^\[([^\]]+)\]/.exec(nombre)?.[1] || nombre.slice(0, 18);
}
type MisClientesRespuesta = { total: number; clientes: ClienteActual[]; as_of: string | null; recortada: boolean; con_servicios?: boolean; alcance?: 'propios' | 'todos' | null; puede_ver_todo?: boolean; motivo?: string; heredados?: { comercial: string; motivo: string }[] };

type OportunidadDelCliente = { id: string; company_name: string; stage_name: string | null; service_type_name: string | null; offer_value: number | null; owner_name: string | null; expected_close_date: string | null; last_interaction_at: string | null };
type ClienteDetalle = {
  avancys: { cliente: { nombre: string | null } | null; total_contratos: number; total_puestos: number; puestos_listados: number; as_of: string | null; contratos: { nombre: string | null; inicia: string | null; vence: string | null; total_puestos: number; puestos: { codigo: string | null; nombre: string | null }[] }[] } | null;
  motivo: string | null;
  oportunidades: OportunidadDelCliente[];
  emparejamiento: 'enlace_confirmado' | 'nombre_aproximado' | 'sin_coincidencias';
  candidato_enlace: { client_id: string; veces: number } | null;
  se_provisiona: boolean | null;
};

/**
 * Un cliente abierto: lo que tiene con nosotros y lo que el CRM sabe de él.
 *
 * El cliente es lo primero y la oportunidad cuelga de él (Juan, 2026-10-29). Hasta ahora la lista
 * se miraba y ya; esto es lo que la vuelve un punto de partida para el seguimiento.
 *
 * Se consulta al abrir la fila, no al cargar la lista: son 1.439 clientes y nadie abre más de unos
 * pocos.
 */
function ClienteAbierto({ cliente }: { cliente: ClienteActual }) {
  const [estado, setEstado] = useState<'cargando'|'listo'|'error'>('cargando');
  const [datos, setDatos] = useState<ClienteDetalle | null>(null);
  const [error, setError] = useState('');
  const [enlazando, setEnlazando] = useState(false);
  const [marcando, setMarcando] = useState(false);
  const [marcaError, setMarcaError] = useState('');
  const [enlaceError, setEnlaceError] = useState('');
  const [recargar, setRecargar] = useState(0);
  const nit = cliente.identificacion?.numero || '';
  const nombre = cliente.nombre || '';
  useEffect(() => {
    let vigente = true;
    (async () => {
      setEstado('cargando'); setError('');
      try {
        const r = await api<ClienteDetalle>(`/api/avancys/cliente?nit=${encodeURIComponent(nit)}&nombre=${encodeURIComponent(nombre)}`);
        if (vigente) { setDatos(r); setEstado('listo'); }
      } catch (err) {
        if (!vigente) return;
        setError(err instanceof Error ? err.message : String(err)); setEstado('error');
      }
    })();
    return () => { vigente = false; };
  }, [nit, nombre, recargar]);
  if (estado === 'cargando') return <p className="muted">Consultando…</p>;
  if (estado === 'error') return <p className="muted">No fue posible abrir el cliente: {error}</p>;
  if (!datos) return null;
  const av = datos.avancys;
  return <div className="stack">
    <div>
      {/* Si a este cliente se le provisiona el mes. Lo declara una persona porque Avancys no
          distingue al cliente público, y de esa marca depende en qué mes cuenta la plata: los de
          mes vencido prestan el servicio en agosto y se factura en septiembre. */}
      <label className="check-filter">
        <input type="checkbox" checked={datos.se_provisiona === true} disabled={marcando} onChange={async e => {
          const activo = e.target.checked;
          setMarcando(true); setMarcaError('');
          try {
            await api('/api/avancys/cliente-provision', { method: 'PUT', body: JSON.stringify({ avancys_ref_num: nit, avancys_nombre: nombre, activo }) });
            setRecargar(n => n + 1);
          } catch (err) { setMarcaError(err instanceof Error ? err.message : String(err)); }
          finally { setMarcando(false); }
        }} /> Se le provisiona el mes (facturación mes vencido)
      </label>
      {datos.se_provisiona === null && <small className="muted"> · nadie lo ha declarado todavía</small>}
      {marcaError && <><br/><small className="muted">{marcaError}</small></>}
    </div>
    <div>
      <strong>Lo que tiene con nosotros</strong>
      {datos.motivo && <p className="muted">{datos.motivo}</p>}
      {av && <>
        <p className="muted">{av.total_contratos} {av.total_contratos === 1 ? 'contrato' : 'contratos'} · {av.total_puestos} {av.total_puestos === 1 ? 'puesto' : 'puestos'}{av.as_of ? ` · datos de Avancys al ${av.as_of.slice(0, 10)}` : ''}</p>
        <ul className="dashboard-simple-list">
          {av.contratos.slice(0, 10).map(c => <li key={c.nombre || ''}>
            <strong>{c.nombre || 'Sin nombre'}</strong>
            <span>{c.total_puestos} {c.total_puestos === 1 ? 'puesto' : 'puestos'}{c.vence ? ` · vence ${c.vence}` : ''}</span>
          </li>)}
        </ul>
        {av.contratos.length > 10 && <p className="muted">y {av.contratos.length - 10} contratos más.</p>}
      </>}
    </div>
    <div>
      <strong>Oportunidades en el CRM</strong>
      {/* Emparejadas por nombre, no por NIT: lo tienen 2 de 411 oportunidades. Se dice en pantalla
          para que nadie lea esta lista como una verdad del sistema. */}
      {datos.oportunidades.length === 0
        ? <p className="muted">Ninguna oportunidad coincide con este nombre.</p>
        : <>
          {datos.emparejamiento === 'enlace_confirmado'
            ? <p className="muted">Son sus oportunidades: alguien confirmó que este es el mismo cliente.</p>
            : <p className="muted">{datos.oportunidades.length} {datos.oportunidades.length === 1 ? 'coincidencia' : 'coincidencias'} por nombre, no por identificación: revísela antes de darla por suya.</p>}
          {/* El sistema propone; confirma una persona. A partir de ahí deja de adivinarse por nombre. */}
          {datos.candidato_enlace && nit && <p>
            <button type="button" className="secondary" disabled={enlazando} onClick={async () => {
              setEnlazando(true); setEnlaceError('');
              try {
                await api('/api/avancys/cliente-enlace', { method: 'PUT', body: JSON.stringify({ client_id: datos.candidato_enlace!.client_id, avancys_ref_num: nit, avancys_nombre: nombre }) });
                setRecargar(n => n + 1);
              } catch (err) { setEnlaceError(err instanceof Error ? err.message : String(err)); }
              finally { setEnlazando(false); }
            }}>{enlazando ? 'Guardando…' : 'Sí, es el mismo cliente'}</button>
            {enlaceError && <><br/><small className="muted">{enlaceError}</small></>}
          </p>}
          <table className="mini-table"><tbody>
            {datos.oportunidades.slice(0, 10).map(o => <tr key={o.id} className="clickable" onClick={() => go(`#/detail/${o.id}`)}>
              <td><strong>{o.company_name}</strong><br/><small>{o.owner_name || 'Sin comercial'}{o.stage_name ? ` · ${o.stage_name}` : ''}</small></td>
              <td className="numeric-value">{fmtMoney(o.offer_value)}</td>
            </tr>)}
          </tbody></table>
        </>}
      <p><a className="button secondary" href="#/new">Crear oportunidad</a></p>
    </div>
  </div>;
}

// Los clientes que la empresa ya tiene. Pantalla propia, al lado de Oportunidades.
//
// El CRM sólo mostraba el embudo de lo nuevo; los clientes actuales viven en Avancys y aquí se leen
// en vivo. No se copian: lo que se ve es lo que hay allá en este momento, con su fecha de corte.
//
// El cliente es lo primero y la oportunidad cuelga de él, no al revés (Juan, 2026-10-29). Las
// oportunidades de cada cliente todavía no se muestran aquí: es el siguiente paso.
//
// Dos alcances en la misma pantalla: el comercial ve los que atiende, la dirección ve todos. Quien
// decide es el servidor, por el perfil; aquí sólo se rotula.
function ClientsView({ currentProfile }: { currentProfile: Profile }) {
  const [estado, setEstado] = useState<'cargando'|'listo'|'error'>('cargando');
  // Los servicios llegan después que la lista, así que tienen su propio estado. Sin esto la
  // pantalla decía "no están disponibles" mientras simplemente no habían llegado: dos cosas
  // distintas contadas igual, y Juan lo vio en producción el 2026-10-29.
  const [servicios, setServicios] = useState<'cargando'|'listos'|'fallaron'>('cargando');
  const [datos, setDatos] = useState<MisClientesRespuesta | null>(null);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState('');
  const mios = currentProfile?.role === 'comercial';
  // En dos tiempos, y por una medición: la lista sola tarda 1,5 s y con los productos de cada
  // cliente, 8 s con los 1.439 de la compañía. Primero la lista —con la que ya se busca y se
  // llama— y los productos después, que sólo alimentan dos filtros.
  useEffect(() => {
    let vigente = true;
    (async () => {
      // El alcance lo manda la Vista Admin / Vista Comercial que ya tiene el CRM: en Vista
      // Comercial `currentProfile` llega con rol comercial, así que `mios` ya lo refleja. Pedir
      // menos siempre se concede; pedir más lo comprueba el servidor contra el rol real.
      const alcance = mios ? '&alcance=propios' : '';
      setEstado('cargando'); setServicios('cargando'); setError('');
      try {
        const rapida = await api<MisClientesRespuesta>(`/api/avancys/mis-clientes?sin_servicios=1${alcance}`);
        if (!vigente) return;
        setDatos(rapida); setEstado('listo');
      } catch (err) {
        if (!vigente) return;
        setError(err instanceof Error ? err.message : String(err)); setEstado('error');
        return;
      }
      try {
        const completa = await api<MisClientesRespuesta>(`/api/avancys/mis-clientes?${alcance.slice(1)}`);
        if (vigente) { setDatos(completa); setServicios('listos'); }
      } catch {
        // La lista ya está en pantalla; si esto falla, sólo faltan dos filtros y se declara abajo.
        if (vigente) setServicios('fallaron');
      }
    })();
    return () => { vigente = false; };
  }, [mios]);
  const [comercial, setComercial] = useState('');
  const [departamento, setDepartamento] = useState('');
  const [producto, setProducto] = useState('');
  const [tipoServicio, setTipoServicio] = useState('');
  // Cada filtro se arma con lo que de verdad trajo la lista, no con un catálogo fijo: si ningún
  // cliente tiene cierto producto, ese producto no debe aparecer para filtrar por él.
  const valoresDe = (saca: (c: ClienteActual) => (string | null)[]) => {
    const vistos = new Set((datos?.clientes || []).flatMap(saca).filter((v): v is string => Boolean(v)));
    return Array.from(vistos).sort((a, b) => a.localeCompare(b));
  };
  const comerciales = useMemo(() => valoresDe(c => [c.atendido_por]), [datos]);
  const departamentos = useMemo(() => valoresDe(c => [c.departamento]), [datos]);
  const productos = useMemo(() => valoresDe(c => c.productos), [datos]);
  const tiposServicio = useMemo(() => valoresDe(c => c.tipos_de_servicio), [datos]);
  const hayFiltro = Boolean(filtro || comercial || departamento || producto || tipoServicio);
  const [pagina, setPagina] = useState(1);
  const [abierto, setAbierto] = useState<string | null>(null);
  const POR_PAGINA = 50;
  useEffect(() => { setPagina(1); }, [filtro, comercial, departamento, producto, tipoServicio]);
  const limpiar = () => { setFiltro(''); setComercial(''); setDepartamento(''); setProducto(''); setTipoServicio(''); };
  const visibles = (datos?.clientes || []).filter(c => {
    if (comercial && c.atendido_por !== comercial) return false;
    if (departamento && c.departamento !== departamento) return false;
    if (producto && !c.productos.includes(producto)) return false;
    if (tipoServicio && !c.tipos_de_servicio.includes(tipoServicio)) return false;
    if (!filtro.trim()) return true;
    const texto = `${c.nombre || ''} ${c.identificacion?.numero || ''}`.toLowerCase();
    return texto.includes(filtro.trim().toLowerCase());
  });
  // Sin título: la pantalla ya se llama "Clientes" en el encabezado, y repetirlo era ruido.
  return <section className="panel">
    <p className="muted">Los clientes que la empresa ya tiene. Se leen de Avancys en vivo; no se copian al CRM.</p>
    {!mios && <VincularAvancys />}
    {estado === 'cargando' && <p className="muted">Consultando Avancys…</p>}
    {estado === 'error' && <p className="muted">No fue posible consultar Avancys: {error}</p>}
    {estado === 'listo' && datos && <>
      {datos.motivo && <p className="muted">{datos.motivo}</p>}
      {(datos.heredados || []).map(h => <p className="muted" key={h.comercial}>Incluye los clientes de {h.comercial}. {h.motivo}</p>)}
      {datos.total > 0 && <>
        <div className="filters opportunity-filters compact-dashboard-filters">
          <input placeholder="Buscar cliente o NIT…" value={filtro} onChange={e => setFiltro(e.target.value)} />
          {comerciales.length > 1 && <Select value={comercial} onChange={setComercial} options={comerciales.map(n => [n, n])} empty="Comerciales" />}
          {departamentos.length > 1 && <Select value={departamento} onChange={setDepartamento} options={departamentos.map(n => [n, n])} empty="Departamentos" />}
          {productos.length > 1 && <Select value={producto} onChange={setProducto} options={productos.map(n => [n, n])} empty="Productos" />}
          {tiposServicio.length > 1 && <Select value={tipoServicio} onChange={setTipoServicio} options={tiposServicio.map(n => [n, n])} empty="Tipo de servicio" />}
          {hayFiltro && <button className="secondary" onClick={limpiar}>Limpiar</button>}
        </div>
        <p className="muted filter-summary">
          <strong>{visibles.length}</strong>{visibles.length === datos.total ? '' : ` de ${datos.total}`} {visibles.length === 1 ? 'cliente' : 'clientes'}{datos.alcance === 'todos' ? ' en la compañía' : ' a su cargo'}{datos.as_of ? ` · datos de Avancys al ${datos.as_of.slice(0, 10)}` : ''}{datos.recortada ? ' · lista recortada' : ''}
          {servicios === 'cargando' && <> · <span className="muted">consultando qué le prestamos a cada uno…</span></>}
        </p>
        {servicios === 'fallaron' && <p className="muted">No se pudo leer qué le prestamos a cada cliente, así que los filtros de producto y tipo de servicio no están disponibles.</p>}
        <div className="tablewrap"><table>
          <thead><tr>
            <th>Cliente</th><th>NIT</th><th>Departamento</th><th>Servicios</th>
            {comerciales.length > 1 && <th>Comercial</th>}
          </tr></thead>
          <tbody>
            {visibles.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((c, i) => { const clave = `${c.identificacion?.numero || c.nombre || ''}-${i}`; return <Fragment key={clave}>
            <tr className="clickable" onClick={() => setAbierto(actual => actual === clave ? null : clave)}>
              <td><strong>{c.nombre || 'Sin nombre'}</strong></td>
              <td>{c.identificacion ? `${c.identificacion.numero}${c.identificacion.digito_de_verificacion ? `-${c.identificacion.digito_de_verificacion}` : ''}` : <span className="muted">Sin identificación</span>}</td>
              <td>{c.departamento || <span className="muted">—</span>}</td>
              {/* El código, no el nombre: "[MO001] GPRS VIGILANCIA ELECTRONICA + REACCIÓN CON
                  VIGILANCIA HUMANA" ocupaba dos renglones por fila. El nombre completo queda en
                  el `title`, al pasar el mouse. */}
              <td>{c.productos.length
                ? c.productos.map(nombre => <span key={nombre} title={nombre}><Badge>{codigoDeProducto(nombre)}</Badge></span>)
                : servicios === 'cargando' ? <span className="muted">…</span> : <span className="muted">—</span>}</td>
              {comerciales.length > 1 && <td>{c.atendido_por || <span className="muted">—</span>}</td>}
            </tr>
            {abierto === clave && <tr><td colSpan={comerciales.length > 1 ? 5 : 4}><ClienteAbierto cliente={c} /></td></tr>}
          </Fragment>; })}
          </tbody>
        </table></div>
        {visibles.length > POR_PAGINA && <Pagination page={pagina} total={visibles.length} pageSize={POR_PAGINA} onChange={setPagina} label="Páginas de clientes" />}
        {visibles.length === 0 && <p className="muted">Ningún cliente coincide con los filtros.</p>}
      </>}
    </>}
  </section>;
}

function OpportunityList({ data }: { data: Bootstrap }) {
  const [q, setQ] = useState(hashQueryParam('q')); const [owner, setOwner] = useState(hashQueryParam('owner')); const [regional, setRegional] = useState(hashQueryParam('regional')); const [stage, setStage] = useState(hashQueryParam('stage')); const [service, setService] = useState(hashQueryParam('service')); const [customerSegmentFilter, setCustomerSegmentFilter] = useState(hashQueryParam('segment')); const [period, setPeriod] = useState<DashboardPeriodFilter>(hashQueryParam('period') as DashboardPeriodFilter); const [onlyActive, setOnlyActive] = useState(hashQueryParam('active') !== 'all'); const [onlyWithoutNextAction, setOnlyWithoutNextAction] = useState(hashQueryParam('sin_gestion') === '1');
  const [sortConfig, setSortConfig] = useState<SortConfig<'client'|'owner'|'regional'|'stage'|'product'|'segment'|'value'|'close'|'last'>>({ key: 'client', direction: 'asc' });
  const [opportunitiesPage, setOpportunitiesPage] = useState(1);
  // "Ordenar por urgencia": usa el motor de prioridades de AGT-003 (antes la pantalla Prioridades Comerciales).
  const [urgencySort, setUrgencySort] = useState(false);
  const priorities = usePrioritiesById(urgencySort);
  const commercialProfiles = data.profiles.filter(isCommercialProfile);
  const regionals = useMemo(() => {
    const canonical = new Map<string, string>();
    data.opportunities.forEach(o => { const c = normalizeRegion(o.regional_nombre); if (c && !canonical.has(c)) canonical.set(c, c); });
    return Array.from(canonical.values()).sort((a,b) => a.localeCompare(b));
  }, [data.opportunities]);
  // Las licitaciones públicas son de AGT-002 (se trabajan en Licitaciones); aquí sólo aparecen si se filtran a propósito.
  const showTenders = service === AGT002_TENDER_SERVICE_TYPE;
  const listBase = showTenders ? data.opportunities : data.opportunities.filter(isAgt003CommercialOpportunity);
  const hiddenTenderCount = showTenders ? 0 : data.opportunities.length - listBase.length;
  const filtered = listBase.filter(o => matchesDashboardPeriod(o, period) && (!q || `${o.company_name} ${o.owner_name||''} ${o.sede||''} ${o.quote_city||''} ${o.regional_nombre||''} ${o.tipo_producto_original||''} ${o.service_type_name||''} ${o.legacy_excel_id||''}`.toLowerCase().includes(q.toLowerCase())) && (!owner || o.owner_id===owner) && (!regional || normalizeRegion(o.regional_nombre) === regional) && (!stage || o.stage_code===stage) && (!service || o.service_type_code===service) && matchesCustomerSegmentFilter(o, customerSegmentFilter) && (!onlyActive || !isTerminalStage(o.stage_code)) && (!onlyWithoutNextAction || (!isTerminalStage(o.stage_code) && !hasLiveNextAction({ nextActionAt: o.next_action_at }))));
  useEffect(() => { setOpportunitiesPage(1); }, [q, owner, regional, stage, service, customerSegmentFilter, period, onlyActive, onlyWithoutNextAction, sortConfig.key, sortConfig.direction, urgencySort]);
  const filteredTotals = filtered.reduce((acc, o) => {
    const value = Number(o.offer_value || 0);
    acc.pipeline += value;
    acc.weighted += Number(o.weighted_pipeline_value || 0);
    if (!isTerminalStage(o.stage_code)) acc.active++;
    if (o.customer_segment === 'cliente_nuevo') acc.newClients++;
    else if (o.customer_segment === 'cliente_actual') acc.currentClients++;
    else acc.pendingSegment++;
    return acc;
  }, { pipeline: 0, weighted: 0, active: 0, newClients: 0, currentClients: 0, pendingSegment: 0 });
  const averageFilteredValue = filtered.length ? filteredTotals.pipeline / filtered.length : 0;
  const topFilteredOpportunity = [...filtered].sort((a,b) => Number(b.offer_value || 0) - Number(a.offer_value || 0))[0];
  const stageLeader = Array.from(filtered.reduce((map, o) => {
    const row = map.get(o.stage_code) || { label: o.stage_name, count: 0, value: 0 };
    row.count++;
    row.value += Number(o.offer_value || 0);
    map.set(o.stage_code, row);
    return map;
  }, new Map<string, { label: string; count: number; value: number }>()).values()).sort((a,b) => b.value - a.value)[0];
  const opportunityInsightCards = [
    { label: 'Pipeline filtrado', value: fmtMoneyCompact(filteredTotals.pipeline), detail: filteredTotals.active === filtered.length ? `${filtered.length} oportunidades` : `${filtered.length} oportunidades · ${filteredTotals.active} activas`, tone: 'blue' },
    { label: 'Valor esperado', value: fmtMoneyCompact(filteredTotals.weighted), detail: filteredTotals.pipeline ? `${Math.round((filteredTotals.weighted / filteredTotals.pipeline) * 100)}% del valor filtrado` : 'Sin valor filtrado', tone: 'green' },
    { label: 'Ticket promedio', value: fmtMoneyCompact(averageFilteredValue), detail: topFilteredOpportunity ? 'Valor medio por oportunidad' : 'Sin oportunidades visibles', tone: 'purple' },
    { label: 'Clientes nuevos', value: String(filteredTotals.newClients), detail: 'Oportunidades de primera relación', tone: 'blue' },
    { label: 'Clientes actuales', value: String(filteredTotals.currentClients), detail: 'Cuentas existentes o antiguas', tone: 'green' },
    { label: 'Pendientes por clasificar', value: String(filteredTotals.pendingSegment), detail: 'Sin tipo de cliente diligenciado', tone: filteredTotals.pendingSegment ? 'amber' : 'green' },
    { label: 'Etapa dominante', value: stageLeader?.label || 'Sin etapa', detail: stageLeader ? `${stageLeader.count} oportunidades · ${fmtMoneyCompact(stageLeader.value)}` : 'No hay datos con estos filtros', tone: 'purple' },
  ];
  const sortedOpportunities = [...filtered].sort((a,b) => {
    const value = (o: Opportunity) => sortConfig.key === 'client' ? o.company_name : sortConfig.key === 'owner' ? (o.owner_name || '') : sortConfig.key === 'regional' ? (o.regional_nombre || '') : sortConfig.key === 'stage' ? (o.stage_order || 0) : sortConfig.key === 'product' ? (o.tipo_producto_original || o.service_type_name || '') : sortConfig.key === 'segment' ? customerSegmentDealLabel(o) : sortConfig.key === 'value' ? Number(o.offer_value || 0) : sortConfig.key === 'close' ? (o.expected_close_date || '') : (o.last_interaction_at || '');
    if (urgencySort && priorities.status === 'ready') {
      const urgency = (priorities.byId.get(b.id)?.score ?? -1) - (priorities.byId.get(a.id)?.score ?? -1);
      if (urgency) return urgency;
    }
    return compareSortValues(value(a), value(b), sortConfig.direction);
  });
  const sortBy = (key: typeof sortConfig.key) => setSortConfig(current => nextSort(current, key));
  const showUrgency = urgencySort && priorities.status === 'ready';
  const pagedOpportunities = sortedOpportunities.slice((opportunitiesPage - 1) * OPPORTUNITIES_PAGE_SIZE, opportunitiesPage * OPPORTUNITIES_PAGE_SIZE);
  return <section className="stack">
    <div className="filters opportunity-filters compact-dashboard-filters"><input placeholder="Buscar cliente, sede, ciudad o ID…" value={q} onChange={e=>setQ(e.target.value)} /> <Select value={period} onChange={v=>setPeriod(v as DashboardPeriodFilter)} options={[["todos","Todo el pipeline"],["mes_actual","Mes actual"],["proximos_30","Próximos 30 días"],["trimestre_actual","Trimestre actual"],["anio_actual","Año actual"]]} empty="Periodo"/> <Select value={owner} onChange={setOwner} options={commercialProfiles.map(p=>[p.id,p.full_name])} empty="Comerciales"/> <Select value={regional} onChange={setRegional} options={regionals.map(r=>[r,r])} empty="Regiones"/> <Select value={stage} onChange={setStage} options={data.stages.map(s=>[s.code,s.name])} empty="Etapas"/> <Select value={service} onChange={setService} options={data.services.map(s=>[s.code,s.name])} empty="Productos"/><Select value={customerSegmentFilter} onChange={setCustomerSegmentFilter} options={customerSegmentFilterOptions} empty="Clientes"/><label className="check-filter"><input type="checkbox" checked={onlyActive} onChange={e=>setOnlyActive(e.target.checked)} /> Pipeline activo</label><label className="check-filter"><input type="checkbox" checked={onlyWithoutNextAction} onChange={e=>setOnlyWithoutNextAction(e.target.checked)} /> Sin próxima gestión</label><button type="button" className={urgencySort ? '' : 'secondary'} aria-pressed={urgencySort} onClick={() => setUrgencySort(current => !current)}>Ordenar por urgencia</button><button className="secondary" onClick={()=>{ setQ(''); setPeriod(''); setOwner(''); setRegional(''); setStage(''); setService(''); setCustomerSegmentFilter(''); setOnlyActive(true); setOnlyWithoutNextAction(false); }}>Limpiar</button></div>
    {urgencySort && priorities.status === 'loading' && <p className="muted">Calculando urgencia…</p>}
    {urgencySort && priorities.status === 'error' && <p className="muted">La urgencia no está disponible en este momento; se mantiene el orden actual.</p>}
    <p className="muted filter-summary"><strong>{filtered.length}</strong> de {listBase.length} oportunidades {showTenders ? 'de licitación' : 'comerciales'} visibles.{hiddenTenderCount ? <> Las {hiddenTenderCount} licitaciones públicas se trabajan en <a href="#/tenders?view=oportunidades">Licitaciones</a>.</> : null}</p>
    <div className="opportunity-insight-grid" aria-label="Indicadores de oportunidades filtradas">{opportunityInsightCards.map(card => <div key={card.label} className={`opportunity-insight-card ${card.tone}`}><small>{card.label}</small><strong className="numeric-value">{card.value}</strong><span>{card.detail}</span>{card.label === 'Ticket promedio' && topFilteredOpportunity ? <em>La mayor: {topFilteredOpportunity.company_name} · {fmtMoneyCompact(topFilteredOpportunity.offer_value)}</em> : null}</div>)}</div>
    <LossReportPanel rows={filtered} />
    <div className="tablewrap"><table><thead><tr><SortableTh label="Cliente" sortKey="client" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Comercial" sortKey="owner" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Regional" sortKey="regional" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Etapa" sortKey="stage" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Tipo producto" sortKey="product" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Tipo cliente" sortKey="segment" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Valor" sortKey="value" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Cierre estimado" sortKey="close" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Último seguimiento" sortKey="last" sortConfig={sortConfig} onSort={sortBy}/>{showUrgency && <th>Urgencia</th>}</tr></thead><tbody>{pagedOpportunities.map(o => <tr key={o.id} className="clickable" onClick={() => go(`#/detail/${o.id}`)}><td><strong>{o.company_name}</strong><br/><small>{o.sede || o.quote_city || '—'}</small></td><td>{o.owner_name || '—'}</td><td>{normalizeRegion(o.regional_nombre) || '—'}</td><td><Badge>{o.stage_name}</Badge><StageStallBadge opportunity={o} /></td><td>{o.tipo_producto_original || o.service_type_name || '—'}</td><td><Badge tone={o.customer_segment ? 'blue' : 'amber'}>{customerSegmentDealLabel(o)}</Badge></td><td className="numeric-value">{fmtMoney(o.offer_value)}</td><td>{fmtDateOnly(o.expected_close_date)}</td><td>{fmtDate(o.last_interaction_at)}</td>{showUrgency && <td>{(() => { const priority = priorities.byId.get(o.id); return priority ? <><Badge tone={priority.level === 'alto' ? 'danger' : priority.level === 'medio' ? 'amber' : 'blue'}>{priorityReason(priority)}</Badge><br/><small>{priority.recommendation}</small></> : <small className="muted">Sin alerta</small>; })()}</td>}</tr>)}</tbody></table></div>
    <Pagination page={opportunitiesPage} pageSize={OPPORTUNITIES_PAGE_SIZE} total={filtered.length} onChange={setOpportunitiesPage} label="Paginación de oportunidades" />
  </section>;
}
function findTenderOwner(data: Bootstrap) {
  return data.profiles.find(p => p.microsoft_email?.toLowerCase() === 'directora.licitaciones@seguridadnacional.co') || data.currentProfile;
}
function buildTenderOpportunityPayload(tender: PublicTender, data: Bootstrap): OpportunityPayload {
  const owner = findTenderOwner(data);
  const notes = [
    `Origen: ${tender.source} / Radar Licitaciones`,
    `Referencia: ${tender.ref || tender.process_id || '—'}`,
    `Objeto: ${tender.title}`,
    `Entidad: ${tender.entity}`,
    `Ubicación: ${tender.city || tender.dept || '—'}`,
    `Score radar: ${tender.score}`,
    `Razones: ${tender.reasons.join(', ') || '—'}`,
    tender.url ? `Link fuente: ${tender.url}` : '',
  ].filter(Boolean).join('\n');
  return {
    company_name: tender.entity,
    owner_id: owner.id,
    stage_code: 'prospecto',
    service_type_code: 'licitacion_publica',
    offer_value: tender.value || 0,
    expected_close_date: tender.deadline || '',
    quote_city: tender.city || tender.dept || '',
    regional_nombre: tender.dept || '',
    sede: tender.ref || tender.process_id || '',
    economic_sector: 'Sector público',
    tipo_producto_original: 'Licitación Pública',
    observaciones: notes,
    external_source: `secop_radar:${tender.source}`,
  };
}
function tenderStatusLabel(status?: TenderInternalStatus) {
  if (status === 'en_revision') return 'En revisión';
  if (status === 'descartada') return 'Descartada';
  if (status === 'convertida_oportunidad') return 'Convertida';
  return 'Nueva';
}
function tenderStatusTone(status?: TenderInternalStatus) {
  if (status === 'convertida_oportunidad') return 'success';
  if (status === 'descartada') return 'danger';
  if (status === 'en_revision') return 'amber';
  return 'blue';
}
function tenderDeadlineBucket(tender: PublicTender): TenderDeadlineFilter | '31_plus' {
  if (!tender.deadline) return 'sin_fecha';
  const target = new Date(tender.deadline);
  target.setHours(0,0,0,0);
  const today = new Date();
  today.setHours(0,0,0,0);
  const days = Math.ceil((target.getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return 'vencida';
  if (days <= 7) return '0_7';
  if (days <= 15) return '8_15';
  if (days <= 30) return '16_30';
  return '31_plus';
}
function tenderDeadlineTone(tender: PublicTender) {
  const bucket = tenderDeadlineBucket(tender);
  if (bucket === 'vencida') return 'danger';
  if (bucket === '0_7') return 'amber';
  if (bucket === '8_15') return 'blue';
  if (bucket === 'sin_fecha') return 'muted';
  return 'success';
}
/** "Faltan N días" / "Cierra hoy" / "Cerró hace N días" for an ISO date (date-only, local calendar). */
function tenderCloseCountdown(value?: string | null) {
  if (!value) return 'Sin fecha de cierre';
  const close = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(close.getTime())) return '';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((close.getTime() - today.getTime()) / 86_400_000);
  if (days === 0) return 'Cierra hoy';
  if (days === 1) return 'Falta 1 día';
  if (days > 1) return `Faltan ${days} días`;
  return days === -1 ? 'Cerró hace 1 día' : `Cerró hace ${-days} días`;
}
function tenderDeadlineClass(tender: PublicTender) {
  const bucket = tenderDeadlineBucket(tender);
  if (bucket === 'vencida') return 'tender-deadline-overdue';
  if (bucket === '0_7') return 'tender-deadline-urgent';
  if (bucket === '8_15' || bucket === '16_30') return 'tender-deadline-soon';
  if (bucket === 'sin_fecha') return 'tender-deadline-empty';
  return 'tender-deadline-ok';
}
function isTenderPrioritizable(tender: PublicTender) {
  const status = tender.internal_status || 'nueva';
  return status !== 'descartada' && status !== 'convertida_oportunidad';
}
function tenderSourceTone(source?: string) {
  const s = (source || '').toLowerCase();
  if (s.includes('esu')) return 'purple';
  if (s.includes('tvec')) return 'green';
  if (s.includes('ii')) return 'blue';
  return 'amber';
}
function scoreLabel(score?: number) {
  const value = Number(score || 0);
  if (value >= 70) return 'Alto';
  if (value >= 40) return 'Medio';
  return 'Bajo / validar';
}
function Select({ id, value, onChange, options, empty, disabled = false, required = false }: { id?: string; value: string; onChange: (value: string) => void; options: string[][]; empty: string; disabled?: boolean; required?: boolean }) {
  return <select id={id} value={value} disabled={disabled} required={required} onChange={event => onChange(event.target.value)}>{empty ? <option value="">{empty}</option> : null}{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>;
}
function Badge({ children, tone }: { children: React.ReactNode; tone?: string }) { return <span className={`badge ${tone ? `badge-${tone}` : ''}`}>{children}</span>; }
// Mismo criterio que el servidor (409 CRM_PENDING_DECISIONS): un comercial atrasado crea nuevas cuando cumple la cuota
// diaria de decisiones (decisionQuota). Devuelve cuántas le faltan decidir hoy (0 = libre).
function commercialDecisionQuota(data: Bootstrap): DecisionQuota | null {
  if (data.currentProfile.role !== 'comercial') return null;
  return decisionQuota(pendingDecisions(data.opportunities.filter(o => o.owner_id === data.currentProfile.id)).length, data.decisionsToday || 0);
}
function blockingDecisionCount(data: Bootstrap): number {
  return commercialDecisionQuota(data)?.remaining || 0;
}
function NewOpportunityButton({ data }: { data: Bootstrap | null }) {
  const blocking = data ? blockingDecisionCount(data) : 0;
  if (!blocking) return <button onClick={() => go('#/new')}>Nueva oportunidad</button>;
  return <div className="topbar-actions">
    <button type="button" disabled aria-describedby="new-opportunity-blocked">Nueva oportunidad</button>
    <small id="new-opportunity-blocked" className="topbar-blocked-note">Decida {blocking === 1 ? '1 oportunidad más' : `${blocking} oportunidades más`} hoy en <a href="#/home">Mi día</a></small>
  </div>;
}
// Insignia de estancamiento (migración 145). Sólo aparece cuando la etapa tiene umbral y la oportunidad lo pasó;
// con fecha sembrada el texto dice "al menos", porque ese número es una cota inferior y no un dato exacto.
function StageStallBadge({ opportunity }: { opportunity: Opportunity }) {
  const stall = stageStaleness({
    stageEnteredAt: opportunity.stage_entered_at, measured: opportunity.stage_entered_at_measured,
    stalenessDays: opportunity.staleness_days, nextActionAt: opportunity.next_action_at, stageName: null,
  });
  if (!stall.stale) return null;
  return <><br/><Badge tone="amber">{stall.atLeast ? `≥ ${stall.days} días en la etapa` : `${stall.days} días en la etapa`}</Badge></>;
}
function MyDayGroup({ title, alerts, total, tone, empty }: { title: string; alerts: MyDayAlert[]; total: number; tone: string; empty: string }) {
  return <div className={`my-day-group my-day-${tone}`}>
    {title && <h4>{title}{total > alerts.length ? ` · mostrando ${alerts.length} de ${total}` : ''}</h4>}
    {alerts.length
      ? <div className="my-day-list">{alerts.map(a => <article className={`my-day-card${a.stale ? ' is-estancada' : ''}`} key={a.id}>
          <strong>{a.companyName}</strong>{a.stale && <Badge tone="amber">Estancada</Badge>}
          <p className="my-day-fact"><em>Qué pasó:</em> {a.fact}</p>
          <p className="my-day-gap"><em>Falta:</em> {a.gap}</p>
          <p className="my-day-goal"><em>Objetivo:</em> {a.goal}</p>
          <a className="button" href={a.ctaHref}>Preparar seguimiento</a>
        </article>)}</div>
      : (empty && <p className="my-day-empty">{empty}</p>)}
  </div>;
}
// F5: pérdidas por motivo y por competidor, sobre el mismo filtro que ya está aplicado al listado. Si no hay
// pérdidas en lo filtrado, no se muestra nada en vez de una tabla vacía.
function LossReportPanel({ rows }: { rows: Opportunity[] }) {
  const report = lossBreakdown(rows);
  if (!report.total) return null;
  const table = (title: string, groups: { label: string; count: number; value: number }[]) => <div className="loss-report-table">
    <h4>{title}</h4>
    <table className="mini-table"><tbody>{groups.map(group => <tr key={group.label}>
      <td>{group.label}</td><td className="numeric-value">{group.count}</td><td className="numeric-value">{fmtMoneyCompact(group.value)}</td>
    </tr>)}</tbody></table>
  </div>;
  return <details className="panel loss-report">
    <summary>Pérdidas en lo filtrado: {report.total} · {fmtMoneyCompact(report.value)}</summary>
    <div className="loss-report-grid">
      {table('Por motivo', report.byReason)}
      {table('Frente a quién', report.byCompetitor)}
    </div>
  </details>;
}
function Pagination({ page, pageSize, total, onChange, label }: { page: number; pageSize: number; total: number; onChange: (page: number) => void; label?: string }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize)); const current = Math.min(Math.max(1, page), totalPages);
  return <nav className="pagination" aria-label={label || 'Paginación'}><button type="button" className="secondary" onClick={() => onChange(current - 1)} disabled={current <= 1}>Anterior</button><span className="pagination-status">Página {current} de {totalPages}</span><button type="button" className="secondary" onClick={() => onChange(current + 1)} disabled={current >= totalPages}>Siguiente</button></nav>;
}
function OpportunityDecisionPanel({ opportunity, data, onChanged }: { opportunity: Opportunity; data: Bootstrap; onChanged: () => Promise<void> }) {
  const canResolveDelete = Boolean(data.currentProfile.permissions?.includes(DELETE_PERMISSION));
  if (isDeleteRequested(opportunity)) {
    return <section className="panel decision-panel" aria-label="Decisión">
      <h2>Eliminación pedida</h2>
      <p className="v2-panel-note">Motivo: {opportunity.delete_request_reason || 'sin motivo'}. Está fuera de las cifras mientras el director comercial la revisa.</p>
      {canResolveDelete && <DeleteRequestsPanel requests={[opportunity]} onChanged={onChanged} />}
    </section>;
  }
  const pending = isPendingDecision(opportunity);
  const frozen = isFrozen(opportunity);
  return <details className="panel decision-panel" open aria-label="Decisión">
    <summary><h2>{pending ? 'Esta oportunidad necesita una decisión' : frozen ? `Congelada hasta ${fmtDateOnly(opportunity.frozen_until)}` : 'Actualizar oportunidad'}</h2>
      <span className="v2-panel-note">{pending ? 'Su gestión se venció o no tiene agenda.' : frozen ? `Motivo: ${opportunity.frozen_reason || '—'}. Puede reactivarla o decidir otra cosa.` : 'Registre qué pasó y qué sigue: sigue viva, avanza, congelar, descartar o pedir eliminar.'}</span></summary>
    <OpportunityDecisionForm opportunity={opportunity} stages={data.stages} lossReasons={data.lossReasons} competitors={data.competitors || []} onDone={onChanged} />
  </details>;
}

const TENDER_POST_GO_HERO_LABELS: Record<string, string> = {
  en_preparacion: 'GO · Preparando oferta',
  lista_para_presentar: 'GO · Lista para presentar',
  presentada: 'Oferta presentada',
  adjudicada: 'Adjudicada',
  no_adjudicada: 'No adjudicada',
};
/**
 * Avisos de SECOP en lenguaje del equipo (Juan, 2026-10-13): sin listas de archivos ni notas internas del
 * proceso de descarga, y sin repetir el mismo aviso con otras palabras. Del más reciente al más antiguo.
 */
function plainSecopNotices(lines: string[]): string[] {
  const clean = (line: string) => line
    .replace(/:\s[^;]*\.(?:pdf|docx?|xlsx?|zip)\b[^;]*/gi, '')
    .replace(/;?\s*por duda NO se archiv[óo]:?[^;]*?\.(?:pdf|docx?|xlsx?|zip)\b(?:\s*\(revisar\))?/gi, '')
    .replace(/\s*\(no entran al análisis\)/gi, '')
    .replace(/\s*\(revisar\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([;.,])/g, '$1')
    .trim();
  const key = (line: string) => line.toLowerCase().replace(/[^a-z0-9ñáéíóú]+/g, ' ').split(' ').slice(0, 8).join(' ');
  const seen = new Set<string>();
  return [...lines].reverse().map(clean).filter(line => line && !seen.has(key(line)) && Boolean(seen.add(key(line))));
}
function initialWorkspaceTab(): TenderWorkspaceTab {
  if (typeof window === 'undefined') return 'principal';
  const query = new URLSearchParams(window.location.hash.split('?')[1] || '');
  const section = query.get('section') || '';
  // "Abrir expediente" (section=tender-document-review) entra a la pestaña de trabajo; solo focus=documents abre Documentos.
  if (query.get('focus') === 'documents') return 'documentos';
  if (section === 'tender-follow-up' || query.get('focus') === 'interaction') return 'historial';
  if (section === 'tender-analysis') return 'analisis';
  return 'principal';
}
// Qué pasó con cada archivo cargado a mano y con el análisis incremental (Juan, 2026-10-20: "no tengo idea si subieron").
function tenderUploadSummary(data: TenderDocumentsPayload): string {
  const results = data.upload_results || [];
  if (!results.length) return 'Documentos guardados y texto extraído.';
  const added = results.filter(item => item.status === 'new' || item.status === 'updated');
  const same = results.filter(item => item.status === 'unchanged');
  const failed = results.filter(item => item.status === 'failed');
  const parts = [];
  if (added.length) parts.push(`✓ ${added.length === 1 ? 'Se agregó al expediente' : `Se agregaron ${added.length} documentos al expediente`}: ${added.map(item => item.name).join(', ')}.`);
  if (same.length) parts.push(`${same.length === 1 ? 'Ya estaba en el expediente' : `${same.length} ya estaban en el expediente`}: ${same.map(item => item.name).join(', ')}.`);
  if (failed.length) parts.push(`✗ No se pudo cargar: ${failed.map(item => `${item.name} (${item.error || 'error'})`).join('; ')}.`);
  // F9: lo que la carga dejó atrás, dicho, para que nadie lea el proyecto creyendo que es el definitivo.
  if (data.archived?.length) parts.push(`Pasaron a historial porque llegó su versión definitiva: ${data.archived.map(item => `${item.name} (por ${item.replacedBy})`).join('; ')}.`);
  if (data.archive_doubts?.length) parts.push(`Revise si siguen vigentes: ${data.archive_doubts.map(item => `${item.name} (¿lo reemplaza ${item.candidate}?)`).join('; ')}.`);
  const request = data.analysis_request;
  if (request?.requested || request?.already_open) parts.push(`${VIGIA_VISIBLE_NAMES.tenders} va a revisar lo nuevo y actualizar su análisis en unos minutos; el resultado aparece en Decidir.`);
  else if (request && request.message) parts.push(`El análisis de lo nuevo no se lanzó: ${request.message}`);
  return parts.join(' ');
}

function OpportunityDetail({ id, data, refresh }: { id: string; data: Bootstrap; refresh: () => Promise<void> }) {
  const [detail, setDetail] = useState<{ opportunity: Opportunity; interactions: Interaction[] } | null>(null); const [error, setError] = useState<string | null>(null);
  const [exitingTender, setExitingTender] = useState<'radar' | 'seguimiento' | null>(null);
  const [exitFeedback, setExitFeedback] = useState<string | null>(null);
  const [tenderAnalysis, setTenderAnalysis] = useState<TenderDocumentAnalysis | null>(null);
  const [tenderQuestionResponses, setTenderQuestionResponses] = useState<TenderQuestionResponse[]>([]);
  const [tenderDecisionAxisSurfaceEnabled, setTenderDecisionAxisSurfaceEnabled] = useState(false);
  const [tenderDocumentNavigationState, setTenderDocumentNavigationState] = useState<TenderPanelState<TenderDocumentNavigationValue>>({ phase: 'loading' });
  const [tenderAnalysisNavigationState, setTenderAnalysisNavigationState] = useState<TenderPanelState<TenderDocumentAnalysis | null>>({ phase: 'loading' });
  const [tenderDecisionNavigationState, setTenderDecisionNavigationState] = useState<TenderPanelState<TenderGoNoGoDecision | null>>({ phase: 'loading' });
  const [tenderPreparationNavigationState, setTenderPreparationNavigationState] = useState<TenderPanelState<TenderPreparationNavigationValue>>({ phase: 'loading' });
  const [tenderRevision, setTenderRevision] = useState(0);
  // Licitación por momentos (Juan, 2026-10-13): tres pestañas; la principal es Decidir o Preparar según el GO.
  const [workspaceTab, setWorkspaceTab] = useState<TenderWorkspaceTab>(() => initialWorkspaceTab());
  // Pestaña visible del detalle de licitación: cada pestaña muestra solo su sección (Juan, 2026-10-12).
  const [tenderTab, setTenderTab] = useState<TenderDetailSectionId>(() => typeof window === 'undefined' ? 'tender-summary' : resolveInitialTenderDetailSection(window.location.hash));
  // Canal de refresco de disponibilidad SIN remontaje: una mutación confirmada del expediente sólo
  // debe hacer que el gate canónico de "Marcar lista para presentar" se relea. Va aparte de
  // `tenderRevision` (que sí remonta) para no destruir borradores locales — nota interna de
  // preparación, borradores de documentos del expediente y Mesa de ayuda — al mutar el expediente.
  const [tenderDossierReadinessRevision, setTenderDossierReadinessRevision] = useState(0);
  const detailRequestRef = useRef(0);
  const activeDetailIdRef = useRef(id);
  activeDetailIdRef.current = id;
  const documentReviewRef = useRef<HTMLDivElement>(null);
  const followUpRef = useRef<HTMLDivElement>(null);
  const briefRef = useRef<HTMLDivElement>(null);
  const tenderQuestionResponseSaveRef = useRef<((input: TenderQuestionResponseInput, files: File[]) => Promise<void>) | null>(null);
  const focusTarget = new URLSearchParams(window.location.hash.split('?')[1] || '').get('focus');
  const documentFocusRequested = focusTarget === 'documents';
  const interactionFocusRequested = focusTarget === 'interaction';
  const briefFocusRequested = focusTarget === 'brief';
  const load = async () => {
    const requestedId = id; const version = ++detailRequestRef.current;
    try {
      const next = await api<{ opportunity: Opportunity; interactions: Interaction[] }>(`/api/opportunity-detail?id=${encodeURIComponent(requestedId)}`);
      if (version === detailRequestRef.current && activeDetailIdRef.current === requestedId) setDetail(next);
    } catch(e) {
      if (version === detailRequestRef.current && activeDetailIdRef.current === requestedId) setError(e instanceof Error ? e.message : String(e));
    }
  };
  useEffect(() => {
    activeDetailIdRef.current = id; detailRequestRef.current += 1;
    setDetail(null); setError(null); setExitFeedback(null); setExitingTender(null); setTenderAnalysis(null); setTenderQuestionResponses([]); setTenderDecisionAxisSurfaceEnabled(false); setTenderRevision(0); setTenderDossierReadinessRevision(0);
    setTenderTab(resolveInitialTenderDetailSection(window.location.hash));
    setWorkspaceTab(initialWorkspaceTab());
    tenderQuestionResponseSaveRef.current = null;
    setTenderDocumentNavigationState({ phase: 'loading' });
    setTenderAnalysisNavigationState({ phase: 'loading' });
    setTenderDecisionNavigationState({ phase: 'loading' });
    setTenderPreparationNavigationState({ phase: 'loading' });
    void load();
    return () => { detailRequestRef.current += 1; };
  }, [id]);
  useEffect(() => { if (documentFocusRequested && detail?.opportunity.service_type_code === 'licitacion_publica') focusDocumentReviewArea(documentReviewRef.current); }, [documentFocusRequested, detail?.opportunity.id]);
  useEffect(() => { if (interactionFocusRequested && detail?.opportunity.id) focusDocumentReviewArea(followUpRef.current); }, [interactionFocusRequested, detail?.opportunity.id]);
  useEffect(() => { if (briefFocusRequested && detail?.opportunity.id) focusDocumentReviewArea(briefRef.current); }, [briefFocusRequested, detail?.opportunity.id]);
  const [tenderReportRevision, setTenderReportRevision] = useState(0);
  const tenderInitialReport = useAgt002InitialReport(id, api, detail?.opportunity.service_type_code === 'licitacion_publica', tenderReportRevision);
  // F16: cuando la Mesa termina un pedido, «Nuestros documentos» (antes del GO) se vuelve a leer.
  const [tenderOwnDocumentsVersion, setTenderOwnDocumentsVersion] = useState(0);
  const bumpTenderOwnDocuments = useCallback(() => setTenderOwnDocumentsVersion(value => value + 1), []);
  const tenderOfferStatus = useTenderOfferStatus(id, api, tenderRevision, detail?.opportunity.service_type_code === 'licitacion_publica');
  // Terminó un análisis pedido con "Volver a analizar": se recargan el reporte y el estado de la ficha.
  const onTenderReanalysisCompleted = useCallback(() => { setTenderReportRevision(revision => revision + 1); setTenderRevision(revision => revision + 1); }, []);
  if (error) return <div className="error">{error}</div>; if (!detail) return <div className="notice">Cargando detalle…</div>;
  const o = detail.opportunity;
  const followUpHistory = buildFollowUpHistory(o, detail.interactions);
  const action = nextActionStatus(o);
  const tenderNavigationSnapshot: TenderDetailStatusSnapshot = {
    documents: tenderDocumentNavigationState,
    analysis: tenderAnalysisNavigationState,
    decision: tenderDecisionNavigationState,
    preparation: tenderPreparationNavigationState,
    followUp: action,
    initialAnalysisReady: Boolean(tenderInitialReport),
  };
  const locationChip = (o.quote_city || '').trim() || ((o.sede || '').trim().toLowerCase() === 'principal' ? '' : (o.sede || '').trim());
  const decisionMakerSummary = [o.decision_maker_name, o.decision_maker_email, o.decision_maker_phone].map(v => (v || '').trim()).filter(Boolean).join(' · ') || 'Por completar';
  // Un solo formulario: si la oportunidad muestra el panel de decisión, éste reemplaza a "Registrar seguimiento".
  const decisionPending = o.service_type_code !== 'licitacion_publica' && !isTerminalStage(o.stage_code);
  const decisionMakerParts = [o.decision_maker_name, o.decision_maker_title, o.decision_maker_email, o.decision_maker_phone].map(v => (v || '').trim()).filter(Boolean);
  const decisionMakerLines = decisionMakerParts.length ? <span className="decision-maker-lines">{decisionMakerParts.map(part => <span key={part} className={part.includes('@') ? 'decision-maker-email' : undefined}>{part}</span>)}</span> : decisionMakerSummary;
  const priorityNextAction = nextActionCardState(o);
  const priorityClose = expectedCloseCardState(o.expected_close_date);
  const priorityDecisionMaker = decisionMakerCardState({ name: o.decision_maker_name, email: o.decision_maker_email, phone: o.decision_maker_phone });
  const legacyId = (o.legacy_excel_id || '').trim();
  const legacySheet = (o.excel_hoja_origen || '').trim();
  const legacyStatus = (o.estado_pipeline_original || '').trim();
  // Directivo de solo consulta: ve toda la ficha, sin editar, decidir, registrar seguimientos ni sacar licitaciones.
  const readOnly = isReadOnlyProfile(data.currentProfile);
  const exitTender = async (destination: 'radar' | 'seguimiento') => {
    const confirmed = window.confirm(destination === 'radar' ? 'La licitación volverá al Radar y dejará de ser una oportunidad activa. ¿Desea continuar?' : 'La licitación quedará en Seguimiento y dejará de ser una oportunidad activa. ¿Desea continuar?');
    if (!confirmed) return;
    const reason = window.prompt(destination === 'radar' ? 'Motivo para volver la licitación al Radar (opcional):' : 'Nota para continuar el seguimiento (opcional):', '');
    if (reason === null) return;
    setExitingTender(destination); setExitFeedback(null);
    try {
      await exitTenderOpportunity(o.id, destination, reason);
    } catch (err) {
      setExitFeedback(err instanceof Error ? err.message : String(err));
      setExitingTender(null);
      return;
    }
    // The transition is already committed. A transient bootstrap refresh failure
    // must not present it as failed or invite a duplicate exit attempt.
    await refresh().catch(() => undefined);
    setExitingTender(null);
    window.alert(destination === 'radar' ? 'La licitación salió de oportunidades y volvió al Radar.' : 'La licitación pasó a Seguimiento.');
    go(destination === 'seguimiento' ? '#/tenders?view=seguimiento' : '#/tenders?view=radar');
  };
  // Licitaciones (Juan, 2026-10-13): una sola lista de requisitos y la pantalla según el momento. Antes del GO
  // la pregunta es "¿nos presentamos?"; después, "¿llegamos a tiempo?". El resto de esta función es la ficha comercial.
  if (o.service_type_code === 'licitacion_publica') {
    const moment = tenderWorkspaceMoment(tenderOfferStatus);
    const canDecide = can(data.currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const reloadAll = async () => { await load(); await refresh(); if (activeDetailIdRef.current === o.id) setTenderRevision(revision => revision + 1); };
    const secopNotices = plainSecopNotices(resolveTenderPhaseChangeNotices(o.observaciones));
    // "Volver a analizar" (Juan, 2026-10-20): sólo quien puede lanzar análisis y no es de solo consulta. Sin análisis
    // todavía es el mismo botón, pidiendo el primero (Juan, 2026-10-29); el servidor dice si se puede.
    const reanalysis = !readOnly && can(data.currentProfile, ACTIONS.AI_ANALYSIS_RUN)
      ? <TenderManualReanalysis key={`tender-reanalysis-${o.id}`} opportunityId={o.id} request={api} analyzedAt={tenderInitialReport?.createdAt || null} firstAnalysis={!tenderInitialReport} onCompleted={onTenderReanalysisCompleted} />
      : null;
    const decisionPanel = <div id="tender-decision" className="tender-detail-anchor" tabIndex={-1}>
      <TenderGoNoGoDecisionPanel key={`tender-decision-${o.id}-${tenderRevision}`} opportunityId={o.id} opportunityName={o.company_name || 'Oportunidad de licitación'} analysis={tenderAnalysis} currentProfile={data.currentProfile} request={api} questionResponses={tenderQuestionResponses} onChanged={reloadAll} onNavigationStateChanged={state => { if (activeDetailIdRef.current === o.id) setTenderDecisionNavigationState(state); }} />
    </div>;
    return <section className="stack tender-opportunity-detail tw-workspace" data-tab={workspaceTab} data-has-report={tenderInitialReport ? 'true' : 'false'}>
      <TenderWorkspaceHeader entity={o.company_name} owner={o.owner_name || 'Sin comercial'} city={o.quote_city || o.regional_nombre || ''} amountLabel={Number(o.offer_value) > 0 ? fmtMoney(o.offer_value) : 'Valor sin definir'} closeDate={o.expected_close_date || null} offerStatus={tenderOfferStatus} report={tenderInitialReport} actions={<>
        {canAccessRoute(data.currentProfile, 'edit') && <button type="button" className="secondary" onClick={() => go(`#/edit/${o.id}`)}>Editar</button>}
        {/* Salir de la oportunidad solo tiene sentido antes del GO; después, se cambia la decisión a NO GO en Historial. */}
        {!readOnly && tenderOfferStatus === 'pendiente_decision' && o.stage_code !== 'descartado' && <><button type="button" className="secondary" disabled={Boolean(exitingTender)} onClick={() => void exitTender('seguimiento')}>Pasar a Seguimiento</button><button type="button" className="danger" disabled={Boolean(exitingTender)} onClick={() => void exitTender('radar')}>Sacar de oportunidad</button></>}
      </>} />
      {exitFeedback && <div className="error" role="alert">{exitFeedback}</div>}
      <TenderModuleNavigation active="oportunidades" navigate={go} currentProfile={data.currentProfile} />
      <TenderWorkspaceTabs tab={workspaceTab} moment={moment} onChange={setWorkspaceTab} onBack={() => go('#/tenders?view=oportunidades')} sourceUrl={resolveTenderSourceUrl(o.source_url, o.observaciones)} />
      <TenderNextStep tab={workspaceTab} moment={moment} offerStatus={tenderOfferStatus} onGo={setWorkspaceTab} />
      <div className="tw-panel tw-panel-principal">
        {moment === 'preparar'
          ? <TenderPrepareView key={`tender-prepare-${o.id}`} opportunityId={o.id} request={api} profiles={data.profiles} canApprove={canDecide} report={tenderInitialReport} closeDate={o.expected_close_date || null} offerStatus={tenderOfferStatus}
              onOfferStatusChanged={reloadAll}
              offerRecord={<TenderOfferRecordPanel opportunityId={o.id} offerStatus={tenderOfferStatus} currentProfile={data.currentProfile} request={api} onChanged={reloadAll} />}
              onSeedRequirements={() => api<{ inserted: number }>('/api/tender-dossier-requirements-seed', { method: 'POST', body: JSON.stringify({ opportunity_id: o.id }) })}
              filing={<TenderFilingFolder opportunityId={o.id} request={api} canRequest={canApproveTenderGoNoGo(data.currentProfile)} />}
              experience={<TenderExperiencePlan opportunityId={o.id} request={api} canEdit={canApproveTenderGoNoGo(data.currentProfile)} />} />
          : <TenderDecideView report={tenderInitialReport} decisionPanel={decisionPanel} reanalysis={reanalysis} allies={<><TenderAllyCandidates opportunityId={o.id} request={api} navigate={go} canEdit={canApproveTenderGoNoGo(data.currentProfile)} /><TenderProcessParticipants opportunityId={o.id} request={api} canEdit={canApproveTenderGoNoGo(data.currentProfile)} /></>} clarify={!readOnly ? { opportunityId: o.id, request: api, canSaveToCompany: can(data.currentProfile, ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE), tenderLabel: o.company_name || '' } : undefined} channel={!readOnly && tenderInitialReport ? <TenderVigiaChannel key={`tender-channel-${o.id}`} opportunityId={o.id} request={api} onJobsCompleted={bumpTenderOwnDocuments} /> : null}
              documents={!readOnly ? <TenderOwnDocuments key={`tender-own-documents-${o.id}`} opportunityId={o.id} request={api} refreshKey={tenderOwnDocumentsVersion} /> : null} />}
      </div>
      {moment === 'preparar' && <div className="tw-panel tw-panel-analisis"><TenderDecideView report={tenderInitialReport} reanalysis={reanalysis} clarify={!readOnly ? { opportunityId: o.id, request: api, canSaveToCompany: can(data.currentProfile, ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE), tenderLabel: o.company_name || '' } : undefined} /></div>}
      <div className="tw-panel tw-panel-documentos">
        <TenderDocumentReviewPanel key={`tender-documents-${o.id}`} opportunity={o} currentProfile={data.currentProfile} focusTargetRef={documentReviewRef} onQuestionResponseSaverReady={saver => { tenderQuestionResponseSaveRef.current = saver; }} onDecisionSurfaceFlagChanged={enabled => { if (activeDetailIdRef.current === o.id) setTenderDecisionAxisSurfaceEnabled(enabled); }} onNavigationStateChanged={(documents, analysis) => { if (activeDetailIdRef.current === o.id) { setTenderDocumentNavigationState(documents); setTenderAnalysisNavigationState(analysis); } }} onAnalysisChanged={analysis => { if (activeDetailIdRef.current === o.id) { setTenderAnalysis(analysis); setTenderRevision(revision => revision + 1); } }} onQuestionResponsesChanged={responses => { if (activeDetailIdRef.current === o.id) setTenderQuestionResponses(responses); }} onReload={async () => { await load(); await refresh(); }} />
      </div>
      <div className="tw-panel tw-panel-historial">
        {secopNotices.length > 0 && <section className="tw-card"><small>Avisos de SECOP</small>{secopNotices.map(line => <p key={line}>{line}</p>)}</section>}
        {/* El acta de cierre se muestra sola cuando la licitación ya está cerrada; el servidor dice cómo se cerró. */}
        <TenderClosureActa key={`tender-closure-acta-${o.id}`} opportunityId={o.id} request={api} currentProfile={data.currentProfile} />
        <div id="tender-follow-up" className="tender-detail-anchor" tabIndex={-1}><PublicTenderFollowUp opportunity={o} profiles={data.profiles} currentProfile={data.currentProfile} /></div>
        {/* La decisión ya está en la línea de tiempo; cambiarla a NO GO es raro y queda al final, plegado. */}
        {moment === 'preparar' && <details className="tw-fold tw-change-decision"><summary>Cambiar la decisión</summary>{decisionPanel}</details>}
      </div>
    </section>;
  }
  // Después del GO la etiqueta comercial ("Prospecto") no dice nada: manda el estado de la oferta, y salir
  // de la oportunidad ya no es "pasar a seguimiento" sino cambiar la decisión a NO GO.
  const tenderPostGoLabel = o.service_type_code === 'licitacion_publica' ? TENDER_POST_GO_HERO_LABELS[o.tender_offer_status || ''] : undefined;
  return <section className={o.service_type_code === 'licitacion_publica' ? 'stack tender-opportunity-detail' : 'stack opportunity-ficha detail-page-shell'} data-tender-tab={o.service_type_code === 'licitacion_publica' ? tenderTab : undefined}>
    <div id="tender-summary" className="tender-summary-anchor tender-detail-anchor" tabIndex={-1}>
      <div className="hero"><div><Badge>{tenderPostGoLabel || o.stage_name}</Badge><h2>{o.company_name}</h2><p>{o.owner_name || 'Sin comercial'} · {o.regional_nombre || 'Sin regional'} · {Number(o.offer_value) > 0 ? fmtMoney(o.offer_value) : 'Valor sin definir'}</p>{o.service_type_code !== 'licitacion_publica' && <div className="hero-chip-row"><Badge>Servicio: {o.service_type_name || o.tipo_producto_original || 'Sin servicio'}</Badge><Badge>Tipo de cliente: {customerSegmentDealLabel(o)}</Badge>{locationChip && <Badge>Ubicación: {locationChip}</Badge>}</div>}</div><div className="row-actions">{canAccessRoute(data.currentProfile, 'edit') && <button onClick={() => go(`#/edit/${o.id}`)}>Editar</button>}{!readOnly && o.service_type_code !== 'licitacion_publica' && <button className="secondary" onClick={() => go(`#/cotizar/nueva?opportunity=${encodeURIComponent(o.id)}`)}>Cotizar</button>}{!readOnly && o.service_type_code === 'licitacion_publica' && o.stage_code !== 'descartado' && !tenderPostGoLabel && <><button type="button" className="secondary" disabled={Boolean(exitingTender)} onClick={() => void exitTender('seguimiento')}>Pasar a Seguimiento</button><button type="button" className="danger" disabled={Boolean(exitingTender)} onClick={() => void exitTender('radar')}>Sacar de oportunidad</button></>}</div></div>
      {exitFeedback && <div className="error" role="alert">{exitFeedback}</div>}
    </div>
    {o.service_type_code === 'licitacion_publica' && <TenderModuleNavigation active="oportunidades" navigate={go} currentProfile={data.currentProfile} />}
    {o.service_type_code === 'licitacion_publica' && <TenderDetailNavigation entity={o.company_name} sourceUrl={o.source_url} observations={o.observaciones} expectedCloseDate={o.expected_close_date} statusSnapshot={tenderNavigationSnapshot} onBack={() => go('#/tenders?view=oportunidades')} tabbed onActiveSectionChange={setTenderTab} />}
    {o.service_type_code === 'licitacion_publica' ? <>
      <Panel title="Resumen de la oportunidad" className="tender-opportunity-summary-panel">
        {/* Entity, amount and owner already head the page: the summary only adds the closing date and the process facts. */}
        <div className="tender-summary-compact">
          <div className="tender-summary-close"><small>Cierre oficial</small><strong>{fmtDateOnly(o.expected_close_date)}</strong><span>{tenderCloseCountdown(o.expected_close_date)}</span></div>
          <p className="tender-summary-facts">{[o.service_type_name || o.tipo_producto_original, o.economic_sector, o.quote_city || 'Ciudad por confirmar'].filter(Boolean).join(' · ')}</p>
        </div>
        {/* Solo el aviso más reciente de SECOP; los anteriores quedan plegados para no repetir lo mismo varias veces. */}
        {resolveTenderPhaseChangeNotices(o.observaciones).length > 0 && <div className="notice tender-phase-change-notice" role="status"><p>{resolveTenderPhaseChangeNotices(o.observaciones).slice(-1)[0]}</p>{resolveTenderPhaseChangeNotices(o.observaciones).length > 1 && <details><summary>Avisos anteriores ({resolveTenderPhaseChangeNotices(o.observaciones).length - 1})</summary>{resolveTenderPhaseChangeNotices(o.observaciones).slice(0, -1).map(line => <p key={line}>{line}</p>)}</details>}</div>}
      </Panel>
    </> : <section className="opportunity-insight-grid opportunity-priority-grid" aria-label="Resumen prioritario de la oportunidad"><div className={`opportunity-insight-card ${priorityNextAction.className}`}><small>Próxima gestión</small><strong>{fmtDate(o.next_action_at)}</strong><span>{priorityNextAction.detail}</span></div><div className="opportunity-insight-card"><small>Último seguimiento</small><strong>{fmtDate(o.last_interaction_at)}</strong><span>{followUpAgeLabel(o.last_interaction_at)}</span></div><div className={`opportunity-insight-card ${priorityClose.className}`}><small>Cierre estimado</small><strong>{fmtDateOnly(o.expected_close_date)}</strong><span>{priorityClose.detail}</span></div><div className={`opportunity-insight-card ${priorityDecisionMaker.className}`}><small>Contacto decisor</small><strong>{decisionMakerLines}</strong><span>{priorityDecisionMaker.detail}</span></div></section>}
    {o.service_type_code === 'licitacion_publica' && <TenderDocumentReviewPanel key={`tender-documents-${o.id}`} opportunity={o} currentProfile={data.currentProfile} focusTargetRef={documentReviewRef} onQuestionResponseSaverReady={saver => { tenderQuestionResponseSaveRef.current = saver; }} onDecisionSurfaceFlagChanged={enabled => { if (activeDetailIdRef.current === o.id) setTenderDecisionAxisSurfaceEnabled(enabled); }} onNavigationStateChanged={(documents, analysis) => { if (activeDetailIdRef.current === o.id) { setTenderDocumentNavigationState(documents); setTenderAnalysisNavigationState(analysis); } }} onAnalysisChanged={analysis => { if (activeDetailIdRef.current === o.id) { setTenderAnalysis(analysis); setTenderRevision(revision => revision + 1); } }} onQuestionResponsesChanged={responses => { if (activeDetailIdRef.current === o.id) setTenderQuestionResponses(responses); }} onReload={async()=>{await load(); await refresh();}} />}
    {o.service_type_code === 'licitacion_publica' && <div id="tender-decision" className="tender-detail-anchor" tabIndex={-1}>
      <TenderDecisionExperience
        decisionAxisSurfaceEnabled={tenderDecisionAxisSurfaceEnabled}
        opportunityId={o.id}
        opportunityName={o.company_name || 'Oportunidad de licitación'}
        analysis={tenderAnalysis}
        initialReport={tenderInitialReport}
        questionResponses={tenderQuestionResponses}
        currentProfile={data.currentProfile}
        request={api}
        canAnswerQuestions={!readOnly && (data.currentProfile.identity_type == null || data.currentProfile.identity_type === 'human')}
        onSaveQuestionResponse={async (input, files) => {
          if (!tenderQuestionResponseSaveRef.current) throw new Error('La respuesta humana aún no está disponible.');
          await tenderQuestionResponseSaveRef.current(input, files);
        }}
        decisionState={tenderDecisionNavigationState}
        onDecisionNavigationStateChanged={state => { if (activeDetailIdRef.current === o.id) setTenderDecisionNavigationState(state); }}
        onDecisionChanged={async () => { await load(); await refresh(); if (activeDetailIdRef.current === o.id) setTenderRevision(revision => revision + 1); }}
        onOpenHelpDesk={() => requestTenderDetailSection('tender-preparation')}
        commercialContext={{ amountLabel: fmtMoney(o.offer_value), closeLabel: fmtDateOnly(o.expected_close_date), city: o.quote_city, sector: o.economic_sector, commercialFitPositives: tenderAnalysis?.commercial_fit?.positives || [] }}
      />
    </div>}
    {o.service_type_code === 'licitacion_publica' && <div id="tender-preparation" className="tender-detail-anchor" tabIndex={-1}><TenderOfferPreparationPanel key={`tender-preparation-${o.id}-${tenderRevision}`} opportunity={o} currentProfile={data.currentProfile} readinessRevision={tenderDossierReadinessRevision} onNavigationStateChanged={state => { if (activeDetailIdRef.current === o.id) setTenderPreparationNavigationState(state); }} onChanged={async () => { await load(); await refresh(); if (activeDetailIdRef.current === o.id) setTenderRevision(revision => revision + 1); }} /><TenderCompanyDocumentBridgePanel key={`tender-company-bridge-${o.id}-${tenderRevision}`} opportunityId={o.id} request={api} /><TenderComplianceMatrixPanel key={`tender-compliance-matrix-${o.id}-${tenderRevision}`} opportunityId={o.id} request={api} /><TenderOfferPackagePanel key={`tender-offer-package-${o.id}-${tenderRevision}`} opportunityId={o.id} request={api} /><TenderDossierWorkspacePanel key={`tender-dossier-${o.id}-${tenderRevision}`} opportunityId={o.id} request={api} profiles={data.profiles} canApprove={can(data.currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE)} offerStatus={o.tender_offer_status || null} onChanged={() => { if (activeDetailIdRef.current === o.id) setTenderDossierReadinessRevision(revision => revision + 1); }} /></div>}
    {/* Ficha comercial en dos columnas (Juan, 2026-10-08): a la izquierda lo que el comercial hace; a la derecha lo que lo ayuda. */}
    <div className={o.service_type_code !== 'licitacion_publica' ? 'opportunity-work-grid' : undefined}>
    <div className={o.service_type_code !== 'licitacion_publica' ? 'opportunity-work-main' : undefined}>
    {!readOnly && o.service_type_code !== 'licitacion_publica' && !isTerminalStage(o.stage_code) && <OpportunityDecisionPanel opportunity={o} data={data} onChanged={async () => { await load(); await refresh(); }} />}
    {o.service_type_code !== 'licitacion_publica' && <OpportunityQuotes opportunityId={o.id} opportunities={data.opportunities} navigate={go} />}
    {/* El formulario de cierre (GGC-FO-001): va junto a la decisión, porque es lo que habrá que tener completo para
        poder marcar el negocio como ganado (Juan, 2026-10-23). Se ve también cuando ya está ganado, para leerlo. */}
    {o.service_type_code !== 'licitacion_publica' && <ClosureFormPanel
      opportunityId={o.id}
      company={o.company_name}
      canEdit={!readOnly && canAccessRoute(data.currentProfile, 'edit')}
      onSaved={async () => { await load(); await refresh(); }}
    />}
    <div id="tender-follow-up" className="tender-detail-anchor" tabIndex={-1}>{o.service_type_code === 'licitacion_publica' ? <PublicTenderFollowUp opportunity={o} profiles={data.profiles} currentProfile={data.currentProfile} /> : <>
      <h2 className="followup-section-title">Seguimiento comercial</h2>
      <div className="followup-section-grid">
        {!readOnly && !decisionPending && <div id="opportunity-follow-up" className="opportunity-follow-up-anchor followup-form-slot" tabIndex={-1} ref={followUpRef}>
          <FollowUpForm opportunityId={id} opportunity={o} currentProfile={data.currentProfile} onSaved={async()=>{await load(); await refresh();}} />
        </div>}
        <Panel title="Historial de seguimiento" className="followup-history">
          <div className="timeline followup-timeline">{followUpHistory.length
            ? followUpHistory.map(i => { const entry = presentFollowUpEntry(i); return <div className="event" key={i.id}>
                <strong>{entry.typeLabel}</strong>
                <span>{fmtDate(entry.occurredAt)}{!entry.migrated && ` · ${entry.authorLabel}`}</span>
                {entry.migrated && <span className="badge followup-migrated-badge">{entry.authorLabel}</span>}
                <FollowUpContent content={entry.content} />
              </div>; })
            : <p className="muted">Sin seguimientos registrados.</p>}</div>
        </Panel>
      </div>
    </>}</div>
    </div>
    <div className={o.service_type_code !== 'licitacion_publica' ? 'opportunity-work-side' : undefined}>
    {o.service_type_code !== 'licitacion_publica' && <ClientProfilePanel o={o} canEdit={canAccessRoute(data.currentProfile, 'edit')} />}
    {canRenderOpportunityCopilot(data.currentProfile, o.service_type_code) && <VigiaOpportunityCopilot
      opportunityId={o.id}
      request={api}
      preflight={{ nextAction: priorityNextAction, expectedClose: priorityClose, decisionMaker: priorityDecisionMaker }}
      correoDecisor={o.decision_maker_email}
    />}
    {o.service_type_code !== 'licitacion_publica' && <MeetingBriefPanel
      opportunity={o}
      interactions={detail?.interactions || []}
      siblings={data.opportunities.filter(row => row.client_id && row.client_id === o.client_id)}
      focusRef={briefRef}
      canAskVigia={canRenderOpportunityCopilot(data.currentProfile, o.service_type_code) && !readOnly}
    />}
    {o.service_type_code !== 'licitacion_publica' && <LeadAnalysisPanel opportunityId={o.id} profile={profileCompleteness(o as unknown as Record<string, unknown>)} canRun={canRenderOpportunityCopilot(data.currentProfile, o.service_type_code) && !readOnly} showCost={data.currentProfile.role === 'admin'} onMessageUsed={() => { void load(); void refresh(); }} />}
    </div>
    </div>
    {o.service_type_code !== 'licitacion_publica' && <details className="opportunity-more-info">
      <summary>Más información</summary>
      <div className="opportunity-more-info-group">
        <h3>Información comercial secundaria</h3>
        <div className="opportunity-more-info-fields">
          <FichaField label="Fecha creación" value={fmtDate(o.created_at)}/>
          <FichaField label="Área comercial" value={o.owner_commercial_area ? commercialAreaLabel(o.owner_commercial_area) : 'Sin área asignada (se define en Usuarios y permisos)'}/>
          <FichaField label="Sector" value={o.economic_sector}/>
        </div>
      </div>
      {(legacyId || legacySheet || legacyStatus) && <div className="opportunity-more-info-group">
        <h3>Datos de origen</h3>
        <div className="opportunity-more-info-fields">
          {legacyId && <FichaField label="ID legacy" value={o.legacy_excel_id}/>}
          {legacySheet && <FichaField label="Hoja origen" value={o.excel_hoja_origen}/>}
          {legacyStatus && <FichaField label="Estado original" value={o.estado_pipeline_original}/>}
        </div>
      </div>}
    </details>}
  </section>;
}
const tenderDocumentTypeOptions = [
  ['pliego','Pliego'], ['estudios_previos','Estudios previos'], ['anexo_tecnico','Anexo técnico'], ['adenda','Adenda'], ['formatos','Formatos'], ['otro','Otro']
];
function TenderDocumentReviewPanel({ opportunity, currentProfile, onReload, onAnalysisChanged, onQuestionResponsesChanged, onDecisionSurfaceFlagChanged, onQuestionResponseSaverReady, onNavigationStateChanged, focusTargetRef }: { opportunity: Opportunity; currentProfile: Profile; onReload?: () => Promise<void>; onAnalysisChanged?: (analysis: TenderDocumentAnalysis | null) => void; onQuestionResponsesChanged?: (responses: TenderQuestionResponse[]) => void; onDecisionSurfaceFlagChanged?: (enabled: boolean) => void; onQuestionResponseSaverReady?: (saver: ((input: TenderQuestionResponseInput, files: File[]) => Promise<void>) | null) => void; onNavigationStateChanged?: (documents: TenderPanelState<TenderDocumentNavigationValue>, analysis: TenderPanelState<TenderDocumentAnalysis | null>) => void; focusTargetRef?: React.RefObject<HTMLDivElement | null> }) {
  const [payload, setPayload] = useState<TenderDocumentsPayload>({ documents: [], analysis: null, analyses: [] });
  const [processingStatus, setProcessingStatus] = useState<TenderProcessingStatus | null>(null);
  const [initialAnalysis, setInitialAnalysis] = useState<Agt002InitialAnalysisProjection | null>(null);
  const [initialReport, setInitialReport] = useState<Agt002InitialReport | null>(null);
  const initialReportRunIdRef = useRef<string | null>(null);
  const [statusText, setStatusText] = useState('');
  const [analysisStatus, setAnalysisStatus] = useState<{ message: string; tone: 'status' | 'error' }>({ message: '', tone: 'status' });
  const [runState, setRunState] = useState<Agt002GovernedAnalysisRunState>('idle');
  const [refreshResult, setRefreshResult] = useState<TenderDocumentRefreshResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeReanalysisJobId, setActiveReanalysisJobId] = useState<string | null>(null);
  const requestVersionRef = useRef(0);
  const activeOpportunityRef = useRef(opportunity.id);
  const processingStatusRef = useRef<TenderProcessingStatus | null>(null);
  const terminalReloadedJobRef = useRef<string | null>(null);
  const reanalysisAbortRef = useRef<AbortController | null>(null);
  const reloadedReanalysisJobRef = useRef<string | null>(null);
  activeOpportunityRef.current = opportunity.id;
  const documents = payload.documents || [];
  const analysis = payload.analysis;
  const emitNavigationPayload = (data: TenderDocumentsPayload) => onNavigationStateChanged?.(
    { phase: 'ready', value: { currentDocumentCount: (data.documents || []).filter(document => document.current !== false).length, importError: Boolean(data.import_error) } },
    { phase: 'ready', value: data.analysis || null },
  );
  // Devuelve lo que realmente cargó, para que quien recarga pueda leer el expediente fresco sin
  // esperar al siguiente render; `undefined` cuando la petición quedó superada y no se aplicó.
  const loadDocuments = async (): Promise<TenderDocumentsPayload | undefined> => {
    const requestedId = opportunity.id; const version = ++requestVersionRef.current;
    onNavigationStateChanged?.({ phase: 'loading' }, { phase: 'loading' });
    const data = await api<TenderDocumentsPayload>(`/api/tender-documents?id=${encodeURIComponent(requestedId)}`);
    if (version !== requestVersionRef.current || activeOpportunityRef.current !== requestedId) return undefined;
    setPayload(data); onAnalysisChanged?.(data.analysis || null); onQuestionResponsesChanged?.(data.question_responses || []); onDecisionSurfaceFlagChanged?.(data.decision_axis_surface_enabled === true); emitNavigationPayload(data);
    setRunState(agt002GovernedRunStateFromReanalysisJob(data.reanalysis_job));
    const job = data.reanalysis_job;
    if (!job || job.status === 'no_job') {
      setAnalysisStatus({ message: '', tone: 'status' });
    } else if (job.status === 'queued' || job.status === 'running') {
      setAnalysisStatus({
        message: job.status === 'running'
          ? `Análisis en curso con ${VIGIA_VISIBLE_NAMES.tenders}; la revisión humana sigue siendo obligatoria…`
          : `Análisis en cola con ${VIGIA_VISIBLE_NAMES.tenders}; la revisión humana sigue siendo obligatoria…`,
        tone: 'status',
      });
    } else if (job.status === 'completed') {
      setAnalysisStatus({ message: tenderAnalysisCompletionMessage(data.analysis || null), tone: 'status' });
    } else if (job.status === 'unavailable') {
      setAnalysisStatus({ message: agt002UnavailableMessage(job.error_code), tone: 'error' });
    }
    return data;
  };
  const loadProcessingStatus = async () => {
    const requestedId = opportunity.id;
    const state = await api<TenderProcessingStatus>(`/api/tender-processing-status?opportunity_id=${encodeURIComponent(requestedId)}`);
    if (activeOpportunityRef.current !== requestedId) return;
    const previous = processingStatusRef.current;
    processingStatusRef.current = state;
    setProcessingStatus(state);
    if (shouldReloadTenderArtifacts(previous, state, terminalReloadedJobRef.current)) {
      terminalReloadedJobRef.current = state.job_id;
      setStatusText('Procesamiento completado. Recargando documentos, snapshot y análisis persistidos…');
      await Promise.all([loadDocuments(), onReload?.()]);
      if (activeOpportunityRef.current === requestedId) setStatusText('Procesamiento completado y expediente actualizado.');
    }
  };
  const loadInitialAnalysisStatus = async () => {
    const requestedId = opportunity.id;
    const value = await api<unknown>(`/api/agt002-initial-analysis-status?opportunity_id=${encodeURIComponent(requestedId)}`);
    if (activeOpportunityRef.current !== requestedId) return;
    const projection = parseAgt002InitialAnalysisProjection(value);
    setInitialAnalysis(projection);
    if (projection.state !== 'ready' || !projection.runId) { setInitialReport(null); return; }
    const knownRunId = initialReportRunIdRef.current;
    if (knownRunId === projection.runId) return;
    // The report is read once per canonical run; a later run (or another opportunity) reloads it.
    const reportValue = await api<unknown>(`/api/agt002-initial-analysis-report?opportunity_id=${encodeURIComponent(requestedId)}`);
    if (activeOpportunityRef.current !== requestedId) return;
    const parsed = parseAgt002InitialReportResponse(reportValue);
    initialReportRunIdRef.current = parsed.report ? parsed.report.runId : null;
    setInitialReport(parsed.report);
  };
  useEffect(() => {
    reanalysisAbortRef.current?.abort();
    reanalysisAbortRef.current = null;
    reloadedReanalysisJobRef.current = null;
    setActiveReanalysisJobId(null);
    activeOpportunityRef.current = opportunity.id; requestVersionRef.current += 1;
    processingStatusRef.current = null; terminalReloadedJobRef.current = null;
    setPayload({ documents: [], analysis: null, analyses: [] }); setProcessingStatus(null); setInitialAnalysis(null); setInitialReport(null); initialReportRunIdRef.current = null; setRefreshResult(null); setStatusText(''); setAnalysisStatus({ message: '', tone: 'status' }); setRunState('idle'); setBusy(false); onAnalysisChanged?.(null); onQuestionResponsesChanged?.([]); onNavigationStateChanged?.({ phase: 'loading' }, { phase: 'loading' });
    const mountedOpportunityId = opportunity.id;
    void loadDocuments().then(data => {
      if (!data || activeOpportunityRef.current !== mountedOpportunityId) return;
      const job = data.reanalysis_job;
      if (job && job.job_id && job.job_id.trim() !== '' && (job.status === 'queued' || job.status === 'running')) {
        void pollAgt002Reanalysis(job.job_id, mountedOpportunityId).catch(error => {
          if (activeOpportunityRef.current === mountedOpportunityId) {
            setAnalysisStatus({ message: error instanceof Error ? error.message : String(error), tone: 'error' });
            setRunState('error');
          }
        });
      }
    }).catch(err => { if (activeOpportunityRef.current === mountedOpportunityId) { const message = err instanceof Error ? err.message : String(err); setStatusText(message); onNavigationStateChanged?.({ phase: 'error', message }, { phase: 'error', message }); } });
    void loadProcessingStatus().catch(err => { if (activeOpportunityRef.current === opportunity.id) setStatusText(err instanceof Error ? err.message : String(err)); });
    void loadInitialAnalysisStatus().catch(() => { if (activeOpportunityRef.current === opportunity.id) setInitialAnalysis(null); });
    const processingTimer = window.setInterval(() => {
      const status = processingStatusRef.current;
      if (status === null || isTenderProcessingActive(status.status)) void loadProcessingStatus().catch(() => undefined);
      void loadInitialAnalysisStatus().catch(() => undefined);
    }, 10_000);
    return () => {
      requestVersionRef.current += 1;
      reanalysisAbortRef.current?.abort();
      reanalysisAbortRef.current = null;
      window.clearInterval(processingTimer);
    };
  }, [opportunity.id]);
  const uploadTenderDocumentFiles = async (selected: File[], origin?: TenderDocumentOrigin) => {
    if (!selected.length) return;
    setBusy(true); setStatusText('Subiendo y extrayendo texto…');
    onNavigationStateChanged?.({ phase: 'pending', label: 'Carga documental en curso' }, { phase: 'ready', value: payload.analysis || null });
    try {
      // Cada archivo sube directo al almacenamiento con una URL firmada; a la API sólo le llega la ruta. Antes iba
      // todo en base64 dentro del JSON y Vercel rechazaba el lote con 413 pasados los ~3 MB (Supersalud, 2026-10-23).
      // F10 (auditoría Fiscalía, 2026-11-05): de 22 archivos elegidos entraban 8 y el resto se botaba sin avisar. Ahora
      // van todos, en tandas de 8 (lo que la ruta procesa por envío), y el resumen cuenta todos.
      const TANDA = 8;
      const prepare = (batch: File[]) => Promise.all(batch.map(async file => {
        const ticket = await api<{ storage_path: string; token: string }>('/api/tender-documents-upload-url', {
          method: 'POST',
          body: JSON.stringify({ opportunity_id: opportunity.id, name: file.name, size: file.size })
        });
        const uploaded = await supabaseBrowser.storage.from('tender-documents').uploadToSignedUrl(ticket.storage_path, ticket.token, file);
        if (uploaded.error) throw new Error(`No fue posible subir ${file.name}: ${uploaded.error.message}`);
        return {
          name: file.name,
          mime_type: file.type || 'application/octet-stream',
          document_type: inferTenderDocumentType(file.name),
          current: true,
          storage_path: ticket.storage_path,
          // Quién produjo el documento, declarado por quien carga. Sin declarar va vacío y el análisis lo
          // trata como de un tercero, nunca como de la entidad.
          origin: origin || null
        };
      }));
      let data: TenderDocumentsPayload | null = null;
      const results: NonNullable<TenderDocumentsPayload['upload_results']> = [];
      const archived: NonNullable<TenderDocumentsPayload['archived']> = [];
      const archiveDoubts: NonNullable<TenderDocumentsPayload['archive_doubts']> = [];
      for (let start = 0; start < selected.length; start += TANDA) {
        if (selected.length > TANDA) setStatusText(`Subiendo y extrayendo texto… (${Math.min(start + TANDA, selected.length)} de ${selected.length})`);
        const files = await prepare(selected.slice(start, start + TANDA));
        data = await api<TenderDocumentsPayload>('/api/tender-documents-upload', { method: 'POST', body: JSON.stringify({ opportunity_id: opportunity.id, files }) });
        results.push(...(data.upload_results || []));
        archived.push(...(data.archived || []));
        archiveDoubts.push(...(data.archive_doubts || []));
      }
      if (!data) return;
      data = { ...data, upload_results: results, archived, archive_doubts: archiveDoubts };
      setPayload(data); onAnalysisChanged?.(data.analysis || null); onQuestionResponsesChanged?.(data.question_responses || []); onDecisionSurfaceFlagChanged?.(data.decision_axis_surface_enabled === true); emitNavigationPayload(data); setStatusText(tenderUploadSummary(data));
    } catch (err) { const message = err instanceof Error ? err.message : String(err); setStatusText(message); onNavigationStateChanged?.({ phase: 'error', message }, { phase: 'ready', value: payload.analysis || null }); }
    finally { setBusy(false); }
  };
  const addFiles = (event: React.ChangeEvent<HTMLInputElement>, origin?: TenderDocumentOrigin) => {
    const selected = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!selected.length) return;
    void uploadTenderDocumentFiles(selected, origin);
  };

  // Corregir el origen de un documento ya cargado, sin recargarlo: el origen es una declaración de la
  // persona, no parte del contenido.
  const setDocumentOrigin = async (documentId: string, origin: TenderDocumentOrigin) => {
    setBusy(true); setStatusText('Declarando el origen…');
    try {
      const data = await api<TenderDocumentsPayload>('/api/tender-document-origin', {
        method: 'POST',
        body: JSON.stringify({ opportunity_id: opportunity.id, document_version_id: documentId, origin })
      });
      setPayload(data); emitNavigationPayload(data); setStatusText('Origen declarado.');
    } catch (err) { setStatusText(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  };

  async function pollAgt002Reanalysis(jobId: string, requestedOpportunityId: string) {
    reanalysisAbortRef.current?.abort();
    const controller = new AbortController();
    reanalysisAbortRef.current = controller;
    setActiveReanalysisJobId(jobId);
    try {
      for (let attempt = 0; attempt < AGT002_REANALYSIS_MAX_POLLS; attempt += 1) {
        if (controller.signal.aborted || activeOpportunityRef.current !== requestedOpportunityId) return null;
        const job = await api<Agt002ReanalysisJob>(
          `/api/agt002-reanalysis-status?opportunity_id=${encodeURIComponent(requestedOpportunityId)}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted || activeOpportunityRef.current !== requestedOpportunityId) return null;
        if (job.job_id !== jobId) throw new Error('El estado del reanálisis activo cambió; recargue el expediente.');
        const decision = classifyAgt002ReanalysisPoll(job.status, reloadedReanalysisJobRef.current === jobId);
        if (job.status === 'completed') {
          // El cierre se deriva del análisis RECIÉN recargado, nunca del estado de React capturado
          // en este render: ese estado todavía no conoce la corrida que acaba de terminar, así que
          // decidiría la cobertura con el expediente anterior. Si esta vuelta no recarga es porque
          // el expediente ya se recargó para ESTE mismo job y el payload en memoria es ese mismo
          // resultado.
          let reloaded: TenderDocumentsPayload | undefined;
          if (decision.shouldReload) {
            reloadedReanalysisJobRef.current = jobId;
            const [loaded] = await Promise.all([loadDocuments(), onReload?.()]);
            reloaded = loaded;
          }
          setAnalysisStatus({ message: tenderAnalysisCompletionMessage(reloaded ? reloaded.analysis : payload.analysis), tone: decision.tone });
          setRunState('completed');
          return job;
        }
        if (job.status === 'unavailable') {
          setAnalysisStatus({
            message: agt002UnavailableMessage(job.error_code),
            tone: decision.tone,
          });
          setRunState('error');
          return job;
        }
        setAnalysisStatus({
          message: job.status === 'running'
            ? `Análisis en curso con ${VIGIA_VISIBLE_NAMES.tenders}; la revisión humana sigue siendo obligatoria…`
            : `Análisis en cola con ${VIGIA_VISIBLE_NAMES.tenders}; la revisión humana sigue siendo obligatoria…`,
          tone: decision.tone,
        });
        setRunState(job.status === 'running' ? 'running' : 'queued');
        await new Promise<void>(resolve => {
          const timer = window.setTimeout(resolve, AGT002_REANALYSIS_POLL_INTERVAL_MS);
          controller.signal.addEventListener('abort', () => { window.clearTimeout(timer); resolve(); }, { once: true });
        });
      }
      setAnalysisStatus({ message: 'El análisis continúa en segundo plano. Recargue el expediente más tarde para consultar el resultado.', tone: 'status' });
      setRunState('background');
      return null;
    } catch (error) {
      if (controller.signal.aborted) return null;
      throw error;
    } finally {
      if (reanalysisAbortRef.current === controller) {
        reanalysisAbortRef.current = null;
        setActiveReanalysisJobId(null);
      }
    }
  }

  const freezeAndAnalyzeGovernedWorkset = async (members: Agt002GovernedWorksetMemberInput[]) => {
    if (activeReanalysisJobId) return;
    setBusy(true);
    setRunState('freezing');
    setAnalysisStatus({ message: `Preparando análisis con ${VIGIA_VISIBLE_NAMES.tenders}…`, tone: 'status' });
    try {
      const requestedOpportunityId = opportunity.id;
      const data = await api<Agt002GovernedDocumentWorksetFreezeResponse>('/api/tender-agt002-governed-document-worksets', { method: 'POST', body: JSON.stringify({ opportunity_id: opportunity.id, documents: members }) });
      if (activeOpportunityRef.current !== requestedOpportunityId) return;
      setAnalysisStatus({
        message: `${data.status === 'created' ? 'Paquete gobernado congelado' : 'Paquete gobernado ya existente'} (${data.member_count} documento(s)). Análisis en curso con ${VIGIA_VISIBLE_NAMES.tenders}; la revisión humana sigue siendo obligatoria…`,
        tone: 'status',
      });
      setRunState('queued');
      await pollAgt002Reanalysis(data.reanalysis_job_id, requestedOpportunityId);
    } catch (err) {
      setAnalysisStatus({ message: err instanceof Error ? err.message : String(err), tone: 'error' });
      setRunState('error');
    }
    finally { setBusy(false); }
  };
  const questionResponseActions = createTenderQuestionResponseActions({
    request: api,
    uploadToSignedUrl: (path, token, file) => supabaseBrowser.storage.from('tender-documents').uploadToSignedUrl(path, token, file),
  });
  const saveQuestionResponse = async (input: TenderQuestionResponseInput, files: File[] = []) => {
    setBusy(true); setStatusText('Guardando respuesta humana…');
    try {
      const { response_id, response_ticket, attachments } = await questionResponseActions.uploadAttachments(opportunity.id, files);
      const data = await api<{
        question_responses: NonNullable<TenderDocumentsPayload['question_responses']>;
        reanalysis?: { status: Agt002ReanalysisJob['status']; job_id?: string | null; context_version_id?: string | null } | null;
      }>('/api/tender-question-responses', {
        method: 'POST',
        body: JSON.stringify({ opportunity_id: opportunity.id, response_id, response_ticket, attachments, ...input }),
      });
      setPayload(current => ({ ...current, question_responses: data.question_responses }));
      onQuestionResponsesChanged?.(data.question_responses);
      setStatusText('Respuesta registrada con autor, fecha y trazabilidad. La decisión GO / NO GO no cambió.');
      if (data.reanalysis?.job_id) {
        setAnalysisStatus({ message: `Respuesta incorporada. Reanálisis en cola con ${VIGIA_VISIBLE_NAMES.tenders}…`, tone: 'status' });
        setRunState('queued');
        void pollAgt002Reanalysis(data.reanalysis.job_id, opportunity.id).catch(error => {
          if (activeOpportunityRef.current === opportunity.id) { setAnalysisStatus({ message: error instanceof Error ? error.message : String(error), tone: 'error' }); setRunState('error'); }
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatusText(message);
      throw error;
    } finally { setBusy(false); }
  };
  useEffect(() => {
    onQuestionResponseSaverReady?.(saveQuestionResponse);
    return () => onQuestionResponseSaverReady?.(null);
  }, [onQuestionResponseSaverReady, saveQuestionResponse]);
  const importOfficialDocuments = async () => {
    setBusy(true); setStatusText('Actualizando documentos oficiales desde la fuente…');
    onNavigationStateChanged?.({ phase: 'pending', label: 'Importación documental en curso' }, { phase: 'ready', value: payload.analysis || null });
    try {
      const data = await api<TenderDocumentsPayload>('/api/tender-documents-import', { method: 'POST', body: JSON.stringify({ opportunity_id: opportunity.id }) });
      setPayload(data); onAnalysisChanged?.(data.analysis || null); onQuestionResponsesChanged?.(data.question_responses || []); onDecisionSurfaceFlagChanged?.(data.decision_axis_surface_enabled === true);
      const failedCount = Number(data.failed_count || 0);
      if (failedCount > 0) onNavigationStateChanged?.({ phase: 'error', message: `Falló la importación de ${failedCount} documento(s)` }, { phase: 'ready', value: data.analysis || null });
      else onNavigationStateChanged?.(
        { phase: 'ready', value: { currentDocumentCount: (data.documents || []).filter(document => document.current !== false).length, importError: false } },
        { phase: 'ready', value: data.analysis || null },
      );
      setRefreshResult({ new_count: Number(data.new_count || 0), updated_count: Number(data.updated_count || 0), unchanged_count: Number(data.unchanged_count || 0), failed_count: failedCount, analysis_generated: Boolean(data.analysis_generated) });
      setStatusText('Documentos oficiales actualizados. El análisis existente no fue regenerado.');
      await onReload?.();
    } catch (err) { const message = err instanceof Error ? err.message : String(err); setStatusText(message); onNavigationStateChanged?.({ phase: 'error', message }, { phase: 'ready', value: payload.analysis || null }); }
    finally { setBusy(false); }
  };
  const retryDurableProcessing = async () => {
    if (!processingStatus?.idempotency_key) return;
    setBusy(true); setStatusText('Reintentando procesamiento documental…');
    try {
      await api('/api/tender-processing-retry', { method: 'POST', body: JSON.stringify({ opportunity_id: opportunity.id, idempotency_key: processingStatus.idempotency_key }) });
      await loadProcessingStatus(); setStatusText('Procesamiento reencolado.');
    } catch (err) { setStatusText(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(false); }
  };
  // Documentos y Análisis son secciones hermanas del expediente: Análisis deja de vivir dentro del
  // ancla documental para poder ser la superficie completa de condiciones e impedimentos.
  return <>
    <div id="tender-document-review" className="tender-guided-review" tabIndex={-1} ref={focusTargetRef}>
      <TenderDocumentSection documents={documents} busy={busy} statusText={statusText} refreshResult={refreshResult} onRefresh={() => void importOfficialDocuments()} onUpload={(event, origin) => void addFiles(event, origin)} onSetOrigin={(documentId, origin) => void setDocumentOrigin(documentId, origin)} documentTypeLabel={tenderDocumentTypeLabel} />
    </div>
    <div id="tender-analysis" className="tender-guided-review" tabIndex={-1}>
      <TenderAnalysisSection analysis={analysis} documents={documents} busy={busy || Boolean(activeReanalysisJobId)} canRunPreview={can(currentProfile, ACTIONS.AI_ANALYSIS_RUN)} onFreezeGovernedWorkset={members => void freezeAndAnalyzeGovernedWorkset(members)} onUploadGovernedFiles={files => uploadTenderDocumentFiles(files)} statusText={analysisStatus.message} statusTone={analysisStatus.tone} runState={runState} analysisEngine={payload.analysis_engine} questionResponses={payload.question_responses || []} canAnswerQuestions={currentProfile.identity_type == null || currentProfile.identity_type === 'human'} onSaveQuestionResponse={saveQuestionResponse} processingStatus={processingStatus} onRetryProcessing={() => void retryDurableProcessing()} decisionSurfaceElsewhere={payload.decision_axis_surface_enabled === true} opportunityId={opportunity.id} currentProfile={currentProfile} request={api} apiDownload={apiDownload} uploadToSignedUrl={(path, token, file) => supabaseBrowser.storage.from('tender-documents').uploadToSignedUrl(path, token, file)} initialAnalysis={initialAnalysis} initialReport={initialReport} officialCloseDate={opportunity.expected_close_date} />
    </div>
  </>;
}
function TenderOfferPreparationPanel({ opportunity, currentProfile, onChanged, onNavigationStateChanged, readinessRevision }: { opportunity: Opportunity; currentProfile: Profile; onChanged: () => Promise<void>; onNavigationStateChanged?: (state: TenderPanelState<TenderPreparationNavigationValue>) => void; /** Señal de refresco del gate canónico tras mutar el expediente. Se transmite como prop (nunca como key) para no remontar este panel ni perder el trabajo en curso del control de estado. */ readinessRevision?: number }) {
  // El expediente operativo con contenido (readiness, checklist, documentos, Mesa de ayuda) es
  // TenderDossierWorkspacePanel, y es el único titulado. Este panel conserva sólo lo que aquel no
  // cubre: la lectura de preparación/decisión que alimenta el estado de navegación, el control
  // auditable de estado de oferta y el acceso directo a la carpeta cuando existe de verdad.
  const [payload, setPayload] = useState<TenderOfferPreparationPayload>({ preparation: null, preparations: [], notes: [] });
  const [statusText, setStatusText] = useState('');
  const preparation = payload.preparation;
  const emitPreparationNavigationState = (data: TenderOfferPreparationPayload) => onNavigationStateChanged?.({
    phase: 'ready',
    value: {
      preparationStatus: data.preparation?.status || null,
      decision: data.decision?.decision || null,
      humanPendingCount: data.preparation?.human_required_items?.length || 0,
    },
  });
  const loadPreparation = async () => {
    onNavigationStateChanged?.({ phase: 'loading' });
    const data = await api<TenderOfferPreparationPayload>(`/api/tender-offer-preparation?id=${encodeURIComponent(opportunity.id)}`);
    setPayload(data);
    emitPreparationNavigationState(data);
  };
  useEffect(() => { loadPreparation().catch(err => { const message = err instanceof Error ? err.message : String(err); setStatusText(message); onNavigationStateChanged?.({ phase: 'error', message }); }); }, [opportunity.id]);

  const authorizedPreparation = preparation && payload.decision?.decision === 'go' ? preparation : null;
  // Sólo un vínculo resuelto y accionable se ofrece. Sin carpeta no se muestra ninguna advertencia
  // ni la taxonomía de carpetas: el trabajo documental vive en el expediente operativo.
  const sharePointUrl = resolveTenderSourceUrl(authorizedPreparation?.sharepoint_folder?.url);
  // Antes de GO no hay nada honesto que decir aquí: el estado y la ruta a la decisión ya viven en el
  // eje de decisión, y el expediente operativo tampoco se monta. Sólo se conserva el error de carga.
  return authorizedPreparation ? <div className="tender-document-panel">
    {sharePointUrl ? <a className="button" href={sharePointUrl} target="_blank" rel="noopener noreferrer">Abrir carpeta</a> : null}
    <TenderOfferStatusPanel opportunityId={opportunity.id} opportunityName={opportunity.company_name || 'Oportunidad de licitación'} currentProfile={currentProfile} request={api} readinessRevision={readinessRevision} onChanged={async () => { await loadPreparation(); await onChanged(); }} />
    <TenderOfferRecordPanel opportunityId={opportunity.id} offerStatus={opportunity.tender_offer_status as TenderOfferStatus | null | undefined} currentProfile={currentProfile} request={api} onChanged={async () => { await loadPreparation(); await onChanged(); }} />
    {statusText && <div className="notice">{statusText}</div>}
  </div> : statusText ? <div className="notice">{statusText}</div> : null;
}
function tenderDocumentTypeLabel(value: string) {
  return tenderDocumentTypeOptions.find(([code]) => code === value)?.[1] || 'Otro';
}
function inferTenderDocumentType(name: string) {
  const normalized = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (normalized.includes('adenda')) return 'adenda';
  if (normalized.includes('estudio')) return 'estudios_previos';
  if (normalized.includes('anexo') || normalized.includes('tecnico')) return 'anexo_tecnico';
  if (normalized.includes('formato') || normalized.endsWith('.zip')) return 'formatos';
  if (normalized.includes('pliego')) return 'pliego';
  return 'otro';
}
function Info({ label, value }: { label: string; value?: string | null }) { return <div className="card info"><small>{label}</small><strong>{value || '—'}</strong></div>; }
// AGT-003 — perfil del cliente (Juan, 2026-10-08): qué se sabe del cliente y cuánto falta para "perfil completo".
function ClientProfilePanel({ o, canEdit }: { o: Opportunity; canEdit: boolean }) {
  const profile = profileCompleteness(o as unknown as Record<string, unknown>);
  const link = (url?: string | null) => url ? <a href={url} target="_blank" rel="noopener noreferrer">{url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a> : '—';
  const provider = o.current_security_provider_none ? 'No tiene (seguridad propia o ninguna)' : (o.current_security_provider || '—');
  return <section className="panel client-profile-panel" aria-label="Perfil del cliente">
    <header><h2>Perfil del cliente</h2><span className={profile.complete ? 'client-profile-score is-complete' : 'client-profile-score'}>{profile.complete ? 'Perfil completo' : `${profile.done} de ${profile.total}`}</span></header>
    <div className="client-profile-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={profile.pct}><span style={{ width: `${profile.pct}%` }} /></div>
    {!profile.complete && <p className="client-profile-missing">Falta: {profile.missing.join(', ')}.{canEdit && <> <a href={`#/edit/${o.id}`}>Completar perfil</a></>}</p>}
    {profile.suggested.length > 0 && <p className="client-profile-suggested">Opcional: {profile.suggested.join(', ')}. Suma al análisis, pero no hace falta para ganarlo.</p>}
    <dl className="client-profile-fields">
      <div><dt>Página web</dt><dd>{link(o.company_website)}</dd></div>
      <div><dt>Cargo del decisor</dt><dd>{o.decision_maker_title || '—'}</dd></div>
      <div><dt>LinkedIn del decisor</dt><dd>{link(o.decision_maker_linkedin)}</dd></div>
      <div><dt>Proveedor actual</dt><dd>{provider}</dd></div>
      {!o.current_security_provider_none && <div><dt>Vence su contrato</dt><dd>{o.current_contract_end_date ? fmtDateOnly(o.current_contract_end_date) : '—'}</dd></div>}
      <div><dt>NIT</dt><dd>{o.company_nit || '—'}</dd></div>
    </dl>
  </section>;
}
function FichaField({ label, value }: { label: string; value?: string | null }) { return <div className="opportunity-more-info-field"><small>{label}</small><strong>{value || '—'}</strong></div>; }
function Dt({ label, value }: { label: string; value?: string | null }) { return <><dt>{label}</dt><dd>{value || '—'}</dd></>; }
const FOLLOW_UP_NOTES_PLACEHOLDER = 'Resultado de la gestión\nAcuerdos o compromisos\nSiguiente paso';
const FOLLOW_UP_PREVIEW_CHARS = 420;
function FollowUpContent({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  const text = String(content || '');
  if (text.length <= FOLLOW_UP_PREVIEW_CHARS) return <p>{text}</p>;
  return <>
    <p>{expanded ? text : `${text.slice(0, FOLLOW_UP_PREVIEW_CHARS).trimEnd()}…`}</p>
    <button type="button" className="secondary followup-expand" onClick={() => setExpanded(!expanded)}>{expanded ? 'Ver menos' : 'Ver nota completa'}</button>
  </>;
}

// F12 — brief antes de la reunión. Todo sale de datos del CRM; lo que es sugerencia va rotulado y lo que no se sabe
// se nombra. Sin llamada a un modelo: nada que leer aquí puede ser inventado.
function MeetingBriefPanel({ opportunity, interactions, siblings, focusRef, canAskVigia }: {
  opportunity: Opportunity; interactions: Interaction[]; siblings: Opportunity[];
  focusRef: React.RefObject<HTMLDivElement | null>; canAskVigia: boolean;
}) {
  const brief = meetingBrief({ opportunity, interactions, siblings });
  // El bloque con IA se pide con el botón y no se guarda: vive mientras la ficha esté abierta (Juan, 2026-10-22).
  const [summary, setSummary] = useState<{ pendiente: string; proponer: string[]; notes_used?: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const askVigia = async () => {
    setAsking(true); setSummaryError('');
    try {
      setSummary(await api(`/api/agt003/meeting-brief?id=${encodeURIComponent(opportunity.id)}`, { method: 'POST' }));
    } catch (error) { setSummaryError(error instanceof Error ? error.message : String(error)); }
    finally { setAsking(false); }
  };
  const list = (title: string, items: string[], className = '') => items.length > 0 && <div className={`brief-block ${className}`}>
    <h4>{title}</h4><ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
  </div>;
  return <div ref={focusRef} id="brief" tabIndex={-1}>
    <details className="panel meeting-brief" open>
      <summary>Antes de la reunión</summary>
      <div className="brief-grid">
        {brief.contexto.length > 0 && <div className="brief-block">
          <ul>{brief.contexto.map(item => <li key={item.label}><span className="brief-label">{item.label}:</span> {item.value}</li>)}</ul></div>}
        {list('Desde la última vez', brief.desdeLaUltimaVez)}
        {list('Otras oportunidades abiertas de este cliente', brief.otrasOportunidades)}
        {list('Se perdió antes', brief.perdidasPrevias)}
        {list('Para tener en cuenta', brief.sugerencias, 'is-suggestion')}
        {list('Pregunte en la reunión', brief.faltaEnElCrm, 'is-missing')}
      </div>
      {canAskVigia && <div className="brief-ai">
        {!summary && <button type="button" className="secondary" disabled={asking} onClick={() => void askVigia()}>
          {asking ? 'Leyendo las notas…' : `Preguntar a ${VIGIA_VISIBLE_NAMES.commercial}: qué quedó pendiente`}
        </button>}
        {summaryError && <p className="brief-ai-error" role="alert">{summaryError}</p>}
        {summary && <div className="brief-block is-suggestion">
          <h4>{VIGIA_VISIBLE_NAMES.commercial} leyó {summary.notes_used === 1 ? 'la nota' : `las ${summary.notes_used ?? ''} notas`} de este cliente (es una sugerencia, no un dato)</h4>
          <p className="brief-ai-pending"><span className="brief-label">Quedó pendiente:</span> {summary.pendiente}</p>
          {summary.proponer.length > 0 && <ul>{summary.proponer.map((item, index) => <li key={index}>{item}</li>)}</ul>}
          <button type="button" className="secondary" disabled={asking} onClick={() => void askVigia()}>{asking ? 'Leyendo…' : 'Volver a preparar'}</button>
        </div>}
      </div>}
    </details>
  </div>;
}
function FollowUpForm({ opportunityId, opportunity, currentProfile, onSaved }: { opportunityId: string; opportunity: Opportunity; currentProfile: Profile; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState({ interaction_type: 'nota', notes: '', occurred_at: bogotaToday(), next_action_at: '' }); const [status, setStatus] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  // «Ya lo envié» desde «Abrir en Outlook» (Juan, 2026-12-04): llena el formulario con el correo y lo muestra; el
  // comercial pone la próxima gestión y guarda. No se guarda solo: el envío no lo ve el CRM.
  useEffect(() => {
    const escuchar = (event: Event) => {
      const detail = (event as CustomEvent<{ opportunityId: string; notes: string }>).detail;
      if (!detail || detail.opportunityId !== opportunityId) return;
      setForm(current => ({ ...current, interaction_type: 'correo', notes: detail.notes, occurred_at: bogotaToday() }));
      setStatus('');
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    window.addEventListener(EVENTO_CORREO_ENVIADO, escuchar);
    return () => window.removeEventListener(EVENTO_CORREO_ENVIADO, escuchar);
  }, [opportunityId]);
  // F4: una oportunidad abierta no puede quedar sin próxima gestión. No se pide si el negocio ya se cerró, si es
  // licitación (su cronograma lo maneja Licitaciones) o si ya hay una fecha futura vigente, que el servidor acepta.
  const liveNextAction = hasLiveNextAction({ nextActionAt: opportunity.next_action_at });
  const nextActionRequired = !isTerminalStage(opportunity.stage_code) && opportunity.service_type_code !== 'licitacion_publica' && !liveNextAction;
  const interactionTypeLabels: Record<string, string> = { llamada:'Llamada', correo:'Correo', reunion:'Reunión', whatsapp:'WhatsApp', nota:'Nota', cambio_estado:'Cambio de estado', documento:'Documento' };
  // Topes en el propio control, además de la validación del servidor: así el calendario del navegador no deja ni
  // escoger la fecha imposible. El seguimiento es algo que ya pasó, y la próxima gestión tiene el mismo tope de 90
  // días que exige la base al decidir. Por no tenerlos entraron seguimientos fechados en 2027 y 2030.
  const hoyBogota = bogotaToday();
  const topeProximaGestion = `${bogotaToday(new Date(Date.now() + NEXT_ACTION_MAX_DAYS * 86_400_000))}T23:59`;
  const save = async (e: React.FormEvent) => { e.preventDefault(); setStatus('Guardando…'); try { await api(`/api/opportunity-interactions?id=${encodeURIComponent(opportunityId)}`, { method:'POST', body: JSON.stringify({ interaction_type: form.interaction_type, notes: form.notes, occurred_at: followUpDateToIso(form.occurred_at), next_action_at: form.next_action_at ? new Date(form.next_action_at).toISOString() : null }) }); setForm({...form, notes:''}); setStatus(form.next_action_at ? 'Seguimiento registrado.' : 'Seguimiento registrado. Falta agendar la próxima gestión.'); await onSaved(); } catch(err) { setStatus(err instanceof Error ? err.message : String(err)); } };
  return <Panel title="Registrar seguimiento"><p className="followup-form-hint">Este registro alimenta el historial comercial y las recomendaciones de {VIGIA_VISIBLE_NAMES.commercial}. Describa hechos, acuerdos, responsables y el siguiente paso.</p><form ref={formRef} onSubmit={save} className="form followup-form followup-form-compact"><label>Tipo de seguimiento<Select value={form.interaction_type} onChange={v=>setForm({...form, interaction_type:v})} options={interactionTypes.map(t=>[t, interactionTypeLabels[t]])} empty=""/></label><label>Registrado por<input value={currentProfile.full_name} readOnly/></label><label>Fecha del seguimiento<input type="date" max={hoyBogota} value={form.occurred_at} onChange={e=>setForm({...form, occurred_at:e.target.value})}/></label><label>{nextActionRequired ? 'Próxima gestión' : 'Próxima gestión (opcional)'}<input type="datetime-local" required={nextActionRequired} max={topeProximaGestion} value={form.next_action_at} onChange={e=>setForm({...form, next_action_at:e.target.value})}/>{nextActionRequired ? <small>Obligatoria: diga cuándo es el siguiente contacto. Si el negocio ya se cerró, use "Decidir" para registrarlo como aprobado, perdido o descartado.</small> : liveNextAction ? <small>Ya está agendada para {fmtDate(opportunity.next_action_at)}. Si cambió, ponga la fecha nueva.</small> : null}</label><label>Detalle del seguimiento<textarea required placeholder={FOLLOW_UP_NOTES_PLACEHOLDER} value={form.notes} onChange={e=>setForm({...form, notes:e.target.value})}/></label><button>Guardar seguimiento</button>{status && <small>{status}</small>}</form></Panel>;
}
const publicActuationOptions = [['requirement_pending','Requerimiento pendiente'],['information_requested','Información solicitada'],['addendum_reviewed','Adenda revisada'],['observation_recorded','Observación registrada'],['internal_meeting','Reunión interna'],['case_note','Nota del caso']];
const businessEventLabels: Record<string, string> = {
  entered_tracking: 'Ingresó a seguimiento', tracking_updated: 'Seguimiento actualizado', assigned: 'Responsable asignado',
  blocked: 'Proceso bloqueado', unblocked: 'Proceso desbloqueado', returned_to_radar: 'Devuelta al Radar',
  converted: 'Convertida en oportunidad', discarded: 'Oportunidad descartada', requirement_pending: 'Requerimiento pendiente',
  information_requested: 'Información solicitada', addendum_reviewed: 'Adenda revisada', observation_recorded: 'Observación registrada',
  internal_meeting: 'Reunión interna', case_note: 'Nota del caso', go_decided: 'GO registrado', no_go_decided: 'NO GO registrado',
  offer_preparation_started: 'Preparación de oferta iniciada', offer_submitted: 'Oferta presentada', awarded: 'Oferta adjudicada',
  not_awarded: 'Oferta no adjudicada', cancelled: 'Proceso cancelado', deserted: 'Proceso desierto',
};
const offerStatusLabels: Record<string, string> = { en_preparacion: 'En preparación', lista_para_presentar: 'Lista para presentar', presentada: 'Presentada', adjudicada: 'Adjudicada', no_adjudicada: 'No adjudicada', cerrada_no_go: 'Cerrada NO GO', no_presentada: 'No se presentó' };
function publicActuationLabel(value: string) { return businessEventLabels[value] || 'Hito del proceso'; }
type TenderProcessHistoryItem = { id: string; title: string; createdAt: string; actor: string; note?: string | null; sourceUrl?: string | null };
function PublicTenderFollowUp({ opportunity, profiles, currentProfile }: { opportunity: Opportunity; profiles: Profile[]; currentProfile: Profile }) {
  const [events, setEvents] = useState<TenderTrackingEvent[]>([]);
  const [decisions, setDecisions] = useState<TenderGoNoGoDecision[]>([]);
  const [offerHistory, setOfferHistory] = useState<TenderOfferStatusTransition[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [type, setType] = useState('case_note');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const loadPage = async (cursor: string | null) => {
    setLoading(true);
    try {
      const page = await loadTrackingEvents(api, opportunity.id, cursor, 'business');
      setEvents(current => cursor ? [...current, ...page.events] : page.events);
      setNextCursor(page.next_cursor);
      if (!cursor) {
        const [decisionPayload, statusPayload] = await Promise.all([
          loadTenderGoNoGoDecision(api, opportunity.id),
          loadTenderOfferStatus(api, opportunity.id),
        ]);
        setDecisions(decisionPayload.history || []);
        setOfferHistory(statusPayload.history || []);
      }
    } finally { setLoading(false); }
  };
  useEffect(() => {
    setEvents([]); setDecisions([]); setOfferHistory([]); setNextCursor(null); setStatus('');
    void loadPage(null).catch(error => setStatus(error instanceof Error ? error.message : String(error)));
  }, [opportunity.id]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setStatus('Guardando actuación…');
    try {
      await postActuation(api, { tender_id: opportunity.id, type, note });
      setNote(''); setStatus('Actuación registrada.');
      await loadPage(null);
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
  };
  const actorLabel = (event: TenderTrackingEvent) => event.actor_kind === 'system' ? 'Sistema' : profiles.find(profile => profile.id === event.created_by)?.full_name || (event.actor_kind === 'agent' ? VIGIA_VISIBLE_NAMES.tenders : 'Usuario registrado');
  const eventLink = (event: TenderTrackingEvent) => typeof event.metadata?.source_url === 'string' ? event.metadata.source_url : null;
  const processHistory = useMemo<TenderProcessHistoryItem[]>(() => [
    ...events.filter(event => {
      if (decisions.length && ['go_decided', 'no_go_decided'].includes(event.event_type)) return false;
      // "Preparación de oferta iniciada" la produce el propio GO: con el GO en la lista, repetirla no dice nada.
      if ((offerHistory.length || decisions.some(decision => decision.decision === 'go')) && event.event_type === 'offer_preparation_started') return false;
      // Evento interno del sistema: repite el GO con palabras de sistema ("Expediente operativo sembrado").
      if (event.event_type === 'dossier_seeded') return false;
      return true;
    }).map(event => ({ id: `tracking-${event.id}`, title: publicActuationLabel(event.event_type), createdAt: event.created_at, actor: actorLabel(event), note: event.note, sourceUrl: eventLink(event) })),
    ...decisions.map(decision => ({ id: `decision-${decision.id}`, title: decision.decision === 'go' ? 'GO registrado' : 'NO GO registrado', createdAt: decision.decided_at, actor: decision.psi_sales_profiles?.full_name || decision.decided_by || 'Persona autorizada', note: decision.justification })),
    ...offerHistory.map(event => ({ id: `offer-${event.id}`, title: `${offerStatusLabels[event.from_status] || event.from_status} → ${offerStatusLabels[event.to_status] || event.to_status}`, createdAt: event.changed_at, actor: event.psi_sales_profiles?.full_name || event.actor_id || 'Persona autorizada', note: event.note })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [events, decisions, offerHistory, profiles]);
  return <div className="stack">
    <Panel title="Historial del proceso"><p className="muted">Decisiones, cambios de estado y novedades del proceso, de lo más reciente a lo más antiguo.</p>
      {/* Registrar actuación o novedad: plegado detrás de un botón para que el historial se lea primero (Juan, 2026-10-13). */}
      {!isReadOnlyProfile(currentProfile) && <details className="tw-fold tender-follow-up-add"><summary>Agregar una nota o novedad</summary><form onSubmit={save} className="form"><label htmlFor="tender-follow-up-actuation-type">Tipo de actuación</label><Select id="tender-follow-up-actuation-type" value={type} onChange={setType} options={publicActuationOptions} empty="Tipo de actuación"/><label htmlFor="tender-follow-up-note">Descripción de la actuación o novedad</label><textarea id="tender-follow-up-note" required aria-describedby={!note.trim() ? 'tender-follow-up-note-help' : undefined} placeholder="Describe la actuación o novedad del proceso" value={note} onChange={event => setNote(event.target.value)}/>{!note.trim() && <small id="tender-follow-up-note-help" className="form-helper">Escriba una descripción para habilitar Guardar actuación.</small>}<small>Registrado por: {currentProfile.full_name}</small><button disabled={!note.trim()}>Guardar actuación</button>{status && <small>{status}</small>}</form></details>}
<div className="timeline tender-business-timeline">{processHistory.length ? processHistory.map(item => <div className="event" key={item.id}><strong>{item.title}</strong><span>{fmtDate(item.createdAt)} · {item.actor}</span>{item.note && <p>{item.note}</p>}{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer">Ver fuente asociada</a>}</div>) : <p className="muted">{loading ? 'Cargando historial…' : 'Sin hitos comerciales registrados.'}</p>}</div>{nextCursor && <button className="secondary" disabled={loading} onClick={() => void loadPage(nextCursor).catch(error => setStatus(error instanceof Error ? error.message : String(error)))}>{loading ? 'Cargando…' : 'Cargar más'}</button>}</Panel>
  </div>;
}
function OpportunityForm({ data, id, refresh }: { data: Bootstrap; id?: string; refresh: () => Promise<void> }) {
  const existing = id ? data.opportunities.find(o => o.id === id) : undefined;
  const [form, setForm] = useState<OpportunityPayload>({
    company_name: existing?.company_name || '',
    client_id: existing?.client_id || '',
    owner_id: existing?.owner_id || '',
    stage_code: existing?.stage_code || 'prospecto',
    service_type_code: existing?.service_type_code || '',
    offer_value: existing?.offer_value || 0,
    expected_close_date: existing?.expected_close_date || '',
    next_action_at: existing?.next_action_at || '',
    quote_city: existing?.quote_city || '',
    regional_nombre: existing?.regional_nombre || '',
    sede: existing?.sede || '',
    economic_sector: existing?.economic_sector || '',
    decision_maker_name: existing?.decision_maker_name || '',
    decision_maker_email: existing?.decision_maker_email || '',
    decision_maker_phone: existing?.decision_maker_phone || '',
    loss_reason_code: existing?.loss_reason_code || '',
    loss_notes: existing?.loss_notes || '',
    observaciones: existing?.observaciones || '',
    commission_rate: existing?.commission_rate || 0,
    customer_segment: existing?.customer_segment || '',
    client_deal_type: existing?.client_deal_type || '',
    company_website: existing?.company_website || '',
    company_nit: existing?.company_nit || '',
    decision_maker_title: existing?.decision_maker_title || '',
    decision_maker_linkedin: existing?.decision_maker_linkedin || '',
    current_security_provider: existing?.current_security_provider || '',
    current_security_provider_none: Boolean(existing?.current_security_provider_none),
    current_contract_end_date: existing?.current_contract_end_date || '',
  });
  const [status, setStatus] = useState('');
  const canEditSegment = canEditOpportunitySegment(data.currentProfile, existing);
  // Renovación / servicio nuevo sólo se pregunta con Cliente Actual y fuera de licitaciones (allá no hay perfil).
  const isDealClassified = form.customer_segment === 'cliente_actual' && form.service_type_code !== 'licitacion_publica';
  const creationDateValue = existing?.created_at ? String(existing.created_at).slice(0,10) : todayDateInputValue();
  const set = (key: keyof OpportunityPayload, value: string) => setForm(prev => ({ ...prev, [key]: value }));
  const selectedClientNameRef = useRef(existing?.client_id ? (existing?.company_name || '') : '');
  const clientTypedRef = useRef(false);
  const clientRequestSeqRef = useRef(0);
  const [clientSuggestions, setClientSuggestions] = useState<ClientSuggestion[]>([]);
  const [clientTypeaheadStatus, setClientTypeaheadStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [showClientSuggestions, setShowClientSuggestions] = useState(false);
  const setCompanyName = (value: string) => {
    clientTypedRef.current = true;
    setForm(prev => {
      const next = { ...prev, company_name: value };
      if ((prev.client_id || prev.avancys_nit) && normalizeClientName(value) !== normalizeClientName(selectedClientNameRef.current)) { next.client_id = ''; next.avancys_nit = ''; }
      return next;
    });
  };
  const selectClientSuggestion = (client: ClientSuggestion) => {
    selectedClientNameRef.current = client.company_name;
    // Un cliente de Avancys todavía no existe en el CRM, así que no tiene `client_id` que mandar.
    // Lo que sí trae es su NIT —sin que nadie lo escriba— y el hecho de que ya es cliente nuestro,
    // que es cierto por construcción: está en Avancys porque se le factura.
    const deAvancys = client.origen === 'avancys';
    setForm(prev => ({
      ...prev,
      client_id: deAvancys ? '' : client.id,
      company_nit: deAvancys ? (client.company_nit || '') : (prev.company_nit || ''),
      // Cliente único (Juan, 2026-11-12): escogido de Avancys, el servidor lo pega al cliente vinculado a ese NIT o
      // vincula el que se crea. Uno del CRM ya vinculado trae su NIT para mostrarlo, pero va por client_id.
      avancys_nit: deAvancys ? (client.company_nit || '') : '',
      customer_segment: deAvancys ? 'cliente_actual' : (client.customer_segment || ''),
      company_name: client.company_name,
      regional_nombre: client.regional_nombre || '',
      sede: client.sede || '',
      quote_city: client.quote_city || '',
      economic_sector: client.economic_sector || '',
      decision_maker_name: client.decision_maker_name || '',
      decision_maker_email: client.decision_maker_email || '',
      decision_maker_phone: client.decision_maker_phone || '',
    }));
    setClientSuggestions([]);
    setShowClientSuggestions(false);
    setClientTypeaheadStatus('idle');
  };
  useEffect(() => {
    if (!clientTypedRef.current) return;
    const query = String(form.company_name || '').trim();
    setShowClientSuggestions(false);
    if (query.length < 2 || normalizeClientName(query) === normalizeClientName(selectedClientNameRef.current)) {
      setClientSuggestions([]);
      setClientTypeaheadStatus('idle');
      return;
    }
    const seq = ++clientRequestSeqRef.current;
    const controller = new AbortController();
    setClientTypeaheadStatus('loading');
    const timer = window.setTimeout(async () => {
      try {
        const results = await api<ClientSuggestion[]>(`/api/client-typeahead?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (clientRequestSeqRef.current !== seq) return;
        setClientSuggestions(results);
        setClientTypeaheadStatus('idle');
        setShowClientSuggestions(true);
      } catch (err) {
        if (controller.signal.aborted || clientRequestSeqRef.current !== seq) return;
        setClientSuggestions([]);
        setClientTypeaheadStatus('error');
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [form.company_name]);
  const regionalOptions: string[][] = [
    ...(existing?.regional_nombre && !isValidRegionalOption(existing.regional_nombre) ? [[existing.regional_nombre, `${existing.regional_nombre} (histórico)`]] : []),
    ...REGIONAL_OPTIONS.map(r => [r, r]),
  ];
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Cliente único (Juan, 2026-11-12): un cliente nuevo escrito a mano que se parece a uno que ya existe casi siempre
    // es el mismo ("Hitachi Energy Colombia S.A." y "… LTDA"). Se pregunta antes de crearlo; si de verdad es otro,
    // por ejemplo un prospecto nuevo, el comercial sigue.
    if (!id && !form.client_id && !form.avancys_nit && form.service_type_code !== 'licitacion_publica') {
      const parecido = await clienteParecido(String(form.company_name || ''));
      if (parecido && !window.confirm(`Ya existe "${parecido.company_name}"${parecido.company_nit ? ` (NIT ${parecido.company_nit})` : ''}${parecido.origen === 'avancys' ? ', cliente de Avancys' : ''}.\n\n¿Es un cliente distinto? Aceptar crea uno nuevo. Cancelar lo devuelve para escogerlo de la lista.`)) {
        setStatus(`Escoja "${parecido.company_name}" de la lista de clientes.`);
        setShowClientSuggestions(true);
        return;
      }
    }
    setStatus('Guardando…');
    try {
      const saved = await api<{id:string}>(id ? `/api/opportunity?id=${encodeURIComponent(id)}` : '/api/opportunities', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      });
      await refresh();
      setStatus('Guardado.');
      go(`#/detail/${saved.id}`);
    } catch(err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };
  const blockingDecisions = id ? 0 : blockingDecisionCount(data);
  if (blockingDecisions) return <Panel title="Nueva oportunidad">
    <div className="decision-blocked"><strong>Decida {blockingDecisions === 1 ? '1 oportunidad más' : `${blockingDecisions} oportunidades más`} hoy para crear nuevas.</strong>
      <p>Toda oportunidad abierta debe tener una decisión vigente (sigue viva con fecha, avanza, congelada, descartada o eliminación pedida). Si está atrasado, con decidir 10 en el día puede seguir creando; mañana tendrá otras 10.</p>
      <a className="button" href="#/home">Ir a Mi día</a></div>
  </Panel>;
  return <Panel title={id ? 'Editar oportunidad' : 'Nueva oportunidad'}>
    <form onSubmit={submit} className="form gridform">
      <label className="client-typeahead-field">Cliente / empresa
        <input
          required
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showClientSuggestions && clientSuggestions.length > 0}
          aria-controls="client-typeahead-listbox"
          value={form.company_name || ''}
          onChange={e=>setCompanyName(e.target.value)}
          onFocus={() => { if (clientSuggestions.length) setShowClientSuggestions(true); }}
          onBlur={() => window.setTimeout(() => setShowClientSuggestions(false), 150)}
        />
        {clientTypeaheadStatus === 'loading' && <small aria-live="polite">Buscando clientes…</small>}
        {clientTypeaheadStatus === 'error' && <small aria-live="polite" className="client-typeahead-status error">No se pudo buscar clientes. Intente de nuevo.</small>}
        {showClientSuggestions && clientSuggestions.length > 0 && (
          <ul id="client-typeahead-listbox" role="listbox" className="client-typeahead-list">
            {clientSuggestions.map(client => (
              <li key={client.id} role="option" aria-selected={form.client_id === client.id}>
                <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>selectClientSuggestion(client)}>
                  {client.company_name}
                  {client.origen === 'avancys' && <small className="muted"> · ya es cliente{client.company_nit ? ` · NIT ${client.company_nit}` : ''}{client.atendido_por ? ` · atiende ${client.atendido_por}` : ''}</small>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </label>
      <label>Fecha creación oportunidad<input type="date" value={creationDateValue} readOnly disabled/><small>Se asigna automáticamente con la fecha del día en que se crea la oportunidad.</small></label>
      <label>Comercial<Select value={String(form.owner_id || '')} onChange={v=>set('owner_id', v)} options={data.profiles.filter(isCommercialProfile).map(p=>[p.id,p.full_name])} empty="Seleccionar"/></label>
      <label>Etapa<Select value={String(form.stage_code || '')} onChange={v=>set('stage_code', v)} options={data.stages.filter(s => !CLOSURE_FORM_REQUIRED_TO_WIN || id || form.service_type_code === 'licitacion_publica' || s.code !== 'aprobado').map(s=>[s.code,s.name])} empty="Seleccionar"/></label>
      {/* Al crear no se ofrece "Aprobado": un negocio se gana con su formulario de cierre, que existe cuando la oportunidad ya existe (Juan, 2026-11-04). */}
      <label>Servicio<Select value={String(form.service_type_code || '')} onChange={v=>set('service_type_code', v)} options={data.services.map(s=>[s.code,s.name])} empty="Seleccionar"/></label>
      <label>Tipo de cliente<Select value={String(form.customer_segment || '')} onChange={v=>setForm(prev => ({ ...prev, customer_segment: v as CustomerSegment | '', client_deal_type: v === 'cliente_actual' ? prev.client_deal_type : '' }))} options={customerSegmentOptions} empty="Seleccionar" disabled={id ? !canEditSegment : false}/></label>
      {isDealClassified && <label>¿Renovación o servicio nuevo?<Select value={String(form.client_deal_type || '')} onChange={v=>set('client_deal_type', v)} options={CLIENT_DEAL_TYPES.map(([code, label]) => [code, label])} empty="Seleccionar" required/></label>}
      {isDealClassified && form.client_deal_type === 'renovacion' && <label>Vence el contrato actual<input type="date" required value={String(form.current_contract_end_date || '')} onChange={e=>set('current_contract_end_date', e.target.value)}/><small>Con esta fecha el CRM puede avisar a tiempo la renovación.</small></label>}
      {id && !canEditSegment && <p className="muted wide">Después de creada, esta clasificación solo la cambia Admin/Directivo o un comercial habilitado.</p>}
      <label>Valor oferta<input type="number" min="0" required value={String(form.offer_value || 0)} onChange={e=>set('offer_value', e.target.value)}/></label>
      <label>Cierre estimado<input type="date" value={String(form.expected_close_date || '')} onChange={e=>set('expected_close_date', e.target.value)}/></label>
      <label>Próxima acción<input type="datetime-local" value={String(form.next_action_at || '').slice(0,16)} onChange={e=>set('next_action_at', e.target.value)}/></label>
      <label>Regional<Select value={String(form.regional_nombre || '')} onChange={v=>set('regional_nombre', v)} options={regionalOptions} empty="Seleccione una regional" required/></label>
      <label>Ciudad<input value={String(form.quote_city || '')} onChange={e=>set('quote_city', e.target.value)}/></label>
      <label>Sector<input value={String(form.economic_sector || '')} onChange={e=>set('economic_sector', e.target.value)}/></label>
      <label>Decisor<input value={String(form.decision_maker_name || '')} onChange={e=>set('decision_maker_name', e.target.value)}/></label>
      <label>Email decisor<input type="email" value={String(form.decision_maker_email || '')} onChange={e=>set('decision_maker_email', e.target.value)}/></label>
      <label>Teléfono decisor<input value={String(form.decision_maker_phone || '')} onChange={e=>set('decision_maker_phone', e.target.value)}/></label>
      {form.service_type_code !== 'licitacion_publica' && <>
        <div className="wide client-profile-intro"><h3>Perfil del cliente</h3><p>Entre más complete, mejores recomendaciones le dará la IA. NIT y vencimiento del contrato son opcionales.</p></div>
        <label>Cargo del decisor<input value={String(form.decision_maker_title || '')} placeholder="Ej. Gerente administrativo" onChange={e=>set('decision_maker_title', e.target.value)}/></label>
        <label>LinkedIn del decisor<input value={String(form.decision_maker_linkedin || '')} placeholder="linkedin.com/in/..." onChange={e=>set('decision_maker_linkedin', e.target.value)}/></label>
        <label>Página web de la empresa<input value={String(form.company_website || '')} placeholder="www.empresa.com" onChange={e=>set('company_website', e.target.value)}/></label>
        <label>NIT (opcional)<input value={String(form.company_nit || '')} onChange={e=>set('company_nit', e.target.value)}/></label>
        <label>Proveedor actual de seguridad<input value={form.current_security_provider_none ? '' : String(form.current_security_provider || '')} disabled={Boolean(form.current_security_provider_none)} placeholder={form.current_security_provider_none ? 'No tiene' : 'Ej. nombre de la empresa de vigilancia'} onChange={e=>set('current_security_provider', e.target.value)}/>
          <span className="checkline-inline"><input type="checkbox" checked={Boolean(form.current_security_provider_none)} onChange={e=>setForm(prev => ({ ...prev, current_security_provider_none: e.target.checked }))}/> No tiene (seguridad propia o ninguna)</span></label>
        {!form.current_security_provider_none && !(isDealClassified && form.client_deal_type === 'renovacion') && <label>Vence su contrato actual (opcional)<input type="date" value={String(form.current_contract_end_date || '')} onChange={e=>set('current_contract_end_date', e.target.value)}/></label>}
      </>}
      {form.stage_code === 'perdido' && <label>Motivo pérdida<Select value={String(form.loss_reason_code || '')} onChange={v=>set('loss_reason_code', v)} options={data.lossReasons.map(r=>[r.code,r.name])} empty="Seleccionar"/></label>}
      {form.stage_code === 'perdido' && <label>Notas pérdida<input value={String(form.loss_notes || '')} onChange={e=>set('loss_notes', e.target.value)}/></label>}
      <label className="wide">Observaciones<textarea value={String(form.observaciones || '')} onChange={e=>set('observaciones', e.target.value)}/></label>
      <div className="formactions"><button>{id ? 'Guardar cambios' : 'Crear oportunidad'}</button>{status && <span>{status}</span>}</div>
    </form>
  </Panel>;
}


function GoalVsActualDashboard({ rows }: { rows: ReturnType<typeof buildGoalVsActualRows> }) {
  const visibleRows = rows.filter(row => row.goal > 0 || row.actual > 0);
  if (!visibleRows.length) return <EmptyState title="Sin metas reales cargadas" text="Carga metas en Metas y cumplimiento para comparar presupuesto, prospectos y cotizaciones contra resultados reales." />;
  return <div className="goal-vs-actual-grid">{visibleRows.map(row => <div className={`goal-progress-card ${goalStatusTone(row.pct)}`} key={row.label}>
    <small>{row.label}</small>
    <strong className="numeric-value">{row.pct === null ? 'Sin meta' : `${row.pct}%`}</strong>
    <div className="goal-progress-track"><span style={{ width: `${Math.min(100, Math.max(3, row.pct || 0))}%` }} /></div>
    <span>Real: {formatGoalValue(row.kind, row.actual)} · Meta: {formatGoalValue(row.kind, row.goal)}</span>
  </div>)}</div>;
}

function buildGoalVsActualRows(data: Bootstrap, months: string[], ownerId?: string) {
  const ownerName = ownerId ? data.profiles.find(p => p.id === ownerId)?.full_name || '' : '';
  const spec = [
    { label: 'Ventas aprobadas', kind: 'money' as const, goalField: 'sales_budget' as const, actualField: 'ventas_aprobadas' as const },
    { label: 'Prospectos', kind: 'count' as const, goalField: 'prospect_target' as const, actualField: 'prospectos' as const },
    { label: 'Cotizaciones', kind: 'count' as const, goalField: 'quote_target' as const, actualField: 'cotizaciones' as const },
  ];
  return spec.map(row => {
    const goals = data.goals.filter(g => (!ownerId || g.user_id === ownerId) && months.includes(String(g.period_month).slice(0, 7)));
    const kpis = data.monthlyKpis.filter(k => months.includes(String(k.period_month).slice(0, 7)) && (!ownerId || k.owner_id === ownerId || (!k.owner_id && (k.owner_name || '') === ownerName)));
    const goal = goals.reduce((sum, g) => sum + Number(g[row.goalField] || 0), 0);
    const actual = kpis.reduce((sum, k) => sum + Number(k[row.actualField] || 0), 0);
    const pct = goal > 0 ? Math.round((actual / goal) * 100) : null;
    return { ...row, goal, actual, pct };
  });
}

function buildMonthlyTrendRows(data: Bootstrap) {
  const map = new Map<string, { period: string; prospectos: number; cotizaciones: number; ventas: number; comision: number }>();
  data.monthlyKpis.forEach(k => {
    const period = String(k.period_month).slice(0, 7);
    const row = map.get(period) || { period, prospectos: 0, cotizaciones: 0, ventas: 0, comision: 0 };
    row.prospectos += Number(k.prospectos || 0);
    row.cotizaciones += Number(k.cotizaciones || 0);
    row.ventas += Number(k.ventas_aprobadas || 0);
    row.comision += Number(k.comision_proyectada || 0);
    map.set(period, row);
  });
  return Array.from(map.values()).sort((a,b)=>b.period.localeCompare(a.period)).slice(0, 6).reverse();
}

function trendAvailabilityNote(rows: Array<{ period: string }>) {
  if (rows.length < 2) return 'Histórico limitado: todavía no hay suficientes meses comparables; esta vista se irá llenando automáticamente con los KPIs mensuales.';
  return `Comparativo disponible para ${rows.length} meses con información registrada.`;
}

function businessUnitRuleRows(data: Bootstrap, periodMonth: string) {
  return commercialAreaOptions.map(([area, label]) => {
    const profiles = data.profiles.filter(p => p.commercial_area === area);
    const ids = new Set(profiles.map(p => p.id));
    const goals = data.goals.filter(g => g.user_id && ids.has(g.user_id) && String(g.period_month).slice(0, 7) === periodMonth.slice(0, 7));
    const kpis = data.monthlyKpis.filter(k => ((k.owner_id && ids.has(k.owner_id)) || profiles.some(p => p.full_name === (k.owner_name || ''))) && String(k.period_month).slice(0, 7) === periodMonth.slice(0, 7));
    const salesGoal = goals.reduce((s,g)=>s+Number(g.sales_budget||0),0);
    const sales = kpis.reduce((s,k)=>s+Number(k.ventas_aprobadas||0),0);
    const quotesGoal = goals.reduce((s,g)=>s+Number(g.quote_target||0),0);
    const quotes = kpis.reduce((s,k)=>s+Number(k.cotizaciones||0),0);
    const pct = salesGoal ? Math.round((sales / salesGoal) * 100) : null;
    const rule = area === 'licitacion_publica' ? 'Revisar, decidir y convertir procesos públicos con trazabilidad.' : area === 'tecnologia' ? 'Priorizar proyectos, licencias, monitoreo y soluciones con forecast claro.' : 'Mantener volumen de prospectos, cotizaciones y cierre recurrente.';
    return { area, label, profiles: profiles.length, rule, salesGoal, sales, quotesGoal, quotes, pct };
  });
}

function CommercialPersonalDashboard({ data, refresh }: { data: Bootstrap; refresh: () => Promise<void> }) { return <MyDayHome data={data} refresh={refresh} />; }

function ManagerDashboard({ data }: { data: Bootstrap }) {
  const [period, setPeriod] = useState<DashboardPeriodFilter>('');
  const [q, setQ] = useState('');
  const [owner, setOwner] = useState('');
  const [regional, setRegional] = useState('');
  const [stage, setStage] = useState('');
  const [service, setService] = useState('seguridad_fisica');
  const [onlyActive, setOnlyActive] = useState(false);
  const [sortConfig, setSortConfig] = useState<SortConfig<'client'|'owner'|'value'|'stage'|'next'|'risk'>>({ key: 'value', direction: 'desc' });
  const [stageActionSortConfig, setStageActionSortConfig] = useState<SortConfig<'stage'|'value'|'count'|'share'|'weighted'|'risk'|'action'>>({ key: 'value', direction: 'desc' });
  const managerRegionalOptions = useMemo(() => uniq(data.opportunities.map(o => o.regional_nombre)), [data.opportunities]);
  const scopedOpportunities = useMemo(() => data.opportunities.filter(o =>
    matchesDashboardPeriod(o, period) &&
    (!q || `${o.company_name} ${o.owner_name||''} ${o.sede||''} ${o.quote_city||''} ${o.regional_nombre||''} ${o.tipo_producto_original||''} ${o.service_type_name||''} ${o.legacy_excel_id||''}`.toLowerCase().includes(q.toLowerCase())) &&
    (!owner || ownerKey(o) === owner) &&
    (!regional || o.regional_nombre === regional) &&
    (!stage || o.stage_code === stage) &&
    (!service || o.service_type_code === service) &&
    (!onlyActive || !isTerminalStage(o.stage_code))
  ), [data.opportunities, period, q, owner, regional, stage, service, onlyActive]);
  const scopedIds = useMemo(() => new Set(scopedOpportunities.map(o => o.id)), [scopedOpportunities]);
  const filteredStalled = stalledInStage(scopedOpportunities.filter(o => !isTerminalStage(o.stage_code))).map(row => row.opportunity);
  const activeOpportunities = scopedOpportunities.filter(o => !isTerminalStage(o.stage_code));
  const active = activeOpportunities.length;
  const actionRows = activeOpportunities.map(o => ({ opportunity: o, action: nextActionStatus(o), inactiveDays: daysSince(o.last_interaction_at || o.updated_at || o.created_at) }));
  const missingAgendaRows = actionRows.filter(r => r.action.code === 'missing');
  const overdueRows = actionRows.filter(r => r.action.code === 'overdue');
  const todayRows = actionRows.filter(r => r.action.code === 'today');
  const soonRows = actionRows.filter(r => r.action.code === 'soon');
  const closingSoonRows = activeOpportunities.filter(o => {
    if (!o.expected_close_date) return false;
    const d = new Date(o.expected_close_date); if (Number.isNaN(d.getTime())) return false;
    const today = startOfToday(); const max = new Date(today); max.setDate(max.getDate() + 30);
    return d >= today && d <= max;
  });
  const averageActiveValue = activeOpportunities.length ? activeOpportunities.reduce((s,o)=>s+Number(o.offer_value||0),0) / activeOpportunities.length : 0;
  const highValueFloor = Math.max(200_000_000, averageActiveValue);
  const highValueStalledRows = actionRows.filter(r => Number(r.opportunity.offer_value || 0) >= highValueFloor && Number(r.inactiveDays || 0) >= 10);
  const pipelineManagedRows = actionRows.filter(r => r.opportunity.next_action_at && !['overdue','missing'].includes(r.action.code));
  const pipelineRiskRows = Array.from(new Map([...missingAgendaRows, ...overdueRows, ...highValueStalledRows].map(r => [r.opportunity.id, r])).values());
  const sumValue = (rows: Array<Opportunity> | Array<{ opportunity: Opportunity }>) => rows.reduce((sum, row) => sum + Number('opportunity' in row ? row.opportunity.offer_value || 0 : row.offer_value || 0), 0);
  const scopedTotals = useMemo(() => scopedOpportunities.reduce((acc, o) => {
    const value = Number(o.offer_value || 0);
    acc.count++;
    acc.pipeline += value;
    acc.weighted += Number(o.weighted_pipeline_value || 0);
    if (isApprovedSale(o)) acc.approved += value;
    return acc;
  }, { count: 0, pipeline: 0, weighted: 0, approved: 0 }), [scopedOpportunities]);
  const byOwner = useMemo(() => {
    const map = new Map<string, { ownerId: string; owner: string; count: number; value: number; weighted: number; approved: number; active: number; missing: number; overdue: number }>();
    scopedOpportunities.forEach(o => {
      const key = ownerKey(o);
      const row = map.get(key) || { ownerId: key, owner: o.owner_name || 'Sin comercial', count: 0, value: 0, weighted: 0, approved: 0, active: 0, missing: 0, overdue: 0 };
      row.count++;
      row.value += Number(o.offer_value || 0);
      row.weighted += Number(o.weighted_pipeline_value || 0);
      if (!isTerminalStage(o.stage_code)) {
        row.active++;
        const action = nextActionStatus(o);
        if (action.code === 'missing') row.missing++;
        if (action.code === 'overdue') row.overdue++;
      }
      if (isApprovedSale(o)) row.approved += Number(o.offer_value || 0);
      map.set(key,row);
    });
    return Array.from(map.values()).sort((a,b)=>b.value-a.value);
  }, [scopedOpportunities]);
  const leader = byOwner[0];
  const maxOwnerValue = Math.max(...byOwner.map(o=>o.value),1);
  const conversion = scopedTotals.pipeline ? Math.round((scopedTotals.approved / scopedTotals.pipeline) * 100) : 0;
  const stageRows = useMemo(() => {
    const map = new Map<string, SummaryRow>();
    scopedOpportunities.forEach(o => {
      const row = map.get(o.stage_code) || { stage_code: o.stage_code, stage_name: o.stage_name, stage_order: o.stage_order, opportunities_count: 0, total_offer_value: 0, weighted_pipeline_value: 0 };
      row.opportunities_count++;
      row.total_offer_value += Number(o.offer_value || 0);
      row.weighted_pipeline_value += Number(o.weighted_pipeline_value || 0);
      map.set(o.stage_code, row);
    });
    return Array.from(map.values()).sort((a,b)=>a.stage_order-b.stage_order);
  }, [scopedOpportunities]);
  const activePipelineValue = activeOpportunities.reduce((sum, o) => sum + Number(o.offer_value || 0), 0);
  const servicePipelineRows = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; value: number; weighted: number }>();
    activeOpportunities.forEach(o => {
      const key = o.service_type_code || o.tipo_producto_original || '__sin_servicio__';
      const label = o.service_type_name || o.tipo_producto_original || 'Sin servicio clasificado';
      const row = map.get(key) || { key, label, count: 0, value: 0, weighted: 0 };
      row.count++;
      row.value += Number(o.offer_value || 0);
      row.weighted += Number(o.weighted_pipeline_value || 0);
      map.set(key, row);
    });
    const total = Array.from(map.values()).reduce((sum, row) => sum + row.value, 0) || 1;
    return Array.from(map.values()).map(row => ({ ...row, share: Math.round((row.value / total) * 100) })).sort((a,b)=>b.value-a.value || b.count-a.count);
  }, [activeOpportunities]);
  const serviceLeader = servicePipelineRows[0];
  const stageLeader = [...stageRows].sort((a,b)=>Number(b.total_offer_value)-Number(a.total_offer_value))[0];
  const concentration = stageLeader && scopedTotals.pipeline ? Math.round((Number(stageLeader.total_offer_value || 0) / scopedTotals.pipeline) * 100) : 0;
  const stageActionRows = stageRows.map(s => {
    const value = Number(s.total_offer_value || 0);
    const weighted = Number(s.weighted_pipeline_value || 0);
    const pct = scopedTotals.pipeline ? Math.round((value / scopedTotals.pipeline) * 100) : 0;
    const terminal = isTerminalStage(s.stage_code);
    const riskTone = terminal ? (s.stage_code === 'aprobado' ? 'green' : 'red') : pct >= 55 ? 'red' : pct >= 25 ? 'amber' : 'green';
    const riskLabel = terminal
      ? (s.stage_code === 'aprobado' ? 'Resultado ganado' : 'Resultado perdido')
      : pct >= 55
        ? 'Concentración alta'
        : pct >= 25
          ? 'Revisar avance'
          : weighted >= value * 0.45
            ? 'Potencial cercano'
            : 'Seguimiento normal';
    const actionLabel = terminal
      ? (s.stage_code === 'aprobado' ? 'Ver aprobadas' : 'Revisar razones')
      : s.stage_code === 'envio_oferta'
        ? 'Destrabar ofertas'
        : s.stage_code === 'negociacion'
          ? 'Empujar cierre'
          : s.stage_code === 'sustentacion'
            ? 'Preparar sustentación'
            : 'Ordenar gestión';
    return { ...s, value, weighted, pct, riskTone, riskLabel, actionLabel, terminal };
  });
  const sortedStageActionRows = [...stageActionRows].sort((a,b) => {
    const value = (row: typeof stageActionRows[number]) => stageActionSortConfig.key === 'stage' ? row.stage_name : stageActionSortConfig.key === 'value' ? row.value : stageActionSortConfig.key === 'count' ? row.opportunities_count : stageActionSortConfig.key === 'share' ? row.pct : stageActionSortConfig.key === 'weighted' ? row.weighted : stageActionSortConfig.key === 'risk' ? row.riskLabel : row.actionLabel;
    return compareSortValues(value(a), value(b), stageActionSortConfig.direction);
  });
  const sortStageActionBy = (key: typeof stageActionSortConfig.key) => setStageActionSortConfig(current => nextSort(current, key));
  const staleCount = filteredStalled.length;
  const commercialCards = byOwner.map(o => {
    const share = scopedTotals.pipeline ? Math.round((o.value / scopedTotals.pipeline) * 100) : 0;
    const winRate = o.value ? Math.round((o.approved / o.value) * 100) : 0;
    const status = winRate >= 20 ? 'green' : winRate >= 8 ? 'amber' : 'red';
    const statusLabel = winRate >= 20 ? 'Cierre fuerte' : winRate >= 8 ? 'En observación' : 'Requiere foco';
    return { ...o, share, winRate, status, statusLabel };
  });
  const monthlyByOwner = useMemo(() => {
    const selectedOwnerName = owner ? data.profiles.find(p => p.id === owner)?.full_name : '';
    const map = new Map<string, { owner: string; prospectos: number; cotizaciones: number; ventas: number; comision: number }>();
    data.monthlyKpis.slice(0, 30).filter(k => !selectedOwnerName || (k.owner_name || 'Sin comercial') === selectedOwnerName).forEach(k => {
      const owner = k.owner_name || 'Sin comercial';
      const row = map.get(owner) || { owner, prospectos: 0, cotizaciones: 0, ventas: 0, comision: 0 };
      row.prospectos += Number(k.prospectos || 0);
      row.cotizaciones += Number(k.cotizaciones || 0);
      row.ventas += Number(k.ventas_aprobadas || 0);
      row.comision += Number(k.comision_proyectada || 0);
      map.set(owner, row);
    });
    return Array.from(map.values()).sort((a,b)=>b.ventas-a.ventas || b.cotizaciones-a.cotizaciones);
  }, [data.monthlyKpis, data.profiles, owner]);
  const maxMonthly = Math.max(...monthlyByOwner.map(o=>Math.max(o.prospectos, o.cotizaciones, o.ventas / 10_000_000)), 1);
  const maxMonthlySales = Math.max(...monthlyByOwner.map(o=>o.ventas), 1);
  const monthlyByOwnerMap = new Map(monthlyByOwner.map(row => [row.owner, row]));
  const trendRows = buildMonthlyTrendRows(data);
  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const goalVsActualRows = buildGoalVsActualRows(data, [currentMonthKey]);
  const goalRowsWithTargets = goalVsActualRows.filter(row => row.pct !== null);
  const goalAveragePct = goalRowsWithTargets.length ? Math.round(goalRowsWithTargets.reduce((sum,row)=>sum+Number(row.pct||0),0)/goalRowsWithTargets.length) : null;
  const managedRatio = activeOpportunities.length ? Math.round((pipelineManagedRows.length / activeOpportunities.length) * 100) : 100;
  const commercialHealthCards = byOwner.map(o => {
    const monthly = monthlyByOwnerMap.get(o.owner);
    const winRate = o.value ? Math.round((o.approved / o.value) * 100) : 0;
    const disciplinePenalty = (o.missing * 4) + (o.overdue * 6);
    const score = Math.max(0, Math.min(100, Math.round((o.active * 2) + (o.weighted / Math.max(scopedTotals.weighted,1) * 30) + (winRate * .35) + Number(monthly?.cotizaciones || 0) + Number(monthly?.prospectos || 0) - disciplinePenalty)));
    const tone = score >= 70 ? 'green' : score >= 45 ? 'amber' : 'red';
    return { ...o, score, tone, winRate, prospectos: monthly?.prospectos || 0, cotizaciones: monthly?.cotizaciones || 0 };
  }).sort((a,b)=>b.score-a.score || b.approved-a.approved);
  const criticalOpportunityRows = actionRows.map(r => {
    const value = Number(r.opportunity.offer_value || 0);
    const closingSoon = closingSoonRows.some(o => o.id === r.opportunity.id);
    const riskScore = value + (r.action.code === 'overdue' ? 600_000_000 : 0) + (r.action.code === 'missing' ? 450_000_000 : 0) + (closingSoon ? 350_000_000 : 0) + (Number(r.inactiveDays || 0) >= 10 ? 250_000_000 : 0);
    const risk = r.action.code === 'overdue' ? 'Gestión vencida' : r.action.code === 'missing' ? 'Sin próxima acción' : closingSoon ? 'Cierre próximo' : Number(r.inactiveDays || 0) >= 10 ? 'Sin seguimiento reciente' : 'Revisar avance';
    return { ...r, riskScore, risk };
  }).filter(r => ['overdue','missing'].includes(r.action.code) || closingSoonRows.some(o => o.id === r.opportunity.id) || Number(r.inactiveDays || 0) >= 10).sort((a,b)=>b.riskScore-a.riskScore).slice(0, 10);
  const sortedCriticalOpportunityRows = [...criticalOpportunityRows].sort((a,b) => {
    const value = (row: typeof criticalOpportunityRows[number]) => sortConfig.key === 'client' ? row.opportunity.company_name : sortConfig.key === 'owner' ? (row.opportunity.owner_name || '') : sortConfig.key === 'value' ? Number(row.opportunity.offer_value || 0) : sortConfig.key === 'stage' ? (row.opportunity.stage_order || 0) : sortConfig.key === 'next' ? (row.opportunity.next_action_at || '') : row.riskScore;
    return compareSortValues(value(a), value(b), sortConfig.direction);
  });
  const sortBy = (key: typeof sortConfig.key) => setSortConfig(current => nextSort(current, key));
  const managerScopeLabel = service === 'seguridad_fisica' && !owner && !regional && !stage && !q && !onlyActive ? 'Seguridad Física primero' : 'Vista filtrada';
  const actionTitle = overdueRows.length
    ? `${overdueRows.length} gestiones vencidas requieren decisión hoy`
    : missingAgendaRows.length
      ? `${missingAgendaRows.length} oportunidades están sin próxima acción`
      : closingSoonRows.length
        ? `${closingSoonRows.length} cierres próximos necesitan empuje gerencial`
        : 'Disciplina comercial activa y pipeline bajo control';
  const actionInstruction = overdueRows.length
    ? `Resolver las gestiones vencidas y recuperar ${fmtMoneyCompact(sumValue(overdueRows))} en pipeline en riesgo.`
    : missingAgendaRows.length
      ? `Asignar responsable, fecha y siguiente paso a oportunidades por ${fmtMoneyCompact(sumValue(missingAgendaRows))}.`
      : closingSoonRows.length
        ? `Preparar decisión de cierre para ${fmtMoneyCompact(sumValue(closingSoonRows))} en los próximos 30 días.`
        : 'Mantener seguimiento vigente y sostener avance del pipeline activo.';

  return <section className="stack manager-dashboard command-center">
    <section className="command-center-hero" aria-label="Resumen ejecutivo compacto">
      <div className="command-copy compact-command-summary">
        <div className="command-title-row"><span className="eyebrow">Sala de control comercial · Hoy</span><span className="period-pill">{managerScopeLabel}</span></div>
        <h2 className="command-priority-title">{actionTitle}</h2>
        <div className="command-action-strip">
          <strong>{actionInstruction}</strong>
        </div>
      </div>
      <div className="command-metrics compact-command-kpis pipeline-discipline-grid">
        <a className="clickable-card manager-kpi-card manager-kpi-total" href="#/opportunities?active=all"><small>Pipeline total</small><strong className="numeric-value">{fmtMoneyCompact(scopedTotals.pipeline)}</strong><span>{scopedTotals.count} oportunidades</span><em>Ver oportunidades →</em></a>
        <a className="clickable-card manager-kpi-card manager-kpi-active" href="#/opportunities"><small>Pipeline activo</small><strong className="numeric-value">{fmtMoneyCompact(activePipelineValue)}</strong><span>{active} en gestión</span><em>Ver activas →</em></a>
        <a className="clickable-card manager-kpi-card manager-kpi-forecast" href={managerAlertRoute('managed')}><small>Valor esperado</small><strong className="numeric-value">{fmtMoneyCompact(scopedTotals.weighted)}</strong><span>{pipelineManagedRows.length} con acción vigente</span><em>Ver gestión vigente →</em></a>
        <a className="clickable-card manager-kpi-card manager-kpi-risk" href={managerAlertRoute('risk')}><small>Pipeline en riesgo</small><strong className="numeric-value">{fmtMoneyCompact(sumValue(pipelineRiskRows))}</strong><span>{pipelineRiskRows.length} sin control</span><em>Ver riesgo →</em></a>
      </div>
    </section>

    <Panel title="Filtros gerenciales">
      <div className="filters manager-dashboard-filters compact-dashboard-filters">
        <Select value={period} onChange={v=>setPeriod(v as DashboardPeriodFilter)} options={[["todos","Todo el pipeline"],["mes_actual","Mes actual"],["proximos_30","Próximos 30 días"],["trimestre_actual","Trimestre actual"],["anio_actual","Año actual"]]} empty="Periodo"/>
        <input placeholder="Buscar cliente, sede, ciudad o ID…" value={q} onChange={e=>setQ(e.target.value)} />
        <Select value={owner} onChange={setOwner} options={data.profiles.map(p=>[p.id,p.full_name])} empty="Comerciales"/>
        <Select value={regional} onChange={setRegional} options={managerRegionalOptions.map(r=>[r,r])} empty="Regiones"/>
        <Select value={stage} onChange={setStage} options={data.stages.map(s=>[s.code,s.name])} empty="Etapas"/>
        <Select value={service} onChange={setService} options={data.services.map(s=>[s.code,s.name])} empty="Productos"/>
        <label className="check-filter"><input type="checkbox" checked={onlyActive} onChange={e=>setOnlyActive(e.target.checked)} /> Pipeline activo</label>
        <button className="secondary" onClick={()=>{ setPeriod(''); setQ(''); setOwner(''); setRegional(''); setStage(''); setService('seguridad_fisica'); setOnlyActive(false); }}>Limpiar</button>
      </div>
      <div className="filter-summary"><strong>{scopedOpportunities.length}</strong> de {data.opportunities.length} oportunidades visibles · Última actualización: {lastUpdatedLabel(scopedOpportunities)}</div>
    </Panel>

    <Panel title="Prioridad gerencial de hoy">
      <div className="operational-command-grid">
        <a className="operational-card danger clickable-card" href={managerAlertRoute('missing')}><small>Sin próxima acción</small><strong className="numeric-value">{missingAgendaRows.length}</strong><span>{fmtMoneyCompact(sumValue(missingAgendaRows))} sin agenda</span><em>Ver casos y asignar fecha →</em></a>
        <a className="operational-card danger clickable-card" href={managerAlertRoute('overdue')}><small>Gestión vencida</small><strong className="numeric-value">{overdueRows.length}</strong><span>{fmtMoneyCompact(sumValue(overdueRows))} vencido</span><em>Ver casos vencidos →</em></a>
        <a className="operational-card warn clickable-card" href={managerAlertRoute('closing_soon')}><small>Cierre próximo</small><strong className="numeric-value">{closingSoonRows.length}</strong><span>{fmtMoneyCompact(sumValue(closingSoonRows))} próximos 30 días</span><em>Ver cierres próximos →</em></a>
        <a className="operational-card warn clickable-card" href={managerAlertRoute('high_value_stalled')}><small>Alto valor estancado</small><strong className="numeric-value">{highValueStalledRows.length}</strong><span>{fmtMoneyCompact(sumValue(highValueStalledRows))} sin seguimiento reciente</span><em>Ver bloqueos comerciales →</em></a>
      </div>
    </Panel>

    <Panel title="Semáforos ejecutivos">
      <div className="executive-signals">
        <a className={concentration >= 55 ? 'signal-card warn clickable-card' : 'signal-card ok clickable-card'} href={`#/opportunities?stage=${encodeURIComponent(stageLeader?.stage_code || '')}`}><small>Riesgo de concentración del pipeline</small><strong className="numeric-value">{concentration}%</strong><span>{stageLeader?.stage_name || 'Sin etapa dominante'}</span><em>{concentration >= 55 ? 'Ver etapa dominante →' : 'Distribución saludable'}</em></a>
        <a className={conversion >= 15 ? 'signal-card ok clickable-card' : 'signal-card warn clickable-card'} href="#/goals"><small>Efectividad de cierre</small><strong className="numeric-value">{conversion}%</strong><span>{fmtMoneyCompact(scopedTotals.approved)} ganado</span><em>{conversion >= 15 ? 'Ritmo positivo' : 'Revisar avance a cierre'}</em></a>
        <a className={managedRatio >= 70 ? 'signal-card ok clickable-card' : managedRatio >= 45 ? 'signal-card warn clickable-card' : 'signal-card danger clickable-card'} href={managerAlertRoute('missing')}><small>Disciplina de agenda</small><strong className="numeric-value">{managedRatio}%</strong><span>{fmtMoneyCompact(sumValue(pipelineManagedRows))} gestionado</span><em>Ver oportunidades sin control →</em></a>
        <a className={goalAveragePct === null ? 'signal-card warn clickable-card' : goalAveragePct >= 100 ? 'signal-card ok clickable-card' : goalAveragePct >= 80 ? 'signal-card warn clickable-card' : 'signal-card danger clickable-card'} href="#/goals"><small>Cumplimiento meta mes</small><strong className="numeric-value">{goalAveragePct === null ? '—' : `${goalAveragePct}%`}</strong><span>Ventas, prospectos y cotizaciones</span><em>{goalAveragePct === null ? 'Cargar metas reales →' : 'Ver metas y cumplimiento →'}</em></a>
      </div>
    </Panel>

    <Panel title="Avance contra meta comercial">
      <GoalVsActualDashboard rows={goalVsActualRows} />
    </Panel>

    <Panel title="Top 10 oportunidades que requieren decisión">
      <div className="tablewrap critical-opportunities-table crm-readable-table decision-readable-table"><table><thead><tr><SortableTh label="Cliente" sortKey="client" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Comercial" sortKey="owner" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Valor" sortKey="value" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Etapa" sortKey="stage" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Próxima acción" sortKey="next" sortConfig={sortConfig} onSort={sortBy}/><SortableTh label="Riesgo" sortKey="risk" sortConfig={sortConfig} onSort={sortBy}/><th>Acción</th></tr></thead><tbody>{sortedCriticalOpportunityRows.map(row => {
        const o = row.opportunity;
        return <tr key={o.id}><td className="client-cell"><strong>{o.company_name}</strong><br/><small>{o.sede || o.regional_nombre || '—'}</small></td><td className="owner-cell">{o.owner_name || 'Sin comercial'}</td><td className="money-cell numeric-value"><strong>{fmtMoneyCompact(o.offer_value)}</strong></td><td className="stage-cell"><Badge tone={stageTone(o.stage_code)}>{o.stage_name}</Badge></td><td className="next-action-cell">{o.next_action_at ? fmtDate(o.next_action_at) : 'Sin agenda'}<br/><small>{row.action.detail}</small></td><td className="risk-cell"><Badge tone={row.action.tone}>{row.risk}</Badge></td><td className="table-actions-cell"><a className="button" href={`#/detail/${o.id}`}>Ver detalle</a><a className="button secondary" href={`#/detail/${o.id}`}>Registrar seguimiento</a></td></tr>;
      })}</tbody></table></div>
      {!criticalOpportunityRows.length ? <EmptyState title="Sin oportunidades críticas" text="No hay vencidas, sin agenda, próximas a cierre o estancadas con los filtros actuales." /> : null}
    </Panel>

    <Panel title="Concentración y avance del pipeline">
      <div className="stage-action-summary">
        <div><small>Lectura ejecutiva</small><strong>{stageLeader ? `${concentration}% del pipeline está en ${stageLeader.stage_name}` : 'Sin etapa dominante'}</strong><span>{stageLeader && concentration >= 55 ? 'Prioridad: destrabar esa etapa y revisar siguientes acciones.' : 'Distribución sin concentración crítica con los filtros actuales.'}</span></div>
        <a className="button secondary" href={`#/opportunities?stage=${encodeURIComponent(stageLeader?.stage_code || '')}`}>Ver etapa dominante</a>
      </div>
      <div className="tablewrap stage-action-table"><table><thead><tr><SortableTh label="Etapa" sortKey="stage" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/><SortableTh label="Valor total" sortKey="value" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/><SortableTh label="Ops" sortKey="count" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/><SortableTh label="% pipeline" sortKey="share" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/><SortableTh label="Valor ponderado" sortKey="weighted" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/><SortableTh label="Riesgo / lectura" sortKey="risk" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/><SortableTh label="Acción" sortKey="action" sortConfig={stageActionSortConfig} onSort={sortStageActionBy}/></tr></thead><tbody>{sortedStageActionRows.map(s => <tr key={s.stage_code}>
        <td><strong>{s.stage_name}</strong><br/><small>{s.terminal ? 'Resultado del proceso' : 'Pipeline activo'}</small></td>
        <td><strong className="numeric-value">{fmtMoneyCompact(s.value)}</strong></td>
        <td>{s.opportunities_count}</td>
        <td><strong>{s.pct}%</strong><div className="mini-progress stage-share-meter"><span style={{ width: `${Math.max(3, s.pct)}%` }} /></div></td>
        <td><strong className="numeric-value">{fmtMoneyCompact(s.weighted)}</strong></td>
        <td><span className={`stage-risk-pill ${s.riskTone}`}>{s.riskLabel}</span></td>
        <td><a className="button" href={`#/opportunities?stage=${encodeURIComponent(s.stage_code)}`}>{s.actionLabel}</a><br/><small>Ver etapa</small></td>
      </tr>)}</tbody></table></div>
    </Panel>

    <Panel title="Pipeline por tipo de servicio">
      <ServicePipelineBreakdown rows={servicePipelineRows} />
    </Panel>

    <Panel title="Ranking por salud comercial">
      <div className="commercial-scorecards">{commercialHealthCards.map((o, index) => <a className={`commercial-scorecard status-${o.tone}`} key={o.ownerId} href={ownerRoute(o.ownerId)}>
        <div className="scorecard-top"><span className="owner-rank">#{index + 1}</span><span className={`status-pill ${o.tone}`}>Salud {o.score}/100</span></div>
        <div className="scorecard-name"><strong>{o.owner}</strong><small>{o.active} activas · {o.missing} sin agenda · {o.overdue} vencidas</small></div>
        <div className="health-score"><strong className="numeric-value">{o.score}</strong><span>score gestión + cierre</span></div>
        <div className="scorecard-metrics">
          <span><small>Forecast</small><b>{fmtMoneyCompact(o.weighted)}</b></span>
          <span><small>Aprobado</small><b>{fmtMoneyCompact(o.approved)}</b></span>
          <span><small>Conversión</small><b>{o.winRate}%</b></span>
          <span><small>Cotizaciones</small><b>{o.cotizaciones}</b></span>
        </div>
        <em>Ver detalle →</em>
      </a>)}</div>
    </Panel>

    <Panel title="Ranking comercial ejecutivo">
      <div className="status-legend"><span><i className="dot good"/> Cierre fuerte ≥20%</span><span><i className="dot warn"/> En observación 8–19%</span><span><i className="dot danger"/> Requiere foco &lt;8%</span></div>
      <div className="commercial-scorecards">{commercialCards.map((o, index) => <a className={`commercial-scorecard status-${o.status}`} key={o.ownerId} href={ownerRoute(o.ownerId)}>
        <div className="scorecard-top"><span className="owner-rank">#{index + 1}</span><span className={`status-pill ${o.status}`}>{o.statusLabel}</span></div>
        <div className="scorecard-name"><strong>{o.owner}</strong><small>{o.count} oportunidades · {o.active} activas</small></div>
        <div className="scorecard-value"><small>Pipeline</small><strong className="numeric-value">{fmtMoneyCompact(o.value)}</strong><span>{o.share}% del total filtrado</span></div>
        <div className="scorecard-bars">
          <div><span>Participación</span><b>{o.share}%</b></div><div className="mini-progress"><span style={{ width: `${Math.max(3, o.value/maxOwnerValue*100)}%` }} /></div>
        </div>
        <div className="scorecard-metrics">
          <span><small>Forecast</small><b>{fmtMoneyCompact(o.weighted)}</b></span>
          <span><small>Aprobado</small><b>{fmtMoneyCompact(o.approved)}</b></span>
          <span><small>Conversión</small><b>{o.winRate}%</b></span>
        </div>
        <em>Ver detalle →</em>
      </a>)}</div>
    </Panel>

    <div className="grid manager-layout command-lower">
      <Panel title="Lectura gerencial de riesgos y concentración">
        <div className="insight-list command-insights">
          <div><small>Mayor concentración</small><strong>{leader?.owner || '—'}</strong><span>{leader ? `${fmtMoneyCompact(leader.value)} en pipeline filtrado` : 'Sin datos'}</span></div>
          <div><small>Etapa crítica</small><strong>{stageLeader?.stage_name || '—'}</strong><span>{stageLeader ? `${concentration}% del valor filtrado concentrado` : 'Sin datos'}</span></div>
          <div><small>Riesgo operativo</small><strong>{pipelineRiskRows.length ? `${pipelineRiskRows.length} por revisar` : 'Sin alertas'}</strong><span>{pipelineRiskRows.length ? 'Requiere seguimiento comercial' : 'Sustentación al día'}</span></div>
        </div>
      </Panel>
      <Panel title="Tendencia comercial disponible">
        <p className="trend-availability-note">{trendAvailabilityNote(trendRows)}</p>
        <div className="pulse-header"><span>Mes</span><span>Ventas aprobadas</span><span>Prospectos</span><span>Cotizaciones</span></div>
        <div className="monthly-bars">{trendRows.map(row => <div className="monthly-row" key={row.period}>
          <div className="monthly-name"><strong>{row.period}</strong><span>{fmtMoneyCompact(row.comision)} comisión proyectada</span></div>
          <div className="pulse-value"><strong className="numeric-value">{fmtMoneyCompact(row.ventas)}</strong><small>ventas aprobadas</small><div className="sales-meter"><span style={{ width: `${Math.max(3, row.ventas/maxMonthlySales*100)}%` }} /></div></div>
          <div className="monthly-track"><small>Prospectos</small><div className="mini-progress"><span style={{ width: `${Math.max(3, row.prospectos/maxMonthly*100)}%` }} /></div><b>{row.prospectos}</b></div>
          <div className="monthly-track quote"><small>Cotizaciones</small><div className="mini-progress"><span style={{ width: `${Math.max(3, row.cotizaciones/maxMonthly*100)}%` }} /></div><b>{row.cotizaciones}</b></div>
        </div>)}</div>
      </Panel>
    </div>
  </section>;
}

function goalMatchesV2Scope(goal: SalesGoal, service: string, regional: string) {
  const goalService = goal.service_type_code || 'seguridad_fisica';
  const goalRegional = goal.regional_nombre || 'todas';
  return (!service || goalService === service) && (!regional || goalRegional === regional || goalRegional === 'todas');
}

// Prioridades de AGT-003 (GET /api/vigia/priorities): el motor de "Prioridades Comerciales" sigue vivo y alimenta el
// Dashboard comercial y el orden "por urgencia" de Oportunidades. Sólo se usan estos campos.
type CommercialPriority = { id: string; company_name: string; owner_name: string | null; offer_value: number; score: number; level: string; recommendation: string; explanation?: string | null; signals?: Array<{ label: string }> };
type CommercialPrioritiesPayload = { priorities: CommercialPriority[] };
function usePrioritiesById(enabled: boolean) {
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'ready' | 'error'; byId: Map<string, CommercialPriority>; list: CommercialPriority[] }>({ status: 'idle', byId: new Map(), list: [] });
  useEffect(() => {
    if (!enabled || state.status !== 'idle') return;
    let cancelled = false;
    setState(current => ({ ...current, status: 'loading' }));
    api<CommercialPrioritiesPayload>('/api/vigia/priorities')
      .then(payload => { if (!cancelled) { const list = Array.isArray(payload?.priorities) ? payload.priorities : []; setState({ status: 'ready', byId: new Map(list.map(item => [item.id, item])), list }); } })
      .catch(() => { if (!cancelled) setState({ status: 'error', byId: new Map(), list: [] }); });
    return () => { cancelled = true; };
  }, [enabled]);
  return state;
}
function priorityReason(priority: CommercialPriority) {
  return priority.signals?.[0]?.label || priority.explanation || 'Requiere revisión';
}

const BEHAVIOR_STATUS_LABELS: Record<BehaviorStatus, string> = { inactivo: 'Inactivo', atrasado: 'Atrasado', al_dia: 'Al día' };
const BEHAVIOR_STATUS_TONES: Record<BehaviorStatus, string> = { inactivo: 'danger', atrasado: 'amber', al_dia: 'success' };
function sinceLabel(days: number | null) { return days === null ? 'sin registro' : days === 0 ? 'hoy' : days === 1 ? 'hace 1 día' : `hace ${days} días`; }

/** "¿Quién necesita ayuda?": comportamiento por comercial (GET /api/vigia/commercial-behavior, regla behavior-v1). */
function CommercialBehaviorTable() {
  const [report, setReport] = useState<(BehaviorReport & { lastSeenAvailable?: boolean }) | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    api<BehaviorReport & { lastSeenAvailable?: boolean }>('/api/vigia/commercial-behavior')
      .then(next => { if (!cancelled) setReport(next); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : String(err)); });
    return () => { cancelled = true; };
  }, []);
  if (error) return <div className="notice">No se pudo cargar el comportamiento del equipo: {error}</div>;
  if (!report) return <div className="notice">Cargando comportamiento del equipo…</div>;
  const rules = report.rules;
  return <>
    {/* Cinco columnas que se leen completas (Juan, 2026-11-25): los conteos de la semana y el último ingreso pasan a la
        celda del nombre y al motivo del estado. */}
    <div className="tablewrap crm-readable-table behavior-table"><table><thead><tr><th>Comercial</th><th>Último seguimiento</th><th>Pendientes de decidir</th><th>Agenda al día</th><th>Meta del mes</th><th>Estado</th></tr></thead><tbody>{report.rows.map(row => <tr key={row.profileId}>
      <td><a href={ownerRoute(row.profileId)}><strong>{formatDisplayName(row.name)}</strong></a>
        <small>{row.activeOpportunities} activas · {row.followUpsWeek} seguimientos esta semana</small>
        <small>{row.lastSeenAt ? `Entró al CRM ${sinceLabel(row.daysSinceSeen)}` : 'Sin registro de ingreso al CRM'}{row.activitySince ? ` · cuenta desde el ${fmtDateOnly(row.activitySince)}` : ''}</small></td>
      <td>{row.lastFollowUpAt ? fmtDate(row.lastFollowUpAt) : '—'}<small>{row.lastFollowUpAt ? sinceLabel(row.daysSinceFollowUp) : row.activitySince ? 'ninguno desde que entró' : 'sin registro'}</small></td>
      <td className="numeric-value"><strong>{row.pendingDecisions}</strong></td>
      <td className="numeric-value">{row.agendaPct === null ? '—' : `${row.agendaPct}%`}</td>
      <td className="numeric-value">{row.goalPct === null ? 'Sin meta' : `${row.goalPct}%`}</td>
      <td><span title={row.reason}><Badge tone={BEHAVIOR_STATUS_TONES[row.status]}>{BEHAVIOR_STATUS_LABELS[row.status]}</Badge></span></td>
    </tr>)}</tbody></table></div>
    {!report.rows.length && <EmptyState title="Sin comerciales con cartera privada" text="Cuando un comercial tenga oportunidades privadas abiertas aparecerá aquí." />}
    <p className="muted behavior-explanation">Sólo aparecen quienes tienen cartera privada abierta (las licitaciones se miden en su módulo). Inactivo: sin seguimientos ni ingresos al CRM en {rules.inactiveDays} días o más (si aún no hay registro de ingreso, no se marca inactivo). Atrasado: tiene oportunidades pendientes de decidir o menos del {rules.agendaOkPct}% de su agenda al día. Seguimientos = llamadas, correos, reuniones, WhatsApp y notas en oportunidades comerciales; la semana empieza el lunes. En un perfil que pasó a otra persona, la actividad cuenta desde su fecha de inicio.{report.lastSeenAvailable === false ? ' El registro de ingresos al CRM todavía no está activo.' : ''} Pase el cursor sobre el estado para ver el motivo. Regla {rules.version}.</p>
  </>;
}

function ManagerDashboardV2({ data, refresh }: { data: Bootstrap; refresh: () => Promise<void> }) {
  const now = useMemo(() => new Date(), [data]);
  // Dominio AGT-003: el tablero comercial cuenta sólo el pipeline privado. Las licitaciones (AGT-002) se resumen aparte.
  const { commercial: allCommercialOpportunities, tenders: tenderOpportunities } = useMemo(() => splitByAgentDomain(data.opportunities), [data.opportunities]);
  // Congeladas vigentes y con eliminación pedida ya están decididas y no cuentan en pipeline, forecast ni alertas.
  const commercialOpportunities = useMemo(() => allCommercialOpportunities.filter(o => !isOutOfActivePipeline(o, now)), [allCommercialOpportunities, now]);
  const deleteRequestRows = allCommercialOpportunities.filter(o => isDeleteRequested(o));
  const canResolveDelete = Boolean(data.currentProfile.permissions?.includes(DELETE_PERMISSION));
  // Activas = por decidir o en curso, la misma regla del módulo de Licitaciones (Juan, 2026-11-25: «habla de 28 y
  // activas tenemos como 14»): las cerradas con NO-GO, no presentadas, no adjudicadas y archivadas no cuentan.
  const activeTenderRows = tenderOpportunities.filter(o => !isTerminalStage(o.stage_code)
    && ['por_decidir', 'en_curso'].includes(classifyOpportunityStage({ tender_offer_status: o.tender_offer_status || undefined, archived_at: (o as { archived_at?: string | null }).archived_at || undefined })));
  const activeTenderValue = activeTenderRows.reduce((sum, o) => sum + Number(o.offer_value || 0), 0);
  const priorities = usePrioritiesById(true);

  // 1. ¿Vamos a llegar a la meta?
  const month = bogotaMonth(now);
  const year = month.slice(0, 4);
  const monthCompliance = monthlyGoalCompliance({ opportunities: allCommercialOpportunities, goals: data.goals, month });
  const yearMonths = Array.from({ length: Number(month.slice(5, 7)) }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`);
  const yearCompliance = yearMonths.reduce((acc, key) => {
    const row = monthlyGoalCompliance({ opportunities: allCommercialOpportunities, goals: data.goals, month: key });
    return { approved: acc.approved + row.approved, budget: acc.budget + row.budget };
  }, { approved: 0, budget: 0 });
  const yearPct = ownerCompliancePct(yearCompliance.approved, yearCompliance.budget);
  const stageProbability = new Map(data.stages.map(s => [s.code, Number(s.close_probability || 0)]));
  const activeRows = commercialOpportunities.filter(o => !isTerminalStage(o.stage_code));
  const totalPipeline = activeRows.reduce((sum, o) => sum + Number(o.offer_value || 0), 0);
  const weightedPipeline = activeRows.reduce((sum, o) => sum + Number(o.weighted_pipeline_value || 0), 0);
  // Sólo lo que puede cerrar pronto: Sustentación y Negociación (Juan, 2026-11-25: salían prospectos al 10 %).
  const negotiationRows = activeRows.filter(o => o.stage_code === 'negociacion' || o.stage_code === 'sustentacion').map(o => {
    const probability = stageProbability.get(o.stage_code) || 0;
    return { ...o, probability, expected: Number(o.weighted_pipeline_value || 0) || Number(o.offer_value || 0) * probability };
  }).sort((a, b) => b.expected - a.expected || Number(b.offer_value || 0) - Number(a.offer_value || 0)).slice(0, 5);
  const salesQuarters = elapsedQuarters(now);
  const salesRows = data.profiles.filter(isCommercialProfile).map(profile => {
    const approved = allCommercialOpportunities.filter(o => ownerKey(o) === profile.id && isApprovedSale(o));
    const quarters = salesQuarters.map(quarter => approved.filter(o => {
      const day = String(o.approved_at || o.created_at || '').slice(0, 10);
      return day.slice(0, 4) === year && Math.floor((Number(day.slice(5, 7)) - 1) / 3) === quarter;
    }).reduce((sum, o) => sum + Number(o.offer_value || 0), 0));
    const budget = data.goals.filter(goal => goal.user_id === profile.id && String(goal.period_month).slice(0, 4) === year && goal.service_type_code !== AGT002_TENDER_SERVICE_TYPE).reduce((sum, goal) => sum + Number(goal.sales_budget || 0), 0);
    const accumulated = quarters.reduce((sum, value) => sum + value, 0);
    return { ownerId: profile.id, owner: profile.full_name, quarters, accumulated, budget, compliance: ownerCompliancePct(accumulated, budget) };
  }).filter(row => row.accumulated || row.budget).sort((a, b) => b.accumulated - a.accumulated || b.budget - a.budget);
  const dataQuality = dataQualitySummary(activeRows, normalizeRegion);
  // De dónde viene la venta: cliente nuevo, renovación o servicio nuevo (Juan, 2026-11-03). Las congeladas cuentan
  // en su fila de pipeline como en el resto del tablero: no.
  const dealMixRows = dealMix([...allCommercialOpportunities.filter(isApprovedSale), ...activeRows], year);
  const complianceTone = (pct: number | null) => pct === null ? 'amber' : pct >= 80 ? 'green' : pct >= 40 ? 'amber' : 'red';

  // 3. ¿Qué negocios empujar esta semana?
  // Una sola lista de negocios para mover (Juan, 2026-11-25): antes dos paneles (detenidos y urgentes de Vig-IA Comercial)
  // repetían los mismos clientes, y también los de la pregunta 1. Entran los detenidos y los que Vig-IA Comercial marca urgentes,
  // sin los que ya están arriba; de Vig-IA Comercial queda su recomendación sólo cuando es propia de ese negocio (una frase que
  // se repite en varios no dice nada).
  const shownAbove = new Set(negotiationRows.map(o => o.id));
  const recommendationCount = priorities.list.reduce((map, item) => map.set(item.recommendation, (map.get(item.recommendation) || 0) + 1), new Map<string, number>());
  const urgentIds = new Set(priorities.list.slice(0, 10).map(item => item.id));
  const pushRows = activeRows
    .map(o => ({ opportunity: o, action: nextActionStatus(o), inactiveDays: daysSince(o.last_interaction_at || o.updated_at || o.created_at), priority: priorities.byId.get(o.id) || null }))
    .filter(row => !shownAbove.has(row.opportunity.id) && (['overdue', 'missing'].includes(row.action.code) || Number(row.inactiveDays || 0) >= 10 || urgentIds.has(row.opportunity.id)))
    .sort((a, b) => Number(b.opportunity.offer_value || 0) - Number(a.opportunity.offer_value || 0))
    .slice(0, 6)
    .map(row => ({ ...row, vigia: row.priority && (recommendationCount.get(row.priority.recommendation) || 0) === 1 ? row.priority.recommendation : null }));
  const todayDay = bogotaDay(now) || '';
  const inFourteenDays = bogotaDay(new Date(now.getTime() + 14 * 86_400_000)) || '';
  const returningFrozenRows = allCommercialOpportunities
    .filter(o => isFrozen(o, now) && String(o.frozen_until || '').slice(0, 10) <= inFourteenDays)
    .sort((a, b) => String(a.frozen_until).localeCompare(String(b.frozen_until)));
  // Las congeladas sin valor se resumen en una línea por comercial: diez filas en $0 eran ruido.
  const returningValued = returningFrozenRows.filter(o => Number(o.offer_value || 0) > 0);
  const returningZero = Array.from(returningFrozenRows.filter(o => !(Number(o.offer_value || 0) > 0)).reduce((map, o) => {
    const key = formatDisplayName(o.owner_name || 'Sin comercial');
    const day = String(o.frozen_until).slice(0, 10);
    const row = map.get(key) || { owner: key, count: 0, first: day, last: day };
    row.count++; if (day > row.last) row.last = day;
    return map.set(key, row);
  }, new Map<string, { owner: string; count: number; first: string; last: string }>()).values());
  const lossSince = bogotaDay(new Date(now.getTime() - 90 * 86_400_000)) || '';
  // Sólo las perdidas (Juan, 2026-11-25): las descartadas son limpieza de cartera, no negocios perdidos, y salían como
  // «Sin motivo registrado» encima de todo. Van aparte, en una línea.
  const discardedRows = allCommercialOpportunities.filter(o => o.stage_code === 'descartado' && String(bogotaDay(o.discarded_at || o.updated_at) || '') >= lossSince);
  const discardedValue = discardedRows.reduce((sum, o) => sum + Number(o.offer_value || 0), 0);
  const lossReasonRows = Array.from(allCommercialOpportunities
    .filter(o => o.stage_code === 'perdido' && String(bogotaDay(o.lost_at || o.updated_at) || '') >= lossSince)
    .reduce((map, o) => {
      const key = o.loss_reason_code || 'sin_motivo';
      const row = map.get(key) || { key, label: o.loss_reason_name || data.lossReasons.find(reason => reason.code === o.loss_reason_code)?.name || 'Sin motivo registrado', count: 0, value: 0 };
      row.count++;
      row.value += Number(o.offer_value || 0);
      map.set(key, row);
      return map;
    }, new Map<string, { key: string; label: string; count: number; value: number }>()).values()).sort((a, b) => b.count - a.count || b.value - a.value);
  // Renovaciones de todo el equipo cuyo contrato vence en 90 días o ya venció: la misma regla de Mi día.
  const teamRenewals = renewalsDue(allCommercialOpportunities, now);

  return <section className="stack manager-dashboard dashboard-v2 dashboard-three-questions">
    {canResolveDelete && <DeleteRequestsPanel requests={deleteRequestRows} onChanged={refresh} />}

    <section id="dashboard-q1" className="v2-component-block dashboard-question" aria-label="¿Vamos a llegar a la meta?">
      <div className="v2-section-heading"><span>Pregunta 1</span><h2>¿Vamos a llegar a la meta?</h2><p>Cumplimiento del mes y del año contra las metas cargadas, y lo que está en negociación para cerrar la brecha.</p></div>
      <div className="v2-kpi-grid">
        <div className={`v2-kpi-card ${complianceTone(monthCompliance.pct)}`}><small>Meta del mes</small><strong className="numeric-value">{monthCompliance.pct === null ? '—' : `${monthCompliance.pct}%`}</strong><span>{monthCompliance.budget ? `${fmtMoneyCompact(monthCompliance.approved)} de ${fmtMoneyCompact(monthCompliance.budget)}` : 'Meta del mes pendiente de cargar'}</span></div>
        <div className={`v2-kpi-card ${complianceTone(yearPct)}`}><small>Meta del año (enero a hoy)</small><strong className="numeric-value">{yearPct === null ? '—' : `${yearPct}%`}</strong><span>{yearCompliance.budget ? `${fmtMoneyCompact(yearCompliance.approved)} de ${fmtMoneyCompact(yearCompliance.budget)}` : 'Metas del año pendientes de cargar'}</span></div>
        <div className="v2-kpi-card blue"><small>Pipeline activo</small><strong className="numeric-value">{fmtMoneyCompact(totalPipeline)}</strong><span>{activeRows.length} oportunidades activas</span></div>
        <div className="v2-kpi-card purple"><small>Valor esperado</small><strong className="numeric-value">{fmtMoneyCompact(weightedPipeline)}</strong><span>Valor × probabilidad de la etapa</span></div>
      </div>
      {/* La calidad de los datos cambia cómo se leen las cifras: va al lado de ellas, no al final (Juan, 2026-11-25). */}
      <p className={`dashboard-quality-line${dataQuality.complete ? '' : ' is-warning'}`}>{dataQuality.complete ? 'Las oportunidades activas tienen valor, tipo de cliente y regional.' : <><strong>Ojo con las cifras:</strong> {dataQuality.summary}. El pipeline y el valor esperado no incluyen lo que no tiene valor.</>} El total del equipo sólo cuenta a quien tiene meta cargada.</p>
      <Panel title="Lo que está en negociación">
        <p className="v2-panel-note">Las 5 en Sustentación o Negociación con mayor valor esperado (valor × probabilidad de la etapa): lo que puede cerrar pronto.</p>
        <div className="v2-deal-list">{negotiationRows.map(o => <a className="v2-deal-row" key={o.id} href={`#/detail/${o.id}`}>
          <div><strong>{formatDisplayName(o.company_name)}</strong><small>{formatDisplayName(o.owner_name || 'Sin comercial')} · {o.stage_name}</small></div>
          <div className="v2-deal-value"><strong>{fmtMoneyCompact(o.offer_value)}</strong><small>Valor esperado {fmtMoneyCompact(o.expected)}</small></div>
          <Badge tone={stageTone(o.stage_code)}>{Math.round(o.probability * 100)}%</Badge>
        </a>)}</div>
        {!negotiationRows.length && <EmptyState title="Nada en Sustentación ni Negociación" text="No hay oportunidades comerciales en las etapas que cierran pronto." />}
      </Panel>
      <details className="panel dashboard-details">
        <summary>Ventas por comercial y trimestre {year}</summary>
        <div className="tablewrap crm-readable-table dashboard-sales-table"><table><thead><tr><th>Comercial</th>{salesQuarters.map(quarter => <th key={quarter}>{`T${quarter + 1}`}</th>)}<th>Ventas {year}</th><th>Meta {year}</th><th>Cumplimiento</th></tr></thead><tbody>{salesRows.map(row => <tr key={row.ownerId}>
          <td><a href={ownerRoute(row.ownerId)}><strong>{formatDisplayName(row.owner)}</strong></a></td>{row.quarters.map((value, index) => <td className="money-cell" key={`${row.ownerId}-${index}`}>{value ? fmtMoneyCompact(value) : '—'}</td>)}<td className="money-cell"><strong>{fmtMoneyCompact(row.accumulated)}</strong></td><td className="money-cell">{row.budget ? fmtMoneyCompact(row.budget) : 'Sin meta'}</td><td className="numeric-value">{row.compliance === null ? '—' : `${row.compliance}%`}</td>
        </tr>)}</tbody></table></div>
        {!salesRows.length && <p className="muted">Sin ventas aprobadas ni metas cargadas este año.</p>}
      </details>
      <details className="panel dashboard-details">
        <summary>Ventas y pipeline por tipo de cliente {year}</summary>
        <div className="tablewrap crm-readable-table deal-mix-table"><table><thead><tr><th>Tipo</th><th>Ventas {year}</th><th>Pipeline activo</th></tr></thead><tbody>{dealMixRows.map(row => <tr key={row.key}>
          <td><strong>{row.label}</strong></td>
          <td className="money-cell">{row.salesCount ? <>{fmtMoneyCompact(row.sales)} <small className="muted">· {row.salesCount}</small></> : '—'}</td>
          <td className="money-cell">{row.pipelineCount ? <>{fmtMoneyCompact(row.pipeline)} <small className="muted">· {row.pipelineCount}</small></> : '—'}</td>
        </tr>)}</tbody></table></div>
        {!dealMixRows.length && <p className="muted">Sin ventas este año ni oportunidades activas.</p>}
      </details>
      <AvancysCollectionPanel />
      <AvancysCommissionsPanel />
    </section>

    <section id="dashboard-q2" className="v2-component-block dashboard-question" aria-label="¿Quién necesita ayuda?">
      <div className="v2-section-heading"><span>Pregunta 2</span><h2>¿Quién necesita ayuda?</h2><p>Lo que hizo cada comercial (seguimientos y decisiones) y lo que le falta. Primero quienes están inactivos, luego los atrasados.</p></div>
      <CommercialBehaviorTable />
    </section>

    <section id="dashboard-q3" className="v2-component-block dashboard-question" aria-label="¿Qué negocios empujar esta semana?">
      <div className="v2-section-heading"><span>Pregunta 3</span><h2>¿Qué negocios empujar esta semana?</h2><p>Los negocios detenidos o que Vig-IA Comercial marca urgentes, sin repetir los de arriba; lo que vuelve pronto y por qué perdemos.</p></div>
      <div className="grid two dashboard-panels">
        <Panel title="Negocios para mover">
          <div className="v2-deal-list">{pushRows.map(row => <a className="v2-deal-row" key={row.opportunity.id} href={`#/detail/${row.opportunity.id}`}>
            <div><strong>{formatDisplayName(row.opportunity.company_name)}</strong><small>{formatDisplayName(row.opportunity.owner_name || 'Sin comercial')} · {row.opportunity.stage_name}</small>{row.vigia && <small className="v2-deal-vigia">Vig-IA Comercial: {row.vigia}</small>}</div>
            <div className="v2-deal-value"><strong>{fmtMoneyCompact(row.opportunity.offer_value)}</strong><small>{row.action.code === 'overdue' ? 'Gestión vencida' : row.action.code === 'missing' ? 'Sin próxima gestión' : Number(row.inactiveDays || 0) >= 10 ? `${row.inactiveDays} días sin seguimiento` : 'Urgente según Vig-IA Comercial'}</small></div>
          </a>)}</div>
          {!pushRows.length && <EmptyState title="Nada detenido" text="No hay negocios vencidos, sin agenda, con 10+ días sin seguimiento ni urgentes, fuera de los de arriba." />}
        </Panel>
        <div className="stack">
          {/* Contratos de clientes (Juan, 2026-11-26): vencimientos y clientes sin contrato vigente. */}
          <ContratosClientesPanel modo="equipo" />
          {teamRenewals.length > 0 && <Panel title="Renovaciones por vencer (90 días)">
            <ul className="dashboard-simple-list">{teamRenewals.map(({ opportunity: o, phrase }) => <li key={o.id}><a href={`#/detail/${o.id}`}><strong>{formatDisplayName(o.company_name)}</strong></a> <span>{phrase} · {formatDisplayName(o.owner_name || 'Sin comercial')}</span></li>)}</ul>
          </Panel>}
          {returningFrozenRows.length > 0 && <Panel title="Congeladas que vuelven en 14 días">
            {returningValued.length > 0 && <ul className="dashboard-simple-list">{returningValued.map(o => <li key={o.id}><a href={`#/detail/${o.id}`}><strong>{formatDisplayName(o.company_name)}</strong></a> <span>vuelve el {fmtDateOnly(o.frozen_until)} · {formatDisplayName(o.owner_name || 'Sin comercial')} · {fmtMoneyCompact(o.offer_value)}</span></li>)}</ul>}
            {returningZero.map(row => <p key={row.owner} className="muted">{row.count === 1 ? '1 sin valor' : `${row.count} sin valor`} de {row.owner} {row.first === row.last ? `vuelve el ${fmtDateOnly(row.first)}` : `vuelven entre el ${fmtDateOnly(row.first)} y el ${fmtDateOnly(row.last)}`}.</p>)}
          </Panel>}
          <Panel title="Por qué perdemos (últimos 90 días)">
            {lossReasonRows.length ? <ul className="dashboard-simple-list">{lossReasonRows.map(row => <li key={row.key}><strong>{row.label}</strong> <span>{row.count} {row.count === 1 ? 'oportunidad' : 'oportunidades'} · {fmtMoneyCompact(row.value)}</span></li>)}</ul> : <p className="muted">Ninguna oportunidad perdida en los últimos 90 días.</p>}
            {discardedRows.length > 0 && <p className="muted">Además, {discardedRows.length === 1 ? '1 descartada' : `${discardedRows.length} descartadas`} ({fmtMoneyCompact(discardedValue)}): limpieza de cartera, no negocios perdidos.</p>}
          </Panel>
        </div>
      </div>
    </section>

    {activeTenderRows.length > 0 && <a className="v2-tender-aside" href="#/tenders?view=oportunidades" aria-label="Licitaciones en curso">
      <div><small>Licitaciones en curso · Vig-IA Licitaciones</small><strong>{activeTenderRows.length} {activeTenderRows.length === 1 ? 'licitación activa' : 'licitaciones activas'} por {fmtMoneyCompact(activeTenderValue)}</strong><span>Se trabajan en Licitaciones y no se suman a las cifras comerciales de este tablero.</span></div>
      <em>Ver licitaciones →</em>
    </a>}
  </section>;
}

/**
 * Mi día del comercial (y de la Vista Comercial): (a) la cola "Decida estas N oportunidades", (b) Hacer hoy / Preparar,
 * (c) una línea con la meta del mes y (d) un solo "Ver más" con el detalle por etapa y los KPIs mensuales. La lista
 * completa vive en Oportunidades; aquí no se repite.
 */
function MyDayHome({ data, refresh }: { data: Bootstrap; refresh: () => Promise<void> }) {
  const now = useMemo(() => new Date(), [data]);
  const selfId = data.currentProfile.id;
  const opportunities = useMemo(() => data.opportunities.filter(o => ownerKey(o) === selfId), [data.opportunities, selfId]);
  const pendingDecisionRows = useMemo(() => pendingDecisions(opportunities, now), [opportunities, now]);
  // Mi día trabaja el pipeline comercial vigente: sin licitaciones (AGT-002), congeladas ni eliminación pedida.
  // Lo pendiente de decisión vive sólo en "Decida esta oportunidad"; Hacer hoy no lo repite (decisión de Juan, 2026-10-07).
  const myDay = useMemo(() => {
    const pendingIds = new Set(pendingDecisionRows.map(o => o.id));
    return buildMyDayQueue(opportunities.filter(o => isAgt003CommercialOpportunity(o) && !isOutOfActivePipeline(o, now) && !pendingIds.has(o.id)), now);
  }, [opportunities, pendingDecisionRows, now]);
  // "Ahora" junta lo que espera decisión con lo agendado para hoy, en ese orden (Juan, 2026-10-07). "Esta semana"
  // son los siguientes 7 días, y se muestra siempre: responde "¿qué viene?" aunque el día esté cargado.
  const activeRows = useMemo(() => {
    const pendingIds = new Set(pendingDecisionRows.map(o => o.id));
    return opportunities.filter(o => isAgt003CommercialOpportunity(o) && !isOutOfActivePipeline(o, now) && !isTerminalStage(o.stage_code) && !pendingIds.has(o.id) && o.next_action_at);
  }, [opportunities, pendingDecisionRows, now]);
  const todayKey = bogotaDay(now) || '';
  const weekKey = bogotaDay(new Date(now.getTime() + 7 * 86_400_000)) || '';
  const todayRows = activeRows.filter(o => bogotaDay(o.next_action_at as string) === todayKey).sort((a, b) => Number(b.offer_value || 0) - Number(a.offer_value || 0));
  const upcomingRows = activeRows.filter(o => { const day = bogotaDay(o.next_action_at as string) || ''; return day > todayKey && day <= weekKey; }).sort((a, b) => String(a.next_action_at).localeCompare(String(b.next_action_at)));
  const goal = monthlyGoalCompliance({ opportunities, goals: data.goals, month: bogotaMonth(now), ownerId: selfId });
  // Aviso de renovación (Juan, 2026-11-03): contratos de clientes actuales que vencen en 90 días o ya vencieron.
  const renewals = useMemo(() => renewalsDue(opportunities, now), [opportunities, now]);
  // Y el contrato de la competencia en los prospectos: vence en seis meses, es el momento de entrar.
  const competitorContracts = useMemo(() => competitorContractsDue(opportunities, now), [opportunities, now]);
  const canCreate = canAccessRoute(data.currentProfile, 'new');
  // Vista Día / Semana (Juan, 2026-12-04): la semana es la agenda en grilla, como Outlook. Se recuerda por persona.
  const [vista, setVista] = useState<'dia' | 'semana'>(() => { try { return localStorage.getItem('mi-dia-vista') === 'semana' ? 'semana' : 'dia'; } catch { return 'dia'; } });
  const elegirVista = (v: 'dia' | 'semana') => { setVista(v); try { localStorage.setItem('mi-dia-vista', v); } catch { /* sin almacenamiento */ } };
  const weekGridRows = useMemo(() => opportunities.filter(o => isAgt003CommercialOpportunity(o) && !isOutOfActivePipeline(o, now) && !isTerminalStage(o.stage_code) && o.next_action_at), [opportunities, now]);

  const pendingCount = pendingDecisionRows.length;
  const todayCount = todayRows.length;
  const quota = commercialDecisionQuota(data);
  const daysLeft = daysLeftInMonth(now);
  const pendingDataTotal = myDay.prepararTotal + myDay.depurarCrmTotal;
  // Día despejado (Juan, 2026-10-22): sin nada vencido ni agendado para hoy, la pantalla deja de anunciar que no
  // hay nada y pasa a ser la próxima conversación. La siguiente gestión se busca en toda la cartera, no sólo en
  // los 7 días: el vacío de la semana no debe dejar la pantalla muda.
  const isCalm = !pendingCount && !todayCount;
  const [tenderResumen, setTenderResumen] = useState<TenderMiDiaResumen | null>(null);
  const nextTalk = useMemo(() => activeRows
    .filter(o => (bogotaDay(o.next_action_at as string) || '') > todayKey)
    .sort((a, b) => String(a.next_action_at).localeCompare(String(b.next_action_at)))[0] || null, [activeRows, todayKey]);
  const nextUp = nextTalk;
  const sameClientCount = nextTalk ? opportunities.filter(o => o.client_id && o.client_id === nextTalk.client_id).length : 0;
  const openRows = opportunities.filter(o => isAgt003CommercialOpportunity(o) && !isOutOfActivePipeline(o, now) && !isTerminalStage(o.stage_code));
  const openValue = openRows.reduce((total, o) => total + (Number(o.offer_value) || 0), 0);
  // "Esta semana" no repite lo que ya está arriba como la próxima conversación.
  const weekRows = isCalm && nextTalk ? upcomingRows.filter(o => o.id !== nextTalk.id) : upcomingRows;
  // Una sola frase de estado, en el orden de las tres preguntas: qué hago ahora, qué viene, cómo voy (Juan, 2026-10-22).
  const headline = pendingCount && todayCount
    ? `Hoy tiene ${todayCount === 1 ? 'una gestión' : `${todayCount} gestiones`} y ${pendingCount === 1 ? '1 oportunidad' : `${pendingCount} oportunidades`} esperando decisión.`
    : pendingCount
      ? `Tiene ${pendingCount === 1 ? '1 oportunidad' : `${pendingCount} oportunidades`} esperando decisión.`
      : todayCount
        ? `No tiene nada vencido. Hoy tiene ${todayCount === 1 ? 'una gestión' : `${todayCount} gestiones`}.`
        : nextTalk
          ? `Hoy está despejado. Su próxima conversación es ${futureDayPhrase(nextTalk.next_action_at, now)}.`
          : 'Hoy está despejado. No tiene ninguna conversación agendada.';
  // La cuota diaria de decisiones (regla del 2026-10-08) deja de vivir dentro de la cola y pasa a la línea de estado.
  const subline = quota && quota.required > 0
    ? (quota.blocked
      ? <>Decida <strong>{quota.required} hoy</strong> para poder crear oportunidades nuevas. Va en {quota.done}.</>
      : <>Cumplió las {quota.required} de hoy: ya puede crear oportunidades nuevas.</>)
    : null;
  // El vacío es el caso normal a media mañana: dice qué sigue y ofrece la acción natural, en vez de callarse.
  const nowEmpty = <>
    <p className="now-empty-title">Nada pendiente hoy.</p>
    <p className="now-empty-text">{nextUp
      ? `Lo próximo es el ${MY_DAY_WEEKDAY.format(new Date(nextUp.next_action_at as string))} a las ${MY_DAY_TIME.format(new Date(nextUp.next_action_at as string))} con ${nextUp.company_name.replace(/\.$/, '')}.`
      : 'No tiene ninguna conversación agendada.'}</p>
    <div className="now-acts">
      {nextUp && <a className="now-main" href={`#/detail/${nextUp.id}?focus=brief`}>Preparar la reunión</a>}
      {canCreate && <button type="button" className={nextUp ? 'now-link' : 'now-main'} onClick={() => go('#/new')}>Registrar un cliente nuevo</button>}
    </div>
  </>;

  // Quien sólo trabaja licitaciones (hoy, Katherine) no ve la parte comercial: le salía vacía y decía «Hoy está
  // despejado» con la semana llena de plazos (Juan, 2026-11-15).
  const tendersOnly = can(data.currentProfile, ACTIONS.LICITACIONES_VIEW) && !opportunities.some(o => isAgt003CommercialOpportunity(o));
  const seesTenders = can(data.currentProfile, ACTIONS.LICITACIONES_VIEW);
  const bothWorlds = seesTenders && !tendersOnly;
  // Quien trabaja licitaciones y clientes privados ve dos secciones con título propio, y arriba una frase de cada una
  // (Juan, 2026-11-25: «no se veía bien la separación; si un comercial tiene ambas debe quedar claro»). Va primero la
  // que tenga algo para hoy; si las dos o ninguna, licitaciones.
  const clientsToday = pendingCount + todayCount;
  const clientsFirst = bothWorlds && clientsToday > 0 && !(tenderResumen && tenderResumen.hoy > 0);
  const tenderLine = !tenderResumen ? 'cargando…'
    : tenderResumen.hoy && tenderResumen.primero
      ? `${tenderResumen.hoy === 1 ? '1 plazo hoy' : `${tenderResumen.hoy} plazos hoy`}. Lo primero: ${tenderResumen.primero.texto.toLowerCase()} · ${tenderResumen.primero.proceso}${tenderResumen.primero.hora ? `, ${tenderResumen.primero.hora}` : ''}.`
      : 'sin plazos hoy.';

  const tendersSection = seesTenders && <section id="mi-dia-licitaciones" className={`my-day-world is-tenders${bothWorlds ? '' : ' is-alone'}`} aria-label="Licitaciones">
    {bothWorlds && <h2 className="my-day-world-h">Licitaciones</h2>}
    {/* Mi día de licitaciones (Juan, 2026-11-15, maqueta aprobada): alertas en dos niveles, las cuatro actividades y el
        día a día. Reemplaza la semana mezclada y la tarjeta de vencidos, que ahora van dentro como lo crítico. */}
    <TenderMiDia request={api} onOpen={opportunityId => go(`#/detail/${opportunityId}`)} onGo={go} onSummary={setTenderResumen} />
    <TenderMyDayOfferReminder request={api} onOpen={opportunityId => go(`#/detail/${opportunityId}`)} />
  </section>;

  const clientsSection = tendersOnly ? null : <section id="mi-dia-clientes" className={`my-day-world is-clients${bothWorlds ? '' : ' is-alone'}`} aria-label="Clientes privados">
    {bothWorlds && <>
      <h2 className="my-day-world-h">Clientes privados</h2>
      <p className="my-day-world-lead">{headline}</p>
      {subline && <p className="my-day-subline">{subline}</p>}
    </>}
    {(data.leadAnalysesToday || []).length > 0 && <section className="notice my-day-lead-analysis" aria-label="Análisis profundos de hoy">
      {(data.leadAnalysesToday || []).map(opportunityId => { const row = data.opportunities.find(o => o.id === opportunityId); return row ? <p key={opportunityId}><strong>Ganó el análisis profundo de {row.company_name}.</strong> <a href={`#/detail/${opportunityId}`}>Véalo aquí</a></p> : null; })}
    </section>}
    {!opportunities.length
      ? <section className="panel my-day-first">
        <EmptyState title="Crea tu primera oportunidad" text="Aún no tienes oportunidades a tu nombre. Registra la primera para empezar a trabajar tu día desde aquí." />
        {canCreate && <button type="button" onClick={() => go('#/new')}>Crear oportunidad</button>}
      </section>
      : <div className={`my-day-grid${isCalm ? ' is-calm' : ''}`}>
        <div className="my-day-col">
          {isCalm && nextTalk
            ? <NextConversation opportunity={nextTalk} sameClient={sameClientCount} now={now} />
            : <NowQueue pending={pendingDecisionRows} today={todayRows} stages={data.stages} lossReasons={data.lossReasons}
              competitors={data.competitors || []} onChanged={refresh} empty={nowEmpty} now={now} />}
          {isCalm && <TodayDone opportunities={opportunities.filter(o => isAgt003CommercialOpportunity(o))} now={now} />}
          <ContratosClientesPanel modo="propio" />
          <RenewalsDue items={renewals} />
          <RenewalsDue items={competitorContracts} title="Contratos de la competencia por vencer" />
          <WeekList upcoming={weekRows} />
        </div>
        <div className="my-day-side">
          <section className="my-day-goal" aria-label="Meta del mes">
            <h3>Meta del mes</h3>
            {goal.budget ? <>
              <p className="goal-fig"><strong className="numeric-value">{fmtMoneyCompact(goal.approved)}</strong> <span>de {fmtMoneyCompact(goal.budget)}</span> <span className="numeric-value">· {goal.pct}%</span></p>
              <div className="goal-track"><i style={{ width: `${Math.max(0, Math.min(100, goal.pct || 0))}%` }} /></div>
              <p className="goal-note">{daysLeft === 0 ? 'Hoy es el último día del mes.' : `${daysLeft === 1 ? 'Queda 1 día' : `Quedan ${daysLeft} días`} de ${MY_DAY_MONTH.format(now)}.`} <a href="#/goals">Ver mi meta</a></p>
            </> : <p className="goal-note">Su gerente todavía no le cargó la meta de {MY_DAY_MONTH.format(now)}. <a href="#/goals">Ver mi meta</a></p>}
          </section>
          {isCalm && <section className="my-day-book" aria-label="Su cartera">
            <h3>Su cartera</h3>
            <p className="book-fig"><strong>{openRows.length === 1 ? '1 oportunidad abierta' : `${openRows.length} oportunidades abiertas`}</strong> · <span className="numeric-value">{fmtMoneyCompact(openValue)}</span> en juego</p>
            <p className="goal-note">Ninguna vencida, ninguna sin fecha. <a href="#/opportunities">Ver todas</a></p>
          </section>}
        </div>
        {pendingDataTotal > 0 && <details className="my-day-pending-data">
          <summary>Datos por completar ({pendingDataTotal})</summary>
          <section className="commercial-followup-banner my-day-personal-banner" aria-label="Preparar y depurar">
            <div className="my-day">
              {(myDay.preparar.length > 0) && <MyDayGroup title="Preparar" alerts={myDay.preparar} total={myDay.prepararTotal} tone="secondary" empty="" />}
              {(myDay.depurarCrm.length > 0) && <details className="my-day-hygiene"><summary>Depurar CRM ({myDay.depurarCrmTotal})</summary>
                <MyDayGroup title="" alerts={myDay.depurarCrm} total={myDay.depurarCrmTotal} tone="muted" empty="" />
              </details>}
            </div>
          </section>
        </details>}
      </div>}
  </section>;

  // El chat de Vig-IA Comercial va en el panel fijo de la derecha (Juan, 2026-11-25), no al final de la página.
  const vigiaChat = canRenderOpportunityCopilot(data.currentProfile, null) ? <VigiaChatRegistro onSaved={refresh} /> : null;

  return <VigiaDock dock={vigiaChat} label="Contarle a Vig-IA Comercial">
  <section className="stack my-day-home" aria-label="Mi día">
    <div className="my-day-head">
      <p className="my-day-dayline">{MY_DAY_DATE.format(now).replace(',', '')}</p>
      {tendersOnly
        ? <h2 className="my-day-headline">Mi día · {data.currentProfile.full_name?.split(/\s+/)[0] || 'licitaciones'}</h2>
        : bothWorlds
          ? <div className="my-day-worlds-lead">
            <p><a href="#mi-dia-licitaciones" onClick={event => { event.preventDefault(); document.getElementById('mi-dia-licitaciones')?.scrollIntoView({ behavior: 'smooth' }); }}><strong>Licitaciones:</strong></a> {tenderLine}</p>
            <p><a href="#mi-dia-clientes" onClick={event => { event.preventDefault(); document.getElementById('mi-dia-clientes')?.scrollIntoView({ behavior: 'smooth' }); }}><strong>Clientes privados:</strong></a> {headline}</p>
          </div>
          : <><h2 className="my-day-headline">{headline}</h2>
            {subline && <p className="my-day-subline">{subline}</p>}</>}
    </div>
    <div className="my-day-vista" role="group" aria-label="Vista">
      <button type="button" aria-pressed={vista === 'dia'} onClick={() => elegirVista('dia')}>Día</button>
      <button type="button" aria-pressed={vista === 'semana'} onClick={() => elegirVista('semana')}>Semana</button>
    </div>
    {/* La semana también es de licitaciones (Juan, 2026-12-04): «que a Katherine le aparezcan el día de observar, de radicar». */}
    {vista === 'semana' && <MiSemana filas={tendersOnly ? [] : weekGridRows} now={now} licitaciones={seesTenders} crm={!tendersOnly} />}
    {vista === 'dia' && <>{clientsFirst ? <>{clientsSection}{tendersSection}</> : <>{tendersSection}{clientsSection}</>}</>}
  </section>
  </VigiaDock>;
}

// Vista del directivo sobre un consultor. El comercial trabaja desde MyDayHome (Mi día), no desde aquí.
function ConsultantDetail({ data, ownerId }: { data: Bootstrap; ownerId: string }) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [service, setService] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [onlyActive, setOnlyActive] = useState(true);
  const [consultantMonthlySortConfig, setConsultantMonthlySortConfig] = useState<SortConfig<'month'|'prospects'|'quotes'|'sales'|'commission'>>({ key: 'month', direction: 'desc' });
  const [consultantOpportunitySortConfig, setConsultantOpportunitySortConfig] = useState<SortConfig<'client'|'regional'|'stage'|'product'|'value'|'next'|'inactive'|'priority'>>({ key: 'stage', direction: 'asc' });
  const opportunities = useMemo(() => data.opportunities
    .filter(o => ownerKey(o) === ownerId)
    .sort((a,b) => a.stage_order - b.stage_order || Number(b.offer_value || 0) - Number(a.offer_value || 0)), [data.opportunities, ownerId]);
  // Mi día y la cola de decisiones trabajan el pipeline comercial vigente: sin licitaciones (AGT-002), congeladas ni
  // oportunidades con eliminación pedida.
  const myDay = useMemo(() => buildMyDayQueue(opportunities.filter(o => isAgt003CommercialOpportunity(o) && !isOutOfActivePipeline(o)), new Date()), [opportunities]);
  const pendingDecisionRows = useMemo(() => pendingDecisions(opportunities), [opportunities]);
  const ownerName = opportunities[0]?.owner_name || data.profiles.find(p => p.id === ownerId)?.full_name || 'Sin comercial';
  const monthly = data.monthlyKpis.filter(k => (k.owner_name || 'Sin comercial') === ownerName);
  const sortedConsultantMonthlyRows = [...monthly].sort((a,b) => {
    const value = (k: MonthlyKpi) => consultantMonthlySortConfig.key === 'month' ? (k.period_month || '') : consultantMonthlySortConfig.key === 'prospects' ? Number(k.prospectos || 0) : consultantMonthlySortConfig.key === 'quotes' ? Number(k.cotizaciones || 0) : consultantMonthlySortConfig.key === 'sales' ? Number(k.ventas_aprobadas || 0) : Number(k.comision_proyectada || 0);
    return compareSortValues(value(a), value(b), consultantMonthlySortConfig.direction);
  });
  const sortConsultantMonthlyBy = (key: typeof consultantMonthlySortConfig.key) => setConsultantMonthlySortConfig(current => nextSort(current, key));
  const totals = opportunities.reduce((acc, o) => {
    const value = Number(o.offer_value || 0);
    acc.pipeline += value;
    acc.weighted += Number(o.weighted_pipeline_value || 0);
    if (o.stage_code === 'prospecto') { acc.prospectos += 1; acc.prospectValue += value; }
    if (o.stage_code === 'envio_oferta') { acc.cotizaciones += 1; acc.cotizado += value; }
    if (!isTerminalStage(o.stage_code)) acc.active += 1;
    if (o.stage_code === 'aprobado') { acc.approvedCount += 1; acc.approved += value; }
    const action = nextActionStatus(o);
    if (action.code === 'overdue') acc.overdue += 1;
    if (action.code === 'missing') acc.missingAgenda += 1;
    if (action.code === 'today' || action.code === 'soon') acc.upcoming += 1;
    return acc;
  }, { pipeline: 0, weighted: 0, prospectos: 0, prospectValue: 0, cotizaciones: 0, cotizado: 0, active: 0, approvedCount: 0, approved: 0, overdue: 0, missingAgenda: 0, upcoming: 0 });
  const conversion = totals.pipeline ? Math.round((totals.approved / totals.pipeline) * 100) : 0;
  const stageSummary = data.stages.map(stage => {
    const rows = opportunities.filter(o => o.stage_code === stage.code);
    return {
      stage_code: stage.code,
      stage_name: stage.name,
      stage_order: stage.stage_order,
      opportunities_count: rows.length,
      total_offer_value: rows.reduce((sum, o) => sum + Number(o.offer_value || 0), 0),
      weighted_pipeline_value: rows.reduce((sum, o) => sum + Number(o.weighted_pipeline_value || 0), 0),
    };
  }).filter(s => s.opportunities_count > 0);
  const regionalLeader = topGroup(opportunities.map(o => o.regional_nombre || 'Sin regional'));
  const serviceLeader = topGroup(opportunities.map(o => o.tipo_producto_original || o.service_type_name || 'Sin servicio'));
  const nextActions = opportunities.filter(o => o.next_action_at && !isTerminalStage(o.stage_code)).sort((a,b)=>String(a.next_action_at).localeCompare(String(b.next_action_at)));
  const consultantStageOptions = data.stages.filter(s => opportunities.some(o => o.stage_code === s.code));
  const consultantServiceOptions = data.services.filter(s => opportunities.some(o => o.service_type_code === s.code));
  const filteredOpportunities = opportunities.filter(o => {
    const action = nextActionStatus(o);
    const haystack = `${o.company_name} ${o.sede || ''} ${o.quote_city || ''} ${o.regional_nombre || ''} ${o.tipo_producto_original || ''}`.toLowerCase();
    return (!q || haystack.includes(q.toLowerCase()))
      && (!stage || o.stage_code === stage)
      && (!service || o.service_type_code === service)
      && (!onlyActive || !isTerminalStage(o.stage_code))
      && (!actionFilter || action.code === actionFilter);
  });

  const sortedConsultantOpportunities = [...filteredOpportunities].sort((a,b) => {
    const value = (o: Opportunity) => consultantOpportunitySortConfig.key === 'client' ? o.company_name : consultantOpportunitySortConfig.key === 'regional' ? (o.regional_nombre || '') : consultantOpportunitySortConfig.key === 'stage' ? o.stage_order : consultantOpportunitySortConfig.key === 'product' ? (o.tipo_producto_original || o.service_type_name || '') : consultantOpportunitySortConfig.key === 'value' ? Number(o.offer_value || 0) : consultantOpportunitySortConfig.key === 'next' ? (o.next_action_at || '') : consultantOpportunitySortConfig.key === 'inactive' ? Number(daysSince(o.last_interaction_at || o.updated_at || o.created_at) || 0) : nextActionStatus(o).detail;
    return compareSortValues(value(a), value(b), consultantOpportunitySortConfig.direction);
  });
  const sortConsultantOpportunityBy = (key: typeof consultantOpportunitySortConfig.key) => setConsultantOpportunitySortConfig(current => nextSort(current, key));
  if (!opportunities.length) return <section className="stack"><div className="notice">No encontré oportunidades asociadas a este consultor.</div><button className="secondary" onClick={() => go('#/dashboard2')}>Volver al Dashboard comercial</button></section>;

  return <section className="stack consultant-dashboard">
    {pendingDecisionRows.length > 0 && <div className="notice decision-manager-note"><strong>{pendingDecisionRows.length} oportunidades sin decisión.</strong> {ownerName} no puede crear oportunidades nuevas hasta decidirlas en su Mi día.</div>}
    <section className="executive-hero consultant-hero">
      <div>
        <span className="eyebrow">Detalle por consultor</span>
        <h2>{ownerName}</h2>
        <p>Vista consolidada de lo cotizado, prospectos, oportunidades activas, ventas aprobadas, forecast, próxima gestión e indicadores operativos del consultor.</p>
      </div>
      <div className="hero-facts">
        <div><small>Total pipeline</small><strong>{fmtMoneyCompact(totals.pipeline)}</strong></div>
        <div><small>Oportunidades activas</small><strong>{totals.active}</strong></div>
        <div><small>Conversión aprobada</small><strong>{conversion}%</strong></div>
      </div>
    </section>
    <div className="actions-row"><button className="secondary" onClick={() => go('#/dashboard2')}>← Dashboard comercial</button><button onClick={() => go(`#/opportunities?owner=${encodeURIComponent(ownerId)}`)}>Ver sus oportunidades</button><button className="secondary" onClick={() => go('#/goals')}>Ver metas</button></div>
    <section className="commercial-followup-banner my-day-manager-banner" aria-label={`Prioridades de hoy de ${ownerName}`}>
      <div className="commercial-followup-copy">
        <span className="eyebrow">Prioridades de hoy</span>
        <h3>Prioridades de hoy de {ownerName}</h3>
        <p>{(myDay.hacerHoy.length || myDay.preparar.length || myDay.depurarCrm.length) ? `Resumen de las gestiones más urgentes de ${ownerName} para hoy, con el mismo criterio de priorización que Mi día.` : `${ownerName} no tiene gestiones vencidas, sin agenda ni decisores pendientes por confirmar hoy.`}</p>
      </div>
      <div className="my-day">
        <MyDayGroup title="Hacer hoy" alerts={myDay.hacerHoy} total={myDay.hacerHoyTotal} tone="primary" empty={`${ownerName} no tiene próximas gestiones vencidas o sin agendar.`} />
        {(myDay.preparar.length > 0) && <MyDayGroup title="Preparar" alerts={myDay.preparar} total={myDay.prepararTotal} tone="secondary" empty="" />}
        {(myDay.depurarCrm.length > 0) && <details className="my-day-hygiene"><summary>Depurar CRM ({myDay.depurarCrmTotal})</summary>
          <MyDayGroup title="" alerts={myDay.depurarCrm} total={myDay.depurarCrmTotal} tone="muted" empty="" />
        </details>}
      </div>
    </section>

    <div className="grid kpis manager-kpis consultant-kpis">
      <Kpi icon="Σ" tone="blue" label="Total oportunidades" value={String(opportunities.length)} hint={`${totals.active} activas`} meta="Asignadas al consultor" />
      <Kpi icon="◎" tone="indigo" label="Prospectos" value={String(totals.prospectos)} hint={fmtMoneyCompact(totals.prospectValue)} meta={fmtMoney(totals.prospectValue)} />
      <Kpi icon="$" tone="purple" label="Cotizado" value={fmtMoneyCompact(totals.cotizado)} hint={`${totals.cotizaciones} en envío de oferta`} meta={fmtMoney(totals.cotizado)} />
      <Kpi icon="!" tone={totals.overdue || totals.missingAgenda ? 'amber' : 'green'} label="Gestión pendiente" value={String(totals.overdue + totals.missingAgenda)} hint={`${totals.overdue} vencidas · ${totals.missingAgenda} sin agenda`} meta={`${totals.upcoming} próximas`} />
      <Kpi icon="✓" tone="green" label="Aprobado / ganado" value={fmtMoneyCompact(totals.approved)} hint={`${totals.approvedCount} oportunidades`} meta={fmtMoney(totals.approved)} />
    </div>
    <div className="grid consultant-layout">
      <Panel title="Detalle por etapa"><StageBars summary={stageSummary} /></Panel>
      <Panel title="Indicadores del consultor">
        <div className="insight-list">
          <div><small>Regional principal</small><strong>{regionalLeader.label}</strong><span>{regionalLeader.count} oportunidades</span></div>
          <div><small>Servicio / producto más frecuente</small><strong>{serviceLeader.label}</strong><span>{serviceLeader.count} oportunidades</span></div>
          <div><small>Próxima gestión</small><strong>{nextActions[0] ? fmtDate(nextActions[0].next_action_at) : 'Sin agenda'}</strong><span>{nextActions[0]?.company_name || 'No hay próxima acción registrada'}</span></div>
        </div>
      </Panel>
    </div>
    {/* La semana del comercial, como él la ve en Mi día (Juan, 2026-12-04): gestiones del CRM y, con Outlook conectado, sus citas. */}
    <Panel title="Semana del consultor"><MiSemana filas={opportunities.filter(o => isAgt003CommercialOpportunity(o) && !isOutOfActivePipeline(o) && !isTerminalStage(o.stage_code) && o.next_action_at)} now={new Date()} perfilId={ownerId} propio={ownerId === data.currentProfile.id} /></Panel>
    <Panel title="KPIs mensuales del consultor">
      {monthly.length ? <div className="tablewrap"><table><thead><tr><SortableTh label="Mes" sortKey="month" sortConfig={consultantMonthlySortConfig} onSort={sortConsultantMonthlyBy}/><SortableTh label="Prospectos" sortKey="prospects" sortConfig={consultantMonthlySortConfig} onSort={sortConsultantMonthlyBy}/><SortableTh label="Cotizaciones" sortKey="quotes" sortConfig={consultantMonthlySortConfig} onSort={sortConsultantMonthlyBy}/><SortableTh label="Ventas aprobadas" sortKey="sales" sortConfig={consultantMonthlySortConfig} onSort={sortConsultantMonthlyBy}/><SortableTh label="Comisión proyectada" sortKey="commission" sortConfig={consultantMonthlySortConfig} onSort={sortConsultantMonthlyBy}/></tr></thead><tbody>{sortedConsultantMonthlyRows.slice(0,12).map((k,i)=><tr key={`${k.owner_name}-${k.period_month}-${i}`}><td>{fmtDate(k.period_month)}</td><td>{k.prospectos}</td><td>{k.cotizaciones}</td><td>{fmtMoneyCompact(k.ventas_aprobadas)}</td><td>{fmtMoneyCompact(k.comision_proyectada)}</td></tr>)}</tbody></table></div> : <p className="muted">Sin KPIs mensuales para este consultor.</p>}
    </Panel>
    <Panel title="Oportunidades del consultor">
      <div className="consultant-opportunity-filters filters compact-dashboard-filters">
        <input placeholder="Buscar cliente, sede, ciudad o ID…" value={q} onChange={e=>setQ(e.target.value)} />
        <Select value={stage} onChange={setStage} options={consultantStageOptions.map(s=>[s.code,s.name])} empty="Etapas" />
        <Select value={service} onChange={setService} options={consultantServiceOptions.map(s=>[s.code,s.name])} empty="Productos" />
        <Select value={actionFilter} onChange={setActionFilter} options={[["missing","Sin agenda"],["overdue","Vencidas"],["today","Hoy"],["soon","Próximas"],["scheduled","Agendadas"]]} empty="Gestiones" />
        <label className="check-filter"><input type="checkbox" checked={onlyActive} onChange={e=>setOnlyActive(e.target.checked)} /> Pipeline activo</label>
        <button className="secondary" onClick={()=>{ setQ(''); setStage(''); setService(''); setActionFilter(''); setOnlyActive(true); }}>Limpiar</button>
      </div>
      <p className="muted consultant-filter-summary"><strong>{filteredOpportunities.length}</strong> de {opportunities.length} oportunidades del consultor.</p>
      <div className="tablewrap"><table><thead><tr><SortableTh label="Cliente" sortKey="client" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Regional" sortKey="regional" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Etapa" sortKey="stage" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Tipo producto" sortKey="product" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Valor" sortKey="value" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Próxima acción" sortKey="next" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Días sin seguimiento" sortKey="inactive" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/><SortableTh label="Prioridad" sortKey="priority" sortConfig={consultantOpportunitySortConfig} onSort={sortConsultantOpportunityBy}/></tr></thead><tbody>{sortedConsultantOpportunities.map(o => {
        const action = nextActionStatus(o);
        const inactiveDays = daysSince(o.last_interaction_at || o.updated_at || o.created_at);
        return <tr key={o.id} className={`clickable action-${action.code}`} onClick={() => go(`#/detail/${o.id}`)}><td><strong>{o.company_name}</strong><br/><small>{o.sede || o.quote_city || '—'}</small></td><td>{o.regional_nombre || '—'}</td><td><Badge tone={stageTone(o.stage_code)}>{o.stage_name}</Badge></td><td>{o.tipo_producto_original || o.service_type_name || '—'}</td><td>{fmtMoney(o.offer_value)}</td><td><Badge tone={action.tone}>{action.label}</Badge><br/><small>{o.next_action_at ? fmtDate(o.next_action_at) : action.detail}</small></td><td>{inactiveDays === null ? '—' : `${inactiveDays} día(s)`}</td><td>{action.detail}</td></tr>;
      })}</tbody></table></div>
    </Panel>
  </section>;
}

type CentinelOwnerSummaryRow = { owner: string; count: number; value: number; nextStep: string };
type CentinelGoalComplianceRow = { owner: string; period: string; budget: number; approved: number; compliance: number; gap: number };
type CentinelResult = { title: string; summary: string; rows: Opportunity[]; tenderRows?: PublicTender[]; ownerSummaryRows?: CentinelOwnerSummaryRow[]; goalComplianceRows?: CentinelGoalComplianceRow[]; cards: Array<{ label: string; value: string; detail: string }>; mode: 'alerts' | 'pipeline' | 'goals' | 'stalled' | 'large' | 'risk' | 'tenders' | 'search' };

const centinelQuickActionGroups = [
  { title: 'Consultas comerciales', actions: [
    { label: 'Oportunidades sin agenda', prompt: 'Muéstrame oportunidades sin agenda por comercial' },
    { label: 'Pipeline por etapa', prompt: 'Muéstrame pipeline por etapa y valor ponderado' },
    { label: 'Clientes en sustentación', prompt: 'Muéstrame clientes en sustentación con días sin seguimiento' },
    { label: 'Próximas gestiones', prompt: 'Muéstrame próximas gestiones de esta semana' },
    { label: 'Oportunidades grandes', prompt: 'Muéstrame oportunidades grandes en negociación o sustentación' },
  ]},
  { title: 'Gestión gerencial', actions: [
    { label: 'Cumplimiento de metas', prompt: 'Muéstrame cumplimiento de metas por comercial' },
  ]},
  { title: 'Licitaciones', actions: [
    { label: 'Licitaciones para revisar hoy', prompt: 'Qué licitaciones debe revisar Katherine hoy' },
    { label: 'Licitaciones alto valor', prompt: 'Qué licitaciones de alto valor siguen sin decisión' },
    { label: 'Licitaciones convertidas', prompt: 'Qué licitaciones se convirtieron en oportunidad' },
  ]},
];

function isLargeOpportunityQuery(q: string) {
  return q.includes('grande') || q.includes('mayor valor') || q.includes('más valor') || q.includes('mas valor') || q.includes('alto valor') || q.includes('top oportunidad') || q.includes('importante');
}

function isRiskFollowUpQuery(q: string) {
  return q.includes('muchos días') || q.includes('muchos dias') || q.includes('sin seguimiento') || q.includes('abandonad') || q.includes('atrasad') || q.includes('riesgo') || q.includes('vencid');
}

function isTenderQuery(q: string) {
  return q.includes('licitacion') || q.includes('licitación') || q.includes('licitaciones') || q.includes('secop') || q.includes('tvec') || q.includes('katherine');
}

function isConvertedTenderQuery(q: string) {
  return q.includes('convertid') || q.includes('oportunidad');
}

function isHighValueTenderQuery(q: string) {
  return q.includes('alto valor') || q.includes('mayor valor') || q.includes('más valor') || q.includes('mas valor') || q.includes('grande') || q.includes('sin decisión') || q.includes('sin decision');
}

function isOpenTender(tender: PublicTender) {
  const status = tender.internal_status || 'nueva';
  return status !== 'descartada' && status !== 'convertida_oportunidad' && !tender.converted_opportunity_id;
}

function tenderDecisionPriority(tender: PublicTender) {
  const urgent = tender.days !== null && tender.days !== undefined && tender.days <= 7;
  return (tender.section === 'hacer' ? 0 : tender.section === 'revisar' ? 1 : 2) + (urgent ? -1 : 0);
}

function interpretTenderCentinelQuery(query: string, centinelTenderPayload: TenderRadarPayload | null): CentinelResult {
  const q = query.toLowerCase();
  if (!centinelTenderPayload) {
    return { mode: 'tenders', title: 'Radar de licitaciones no disponible', summary: `${VIGIA_VISIBLE_NAMES.tenders} no tiene el radar de licitaciones cargado todavía. La consulta comercial sigue disponible; para licitaciones intenta reintentar la carga o abre el radar.`, rows: [], tenderRows: [], cards: [
      { label: 'Radar', value: 'Sin cargar', detail: 'Datos SECOP/Supabase no disponibles todavía' },
      { label: 'Modo', value: 'Solo lectura', detail: 'No modifica estados ni oportunidades' },
      { label: 'Siguiente paso', value: 'Licitaciones', detail: 'Abrir radar de licitaciones' },
    ] };
  }
  const tenders = centinelTenderPayload.tenders || [];
  const open = tenders.filter(isOpenTender);
  const converted = tenders.filter(t => t.internal_status === 'convertida_oportunidad' || t.converted_opportunity_id);
  const highOpen = open.filter(t => Number(t.value || 0) >= 500_000_000).sort((a,b) => Number(b.value || 0) - Number(a.value || 0));
  const dueSoon = open.filter(t => t.days !== null && t.days !== undefined && t.days <= 7).length;

  if (isConvertedTenderQuery(q)) {
    const rows = converted.sort((a,b) => String(b.reviewed_at || b.last_seen_at || '').localeCompare(String(a.reviewed_at || a.last_seen_at || '')) || Number(b.value || 0) - Number(a.value || 0));
    return { mode: 'tenders', title: 'Licitaciones convertidas', summary: 'Procesos públicos que ya fueron conectados con oportunidades comerciales para evitar doble creación.', rows: [], tenderRows: rows, cards: [
      { label: 'Convertidas', value: String(rows.length), detail: 'Ya tienen oportunidad asociada' },
      { label: 'Valor convertido', value: fmtMoneyCompact(rows.reduce((s,t)=>s+Number(t.value||0),0)), detail: 'Valor base de procesos convertidos' },
      { label: 'Última conversión', value: rows[0] ? fmtDate(rows[0].reviewed_at || rows[0].last_seen_at) : '—', detail: rows[0]?.entity || 'Sin conversiones registradas' },
    ] };
  }

  if (isHighValueTenderQuery(q)) {
    return { mode: 'tenders', title: 'Licitaciones de alto valor sin decisión', summary: 'Procesos abiertos de $500M+ COP que todavía no están descartados ni convertidos. Prioridad para decisión gerencial o de Katherine.', rows: [], tenderRows: highOpen, cards: [
      { label: 'Alto valor abiertas', value: String(highOpen.length), detail: '$500M+ COP sin decisión final' },
      { label: 'Valor en decisión', value: fmtMoneyCompact(highOpen.reduce((s,t)=>s+Number(t.value||0),0)), detail: 'Suma de procesos abiertos de alto valor' },
      { label: 'Con cierre cercano', value: String(highOpen.filter(t => t.days !== null && t.days !== undefined && t.days <= 7).length), detail: '7 días o menos' },
    ] };
  }

  const rows = open
    .filter(t => t.section === 'hacer' || t.internal_status === 'nueva' || t.internal_status === 'en_revision')
    .sort((a,b) => tenderDecisionPriority(a) - tenderDecisionPriority(b) || Number(b.score || 0) - Number(a.score || 0) || Number(b.value || 0) - Number(a.value || 0));
  return { mode: 'tenders', title: 'Licitaciones para revisar hoy', summary: 'Bandeja priorizada de procesos públicos abiertos: primero Hacer hoy, cierres cercanos, mayor score y mayor valor.', rows: [], tenderRows: rows, cards: [
    { label: 'Para revisar', value: String(rows.length), detail: 'Abiertas sin decisión final' },
    { label: 'Hacer hoy', value: String(open.filter(t => t.section === 'hacer').length), detail: 'Prioridad del radar' },
    { label: 'Cierre cercano', value: String(dueSoon), detail: '7 días o menos' },
  ] };
}

function buildCentinelOwnerSummaryRows(rows: Opportunity[], nextStep = 'Programar próxima gestión'): CentinelOwnerSummaryRow[] {
  const grouped = rows.reduce((map, opportunity) => {
    const owner = opportunity.owner_name || 'Sin comercial';
    const current = map.get(owner) || { owner, count: 0, value: 0, nextStep };
    current.count += 1;
    current.value += Number(opportunity.offer_value || 0);
    map.set(owner, current);
    return map;
  }, new Map<string, CentinelOwnerSummaryRow>());
  return Array.from(grouped.values()).sort((a,b) => b.count - a.count || b.value - a.value);
}

function buildCentinelGoalComplianceRows(data: Bootstrap): CentinelGoalComplianceRow[] {
  return data.goals.map(goal => {
    const period = String(goal.period_month).slice(0, 7);
    const approved = data.monthlyKpis
      .filter(kpi => kpi.owner_id === goal.user_id && String(kpi.period_month).slice(0, 7) === period)
      .reduce((sum, kpi) => sum + Number(kpi.ventas_aprobadas || 0), 0);
    const budget = Number(goal.sales_budget || 0);
    return {
      owner: data.profiles.find(profile => profile.id === goal.user_id)?.full_name || 'Sin comercial',
      period,
      budget,
      approved,
      compliance: budget ? Math.round((approved / budget) * 100) : 0,
      gap: Math.max(0, budget - approved),
    };
  }).sort((a,b) => a.compliance - b.compliance || b.gap - a.gap);
}

function interpretCentinelQuery(query: string, data: Bootstrap, centinelTenderPayload: TenderRadarPayload | null = null): CentinelResult {
  const q = query.toLowerCase();
  if (isTenderQuery(q)) return interpretTenderCentinelQuery(query, centinelTenderPayload);
  const active = data.opportunities.filter(o => !isTerminalStage(o.stage_code));
  const baseRows = active.map(o => ({ o, action: nextActionStatus(o), inactiveDays: daysSince(o.last_interaction_at || o.updated_at || o.created_at) }));

  if (q.includes('sin agenda') || q.includes('sin próxima') || q.includes('sin proxima')) {
    const rows = baseRows.filter(r => r.action.code === 'missing').map(r => r.o).sort((a,b) => Number(b.offer_value || 0) - Number(a.offer_value || 0));
    const owners = topGroup(rows.map(o => o.owner_name || 'Sin comercial'));
    return { mode: 'alerts', title: 'Oportunidades sin agenda', summary: 'Oportunidades activas que todavía no tienen próxima gestión registrada. Primero se muestra el resumen por comercial y luego el detalle.', rows, ownerSummaryRows: buildCentinelOwnerSummaryRows(rows), cards: [
      { label: 'Sin agenda', value: String(rows.length), detail: 'Requieren fecha de próxima gestión' },
      { label: 'Comercial con más casos', value: owners.label, detail: `${owners.count} oportunidades` },
      { label: 'Valor en revisión', value: fmtMoneyCompact(rows.reduce((s,o)=>s+Number(o.offer_value||0),0)), detail: 'Pipeline sin siguiente paso' },
    ] };
  }

  if (isLargeOpportunityQuery(q)) {
    const restrictAdvancedStages = q.includes('negociación') || q.includes('negociacion') || q.includes('sustentación') || q.includes('sustentacion');
    const rows = active
      .filter(o => !restrictAdvancedStages || ['negociacion','sustentacion'].includes(o.stage_code || ''))
      .sort((a,b) => Number(b.offer_value || 0) - Number(a.offer_value || 0));
    const stageLeader = topGroup(rows.slice(0, 20).map(o => o.stage_name || 'Sin etapa'));
    return { mode: 'large', title: 'Oportunidades de mayor valor', summary: 'Oportunidades activas ordenadas por valor para priorizar revisión comercial y gerencial.', rows, cards: [
      { label: 'Top oportunidades', value: String(rows.length), detail: restrictAdvancedStages ? 'En negociación o sustentación' : 'Activas ordenadas por valor' },
      { label: 'Mayor oportunidad', value: fmtMoneyCompact(rows[0]?.offer_value || 0), detail: rows[0]?.company_name || 'Sin datos' },
      { label: 'Etapa más común del top', value: stageLeader.label, detail: `${stageLeader.count} oportunidades en el top 20` },
    ] };
  }

  if (isRiskFollowUpQuery(q)) {
    const rows = baseRows
      .filter(r => r.action.code === 'missing' || r.action.code === 'overdue' || Number(r.inactiveDays || 0) >= 5)
      .sort((a,b) => Number(b.inactiveDays || 0) - Number(a.inactiveDays || 0) || Number(b.o.offer_value || 0) - Number(a.o.offer_value || 0))
      .map(r => r.o);
    const owners = topGroup(rows.map(o => o.owner_name || 'Sin comercial'));
    return { mode: 'risk', title: 'Seguimiento en riesgo', summary: 'Oportunidades activas con señales de atraso: sin agenda, gestión vencida o varios días sin seguimiento.', rows, cards: [
      { label: 'En riesgo', value: String(rows.length), detail: 'Sin agenda, vencidas o con 5+ días' },
      { label: 'Vencidas', value: String(baseRows.filter(r => r.action.code === 'overdue').length), detail: 'Próxima gestión ya pasó' },
      { label: 'Comercial con más casos', value: owners.label, detail: `${owners.count} oportunidades` },
    ] };
  }

  if (q.includes('pipeline') || q.includes('etapa') || q.includes('embudo')) {
    const rows = [...active].sort((a,b) => a.stage_order - b.stage_order || Number(b.offer_value || 0) - Number(a.offer_value || 0));
    const leader = [...data.summary].sort((a,b)=>Number(b.total_offer_value||0)-Number(a.total_offer_value||0))[0];
    return { mode: 'pipeline', title: 'Pipeline por etapa', summary: 'Lectura del embudo comercial con valor total y valor ponderado por probabilidad de cierre.', rows, cards: [
      { label: 'Pipeline total', value: fmtMoneyCompact(data.totals.pipeline), detail: 'Valor de ofertas registradas' },
      { label: 'Valor ponderado', value: fmtMoneyCompact(data.totals.weighted), detail: 'Ajustado por etapa' },
      { label: 'Etapa dominante', value: leader?.stage_name || '—', detail: leader ? fmtMoneyCompact(leader.total_offer_value) : 'Sin datos' },
    ] };
  }

  if (q.includes('meta') || q.includes('cumplimiento') || q.includes('presupuesto')) {
    const goalComplianceRows = buildCentinelGoalComplianceRows(data);
    const goalCount = data.goals.length;
    const budget = data.goals.reduce((s,g)=>s+Number(g.sales_budget||0),0);
    const approved = data.monthlyKpis.reduce((s,k)=>s+Number(k.ventas_aprobadas||0),0);
    return { mode: 'goals', title: 'Cumplimiento de metas', summary: 'Vista segura de metas cargadas y ventas aprobadas por comercial. La tabla prioriza primero las brechas de cumplimiento.', rows: [], goalComplianceRows, cards: [
      { label: 'Metas cargadas', value: String(goalCount), detail: goalCount ? 'Registros de presupuesto disponibles' : 'Pendiente cargar metas reales' },
      { label: 'Presupuesto registrado', value: fmtMoneyCompact(budget), detail: 'Suma de metas comerciales' },
      { label: 'Ventas aprobadas', value: fmtMoneyCompact(approved), detail: 'Según KPIs mensuales' },
    ] };
  }

  // "Estancada" tiene una sola definición (Juan, 2026-10-22): días en la etapa por encima de su umbral y sin
  // próxima gestión agendada. Antes esta respuesta usaba la regla vieja —sustentación con más de 5 días sin
  // contacto—, así que Prioridades podía contradecir a Mi día sobre la misma oportunidad.
  if (q.includes('estancad') || q.includes('enfri')) {
    const stalledRows = stalledInStage(active);
    const rows = stalledRows.map(row => row.opportunity);
    const worst = stalledRows[0];
    return { mode: 'stalled', title: 'Oportunidades estancadas', summary: 'Llevan más días en su etapa de los que admite esa etapa y no tienen una próxima gestión agendada.', rows, cards: [
      { label: 'Estancadas', value: String(rows.length), detail: 'En todas las etapas, no sólo sustentación' },
      { label: 'La más parada', value: worst ? `${worst.stall.days} días` : '—', detail: worst ? worst.opportunity.company_name : 'Ninguna' },
      { label: 'Valor detenido', value: fmtMoneyCompact(rows.reduce((total, o) => total + Number(o.offer_value || 0), 0)), detail: 'Pipeline sin movimiento' },
    ] };
  }

  // Preguntar por una etapa sigue siendo una pregunta válida, pero es un listado, no un diagnóstico de estancamiento.
  if (q.includes('sustentación') || q.includes('sustentacion')) {
    const rows = active.filter(o => o.stage_code === 'sustentacion').sort((a, b) => Number(b.offer_value || 0) - Number(a.offer_value || 0));
    const stalledHere = stalledInStage(rows).length;
    return { mode: 'stalled', title: 'Clientes en sustentación', summary: 'Oportunidades en la etapa de sustentación, de mayor a menor valor.', rows, cards: [
      { label: 'En sustentación', value: String(rows.length), detail: 'Oportunidades activas' },
      { label: 'Estancadas', value: String(stalledHere), detail: 'Con la misma regla de todo el producto' },
      { label: 'Valor asociado', value: fmtMoneyCompact(rows.reduce((total, o) => total + Number(o.offer_value || 0), 0)), detail: 'Pipeline en sustentación' },
    ] };
  }

  if (q.includes('próxima') || q.includes('proxima') || q.includes('semana') || q.includes('hoy')) {
    const limitToWeek = q.includes('semana');
    const weekEnd = startOfToday(); weekEnd.setDate(weekEnd.getDate() + 7);
    const rows = baseRows.filter(r => ['today','soon','scheduled','overdue'].includes(r.action.code) && (!limitToWeek || !r.o.next_action_at || new Date(r.o.next_action_at) <= weekEnd)).map(r => r.o).sort((a,b) => String(a.next_action_at||'9999').localeCompare(String(b.next_action_at||'9999')));
    return { mode: 'alerts', title: 'Próximas gestiones', summary: limitToWeek ? 'Agenda comercial de esta semana, incluyendo vencidas y próximas gestiones.' : 'Agenda comercial ordenada por fecha de próxima acción.', rows, cards: [
      { label: 'Con agenda', value: String(rows.length), detail: 'Oportunidades con próxima acción' },
      { label: 'Para hoy', value: String(baseRows.filter(r => r.action.code === 'today').length), detail: 'Gestión inmediata' },
      { label: 'Vencidas', value: String(baseRows.filter(r => r.action.code === 'overdue').length), detail: 'Requieren acción urgente' },
    ] };
  }

  const terms = q.split(/\s+/).filter(t => t.length > 2);
  const rows = active.filter(o => {
    const haystack = `${o.company_name} ${o.owner_name || ''} ${o.stage_name} ${o.regional_nombre || ''} ${o.sede || ''} ${o.tipo_producto_original || ''}`.toLowerCase();
    return terms.length ? terms.some(t => haystack.includes(t)) : true;
  }).sort((a,b) => Number(b.offer_value || 0) - Number(a.offer_value || 0));
  return { mode: 'search', title: 'Búsqueda comercial segura', summary: `${VIGIA_VISIBLE_NAMES.commercial} encontró coincidencias en clientes, comerciales, etapas, regionales y tipo de producto.`, rows, cards: [
    { label: 'Coincidencias', value: String(rows.length), detail: 'Oportunidades activas encontradas' },
    { label: 'Valor asociado', value: fmtMoneyCompact(rows.reduce((s,o)=>s+Number(o.offer_value||0),0)), detail: 'Pipeline filtrado' },
    { label: 'Modo', value: 'Solo lectura', detail: 'No modifica datos ni agenda' },
  ] };
}

function CentinelAssistant({ data }: { data: Bootstrap }) {
  const [query, setQuery] = useState('Muéstrame oportunidades sin agenda por comercial');
  const [submitted, setSubmitted] = useState(query);
  const [centinelTenderPayload, setCentinelTenderPayload] = useState<TenderRadarPayload | null>(null);
  const [centinelTenderStatus, setCentinelTenderStatus] = useState('');
  const [centinelOpportunitySortConfig, setCentinelOpportunitySortConfig] = useState<SortConfig<'client'|'owner'|'stage'|'value'|'next'|'inactive'>>({ key: 'value', direction: 'desc' });
  const [centinelTenderSortConfig, setCentinelTenderSortConfig] = useState<SortConfig<'entity'|'section'|'status'|'value'|'deadline'|'score'>>({ key: 'score', direction: 'desc' });
  const loadCentinelTenders = async () => {
    if (!canViewTenders(data.currentProfile)) return;
    setCentinelTenderStatus(`Cargando licitaciones para ${VIGIA_VISIBLE_NAMES.tenders}…`);
    try {
      setCentinelTenderPayload(await api<TenderRadarPayload>('/api/tenders'));
      setCentinelTenderStatus(`Licitaciones cargadas para ${VIGIA_VISIBLE_NAMES.tenders}.`);
    } catch (err) {
      setCentinelTenderStatus(err instanceof Error ? err.message : String(err));
    }
  };
  useEffect(() => { loadCentinelTenders(); }, [data.currentProfile.id]);
  const result = useMemo(() => interpretCentinelQuery(submitted, data, centinelTenderPayload), [submitted, data, centinelTenderPayload]);
  const sortedCentinelOpportunityRows = [...result.rows].sort((a,b) => {
    const value = (o: Opportunity) => centinelOpportunitySortConfig.key === 'client' ? o.company_name : centinelOpportunitySortConfig.key === 'owner' ? (o.owner_name || '') : centinelOpportunitySortConfig.key === 'stage' ? o.stage_order : centinelOpportunitySortConfig.key === 'value' ? Number(o.offer_value || 0) : centinelOpportunitySortConfig.key === 'next' ? (o.next_action_at || '') : Number(daysSince(o.last_interaction_at || o.updated_at || o.created_at) || 0);
    return compareSortValues(value(a), value(b), centinelOpportunitySortConfig.direction);
  });
  const sortedCentinelTenderRows = [...(result.tenderRows || [])].sort((a,b) => {
    const value = (t: PublicTender) => centinelTenderSortConfig.key === 'entity' ? t.entity : centinelTenderSortConfig.key === 'section' ? t.section : centinelTenderSortConfig.key === 'status' ? tenderStatusLabel(t.internal_status) : centinelTenderSortConfig.key === 'value' ? Number(t.value || 0) : centinelTenderSortConfig.key === 'deadline' ? (t.deadline || '') : Number(t.score || 0);
    return compareSortValues(value(a), value(b), centinelTenderSortConfig.direction);
  });
  const sortCentinelOpportunityBy = (key: typeof centinelOpportunitySortConfig.key) => setCentinelOpportunitySortConfig(current => nextSort(current, key));
  const sortCentinelTenderBy = (key: typeof centinelTenderSortConfig.key) => setCentinelTenderSortConfig(current => nextSort(current, key));
  const visibleRows = sortedCentinelOpportunityRows.slice(0, 25);
  const visibleTenderRows = sortedCentinelTenderRows.slice(0, 25);
  const isTenderResult = result.mode === 'tenders';
  const tenderLoadFailed = canViewTenders(data.currentProfile) && !!centinelTenderStatus && !centinelTenderPayload && !centinelTenderStatus.includes('Cargando');
  const tenderStatusText = !canViewTenders(data.currentProfile) ? 'Licitaciones sin permiso' : centinelTenderPayload ? 'Licitaciones cargadas' : centinelTenderStatus || 'Cargando licitaciones…';
  return <section className="stack centinel-dashboard">
    <section className="centinel-topline"><h2>{PSI_AGENT_ROUTER_NAME} — Reportes gerenciales asistidos</h2><p>Módulo en evolución: hoy organiza reportes seguros del CRM; no es un chat de IA abierto.</p></section>
    <section className="centinel-hero">
      <div className="centinel-orb"><span></span><span></span></div>
      <div><span className="eyebrow">{PSI_AGENT_ROUTER_NAME}</span><h2>Selecciona un reporte gerencial</h2><p>Usa los accesos rápidos para revisar pipeline, alertas, metas y licitaciones con una lectura ejecutiva. {PSI_AGENT_ROUTER_NAME} enruta cada consulta al dominio autorizado y opera en modo solo lectura.</p></div>
      <div className="centinel-safe"><strong>Solo lectura</strong><small>Reportes asistidos, sin inteligencia generativa conectada todavía</small></div>
    </section>
    <section className="centinel-query-panel">
      <div className="centinel-assisted-copy"><span className="eyebrow">Reportes disponibles</span><h3>Elige una consulta predefinida</h3><p>Estos botones son la fuente principal por ahora. Mantienen la experiencia honesta mientras conectamos una IA real al CRM.</p></div>
      <div className="centinel-actions">
        <div className="centinel-action-groups">{centinelQuickActionGroups.map(group => <div className="centinel-action-group" key={group.title}><small>{group.title}</small><div>{group.actions.map(action => <button className={`centinel-chip ${submitted === action.prompt ? 'centinel-chip-active' : ''}`} key={action.label} onClick={() => { setQuery(action.prompt); setSubmitted(action.prompt); }}>{action.label}</button>)}</div></div>)}</div>
      </div>
      <details className="centinel-manual-query">
        <summary>Pregunta opcional</summary>
        <label>Escribe una consulta si coincide con un reporte existente</label>
        <textarea className="centinel-textarea" value={query} onChange={e => setQuery(e.target.value)} rows={3} />
        <button onClick={() => setSubmitted(query)}>Generar reporte manual</button>
      </details>
      <div className="centinel-data-status"><span>Estado de datos</span><strong>CRM actualizado</strong><span>·</span><strong>{tenderStatusText}</strong>{tenderLoadFailed && <button className="secondary" onClick={loadCentinelTenders}>Reintentar carga</button>}</div>
    </section>
    <section className="centinel-result">
      <div className="centinel-result-head"><div><span className="eyebrow">Resultado de {PSI_AGENT_ROUTER_NAME}</span><h2>{result.title}</h2><p>{result.summary}</p></div><button className="secondary" onClick={() => go(isTenderResult ? '#/tenders' : '#/alerts')}>{isTenderResult ? 'Abrir radar de licitaciones' : 'Abrir alertas comerciales'}</button></div>
      <div className="centinel-result-grid">{result.cards.map(card => <div className="centinel-result-card" key={card.label}><small>{card.label}</small><strong>{card.value}</strong><span>{card.detail}</span></div>)}</div>
      {result.mode === 'pipeline' && <StageBars summary={data.summary} />}
      {!!result.ownerSummaryRows?.length && <div className="tablewrap centinel-summary-table"><table><thead><tr><th>Comercial</th><th>Oportunidades</th><th>Valor asociado</th><th>Acción sugerida</th></tr></thead><tbody>{result.ownerSummaryRows.map(row => <tr key={row.owner}><td><strong>{row.owner}</strong></td><td>{row.count}</td><td>{fmtMoney(row.value)}</td><td>{row.nextStep}</td></tr>)}</tbody></table></div>}
      {!!result.goalComplianceRows?.length && <div className="tablewrap centinel-summary-table"><table><thead><tr><th>Comercial</th><th>Mes</th><th>Meta</th><th>Ventas aprobadas</th><th>Cumplimiento</th><th>Brecha</th></tr></thead><tbody>{result.goalComplianceRows.map(row => <tr key={`${row.owner}-${row.period}`}><td><strong>{row.owner}</strong></td><td>{row.period}</td><td>{fmtMoney(row.budget)}</td><td>{fmtMoney(row.approved)}</td><td><Badge tone={row.compliance >= 100 ? 'success' : row.compliance >= 80 ? 'amber' : 'danger'}>{row.compliance}%</Badge></td><td>{row.gap ? fmtMoney(row.gap) : 'Superada'}</td></tr>)}</tbody></table></div>}
      {isTenderResult && <div className="tablewrap centinel-result-table"><table><thead><tr><SortableTh label="Entidad" sortKey="entity" sortConfig={centinelTenderSortConfig} onSort={sortCentinelTenderBy}/><SortableTh label="Sección" sortKey="section" sortConfig={centinelTenderSortConfig} onSort={sortCentinelTenderBy}/><SortableTh label="Estado interno" sortKey="status" sortConfig={centinelTenderSortConfig} onSort={sortCentinelTenderBy}/><SortableTh label="Valor" sortKey="value" sortConfig={centinelTenderSortConfig} onSort={sortCentinelTenderBy}/><SortableTh label="Cierre" sortKey="deadline" sortConfig={centinelTenderSortConfig} onSort={sortCentinelTenderBy}/><SortableTh label="Score" sortKey="score" sortConfig={centinelTenderSortConfig} onSort={sortCentinelTenderBy}/></tr></thead><tbody>{visibleTenderRows.map(t => (
        <tr key={t.id} className="clickable" onClick={() => go(tenderDeepLink(t))}><td><strong>{t.entity}</strong><br/><small>{t.ref || t.process_id || t.city || '—'}</small></td><td><Badge tone={t.section === 'hacer' ? 'amber' : t.section === 'prioridad_baja' ? 'blue' : 'blue'}>{t.section === 'hacer' ? 'Hacer hoy' : t.section === 'revisar' ? 'Revisar' : 'Prioridad baja'}</Badge></td><td><Badge tone={tenderStatusTone(t.internal_status)}>{tenderStatusLabel(t.internal_status)}</Badge></td><td>{fmtMoney(t.value)}</td><td>{t.deadline ? fmtDate(t.deadline) : 'Sin fecha'}</td><td>Score {t.score}</td></tr>
      ))}</tbody></table></div>}
      {!isTenderResult && result.mode !== 'goals' && <div className="tablewrap centinel-result-table"><table><thead><tr><SortableTh label="Cliente" sortKey="client" sortConfig={centinelOpportunitySortConfig} onSort={sortCentinelOpportunityBy}/><SortableTh label="Comercial" sortKey="owner" sortConfig={centinelOpportunitySortConfig} onSort={sortCentinelOpportunityBy}/><SortableTh label="Etapa" sortKey="stage" sortConfig={centinelOpportunitySortConfig} onSort={sortCentinelOpportunityBy}/><SortableTh label="Valor" sortKey="value" sortConfig={centinelOpportunitySortConfig} onSort={sortCentinelOpportunityBy}/><SortableTh label="Próxima acción" sortKey="next" sortConfig={centinelOpportunitySortConfig} onSort={sortCentinelOpportunityBy}/><SortableTh label="Días sin seguimiento" sortKey="inactive" sortConfig={centinelOpportunitySortConfig} onSort={sortCentinelOpportunityBy}/></tr></thead><tbody>{visibleRows.map(o => {
        const action = nextActionStatus(o);
        const inactive = daysSince(o.last_interaction_at || o.updated_at || o.created_at);
        return <tr key={o.id} className="clickable" onClick={() => go(`#/detail/${o.id}`)}><td><strong>{o.company_name}</strong><br/><small>{o.sede || o.regional_nombre || '—'}</small></td><td>{o.owner_name || 'Sin comercial'}</td><td><Badge tone={stageTone(o.stage_code)}>{o.stage_name}</Badge></td><td>{fmtMoney(o.offer_value)}</td><td><Badge tone={action.tone}>{action.label}</Badge><br/><small>{o.next_action_at ? fmtDate(o.next_action_at) : action.detail}</small></td><td>{inactive === null ? '—' : `${inactive} día(s)`}</td></tr>;
      })}</tbody></table></div>}
      <p className="muted">Mostrando {isTenderResult ? visibleTenderRows.length : result.mode === 'goals' ? (result.goalComplianceRows || []).length : visibleRows.length} de {isTenderResult ? (result.tenderRows || []).length : result.mode === 'goals' ? (result.goalComplianceRows || []).length : result.rows.length} coincidencias. Click en una fila para abrir el detalle.</p>
    </section>
  </section>;
}

function topGroup(values: string[]) {
  const counts = values.reduce((map, value) => map.set(value, (map.get(value) || 0) + 1), new Map<string, number>());
  const [label, count] = Array.from(counts.entries()).sort((a,b) => b[1] - a[1])[0] || ['—', 0];
  return { label, count };
}


function GoalsCompliance({ data, refresh }: { data: Bootstrap; refresh: () => Promise<void> }) {
  const today = new Date();
  const canEditGoals = canManageGoals(data.currentProfile);
  const goalCommercialProfiles = data.profiles.filter(isCommercialProfile);
  const defaultEditOwnerId = data.currentProfile.role === 'comercial' ? data.currentProfile.id : (goalCommercialProfiles[0]?.id || '');
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth() + 1);
  const [viewOwnerId, setViewOwnerId] = useState(data.currentProfile.role === 'comercial' ? data.currentProfile.id : '');
  const [editYear, setEditYear] = useState(today.getFullYear());
  const [editMonth, setEditMonth] = useState(today.getMonth() + 1);
  const [editOwnerId, setEditOwnerId] = useState(defaultEditOwnerId);
  const [editServiceCode, setEditServiceCode] = useState('seguridad_fisica');
  const [editRegionalNombre, setEditRegionalNombre] = useState('todas');
  const [status, setStatus] = useState('');
  const [complianceSortConfig, setComplianceSortConfig] = useState<SortConfig<'indicator'|'month'|'quarter'|'semester'|'year'>>({ key: 'indicator', direction: 'asc' });
  const editPeriodMonth = `${editYear}-${String(editMonth).padStart(2, '0')}-01`;
  const existing = data.goals.find(g => g.user_id === editOwnerId && String(g.period_month).slice(0, 7) === editPeriodMonth.slice(0, 7) && (g.service_type_code || 'seguridad_fisica') === editServiceCode && (g.regional_nombre || 'todas') === editRegionalNombre);
  const regionalOptions = Array.from(new Set(['todas', ...data.opportunities.map(o => o.regional_nombre || '').filter(Boolean), ...data.goals.map(g => g.regional_nombre || '').filter(Boolean)])).map(value => [value, value === 'todas' ? 'Todas las regionales' : formatRegionalLabel(value)] as [string, string]);
  const [form, setForm] = useState({ sales_budget: '', prospect_target: '', quote_target: '', operational_unit_target: '' });

  useEffect(() => {
    setForm({
      sales_budget: existing ? String(Number(existing.sales_budget || 0)) : '',
      prospect_target: existing ? String(Number(existing.prospect_target || 0)) : '',
      quote_target: existing ? String(Number(existing.quote_target || 0)) : '',
      operational_unit_target: existing ? String(Number(existing.operational_unit_target || 0)) : '',
    });
  }, [existing?.id, editOwnerId, editYear, editMonth, editServiceCode, editRegionalNombre]);

  const viewOwnerName = viewOwnerId ? (data.profiles.find(p => p.id === viewOwnerId)?.full_name || 'Seleccionar asesor') : 'Todos los asesores';
  const editOwnerName = data.profiles.find(p => p.id === editOwnerId)?.full_name || 'Seleccionar asesor';
  const periods = buildCompliancePeriods(viewYear, viewMonth);
  const rows = buildComplianceRows(data, viewOwnerId, periods);
  const missingGoals = goalCommercialProfiles.filter(profile => !data.goals.some(g => g.user_id === profile.id && String(g.period_month).slice(0, 7) === editPeriodMonth.slice(0, 7)));
  const sortedComplianceRows = [...rows].sort((a,b) => {
    const value = (row: typeof rows[number]) => complianceSortConfig.key === 'indicator' ? row.label : Number(row.values[complianceSortConfig.key]?.pct ?? -1);
    return compareSortValues(value(a), value(b), complianceSortConfig.direction);
  });
  const sortComplianceBy = (key: typeof complianceSortConfig.key) => setComplianceSortConfig(current => nextSort(current, key));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('Guardando metas…');
    try {
      await api<SalesGoal>('/api/goals', { method: 'PUT', body: JSON.stringify({
        user_id: editOwnerId,
        period_month: editPeriodMonth,
        service_type_code: editServiceCode,
        regional_nombre: editRegionalNombre,
        operational_unit_target: Number(form.operational_unit_target || 0),
        sales_budget: Number(form.sales_budget || 0),
        prospect_target: Number(form.prospect_target || 0),
        quote_target: Number(form.quote_target || 0),
      }) });
      setStatus('Metas guardadas.');
      await refresh();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err));
    }
  };

  return <section className="stack goals-dashboard">
    <section className="executive-hero goals-hero">
      <div>
        <span className="eyebrow">Metas comerciales</span>
        <h2>Presupuesto, gestión y avance acumulado por asesor</h2>
        <p>{canEditGoals ? 'Cargue las metas de cada asesor y revise su avance en el mismo lugar.' : 'Consulta de tus metas y cumplimiento comercial.'}</p>
      </div>
      <div className="hero-facts">
        <div><small>Vista seleccionada</small><strong>{viewOwnerName}</strong></div>
        <div><small>Periodo de consulta</small><strong>{monthName(viewMonth)} {viewYear}</strong></div>
        <div><small>Metas cargadas</small><strong>{data.goals.length}</strong></div>
      </div>
    </section>

    <Panel title="Filtros de consulta">
      <div className="grid three compact-grid goals-view-filters">
        <label>Año<input type="number" min="2024" max="2035" value={viewYear} onChange={e=>setViewYear(Number(e.target.value || today.getFullYear()))}/></label>
        <label>Mes<Select value={String(viewMonth)} onChange={v=>setViewMonth(Number(v))} options={Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1)])} empty="Mes"/></label>
        <label>Asesor comercial<Select value={viewOwnerId} onChange={setViewOwnerId} options={goalCommercialProfiles.map(p=>[p.id,p.full_name])} empty={canEditGoals ? 'Todos los asesores' : 'Seleccionar asesor'} disabled={!canEditGoals && data.currentProfile.role === 'comercial'}/></label>
      </div>
      <p className="muted">Estos filtros solo cambian la lectura del cumplimiento; no modifican metas guardadas.</p>
    </Panel>

    <Panel title={`Panel de cumplimiento · ${viewOwnerName}`}>
      <div className="compliance-legend"><span className="dot danger"/> Rojo &lt;80% <span className="dot warn"/> Amarillo 80–99% <span className="dot good"/> Verde ≥100%</div>
      <div className="tablewrap compliance-table"><table><thead><tr><SortableTh label="Indicador" sortKey="indicator" sortConfig={complianceSortConfig} onSort={sortComplianceBy}/>{periods.map(p => <SortableTh key={p.key} label={p.label} sortKey={p.key as typeof complianceSortConfig.key} sortConfig={complianceSortConfig} onSort={sortComplianceBy}/>)}</tr></thead><tbody>{sortedComplianceRows.map(row => <tr key={row.label}><td><strong>{row.label}</strong><br/><small>{row.description}</small></td>{periods.map(period => {
        const cell = row.values[period.key];
        return <td key={period.key} className={`compliance-cell ${goalStatusTone(cell.pct)}`}><strong>{formatGoalValue(row.kind, cell.goal)} / {formatGoalValue(row.kind, cell.actual)}</strong><span>{cell.pct === null ? 'Sin meta' : `${cell.pct}%`}</span></td>;
      })}</tr>)}</tbody></table></div>
    </Panel>

    {canEditGoals && <Panel title="Cargar o editar metas">
      <form className="form goals-form" onSubmit={save}>
        <div className="grid three compact-grid">
          <label>Año de la meta<input type="number" min="2024" max="2035" value={editYear} onChange={e=>setEditYear(Number(e.target.value || today.getFullYear()))}/></label>
          <label>Mes de la meta<Select value={String(editMonth)} onChange={v=>setEditMonth(Number(v))} options={Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1)])} empty="Mes"/></label>
          <label>Asesor a configurar<Select value={editOwnerId} onChange={setEditOwnerId} options={goalCommercialProfiles.map(p=>[p.id,p.full_name])} empty="Seleccionar asesor"/></label>
          <label>Servicio / producto de la meta<Select value={editServiceCode} onChange={setEditServiceCode} options={data.services.map(s=>[s.code,s.name])} empty="Producto / servicio"/></label>
          <label>Regional de la meta<Select value={editRegionalNombre} onChange={setEditRegionalNombre} options={regionalOptions} empty="Regional"/></label>
        </div>
        <p className="muted"><strong>{existing ? 'Editando meta existente' : 'Nueva meta'}</strong> para {editOwnerName} · {monthName(editMonth)} {editYear}.</p>
        <label>Presupuesto aprobado / ventas<input type="number" min="0" value={form.sales_budget} onChange={e=>setForm({...form, sales_budget:e.target.value})} placeholder="Ej: 250000000"/></label>
        <label>Cantidad unidades / puestos 24H<input type="number" min="0" value={form.operational_unit_target} onChange={e=>setForm({...form, operational_unit_target:e.target.value})} placeholder="Ej: 6"/></label>
        <label>Prospectos nuevos<input type="number" min="0" value={form.prospect_target} onChange={e=>setForm({...form, prospect_target:e.target.value})} placeholder="Ej: 20"/></label>
        <label>Propuestas / cotizaciones<input type="number" min="0" value={form.quote_target} onChange={e=>setForm({...form, quote_target:e.target.value})} placeholder="Ej: 12"/></label>
        <div className="formactions"><button disabled={!editOwnerId}>Guardar metas</button>{status && <span>{status}</span>}</div>
        <p className="muted">Metas pendientes de cargar para {monthName(editMonth)} {editYear}: <strong>{missingGoals.length}</strong>{missingGoals.length ? ` · ${missingGoals.slice(0, 4).map(p => p.full_name).join(', ')}${missingGoals.length > 4 ? '…' : ''}` : ''}</p>
      </form>
    </Panel>}
  </section>;
}

type CompliancePeriod = { key: string; label: string; months: string[] };
type ComplianceCell = { goal: number; actual: number; pct: number | null };

function buildCompliancePeriods(year: number, month: number): CompliancePeriod[] {
  const monthKey = (m: number) => `${year}-${String(m).padStart(2, '0')}`;
  const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
  const semesterStart = month <= 6 ? 1 : 7;
  const range = (start: number) => Array.from({ length: month - start + 1 }, (_, i) => monthKey(start + i));
  return [
    { key: 'month', label: 'Mes Actual (Meta / Real / %)', months: [monthKey(month)] },
    { key: 'quarter', label: 'Trimestre acumulado (Meta / Real / %)', months: range(quarterStart) },
    { key: 'semester', label: 'Semestre acumulado (Meta / Real / %)', months: range(semesterStart) },
    { key: 'year', label: 'Año acumulado (Meta / Real / %)', months: range(1) },
  ];
}

function buildComplianceRows(data: Bootstrap, ownerId: string, periods: CompliancePeriod[]) {
  const rows = [
    { label: 'Presupuesto aprobado', description: 'Ventas ganadas contra presupuesto comercial.', kind: 'money' as const, goalField: 'sales_budget' as const, actualField: 'ventas_aprobadas' as const },
    { label: 'Prospectos nuevos', description: 'Clientes u oportunidades nuevas en etapa prospecto.', kind: 'count' as const, goalField: 'prospect_target' as const, actualField: 'prospectos' as const },
    { label: 'Propuestas / cotizaciones', description: 'Ofertas presentadas o etapas posteriores.', kind: 'count' as const, goalField: 'quote_target' as const, actualField: 'cotizaciones' as const },
  ];
  const ownerName = data.profiles.find(p => p.id === ownerId)?.full_name || '';
  return rows.map(row => ({ ...row, values: Object.fromEntries(periods.map(period => {
    const goal = data.goals
      .filter(g => (!ownerId || g.user_id === ownerId) && period.months.includes(String(g.period_month).slice(0, 7)))
      .reduce((sum, g) => sum + Number(g[row.goalField] || 0), 0);
    const actual = data.monthlyKpis
      .filter(k => period.months.includes(String(k.period_month).slice(0, 7)))
      .filter(k => !ownerId || (k.owner_id ? k.owner_id === ownerId : ownerName === (k.owner_name || '')))
      .reduce((sum, k) => sum + Number(k[row.actualField] || 0), 0);
    const pct = goal > 0 ? Math.round((actual / goal) * 100) : null;
    return [period.key, { goal, actual, pct } as ComplianceCell];
  })) }));
}

function goalStatusTone(pct: number | null) {
  if (pct === null) return 'empty';
  if (pct < 80) return 'danger';
  if (pct < 100) return 'warn';
  return 'good';
}
function formatGoalValue(kind: 'money' | 'count', value: number) { return kind === 'money' ? fmtMoneyCompact(value) : String(Math.round(value)); }
function monthName(month: number) {
  const name = new Date(2026, month - 1, 1).toLocaleDateString('es-CO', { month: 'long' });
  return name.charAt(0).toUpperCase() + name.slice(1);
}


// Usuarios y permisos por pestañas (Juan Botero, 2026-10-15): se marcan las pestañas del menú que la persona abre y las
// opciones dentro de ellas. El rol, los permisos y las áreas se calculan con profile-tabs.js; el servidor valida igual.
/** WhatsApp del perfil en formato internacional (E.164). Vacío → null; 10 dígitos que empiezan por 3 → celular de Colombia (+57); inválido → undefined. */
export function normalizarWhatsapp(valor: string): string | null | undefined {
  const limpio = valor.replace(/[\s().-]/g, '');
  if (!limpio) return null;
  const numero = /^3\d{9}$/.test(limpio) ? `+57${limpio}` : /^57\d{10}$/.test(limpio) ? `+${limpio}` : limpio;
  return /^\+[1-9]\d{7,14}$/.test(numero) ? numero : undefined;
}
type UserForm = { full_name: string; microsoft_email: string; whatsapp_phone: string; active: boolean; password: string; send_invite: boolean; access: TabsAccess; ai_usage_profile: string | null; legacy_role: string | null; existing_areas: AccessAssignment[]; prog_rol: string; prog_ciudad: string };
const LEGACY_ROLE_NOTE: Record<string, string> = { director: 'Directivo', junta: 'Junta', colaborador: 'Colaborador' };
function UsersAdmin({ currentProfile }: { currentProfile: Profile }) {
  const [users, setUsers] = useState<Profile[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [status, setStatus] = useState('');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const editFormRef = useRef<HTMLDivElement | null>(null);
  const emptyUserForm: UserForm = { full_name: '', microsoft_email: '', whatsapp_phone: '', active: true, password: '', send_invite: true, access: { ...EMPTY_TABS_ACCESS, tabs: [] }, ai_usage_profile: null, legacy_role: null, existing_areas: [], prog_rol: '', prog_ciudad: '' };
  // "Perfil de uso de IA": perfiles no archivados de la Plataforma de Agentes. Si la plataforma no responde, el campo se
  // deshabilita y no se envía (el servidor conserva el valor guardado).
  const [aiProfiles, setAiProfiles] = useState<{ status: 'loading' | 'ready' | 'error'; profiles: AiUsageProfileOption[] }>({ status: 'loading', profiles: [] });
  // Estado en Programación: qué hace la persona y en qué ciudad. Se asigna aquí (Juan, 2026-11-21).
  const [progAccess, setProgAccess] = useState<ProgramacionAccessState>({ status: 'loading', ciudades: [], byProfile: {} });
  const [form, setForm] = useState<UserForm>(emptyUserForm);
  const [usersSortConfig, setUsersSortConfig] = useState<SortConfig<'name'|'email'|'tabs'|'seen'|'status'>>({ key: 'name', direction: 'asc' });
  const load = async () => {
    setCatalogStatus('loading');
    try {
      api<{ profiles: AiUsageProfileOption[] }>('/api/platform/ai-usage-profiles')
        .then(result => setAiProfiles({ status: 'ready', profiles: Array.isArray(result?.profiles) ? result.profiles : [] }))
        .catch(() => setAiProfiles({ status: 'error', profiles: [] }));
      api<{ ciudades: { id: string; nombre: string }[]; accesos: (ProgramacionAccessValue & { profile_id: string; activo: boolean })[] }>('/api/programacion-access')
        .then(result => setProgAccess({ status: 'ready', ciudades: Array.isArray(result?.ciudades) ? result.ciudades : [], byProfile: Object.fromEntries((Array.isArray(result?.accesos) ? result.accesos : []).filter(item => item.activo).map(item => [item.profile_id, { rol: item.rol, ciudad_id: item.ciudad_id ?? null }])) }))
        .catch(() => setProgAccess({ status: 'error', ciudades: [], byProfile: {} }));
      const [nextUsers] = await Promise.all([api<Profile[]>('/api/users'), api<AccessCatalog>('/api/access-catalog')]);
      setUsers(nextUsers);
      setCatalogStatus('ready');
    } catch (error) {
      setCatalogStatus('error');
      throw error;
    }
  };
  const access = form.access;
  const has = (tab: ProfileTabCode) => access.tabs.includes(tab);
  const setAccess = (patch: Partial<TabsAccess>) => setForm(current => ({ ...current, access: { ...current.access, ...patch } }));
  const toggleTab = (tab: ProfileTabCode, checked: boolean) => setForm(current => {
    const tabs = checked ? [...new Set([...current.access.tabs, tab])] : current.access.tabs.filter(item => item !== tab);
    return { ...current, access: { ...current.access, tabs } };
  });
  const applyTemplate = (code: string) => { const next = templateAccess(code); if (next) setForm(current => ({ ...current, access: next })); };
  let derived: DerivedAccess | null = null;
  let derivedError = '';
  try { derived = accessFromTabs(access, form.existing_areas); } catch (error) { derivedError = error instanceof Error ? error.message : String(error); }
  const programacionLabel = (user: Profile) => {
    if (!user.permissions?.includes(PROGRAMACION_PERMISSION)) return '—';
    const value = progAccess.byProfile[user.id];
    if (!value) return progAccess.status === 'ready' ? 'Pendiente: falta rol y ciudad' : 'Sí';
    const rol = PROGRAMACION_ROLE_LABELS[value.rol] || value.rol;
    const ciudad = value.ciudad_id ? (progAccess.ciudades.find(item => item.id === value.ciudad_id)?.nombre || value.ciudad_id) : 'todas las ciudades';
    return `${rol} · ${ciudad}`;
  };
  const tabsLabel = (user: Profile) => { const names = tabsSummary(tabsFromProfile(user)); const readOnly = isReadOnlyRole(user.role) || user.role === 'junta'; return (names.length ? names.join(', ') : 'Ninguna') + (readOnly ? ' · solo consulta' : ''); };
  const seenLabel = (user: Profile) => user.last_seen_at ? formatDateOnly(user.last_seen_at.slice(0, 10)) : 'Nunca';
  const sortedUsers = [...users].sort((a,b) => {
    const value = (u: Profile) => usersSortConfig.key === 'name' ? u.full_name : usersSortConfig.key === 'email' ? u.microsoft_email : usersSortConfig.key === 'tabs' ? tabsLabel(u) : usersSortConfig.key === 'seen' ? (u.last_seen_at || '') : (u.active ? 'Activo' : 'Inactivo');
    return compareSortValues(value(a), value(b), usersSortConfig.direction);
  });
  const sortUsersBy = (key: typeof usersSortConfig.key) => setUsersSortConfig(current => nextSort(current, key));
  useEffect(() => { if (canManageUsers(currentProfile)) load().catch(e => setStatus(e instanceof Error ? e.message : String(e))); }, [currentProfile.id]);
  if (!canManageUsers(currentProfile)) return <div className="error">No tiene autorización para administrar usuarios.</div>;
  const startEdit = (user: Profile) => { setEditingUserId(user.id); setForm({ full_name: user.full_name, microsoft_email: user.microsoft_email, whatsapp_phone: user.whatsapp_phone ?? '', active: user.active, password: '', send_invite: false, access: tabsFromProfile(user), ai_usage_profile: user.ai_usage_profile ?? null, legacy_role: LEGACY_ROLE_NOTE[user.role] ? user.role : null, existing_areas: user.areas || [], prog_rol: progAccess.byProfile[user.id]?.rol ?? '', prog_ciudad: progAccess.byProfile[user.id]?.ciudad_id ?? '' }); setStatus('Editando usuario existente. Marca el envío de correo si debe definir o restablecer su acceso.'); window.setTimeout(() => editFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); };
  const cancelEdit = () => { setEditingUserId(null); setForm(emptyUserForm); setStatus(''); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catalogStatus !== 'ready') { setStatus('El catálogo de acceso no está disponible. Espera a que cargue o actualiza la página.'); return; }
    if (!derived) { setStatus(derivedError || 'Revise las pestañas marcadas.'); return; }
    const whatsapp = normalizarWhatsapp(form.whatsapp_phone);
    if (whatsapp === undefined) { setStatus('El número de WhatsApp no es válido. Escríbalo con indicativo, por ejemplo +57 300 123 4567.'); return; }
    setStatus(editingUserId ? 'Actualizando usuario…' : 'Creando usuario…');
    try {
      const payload = {
        full_name: form.full_name, microsoft_email: form.microsoft_email, whatsapp_phone: whatsapp, active: form.active, password: form.password, send_invite: form.send_invite,
        role: derived.role, areas: derived.areas, permissions: derived.permissions,
        can_edit_customer_segment: derived.can_edit_customer_segment, can_own_opportunities: derived.can_own_opportunities,
        ...(aiProfiles.status === 'ready' ? { ai_usage_profile: form.ai_usage_profile ?? null } : {}),
      };
      const saved = await api<(Profile & { invited?: boolean; access_link?: string | null; auth_warning?: string | null; ai_usage_profile_warning?: string | null })>(editingUserId ? `/api/users?id=${encodeURIComponent(editingUserId)}` : '/api/users', { method: editingUserId ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      const wasEditing = !!editingUserId;
      // Rol y ciudad en Programación (Juan, 2026-11-21): después de guardar el usuario, porque dar_acceso exige que exista.
      let progWarning = '';
      if (form.access.tabs.includes('programacion') && form.prog_rol) {
        try {
          await api('/api/programacion-access', { method: 'PUT', body: JSON.stringify({ correo: form.microsoft_email, rol: form.prog_rol, ciudad_id: form.prog_rol === 'admin' ? null : form.prog_ciudad || null, activo: form.active }) });
        } catch (err) { progWarning = ` Programación: ${err instanceof Error ? err.message : String(err)}`; }
      }
      setForm(emptyUserForm); setEditingUserId(null); await load();
      const mailStatus = saved.access_link ? ` Si el correo no llega, comparte este enlace de acceso: ${saved.access_link}` : (saved.invited ? ' Correo de acceso enviado.' : '');
      const warning = `${saved.auth_warning ? ` ${saved.auth_warning}` : ''}${saved.ai_usage_profile_warning ? ` ${saved.ai_usage_profile_warning}` : ''}${progWarning}`;
      setStatus(wasEditing ? `Usuario actualizado.${mailStatus}${warning}` : `Usuario guardado.${mailStatus}${warning}`);
    } catch (err) { setStatus(err instanceof Error ? err.message : String(err)); }
  };
  const tabBox = (tab: ProfileTabCode, label: string, disabled = false) => <label className="checkline"><input type="checkbox" disabled={disabled} checked={has(tab)} onChange={e => toggleTab(tab, e.target.checked)}/> {label}</label>;
  const readOnly = access.read_only;
  const menuSummary = derived ? tabsSummary(derived.access) : [];
  return <section className="stack">
    <section className="executive-hero"><div><span className="eyebrow">Administración</span><h2>Quién entra y qué puede abrir</h2><p>Marque las pestañas del menú que la persona puede abrir. Lo que no marque no le aparece.</p></div><div className="hero-facts"><div><small>Personas</small><strong>{users.length}</strong></div><div><small>Activas</small><strong>{users.filter(user => user.active).length}</strong></div></div></section>
    <div ref={editFormRef} className="users-edit-anchor"><Panel title={editingUserId ? `Editar usuario · ${form.full_name || form.microsoft_email}` : 'Crear usuario'}><form className="form gridform" onSubmit={submit}>
      <label>Nombre completo<input required value={form.full_name} onChange={e=>setForm({...form, full_name:e.target.value})}/></label><label>Correo electrónico<input type="email" required disabled={Boolean(editingUserId)} title={editingUserId ? 'El correo identifica de forma inmutable al usuario; cree un perfil nuevo para otra identidad.' : undefined} value={form.microsoft_email} onChange={e=>setForm({...form, microsoft_email:e.target.value})}/></label>
      <label>WhatsApp<input type="tel" inputMode="tel" placeholder="+57 300 123 4567" value={form.whatsapp_phone} onChange={e=>setForm({...form, whatsapp_phone:e.target.value})}/><small>Opcional. Celular con indicativo del país; si es de Colombia basta con los 10 dígitos.</small></label>
      <label className="wide">Empezar desde una plantilla<select value="" onChange={e => { applyTemplate(e.target.value); }}><option value="">Elegir plantilla (opcional)…</option>{PROFILE_TEMPLATES.map(template => <option key={template.code} value={template.code}>{template.label}</option>)}</select><small className="muted">La plantilla solo marca casillas; después puede ajustarlas.</small></label>
      {form.legacy_role && <p className="muted wide">Esta persona tiene un perfil antiguo ({LEGACY_ROLE_NOTE[form.legacy_role]}). Al guardar queda exactamente con lo que esté marcado abajo.</p>}
      <fieldset className="access-scope wide"><legend>Pestañas que puede abrir</legend><p>Al marcar una pestaña con opciones, estas aparecen debajo.</p>{catalogStatus === 'loading' && <p className="muted">Cargando catálogo de accesos…</p>}{catalogStatus === 'error' && <p className="error">No fue posible cargar el catálogo de accesos. Actualiza la página antes de guardar.</p>}<div className="access-scope-grid">
        <fieldset className="access-area-card"><legend>Gerencia</legend>{tabBox('torre', 'Torre de Control')}
          {has('torre') && !readOnly && <div className="access-subarea">
            <label className="checkline"><input type="checkbox" checked={access.model_quoter} onChange={e => setAccess({ model_quoter: e.target.checked })}/> Cotizador de modelos de servicio: precios, costos y márgenes de clientes</label>
          </div>}
        </fieldset>
        <fieldset className="access-area-card"><legend>Comercial</legend>
          {tabBox('dashboard', 'Dashboard')}
          {tabBox('oportunidades', 'Oportunidades')}
          {has('oportunidades') && <div className="access-subarea">
            <label className="checkline"><input type="radio" name="opportunity_scope" disabled={readOnly} checked={access.opportunity_scope === 'propias' && !readOnly} onChange={() => setAccess({ opportunity_scope: 'propias' })}/> Ve solo las suyas (con Mi día)</label>
            <label className="checkline"><input type="radio" name="opportunity_scope" checked={access.opportunity_scope === 'todas' || readOnly} onChange={() => setAccess({ opportunity_scope: 'todas' })}/> Ve todas las de la empresa</label>
            {access.opportunity_scope === 'todas' && !readOnly && <label className="checkline"><input type="checkbox" checked={access.owns_opportunities} onChange={e => setAccess({ owns_opportunities: e.target.checked })}/> También vende: puede tener oportunidades a su nombre</label>}
            {!readOnly && <label className="checkline"><input type="checkbox" checked={access.copilot} onChange={e => setAccess({ copilot: e.target.checked })}/> Vig-IA Comercial · Próximo seguimiento</label>}
            {!readOnly && <label className="checkline"><input type="checkbox" checked={access.edit_segment} onChange={e => setAccess({ edit_segment: e.target.checked })}/> Puede cambiar Cliente Nuevo / Cliente Actual</label>}
            {!readOnly && <label className="checkline"><input type="checkbox" checked={access.delete_opportunities} onChange={e => setAccess({ delete_opportunities: e.target.checked })}/> Aprueba eliminar oportunidades</label>}
          </div>}
          {tabBox('metas', 'Cargar metas', readOnly)}
        </fieldset>
        <fieldset className="access-area-card"><legend>Licitaciones</legend>
          {tabBox('licitaciones', 'Licitaciones (Radar, Seguimiento y Oportunidades)')}
          {has('licitaciones') && !readOnly && <div className="access-subarea">
            <label className="checkline"><input type="checkbox" checked={access.tender_custody} onChange={e => setAccess({ tender_custody: e.target.checked })}/> Custodia: convierte detecciones y aprueba reglas</label>
            <label className="checkline"><input type="checkbox" checked={access.tender_company} onChange={e => setAccess({ tender_company: e.target.checked })}/> Mantiene la información de la empresa</label>
            <label className="checkline"><input type="checkbox" checked={access.tender_lessons} onChange={e => setAccess({ tender_lessons: e.target.checked })}/> Lecciones: aprueba y retira las lecciones de la empresa</label>
          </div>}
        </fieldset>
        <fieldset className="access-area-card"><legend>Seguridad</legend>
          {tabBox('estudios', 'Estudios de seguridad', readOnly)}
          <small className="muted">Registra estudios de seguridad física: zonas, riesgos, controles, fotos y plan de acción.</small>
          {has('estudios') && !readOnly && <div className="access-subarea">
            <label className="checkline"><input type="checkbox" checked={access.study_review} onChange={e => setAccess({ study_review: e.target.checked })}/> Revisa estudios: devuelve con observaciones o los da por revisados</label>
            <label className="checkline"><input type="checkbox" checked={access.study_approve} onChange={e => setAccess({ study_approve: e.target.checked })}/> Aprueba estudios y los puede reabrir</label>
            <small className="muted">Nadie revisa ni aprueba un estudio que preparó.</small>
          </div>}
        </fieldset>
        <fieldset className="access-area-card"><legend>Programación</legend>
          {tabBox('programacion', 'Programación de turnos')}
          {has('programacion') && progAccess.status === 'ready' && <div className="access-subarea">
            <label>Qué hace<select value={form.prog_rol} onChange={e => setForm({ ...form, prog_rol: e.target.value })}>
              <option value="">Sin asignar</option>
              {Object.entries(PROGRAMACION_ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            {form.prog_rol !== 'admin' && <label>Ciudad<select value={form.prog_ciudad} onChange={e => setForm({ ...form, prog_ciudad: e.target.value })}>
              <option value="">Escoja la ciudad</option>
              {progAccess.ciudades.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select></label>}
          </div>}
          <small className="muted">Da la entrada y define qué hace la persona en Programación y en qué ciudad. El administrador ve todas las ciudades.</small>
        </fieldset>
        <fieldset className="access-area-card"><legend>IT · Administración</legend>{tabBox('usuarios', 'Usuarios y permisos · Agentes', readOnly)}<small className="muted">Administra el SIIO: da accesos a otras personas.</small></fieldset>
      </div></fieldset>
      <label className="checkline wide"><input type="checkbox" checked={readOnly} onChange={e => setAccess(e.target.checked ? { read_only: true, tabs: access.tabs.filter(tab => tab !== 'metas' && tab !== 'estudios' && tab !== 'usuarios'), copilot: false, edit_segment: false, delete_opportunities: false, tender_custody: false, tender_company: false, tender_lessons: false, study_review: false, study_approve: false, model_quoter: false, owns_opportunities: false, opportunity_scope: 'todas' } : { read_only: false })}/> Solo consulta: ve, pero no cambia nada</label>
      <label>Perfil de uso de IA<select value={form.ai_usage_profile || ''} disabled={aiProfiles.status !== 'ready'} onChange={e=>setForm({...form, ai_usage_profile: e.target.value || null})}><option value="">Sin perfil</option>{form.ai_usage_profile && !aiProfiles.profiles.some(profile => profile.profile_id === form.ai_usage_profile) && <option value={form.ai_usage_profile}>{aiProfiles.status === 'ready' ? `${form.ai_usage_profile} (archivado o inexistente)` : form.ai_usage_profile}</option>}{aiProfiles.profiles.map(profile => <option key={profile.profile_id} value={profile.profile_id}>{profile.display_name}</option>)}</select><small className="muted">{aiProfiles.status === 'error' ? 'La plataforma de agentes no responde: el campo queda deshabilitado y se conserva el perfil guardado.' : aiProfiles.status === 'loading' ? 'Cargando perfiles de uso…' : 'Define el cupo de IA por persona. Los perfiles se crean en IT → Agentes → Perfiles de uso.'}</small></label>
      <label>Estado<Select value={form.active ? 'true' : 'false'} onChange={v=>setForm({...form, active:v==='true'})} options={[['true','Activo'],['false','Inactivo']]} empty="Estado"/></label>
      {!editingUserId && <label>Clave temporal<input type="password" minLength={8} value={form.password} onChange={e=>setForm({...form, password:e.target.value})} placeholder={form.send_invite ? 'Opcional si envías correo' : 'Mínimo 8 caracteres'}/></label>}
      <label className="checkline"><input type="checkbox" checked={form.send_invite} onChange={e=>setForm({...form, send_invite:e.target.checked})}/> {editingUserId ? 'Enviar correo seguro para definir o restablecer acceso' : 'Enviar correo de invitación para activar el acceso'}</label>
      <aside className="access-permission wide"><strong>Verá en su menú</strong><small>{derivedError || (menuSummary.length ? menuSummary.join(' · ') : 'Ninguna pestaña')}{readOnly ? ' — solo consulta' : ''}</small></aside>
      <div className="formactions"><button disabled={catalogStatus !== 'ready'}>{editingUserId ? 'Actualizar usuario' : 'Guardar usuario'}</button>{editingUserId && <button type="button" className="secondary" onClick={cancelEdit}>Cancelar edición</button>}{status && <span>{status}</span>}</div>
    </form></Panel></div>
    <Panel title="Personas"><div className="tablewrap"><table><thead><tr><SortableTh label="Nombre" sortKey="name" sortConfig={usersSortConfig} onSort={sortUsersBy}/><SortableTh label="Correo" sortKey="email" sortConfig={usersSortConfig} onSort={sortUsersBy}/><SortableTh label="Pestañas" sortKey="tabs" sortConfig={usersSortConfig} onSort={sortUsersBy}/><th>Programación</th><SortableTh label="Último ingreso" sortKey="seen" sortConfig={usersSortConfig} onSort={sortUsersBy}/><SortableTh label="Estado" sortKey="status" sortConfig={usersSortConfig} onSort={sortUsersBy}/><th>Acciones</th></tr></thead><tbody>{sortedUsers.map(p => <tr key={p.id}><td><strong>{p.full_name}</strong></td><td>{p.microsoft_email}{p.whatsapp_phone ? <div className="muted">WhatsApp {p.whatsapp_phone}</div> : null}</td><td>{tabsLabel(p)}</td><td>{programacionLabel(p)}</td><td>{seenLabel(p)}</td><td>{p.active ? 'Activo' : 'Inactivo'}</td><td><button type="button" className="secondary" onClick={() => startEdit(p)}>Editar</button></td></tr>)}</tbody></table></div></Panel>
  </section>;
}

// La SIIO instalable (2026-12-03): el aviso de instalación del navegador se escucha desde el arranque.
escucharInstalacion();
createRoot(document.getElementById('root')!).render(<><App /><AvisoActualizacion /></>);
