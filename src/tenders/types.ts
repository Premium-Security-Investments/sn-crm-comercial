import type { ReactNode } from 'react';

export type TenderModuleView = 'radar' | 'seguimiento' | 'oportunidades' | 'configuracion' | 'lecciones' | 'aliados' | 'requisitos';
export type TenderLessonStatus = 'propuesta' | 'activa' | 'retirada' | 'descartada';
export type TenderLesson = {
  id: string; code: string; version: number; status: TenderLessonStatus; statement: string; rationale: string | null;
  how_to_apply: string | null; category: string; source_kind: string; source_ref: string | null; opportunity_id: string | null;
  proposed_by_model: boolean; reason: string | null; created_at: string; proposed_at: string;
  proposed_by_name: string | null; decided_by_name: string | null;
};
export type TenderRequest = <T>(path: string, options?: RequestInit) => Promise<T>;
export type TenderSection = 'hacer' | 'revisar' | 'prioridad_baja';
export type TenderInternalStatus = 'nueva' | 'en_revision' | 'convertida_oportunidad' | 'descartada';
export type TenderDeadlineFilter = 'todas' | '0_7' | '8_15' | '16_30' | 'vencida' | 'sin_fecha';
export type TenderValueFilter = 'todas' | 'sin_valor' | 'lt_50m' | '50m_500m' | '500m_plus' | '1000m_plus';
export type TenderScoreFilter = 'todas' | 'alto' | 'medio' | 'por_validar' | 'bajo';
export type TenderFitBand = 'alto' | 'medio' | 'por_validar' | 'bajo';
export type TenderFitConfidence = 'alta' | 'media' | 'baja';
export type TenderFitParticipationHint = 'directa' | 'alianza_probable' | 'por_definir';
export type TenderFitReason = { axis: string; points: number; code: string; detail: string; source: string; critical?: boolean; impact_priority?: number };
export type TenderFitDataGap = { gap_id: string; field: string; severity: 'critical' | 'noncritical'; detail: string; source: string; impact_priority?: number };
export type TenderFitFeedback = { mode: 'evidence_only'; applied_points: 0; policy: 'human_reviewed_version_only' };
export type TenderFitProjection = {
  policy_version: string; score: number; band: TenderFitBand; confidence: TenderFitConfidence;
  participation_hint: TenderFitParticipationHint; reasons: TenderFitReason[]; data_gaps: TenderFitDataGap[];
  feedback: TenderFitFeedback; evaluated_at: string;
};
export type TenderSortKey = 'deadline' | 'value' | 'score' | 'entity' | 'source';
export type TenderRegionKey = 'todas' | 'bog_cundinamarca' | 'med_antioquia' | 'eje_cafetero' | 'cali_valle' | 'costa_caribe' | 'santanderes' | 'sur_occidente' | 'otros';
export type TenderTrackingStatus = 'pendiente_revision' | 'analizando' | 'esperando_informacion' | 'listo_para_decision' | 'bloqueado';

export type PublicTender = {
  id: string; stable_key?: string; source: string; section: TenderSection; internal_status?: TenderInternalStatus;
  converted_opportunity_id?: string | null; tracking_updated_at?: string | null; reviewed_at?: string | null; reviewed_by?: string | null;
  tracking_owner_id?: string | null; tracking_status?: TenderTrackingStatus | null; tracking_next_action?: string | null;
  tracking_due_at?: string | null; tracking_blocker?: string | null; tracking_last_note?: string | null; tracking_started_at?: string | null;
  detected_at?: string | null; last_seen_at?: string | null; entity: string; dept?: string; city?: string;
  ref?: string; process_id?: string; title: string; desc?: string; value: number; status?: string;
  category?: string; published?: string | null; deadline?: string | null; window?: string; days?: number | null;
  score: number; reasons: string[]; risks: string[]; url?: string; fit?: TenderFitProjection;
  // Radar Corte 1 — continuidad de fase sucesora SECOP (derivado del raw jsonb persistido, nunca el
  // propio raw). `known_phases` sólo se presenta en la tarjeta cuando tiene más de una fase.
  // `identity_review_required` marca una identidad ambigua (empate de fase/plazo) que debe
  // quedar fuera del flujo normal de conversión hasta revisión humana.
  known_phases?: string[]; identity_review_required?: boolean;
};
export type TenderTrackingUpdate = { id: string; tracking_owner_id: string; tracking_status: TenderTrackingStatus; tracking_next_action?: string | null; tracking_due_at?: string | null; tracking_blocker?: string | null; note?: string | null; expected_tracking_updated_at: string | null };
export type TenderTrackingEvent = { id: string; tender_id: string; event_type: string; actor_kind?: 'human' | 'system' | 'agent' | null; note?: string | null; from_status?: string | null; to_status?: string | null; assigned_to?: string | null; next_action?: string | null; due_at?: string | null; blocker?: string | null; created_by?: string | null; source_ref_type?: string | null; source_ref_id?: string | null; metadata?: Record<string, unknown> | null; created_at: string };
export type TenderTrackingEventsPage = { events: TenderTrackingEvent[]; next_cursor: string | null };
export type TenderSourceDiagnostic = { source: string; status: 'ok' | 'error' | string; count?: number; message?: string };
export type TenderRadarPayload = { generatedAt: string; source?: string; diagnostics?: TenderSourceDiagnostic[]; totals: { all: number; hacer: number; revisar: number; prioridadBaja: number; highValue: number; urgent: number; enRevision?: number; convertidas?: number; descartadas?: number; fit?: { alto: number; medio: number; porValidar: number; bajo: number; sinDatos: number } }; tenders: PublicTender[] };
export type TenderRadarFilters = { query: string; source: string; region: TenderRegionKey; deadline: TenderDeadlineFilter; value: TenderValueFilter; score: TenderScoreFilter; section: TenderSection | 'todas'; internalStatus: TenderInternalStatus | 'todas' };
// Radar Corte 2 (mitad UI) — recibo de corrida de sólo lectura (ver agt002-radar-run-receipt.js).
// Espejo exacto del contrato del servidor: nunca se construye en el cliente, sólo se presenta.
export type TenderRadarRunReceiptStatus = 'complete' | 'partial' | 'failed';
export type TenderRadarRunReceiptSource = {
  name: string; attempted: boolean; succeeded: boolean;
  status?: 'ok' | 'partial' | 'error';
  pages_read: number; records_read: number; candidates_found: number; error: string | null;
};
export type TenderRadarRunReceipt = {
  schema_version: string; run_id: string; started_at: string; finished_at: string;
  status: TenderRadarRunReceiptStatus;
  sources_attempted: string[]; sources_succeeded: string[]; sources_failed: string[];
  sources: TenderRadarRunReceiptSource[];
  totals: { pages_read: number; records_read: number; candidates_found: number };
  fatal_error: string | null;
  absence_notice: string | null;
};
export type TenderRadarRunReceiptLatestPayload = { run_receipt: TenderRadarRunReceipt | null };
export type TenderRadarRunReceiptHistoryPayload = { run_receipts: TenderRadarRunReceipt[] };
// Radar Corte 3 (mitad UI) — delta de sólo lectura entre las dos corridas persistidas más
// recientes (ver agt002-radar-run-delta.js). Espejo exacto del contrato del servidor; nunca se
// construye en el cliente, sólo se presenta.
export type TenderRadarRunDeltaCategory = 'new' | 'deadline_changed' | 'fit_changed' | 'expired' | 'source_recovered' | 'source_degraded';
export type TenderRadarRunDeltaRunSummary = { run_id: string; finished_at: string; status: TenderRadarRunReceiptStatus };
export type TenderRadarRunDeltaChange = {
  category: TenderRadarRunDeltaCategory;
  label: string;
  stable_key?: string;
  source: string;
  title?: string;
  before?: string | null;
  after?: string | null;
  reason?: string | null;
  deadline?: string | null;
  still_listed?: boolean;
};
export type TenderRadarRunDelta = {
  run: TenderRadarRunDeltaRunSummary;
  previous_run: TenderRadarRunDeltaRunSummary | null;
  baseline_available: boolean;
  counts: Record<TenderRadarRunDeltaCategory, number>;
  changes: TenderRadarRunDeltaChange[];
};
export type TenderRadarRunDeltaPayload = { delta: TenderRadarRunDelta | null };
export type TenderDocumentImportStatus = 'analisis_generado' | 'documentos_cargados' | 'fallo_importacion' | 'pendiente_documentos' | 'no_aplica' | 'error';
export type TenderConversionResult = { id: string; duplicate: boolean; document_import_status: TenderDocumentImportStatus; document_import_error: string | null };
export type TenderDocumentRefreshResult = { new_count: number; updated_count: number; unchanged_count: number; failed_count: number; analysis_generated: boolean };
export type TenderProcessingStatus = { job_id: string | null; superseded: boolean; idempotency_key: string | null; status: string; current_step: string | null; counts: { discovered: number; processed: number; imported: number; unchanged: number; failed: number }; failed_items: Array<{ id: string; name: string; status: 'failed_retryable' | 'failed_terminal'; last_error_code?: string | null; last_error_message?: string | null }>; snapshot_id: string | null; analysis_run_id: string | null; last_error_code: string | null; last_error_message: string | null; updated_at: string | null };
export type TenderSearchProfile = { id: string; name: string; description?: string | null; region_key: TenderRegionKey; source_filter: string; section_filter: TenderSection | 'todas'; internal_status_filter: TenderInternalStatus | 'todas'; deadline_filter: TenderDeadlineFilter; value_filter: TenderValueFilter; score_filter: TenderScoreFilter; query_text?: string | null; is_default?: boolean; created_at?: string; updated_at?: string };
export type TenderCompanyProfile = { legal_name?: string | null; nit?: string | null; rup_status?: string | null; rup_updated_at?: string | null; rup_unspsc_codes?: string | null; authorized_services?: string | null; supervigilancia_license?: string | null; financial_capacity?: string | null; organizational_capacity?: string | null; experience_summary?: string | null; certifications?: string | null; recurring_documents?: string | null; disqualifications_notes?: string | null; useful_company_info?: string | null; source_document_name?: string | null; rup_import_notes?: string | null; updated_at?: string | null; updated_by_name?: string | null };
export type TenderCompanyDocument = { id: string; document_type: string; display_name: string; issued_at?: string | null; expires_at?: string | null; version: number; current: boolean; state: 'vigente' | 'vence_pronto' | 'vencido' | 'sin_vencimiento'; mime_type?: string | null; size_bytes: number; created_at: string; uploaded_by_name?: string | null; url?: string | null };
export type TenderDossier = { tender_id?: string; opportunity_id: string; entity?: string; title?: string; source?: string; url?: string | null; document_count: number; missing_document_count: number; document_import_status: string; document_import_error?: string | null; go_no_go?: string | null; risk?: string | null; checklist_progress?: { total?: number; auto_generated?: number; human_required?: number } | null; preparation_status?: string | null; human_pending_count?: number; sharepoint_status?: string | null; sharepoint_url?: string | null; dossier_error?: string | null; documents_pending_source?: { reason_code: string; reason?: string | null; next_check_at?: string | null; attempt?: number; parked?: boolean } | null };
export type TenderOpportunityFilter = 'all' | 'por_decidir' | 'en_curso' | 'cerradas' | 'archivadas' | 'pending_decision' | 'go_authorized' | 'in_preparation' | 'submitted' | 'closed';
export type TenderOfferStatus = 'pendiente_decision' | 'en_preparacion' | 'lista_para_presentar' | 'presentada' | 'adjudicada' | 'no_adjudicada' | 'cerrada_no_go' | 'no_presentada';
export type TenderOpportunitySummary = TenderDossier & {
  recommendation: string;
  decision: 'go' | 'no_go' | null;
  decided_by_name: string | null;
  decided_at: string | null;
  tender_offer_status: TenderOfferStatus;
  owner_name?: string | null;
  offer_value?: number | null;
  expected_close_date?: string | null;
  last_updated_at?: string | null;
  ref?: string | null;
  city?: string | null;
  dept?: string | null;
  section?: TenderSection | null;
  tracking_blocker?: string | null;
  tracking_next_action?: string | null;
  tracking_due_at?: string | null;
  reasons?: string[] | null;
  risks?: string[] | null;
  score?: number | null;
  fit?: TenderFitProjection | null;
  archived_at?: string | null;
  archived_by?: string | null;
  archive_note?: string | null;
  vigia_analysis?: TenderOpportunityVigiaAnalysis | null;
};
export type TenderOpportunityVigiaAnalysis = {
  run_id: string | null; analysis_kind: string | null; completed_at: string | null;
  recommendation_kind: string | null; recommendation_label: string | null; confidence: string | null; in_progress: boolean;
};
export type TenderDossierAssignee = { id: string; full_name: string; role: string; active?: boolean; identity_type?: 'human' | 'agent' | null };
export type TenderDossierItemStatus = 'pendiente' | 'en_progreso' | 'listo' | 'bloqueado';
export type TenderDossierItemApplicability = 'requerido' | 'no_aplica';
export type TenderDossierItemType = 'documento' | 'pendiente_humano' | 'general';
// `analysis_source` está presente sólo cuando el ítem fue sembrado o actualizado por el traspaso
// AGT-002 post-GO (082 §5): identifica de forma no técnica la decisión GO, la corrida de análisis
// y la unidad de origen que lo sustentan. Ausente en todo ítem `seed_go`/`human` ordinario.
export type TenderDossierItemAnalysisSource = {
  decision_id: string;
  analysis_run_id: string;
  source_id: string;
  requirement_id: string | null;
};
export type TenderDossierItem = {
  id: string;
  item_key: string;
  title: string;
  item_type: TenderDossierItemType;
  required: boolean;
  origin: 'seed_go' | 'human' | 'seed_agt002_post_go';
  status: TenderDossierItemStatus;
  applicability: TenderDossierItemApplicability;
  assignee_id: string | null;
  assignee_name: string | null;
  target_date: string | null;
  latest_evidence: { kind: 'texto' | 'url'; text: string | null; url: string | null; at: string } | null;
  instruction: string | null;
  analysis_source: TenderDossierItemAnalysisSource | null;
};
export type TenderDossierArtifactVersion = {
  id: string;
  version: number;
  content_kind: 'markdown' | 'texto' | 'metadata';
  content_text: string | null;
  content_metadata: Record<string, unknown> | null;
  author_id: string;
  /**
   * Procedencia que ya proyecta `psi_project_tender_dossier_artifact`: una versión de Vig-IA nace
   * `agent` con su trabajo de origen y nunca hereda aprobación, así que la pantalla tiene que poder
   * decir de quién es el borrador que alguien va a revisar. Opcionales porque una lectura servida
   * por una base sin esa proyección no los trae.
   */
  author_kind?: 'human' | 'agent' | null;
  origin_agent_job_id?: string | null;
  created_at: string;
};
export type TenderDossierArtifact = {
  id: string;
  artifact_key: string;
  title: string;
  required: boolean;
  origin: 'seed_go' | 'human';
  current_version: TenderDossierArtifactVersion | null;
  review_status: 'pendiente' | 'aprobado' | 'rechazado';
  has_approved_version: boolean;
  version_count: number;
};
export type TenderDossierReadinessReference = { item_key?: string; artifact_key?: string; title: string };
export type TenderDossierReadiness = {
  ready: boolean;
  pending_required_items: TenderDossierReadinessReference[];
  blocking_items: TenderDossierReadinessReference[];
  active_blockers: TenderDossierReadinessReference[];
  unapproved_artifacts: TenderDossierReadinessReference[];
};
export type TenderDossierWorkspace = {
  opportunity_id: string;
  checklist: TenderDossierItem[];
  artifacts: TenderDossierArtifact[];
  readiness: TenderDossierReadiness;
  can_mark_ready: boolean;
  workbench_enabled: boolean;
};
export type TenderDossierWorkbenchContextLink = { kind: string; id: string; label: string; source_ref: string };
export type TenderDossierWorkbenchMessage = {
  id: string;
  thread_id: string;
  opportunity_id: string;
  author_id: string;
  author_kind: 'human' | 'agent';
  visible_agent_name: string | null;
  content: string;
  idempotency_key: string | null;
  origin_job_id: string | null;
  created_at: string;
};
/**
 * Estado del trabajo proyectado por el servidor a partir del último evento del trabajo
 * (migración 070). `queued` está en cola (encolado o liberado tras reintento/barrido);
 * `in_progress` está reclamado por un worker; `completed` es terminal y observable (el
 * resultado agente quedó persistido); `failed` es terminal y es el único estado que habilita
 * reintentar; `obsolete` es terminal por obsolescencia documental y NO es reintentable,
 * porque el trabajo quedó congelado sobre una versión ya superada.
 * Un evento desconocido o ausente degrada conservadoramente a `in_progress`.
 */
export type TenderDossierWorkbenchJobStatus = 'queued' | 'in_progress' | 'completed' | 'failed' | 'obsolete';
/** Último evento observado del trabajo, tal como lo proyecta la lectura gobernada. */
export type TenderDossierWorkbenchJobEventType = 'queued' | 'claimed' | 'released' | 'completed' | 'failed' | 'stale';
export type TenderDossierWorkbenchJob = {
  id: string;
  thread_id: string;
  origin_message_id: string;
  opportunity_id: string;
  tender_id: string;
  snapshot_id: string;
  base_version_id: string | null;
  capability_id: string;
  contract_version: string;
  policy_version: string;
  context_links: TenderDossierWorkbenchContextLink[];
  message: string;
  requested_by: string;
  idempotency_key: string;
  status: TenderDossierWorkbenchJobStatus;
  latest_event_type: TenderDossierWorkbenchJobEventType | null;
  latest_event_at: string | null;
  created_at: string;
};
export type TenderDossierWorkbenchRequiredAction = {
  id: string;
  job_id: string;
  message_id: string;
  opportunity_id: string;
  action_text: string;
  created_at: string;
};
export type TenderDossierWorkbenchLearningScope = 'tender' | 'entity' | 'modality_sector' | 'psi_rule';
/** `pendiente` es el literal que proyecta el RPC mientras nadie ha decidido la propuesta. */
export type TenderDossierWorkbenchLearningReviewStatus = 'pendiente' | 'approved' | 'rejected';
export type TenderDossierWorkbenchLearningProposal = {
  id: string;
  job_id: string;
  opportunity_id: string;
  source_message_id: string;
  proposal_type: 'pattern' | 'preference' | 'rule' | 'source';
  proposed_rule: string;
  requested_scope: TenderDossierWorkbenchLearningScope;
  review_status: TenderDossierWorkbenchLearningReviewStatus;
  approved_scope: TenderDossierWorkbenchLearningScope | null;
  valid_from: string;
  valid_until: string | null;
  source_links: TenderDossierWorkbenchContextLink[];
  created_at: string;
};
/** Sólo un aprendizaje con decisión aprobada se proyecta como política activa. */
export type TenderDossierWorkbenchActiveLearningPolicy = {
  proposal_id: string;
  scope: TenderDossierWorkbenchLearningScope;
  proposed_rule: string;
  valid_from: string;
  valid_until: string | null;
  decided_at: string;
};
/**
 * Referencia canónica inicial derivada por el servidor desde el último análisis canónico
 * Vig-IA completado de la oportunidad. Es la única semilla admisible del primer mensaje de
 * una Mesa recién abierta: el cliente nunca la construye ni puede sustituirla.
 */
export type TenderDossierWorkbenchReference = {
  snapshot_id: string;
  canonical_run_id: string;
  tender_id: string;
  context_version_id: string | null;
  legal_corpus_version_id: string | null;
  evidence_coverage: { material_omissions: boolean; omitted_count: number } | null;
  open_questions: { id: string; text: string; critical: boolean }[];
  context_links: TenderDossierWorkbenchContextLink[];
};
export type TenderDossierWorkbench = {
  enabled: true;
  thread_id: string;
  reference: TenderDossierWorkbenchReference;
  messages: TenderDossierWorkbenchMessage[];
  jobs: TenderDossierWorkbenchJob[];
  required_actions: TenderDossierWorkbenchRequiredAction[];
  learning_proposals: TenderDossierWorkbenchLearningProposal[];
  active_learning_policies: TenderDossierWorkbenchActiveLearningPolicy[];
};
export type TenderDossierWorkbenchMessageInput = {
  opportunity_id: string;
  thread_id: string;
  client_message_id: string;
  content: string;
  context_links: TenderDossierWorkbenchContextLink[];
  capability_id: string;
  snapshot_id: string;
  base_version_id: string | null;
  /**
   * Documento del expediente que un borrador va a escribir. Sólo lo lleva la capacidad de borrador;
   * el servidor deriva de él la etiqueta, la procedencia y el contenido vigente del vínculo.
   */
  artifact_id?: string;
};
export type TenderDossierWorkbenchRetryInput = { opportunity_id: string; job_id: string };
export type TenderDossierWorkbenchLearningReviewInput = {
  opportunity_id: string;
  proposal_id: string;
  decision: 'approved' | 'rejected';
  scope: string | null;
  comment: string | null;
};
export type TenderDossierItemActionInput = {
  opportunity_id: string;
  item_id: string;
  action_type: 'status_changed' | 'assigned' | 'evidence_attached' | 'marked_not_applicable' | 'requirement_changed' | 'reopened';
  to_status?: TenderDossierItemStatus | null;
  assignee_id?: string | null;
  target_date?: string | null;
  evidence_kind?: 'texto' | 'url' | null;
  evidence_text?: string | null;
  evidence_url?: string | null;
  justification?: string | null;
  note?: string | null;
};
export type TenderCurrentProfile = { id: string; full_name: string; role: string; microsoft_email?: string | null; active?: boolean; permissions?: string[]; identity_type?: 'human' | 'agent' | null };
export type TenderEvidenceCoverageChunk = {
  evidence_ref: string;
  chunk_id: string;
  document_id: string;
  document_version_id: string;
  document_type: string;
  name: string;
  version: number;
  content_hash: string;
  current: boolean;
  page: number;
  section: number;
  chunk_index: number;
  char_count: number;
  chunk_hash: string;
  precedence: 'base' | 'addendum';
  superseded_by_addendum: boolean;
  requirement_ids: string[];
};
export type TenderEvidenceOmissionReason = 'budget_exhausted' | 'lower_relevance' | 'superseded_for_current_requirement' | 'gap_unavailable';
export type TenderEvidenceOmission = {
  evidence_ref: string | null;
  chunk_id: string | null;
  document_id: string;
  document_type: string | null;
  requirement_id: string | null;
  reason: TenderEvidenceOmissionReason;
};
export type TenderEvidenceRequirementCoverage = {
  requirement_id: string;
  candidates_available: number;
  chunks_selected: number;
  status: 'covered' | 'not_covered' | 'no_evidence';
};
export type TenderRequirementManifestSource = { document_id: string; document_version_id: string; content_hash: string };
export type TenderRequirementManifestUnresolvedSource = { document_id: string; reason: 'document_identity_not_resolved' };
export type TenderRequirementManifestEntry = {
  requirement_id: string;
  front: 'legal' | 'financial' | 'technical';
  label: string;
  sources: TenderRequirementManifestSource[];
  unresolved_sources: TenderRequirementManifestUnresolvedSource[];
};
export type TenderRequirementInventoryCoverage = {
  inventory_version: string;
  decision_ready: boolean;
  recommendation: 'pause' | 'proceed_to_analysis';
  human_review_required: true;
  expedient_coverage: {
    status: 'incomplete' | 'partial' | 'complete';
    total_source_units: number;
    dispositioned_source_units: number;
    requirement_count: number;
  };
  analyzed_coverage: {
    status: 'incomplete' | 'partial' | 'complete';
    total_source_units: number;
    dispositioned_source_units: number;
    requirement_count: number;
  };
};
// Frontera semántica del expediente (opcional, sólo lectura): el manifiesto que declara las
// obligaciones propias de ESTA licitación, derivado y validado en el servidor
// (`tender-semantic-manifest.js`). La UI sólo necesita el encabezado gobernado de readiness y las
// dos coberturas; el resto del manifiesto (requisitos, exclusiones, ledger, hashes) se conserva
// estructuralmente sin fijarlo aquí, porque el front nunca lo interpreta.
export type TenderSemanticManifestCoverage = {
  status: 'incomplete' | 'partial' | 'complete';
  total_source_units: number;
  dispositioned_source_units: number;
  requirement_count: number;
};
export type TenderSemanticManifest = {
  semantic_manifest_version: string;
  decision_ready: boolean;
  recommendation: 'pause' | 'ready_for_human_review';
  discovery_coverage: TenderSemanticManifestCoverage;
  analyzed_coverage: TenderSemanticManifestCoverage;
  [key: string]: unknown;
};
export type TenderEvidenceCoverage = {
  snapshot_id: string;
  budget: {
    max_chunks: number; max_chars: number; max_tokens: number;
    chunks_used: number; chars_used: number; tokens_used: number;
    chunks_remaining: number; chars_remaining: number; tokens_remaining: number;
  };
  coverage_manifest: {
    by_document: Array<{ document_id: string; document_type: string | null; chunks_available: number; chunks_selected: number; gap: boolean; covered: boolean }>;
    by_document_type: Array<{ document_type: string; chunks_available: number; chunks_selected: number; covered: boolean }>;
    by_requirement: TenderEvidenceRequirementCoverage[];
  };
  selected_chunks: TenderEvidenceCoverageChunk[];
  omitted_chunks: TenderEvidenceOmission[];
  citation_allowlist: string[];
  material_omissions: boolean;
  requirement_manifest_version: string;
  requirement_manifest: TenderRequirementManifestEntry[];
  tender_requirement_inventory?: TenderRequirementInventoryCoverage;
  tender_semantic_manifest?: TenderSemanticManifest | null;
};
export type TenderLegalFindingClassification = 'tender_requirement' | 'legal_obligation' | 'company_evidence' | 'inference' | 'human_legal_review';
export type TenderLegalFinding = {
  classification: TenderLegalFindingClassification;
  text: string;
  evidence_refs: string[];
  legal_citation_ids: string[];
};
export type TenderLegalCitation = {
  citation_id: string;
  source_id: string;
  norm_type: string;
  norm_number: string;
  year: number;
  article_or_section: string;
  issuing_authority: string;
  official_url: string;
  verified_at: string;
  corpus_version: string;
  label: string;
};
export type TenderVerifiedLegalEvidenceItem = { source_id: string; topic: string[]; sector: string[]; citation: TenderLegalCitation; statement: string };
export type TenderHumanLegalReviewItem = { source_id: string; topic: string[]; sector: string[]; citation: TenderLegalCitation; statement: string; reasons: string[] };
export type TenderLegalEvidence = {
  corpus_version: string;
  as_of: string;
  query: { process_stage: string | null; modality: string | null; topics: string[]; sector: string[]; max_results: number | null };
  verified_legal_evidence: TenderVerifiedLegalEvidenceItem[];
  human_legal_review_items: TenderHumanLegalReviewItem[];
  citation_allowlist: string[];
  coverage: { matched_source_ids: string[]; considered_count: number; returned_count: number };
  omissions: Array<{ source_id: string; reason: string }>;
  abstention_state: 'grounded' | 'abstained';
};
// AGT-002 integral analysis v3 (optional, read-only): mirrors the closed contract in
// agt002-integral-analysis-v3.js. Only present when the server-side
// AGT002_INTEGRAL_CONTRACT_V3 flag produced this run; UI code must always treat this as
// optional and never require it.
export type TenderIntegralCategory = 'discard' | 'habilitating' | 'technical' | 'financial_execution' | 'strategic';
export type TenderIntegralEvidenceRef = { ref: string; source_type: 'tender_document' | 'company_evidence' | 'legal_corpus' | 'human_evidence' | 'objective_validation'; purpose: string };
export type TenderIntegralMissingEvidence = { missing_id: string; evidence_class_id: string | null; needed_source_type: string; reason: string; critical: boolean };
export type TenderIntegralAction = { action_id: string; action_type: string; summary: string; basis_unit_id: string; suggested_role: string; priority: 'critical' | 'high' | 'medium' | 'low'; external_side_effect: false };
export type TenderIntegralAnalysisUnit = {
  unit_id: string;
  unit_kind: 'tender_requirement' | 'strategic_consideration';
  requirement_id: string | null;
  category: TenderIntegralCategory;
  sequence: number;
  title: string;
  assessment_mode: 'assessed' | 'abstained';
  conclusion: { status: string; summary: string; confidence: 'high' | 'medium' | 'low' | 'unavailable' };
  blocking: { effect: 'blocker' | 'conditional' | 'non_blocking' | 'undetermined'; curability: string; reason: string };
  evidence_state: { presence: string; review: string; validity: string; applicability: string; compliance: string };
  evidence_refs: TenderIntegralEvidenceRef[];
  missing_evidence: TenderIntegralMissingEvidence[];
  commercial_impact: { level: 'critical' | 'high' | 'medium' | 'low' | 'unknown'; summary: string; dimension: string };
  legal_assessment: { status: string; basis_refs: string[]; summary: string; human_legal_review_required: boolean };
  actions: TenderIntegralAction[];
  milestone: { status: string; type: string; at: string | null; source_ref: string | null; summary: string };
  escalation: { required: boolean; level: string; reason: string };
  closure: { status: string; condition: string; evidence_required: string[] };
  human_validation: { required: true; status: 'pending'; reason: string };
};
export type TenderIntegralAnalysisV3 = {
  contract_version: string;
  coverage: {
    manifest_version: string; expected_requirement_ids: string[]; analyzed_requirement_ids: string[];
    material_omissions: boolean; omission_reasons: string[];
    company_evidence_manifest_version: string; company_evidence_class_ids: string[];
    legal_corpus_version_id: string | null;
  };
  analysis_units: TenderIntegralAnalysisUnit[];
};
// AGT-002 manifest scope (optional, read-only): the server-owned, top-level honest coverage
// accounting for a manifest-driven V3 run. Mirrors the closed shape derived in
// agt002-manizales-manifest-wiring.js. It is a SIBLING of integral_analysis — never nested inside
// TenderIntegralAnalysisV3 — so a reader can tell the 20 analyzable requirements, the 25 atomized
// entries, the 15 pre-GO sections of 68 registered, and the closed 15/15 + 20/20 ledgers apart
// from analyzed/expected. UI code must always treat this as optional and never require it.
export type TenderManifestScope = {
  registry_sections: number;
  pre_go_relevant: number;
  proposal_sections: number;
  analyzable_requirement_ids: string[];
  atomized_entry_count: number;
  dispositions: { analyzed_candidate: number; excluded_with_reason: number; unresolved_visible: number };
  section_ledger_accounted: number;
  proposal_ledger_accounted: number;
};
// AGT-002 manifest unresolved entries (optional, read-only): the identities of the manifest's
// status=unresolved_visible entries (material omissions the engine never fed to the model) —
// the 5 of the 25 atomized entries the coverage scope's dispositions tally already counts but
// never named. A SIBLING of TenderManifestScope and integral_analysis, never nested inside
// either. Closed, minimal shape: no citation text/quotes, never a conclusion or compliance
// claim. UI code must always treat this as optional and never require it.
// AGT-002 company evidence identity (F3, optional, read-only): the run-binding identity of
// WHICH company-evidence registry snapshot backed this run (agt002-company-evidence-identity.js).
// Three opaque sha256 digests / a version string — never the underlying registry rows — so no
// evidence content (source reference, human_gate, notes, storage paths) can ever reach the front
// end through this field. A SIBLING of integral_analysis, manifest_scope and
// manifest_unresolved_entries; UI code must always treat this as optional and never require it.
export type TenderCompanyEvidenceIdentity = {
  source_snapshot_hash: string;
  preview_artifact_hash: string;
  source_manifest_version: string;
};
export type TenderManifestUnresolvedEntry = {
  requirement_id: string;
  label: string;
  category: TenderIntegralCategory | null;
  origin: string;
  status: 'unresolved_visible';
  human_review_required: true;
};
// AGT-002 decision-review presentation (optional, read-only — see
// tender-analysis-foundation.js). The pinned Manizales exercise keeps its curated fixture;
// operational canonical runs receive a server-derived generic projection. Both are siblings of
// manifest_unresolved_entries/integral_analysis and never replace or mutate the canonical result.
export type TenderDecisionReviewEvidenceRef =
  | { type: 'registry_citation'; item_ref: string; sub_item_id: string; char_start: number }
  | { type: 'manifest_requirement'; requirement_id: string }
  | { type: 'review_finding'; finding_id: string };
export type TenderDecisionReviewStatus = 'supported' | 'preparation' | 'not_applicable' | 'decision_question' | 'blocker';
// Governed human-facing copy, optional here for old-fixture TS compatibility, but the front must
// never fall back to `rationale` (internal, technical). Mandatory in the governed fixture/runtime
// for every reviewed_status except `not_applicable`, with a per-status required-field matrix
// enforced at runtime — see agt002-manizales-exercise-decision-review.js.
export type TenderDecisionFindingPresentation = {
  title: string;
  summary?: string;
  missing?: string;
  action_required?: string;
};
export type TenderDecisionReviewFinding = {
  id: string;
  requirement_id: string;
  label: string;
  reviewed_status: TenderDecisionReviewStatus;
  rationale: string;
  evidence_refs: TenderDecisionReviewEvidenceRef[];
  material_impediment_category?: string;
  curability?: 'curable' | 'not_curable';
  exercise_bypassed?: true;
  presentation?: TenderDecisionFindingPresentation;
};
export type TenderDecisionReviewFindingSource = {
  id: string;
  disposition: 'supports' | 'requires_verification';
  source_id: string;
  locator: string;
  summary: string;
};
export type TenderDecisionReview = {
  artifact_type: string;
  contract_version: string;
  source_fixture_version?: number;
  opportunity_id: string;
  human_approval_required: true;
  decision_status: 'pending_human_decision';
  decision_ready: boolean;
  routing_action: 'flag_for_responsible_person';
  external_communications_allowed: false;
  evidence_requests_allowed: true;
  review_findings: TenderDecisionReviewFindingSource[];
  exercise_mode: { active: boolean; bypassed_requirement_ids: string[] };
  recommendation: string;
  blockers: TenderDecisionReviewFinding[];
  decision_questions: TenderDecisionReviewFinding[];
  supported: TenderDecisionReviewFinding[];
  preparation: TenderDecisionReviewFinding[];
  not_applicable: TenderDecisionReviewFinding[];
  counts: { supported: number; preparation: number; not_applicable: number; decision_questions: number; blockers: number };
};

export type TenderDecisionAxisId =
  | 'legal'
  | 'experiencia_financiera'
  | 'imposibilidad_tecnica_grave'
  | 'plazo'
  | 'viabilidad_economica';
export type TenderDecisionAxisState =
  | 'Favorable con evidencia'
  | 'Impedimento material'
  | 'Por confirmar'
  | 'No evaluado';
export type TenderDecisionAxisFinding = TenderDecisionReviewFinding & {
  material_impediment_category: string;
  question_responses: TenderQuestionResponse[];
};
export type TenderDecisionAxisBucket = {
  axis: TenderDecisionAxisId;
  state: TenderDecisionAxisState;
  findings: TenderDecisionAxisFinding[];
  counts: { blocker: number; decision_question: number; supported: number };
};
export type TenderDecisionAxisAnalysis = {
  contract_version: 'agt002-decision-axis-analysis@1';
  global_state: 'paused' | 'ready_for_human_review';
  paused_reason: string | null;
  coverage: {
    decision_ready: boolean;
    total_source_units: number;
    dispositioned_source_units: number;
    unresolved_source_units: number;
  };
  axes: Record<TenderDecisionAxisId, TenderDecisionAxisBucket>;
  preparation: TenderDecisionReviewFinding[];
  counts: { material_findings: number; ordinary_reclassified: number };
};

export type TenderDocumentAnalysis = {
  run_id: string;
  snapshot_id: string;
  producer: 'siio_rules_v1' | 'HERMES-INTERIM' | 'AGT-002';
  method: 'rules' | 'agent_ai';
  status: 'completed' | 'failed';
  current: boolean;
  critical_open_count: number;
  created_at?: string | null;
  completed_at?: string | null;
  interaction_id?: string | null;
  recommendation?: string;
  risk?: string;
  summary?: string;
  generated_at?: string;
  findings?: string[];
  commercial_fit?: { status?: string; positives?: string[]; concerns?: string[] };
  strengths?: TenderAnalysisFinding[];
  weaknesses?: TenderAnalysisFinding[];
  blockers?: TenderAnalysisFinding[];
  questions?: TenderAnalysisFinding[];
  // `pre_go_analysis.v2` guarda sus pendientes aquí, no en `questions`. Sólo los campos que el
  // conteo de pendientes abiertos necesita; el resto del objeto sigue siendo libre.
  open_items?: Array<{ open_item_id?: string | null; status?: string | null; critical?: boolean | null }> | null;
  unverified?: TenderAnalysisFinding[];
  company_profile_crosscheck?: { status?: string; matches?: string[]; gaps?: TenderAnalysisFinding[]; profile_source?: string };
  next_action?: string;
  evidence_coverage?: TenderEvidenceCoverage | null;
  legal_findings?: TenderLegalFinding[];
  legal_evidence?: TenderLegalEvidence | null;
  integral_analysis?: TenderIntegralAnalysisV3 | null;
  manifest_scope?: TenderManifestScope | null;
  manifest_unresolved_entries?: TenderManifestUnresolvedEntry[] | null;
  company_evidence_identity?: TenderCompanyEvidenceIdentity | null;
  decision_review?: TenderDecisionReview | null;
  decision_axis_analysis?: TenderDecisionAxisAnalysis | null;
  [key: string]: unknown;
};
// Refleja exactamente lo que publicTenderDocumentProjection deja salir hacia el
// navegador. Ni `storage_path` (ruta privada del bucket) ni `source_url` (en SECOP,
// URL de descarga con token) ni `extracted_text` ni ninguna URL firmada viajan: la
// única vía de descarga es `download_url`, una ruta SAME-ORIGIN que calcula el
// servidor y que no concede acceso por sí misma —el endpoint al que apunta vuelve a
// autenticar al usuario y a autorizar la oportunidad antes de firmar nada—. Es
// `null` cuando el registro no tiene identidad suficiente para construirla.
// AGT-002 / Vig-IA — server-computed, never-a-decision suggestion for whether a
// document likely belongs in the governed workset. See suggestAgt002DocumentRelevance
// (.hermes/plans/2026-09-21-vigia-document-preselection.md): a closed five-key shape,
// never echoing extracted_text, always safe to render as-is.
export type Agt002DocumentRelevanceSuggestion = {
  recommended: boolean;
  confidence: 'high' | 'medium' | 'low';
  reason_code: string;
  reason: string;
  policy_version: 'agt002-document-relevance-v1';
};
export type TenderDocumentRecord = {
  id: string;
  name: string;
  size: number;
  mime_type?: string | null;
  document_type: string;
  current: boolean;
  uploaded_at: string;
  uploaded_by?: string | null;
  download_url?: string | null;
  extraction_status?: string | null;
  extraction_gap_reason?: string | null;
  analysis_suggestion?: Agt002DocumentRelevanceSuggestion | null;
  // Quién produjo el documento (migración 150). `null` = sin declarar, y el análisis lo trata como de un
  // tercero. Es ortogonal a `document_type`, que dice qué es.
  origin?: TenderDocumentOrigin | null;
};
/** El mismo vocabulario cerrado que acepta la base y traduce `tender-document-origin.js`. */
export type TenderDocumentOrigin = 'entidad' | 'tercero' | 'propio' | 'borrador';
export const TENDER_DOCUMENT_ORIGIN_LABELS: Record<TenderDocumentOrigin, string> = {
  entidad: 'De la entidad',
  tercero: 'De un tercero',
  propio: 'Nuestro',
  borrador: 'Borrador',
};
export type TenderAnalysisAttempt = {
  event_id: string;
  snapshot_id: string;
  tender_id: string;
  attempt_key: string;
  producer: 'AGT-002';
  state: 'queued' | 'running' | 'completed' | 'retry_wait' | 'needs_attention' | 'unavailable';
  error_code: string | null;
  analysis_run_id: string | null;
  created_at: string | null;
};
export type Agt002ReanalysisJob = {
  job_id: string | null;
  opportunity_id?: string;
  snapshot_id?: string;
  context_version_id?: string;
  status: 'no_job' | 'queued' | 'running' | 'completed' | 'unavailable';
  analysis_run_id: string | null;
  error_code: string | null;
  error_message?: string | null;
  created_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  updated_at?: string | null;
};
// Closed request/response contract for POST /api/tender-agt002-governed-document-worksets
// (.hermes/plans/2026-09-17-agt002-governed-document-worksets.md, Phase 4). The UI narrows the
// backend's broader source_classification vocabulary to these three closed values; the server
// still owns final validation.
export type Agt002GovernedWorksetSourceClassification = 'official' | 'corporate' | 'draft';
export type Agt002GovernedWorksetMemberInput = {
  document_version_id: string;
  source_classification: Agt002GovernedWorksetSourceClassification;
  inclusion_reason: string;
};
// The sanitized six-field projection the endpoint always returns — never the frozen engine
// input, extracted text, hashes or any other server-internal identity.
export type Agt002GovernedDocumentWorksetFreezeResponse = {
  status: 'created' | 'existing';
  workset_id: string;
  run_id: string;
  reanalysis_job_id: string;
  member_count: number;
  selection_hash: string;
};
export type TenderDocumentsPayload = Partial<TenderDocumentRefreshResult> & {
  import_error?: { kind?: string; source?: string | null; created_at?: string | null; failure_marker?: string | null } | null;
  documents: TenderDocumentRecord[];
  analysis: TenderDocumentAnalysis | null;
  analyses: TenderDocumentAnalysis[];
  question_responses?: TenderQuestionResponse[];
  analysis_attempt?: TenderAnalysisAttempt | null;
  reanalysis_job?: Agt002ReanalysisJob | null;
  decision_axis_surface_enabled?: boolean;
  // Carga manual (2026-10-20): resultado por archivo y el análisis incremental pedido.
  upload_results?: { name: string; status: 'new' | 'updated' | 'unchanged' | 'failed'; error: string | null }[];
  analysis_request?: { requested: boolean; already_open?: boolean; state?: string | null; reason?: string | null; message?: string } | null;
  /** F9: lo que la carga pasó a historial (reemplazado por su versión definitiva) y lo que quedó en duda. */
  archived?: { name: string; reason: string; replacedBy: string }[];
  archive_doubts?: { name: string; candidate: string; reason: string }[];
  analysis_engine?: { requested: 'AGT-002'; used: 'AGT-002' | 'siio_rules_v1' | null; fallback: boolean; state?: Agt002ReanalysisJob['status']; job_id?: string; reason?: 'not_configured' | 'preview_unavailable'; reused?: boolean; human_review_required: true };
};
export type TenderAnalysisFinding = string | {
  id?: string;
  text?: string;
  critical?: boolean;
  evidence_refs?: string[];
};
export type TenderQuestionResponseStatus = 'pending' | 'resolved' | 'not_applicable';
export type TenderQuestionResponseAttachment = {
  id: string;
  name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  uploaded_by_name?: string | null;
  uploaded_at: string;
  signed_url: string | null;
};
export type TenderQuestionResponse = {
  id: string;
  opportunity_id: string;
  analysis_run_id: string;
  question_id: string;
  question_text: string;
  status: TenderQuestionResponseStatus;
  response: string;
  evidence_notes?: string | null;
  responded_by: string;
  responded_by_name?: string | null;
  responded_at: string;
  attachments: TenderQuestionResponseAttachment[];
};
export type TenderQuestionResponseInput = Pick<TenderQuestionResponse, 'analysis_run_id' | 'question_id' | 'question_text' | 'status' | 'response'>;
export type TenderGoNoGoDecision = {
  id: string;
  opportunity_id: string;
  tender_id: string;
  decision: 'go' | 'no_go';
  analysis_interaction_id: string | null;
  analysis_run_id: string | null;
  justification: string | null;
  decided_by: string;
  decided_at: string;
  supersedes_decision_id?: string | null;
  psi_sales_profiles?: { full_name?: string | null } | null;
};
export type TenderGoNoGoDecisionInput = { opportunity_id: string; decision: 'go' | 'no_go'; analysis_run_id?: string | null; justification?: string | null };
export type TenderOfferPreparation = { status: string; interaction_id?: string; [key: string]: unknown };
export type TenderOfferStatusTransition = {
  id: string;
  opportunity_id: string;
  tender_id: string;
  actor_id: string;
  from_status: Exclude<TenderOfferStatus, 'pendiente_decision' | 'cerrada_no_go' | 'adjudicada' | 'no_adjudicada' | 'no_presentada'>;
  to_status: Exclude<TenderOfferStatus, 'pendiente_decision' | 'cerrada_no_go' | 'en_preparacion'>;
  note: string | null;
  changed_at: string;
  psi_sales_profiles?: { full_name?: string | null } | null;
};
export type TenderOfferStatusPayload = { status: TenderOfferStatus; history: TenderOfferStatusTransition[] };
export type TenderOfferStatusTransitionInput = { opportunity_id: string; to_status: TenderOfferStatus; expected_current_status: TenderOfferStatus; note?: string | null };
export type TenderGoNoGoPayload = { decision: TenderGoNoGoDecision | null; history: TenderGoNoGoDecision[]; preparation: TenderOfferPreparation | null; analysis?: TenderDocumentAnalysis | null };
export type TenderGoNoGoPostPayload = {
  decision: {
    decision_id: string;
    supersedes_decision_id: string | null;
    decision: 'go' | 'no_go';
    preparation_id: string | null;
    preparation_created: boolean;
    tender_offer_status: TenderOfferStatus;
  };
  preparation: TenderOfferPreparation | null;
};
export type TenderModuleData = { currentProfile: TenderCurrentProfile; profiles: Array<{ id: string; full_name: string; role: string }> };
export type TendersModuleProps = { view: TenderModuleView; data: TenderModuleData; refresh: () => Promise<void>; request: TenderRequest; navigate: (hash: string) => void; children?: ReactNode };

/** Acta de cierre: arranca de la nota que escribió la persona al cerrar y Vig-IA la profundiza. */
export type TenderClosureActaEntry = { titulo?: string | null; detalle?: string | null; fuente?: string | null };
export type TenderClosureActaStatus = 'borrador' | 'confirmada';
export type TenderClosureKind = 'adjudicada' | 'no_adjudicada' | 'cerrada_no_go' | 'no_presentada' | 'archivada';
export type TenderClosureNoteSource = 'archive_note' | 'status_transition' | 'no_go_justification' | 'manual';
export type TenderClosureActa = {
  acta: {
    id: string;
    opportunity_id: string;
    tender_id: string;
    status: TenderClosureActaStatus;
    closure_kind: TenderClosureKind;
    closing_note: string | null;
    closing_note_source: TenderClosureNoteSource | null;
    decision_summary: string | null;
    decision_quote: string | null;
    requirements_unmet: TenderClosureActaEntry[];
    factors_against: TenderClosureActaEntry[];
    gaps_to_compete: TenderClosureActaEntry[];
    recommendation: string | null;
    system_lesson: string | null;
    proposed_by: string;
    proposed_at: string;
    confirmed_by: string | null;
    confirmed_at: string | null;
    updated_at: string;
  };
  reasons: string[];
  proposed_by_name: string | null;
  confirmed_by_name: string | null;
  events: Array<{ action: 'propuesta' | 'editada' | 'confirmada' | 'reabierta'; actor_name: string | null; created_at: string }>;
};
/** Respuesta del GET: cómo se cerró la licitación y el acta, si ya se abrió. */
export type TenderClosureActaView = { closure_kind: TenderClosureKind | null; acta: TenderClosureActa | null };
export type TenderClosureActaInput = {
  opportunity_id: string;
  expected_updated_at?: string | null;
  closing_note?: string | null;
  decision_summary?: string | null;
  decision_quote?: string | null;
  requirements_unmet?: TenderClosureActaEntry[];
  factors_against?: TenderClosureActaEntry[];
  gaps_to_compete?: TenderClosureActaEntry[];
  recommendation?: string | null;
  system_lesson?: string | null;
  reasons?: string[];
};

/**
 * Crear a mano un proceso que no está en SECOP (Juan, 2026-10-29). Lo que una persona declara; el servidor calcula la
 * llave, el origen externo y las observaciones (`tender-manual-process.js`).
 */
export type TenderManualProcessInput = {
  source: string;
  entity: string;
  title: string;
  ref?: string;
  url?: string;
  city?: string;
  dept?: string;
  value?: string;
  close_date?: string;
  description?: string;
};
export type TenderManualProcessCreated = { id: string; opportunity_id: string; tender_id: string; stable_key: string };

/**
 * Puente ficha de empresa → expediente (encargo del 2026-10-30): los documentos corporativos cruzados con la fecha de
 * cierre de ESTA licitación. Proyección de sólo lectura; la calcula `tender-company-document-bridge.js`.
 */
export type TenderCompanyDocumentState = 'listo_al_cierre' | 'vence_antes_del_cierre' | 'vencido' | 'vigencia_por_confirmar' | 'sin_archivo' | 'sin_fecha_de_cierre';
export type TenderCompanyDocumentKind = 'tramite' | 'hecho_inscrito' | 'mixto';
export type TenderCompanyDocumentFile = {
  id: string;
  display_name: string;
  document_type: string;
  issued_at: string | null;
  expires_at: string | null;
  version: number | null;
  storage_path?: string | null;
};
export type TenderCompanyDocumentRow = {
  key: string;
  label: string;
  owner: string;
  folder: string;
  kind: TenderCompanyDocumentKind;
  kind_label: string;
  registry_entry: string | null;
  vigencia_text: string | null;
  human_review_status: string | null;
  existence_status: string | null;
  document: TenderCompanyDocumentFile | null;
  supporting_documents: TenderCompanyDocumentFile[];
  state: TenderCompanyDocumentState;
  expires_at: string | null;
  expiry_source: 'documento' | 'registro_de_evidencia' | null;
  days_to_close: number | null;
  age_at_close_days: number | null;
  age_note: string | null;
  action: string | null;
};
export type TenderCompanyDocumentBridge = {
  opportunity_id: string;
  tender_id: string | null;
  tender_ref: string | null;
  close_date: string | null;
  close_date_source: 'licitacion' | 'oportunidad' | null;
  rows: TenderCompanyDocumentRow[];
  summary: {
    total: number;
    listo_al_cierre: number;
    vence_antes_del_cierre: number;
    vencido: number;
    vigencia_por_confirmar: number;
    sin_archivo: number;
    sin_fecha_de_cierre: number;
    hechos_inscritos_en_riesgo: number;
    tramites_por_hacer: number;
  };
  unmatched_documents: TenderCompanyDocumentFile[];
  gaps: { kind: string; key?: string; entry_id?: string }[];
};

/**
 * Matriz de cumplimiento (punto 2 del encargo del 2026-10-30): una fila por requisito del pliego, con el soporte
 * corporativo relacionado, su estado al cierre y quién responde. La calcula `tender-compliance-matrix.js`.
 */
/** Mejora 4: la vigencia de un documento medida contra la regla de ESTE pliego. */
export type TenderVigenciaAlCierre = { estado: 'cumple' | 'no_alcanza' | 'por_confirmar'; detalle: string; expedir_desde?: string };
export type TenderComplianceSupport = {
  key: string;
  regla_del_pliego?: string | null;
  vigencia_al_cierre?: TenderVigenciaAlCierre | null;
  label: string;
  owner: string | null;
  kind: TenderCompanyDocumentKind | null;
  folder: string | null;
  state: TenderCompanyDocumentState | null;
  document_name: string | null;
  expires_at: string | null;
  age_at_close_days: number | null;
  ready: boolean | null;
};
export type TenderComplianceRow = {
  key: string;
  area: string;
  title: string;
  demand: string | null;
  status: 'falta' | 'por_confirmar' | 'declarado' | 'cumple' | 'no_aplica';
  rejection: boolean;
  actions: string[];
  sources: { document_name: string | null; locator: string | null }[];
  company_support: TenderComplianceSupport[];
  support_kind: 'corporativo' | 'especifico_del_proceso';
  support_pending: string[];
  owner: string;
  support_owners: string[];
};
export type TenderComplianceMatrix = {
  opportunity_id: string;
  available: boolean;
  reason?: string;
  tender_ref?: string | null;
  close_date: string | null;
  close_date_source?: 'licitacion' | 'oportunidad' | null;
  headers: string[];
  table: string[][];
  rows: TenderComplianceRow[];
  summary: {
    total: number;
    causas_de_rechazo: number;
    con_soporte_corporativo: number;
    soporte_corporativo_pendiente: number;
    vigencias_que_no_alcanzan?: number;
    especificos_del_proceso: number;
    requisitos_abiertos: number;
  } | null;
};

/**
 * Paquete de la oferta (punto 3 del encargo del 2026-10-30). El servidor manda la lista y los dos archivos que el
 * paquete produce; el navegador baja cada documento por su propia ruta y arma el ZIP.
 */
export type TenderOfferPackageFile = {
  kind: 'expediente' | 'empresa';
  path: string;
  document_id: string;
  source_name: string | null;
  origin?: string | null;
  document_type?: string | null;
  block?: string;
  block_label?: string;
  state?: TenderCompanyDocumentState;
  expires_at?: string | null;
  age_at_close_days?: number | null;
  confirmed: boolean | null;
};
export type TenderOfferPackage = {
  manifest: {
    opportunity_id: string | null;
    entity: string | null;
    tender_ref: string | null;
    close_date: string | null;
    generated_at: string;
    folders: string[];
    files: TenderOfferPackageFile[];
    generated: string[];
    missing_blocks: { block: string; label: string; owner: string; kind: string; folder: string }[];
    summary: {
      total_files: number;
      del_expediente: number;
      de_empresa: number;
      sin_confirmar: number;
      bloques_sin_archivo: number;
      requisitos: number | null;
      requisitos_abiertos: number | null;
      causas_de_rechazo: number | null;
    };
  };
  index: string;
  matrix_csv: string | null;
  matrix_name: string;
  dossier_download_path: string;
};

/**
 * Tablero de procesos abiertos (mejora 4 del encargo del 2026-10-31): el cruce de los expedientes con cierre por
 * delante. Lo calcula `tender-open-board.js`; sólo lectura.
 */
/** Mejora 1: lo vencido del expediente de un proceso, por consecuencia (`tender-dossier-vencidos.js`). */
export type TenderOverdueSummary = {
  vencidos: number; vencidos_que_tumban: number; no_subsanables_abiertos: number;
  primeros: { titulo: string; consecuencia: 'no_subsanable' | 'causa_rechazo' | 'obligatorio' | 'otro'; dias_vencido: number; responsable: string | null }[];
};
export type TenderOpenBoardProcessRef = { opportunity_id: string; ref: string; entity: string | null; close_date: string | null };
/** La semana de licitaciones en Mi día (Juan, 2026-11-10): hitos del cronograma de hoy y los próximos días. */
export type TenderSemanaItem = {
  opportunity_id: string; entity: string | null; ref: string | null; offer_status: string | null;
  label: string; kind: string | null; value: string; day: string; tiene_hora: boolean; por_confirmar: boolean; dias: number;
};
export type TenderSemana = { today: string; hasta: string; dias: number; hoy: number; procesos: number; without_access: number; items: TenderSemanaItem[] };

/** Mi día de licitaciones (Juan, 2026-11-15): alertas en dos niveles, las cuatro actividades y el día a día. */
export type TenderMiDiaActividad = 'observar' | 'presentar' | 'tramitar' | 'unirnos';
export type TenderMiDiaAccion = {
  key: string; opportunity_id: string; proceso: string; ref: string | null; actividad: TenderMiDiaActividad; texto: string;
  value: string; day: string; tiene_hora: boolean; dias: number; responsable: string | null; hecho: { at: string | null; por: string | null } | null;
  /** Sólo en el cierre: cuántas cosas críticas del expediente siguen abiertas (el detalle está en el proceso). */
  criticos?: number; criticos_titulos?: string[];
  /** Cierre cuya fecha contradice otra fuente: sale en Presentar «por confirmar en SECOP», nunca en el día. */
  por_confirmar?: boolean;
  /** Las fuentes de la entidad no coinciden en la hora: `value` trae la más temprana (Medellín, 26-nov). */
  hora_por_confirmar?: boolean;
  /** Plazo de observaciones: si hay carta nuestra de esa etapa en el expediente (ausente si no se pudo saber). */
  carta?: boolean;
  /** Faltan 2 días o menos, no está hecho y no hay carta (Popayán, 1-dic-2026). */
  sin_carta?: boolean;
};
export type TenderMiDiaPendiente = {
  opportunity_id: string | null; proceso: string | null; ref: string | null; actividad: TenderMiDiaActividad; texto: string;
  responsable: string | null; vencido_hace: number | null; destino: 'proceso' | 'requisitos';
};
export type TenderMiDiaEntidad = { key: string; opportunity_id: string; proceso: string; ref: string | null; texto: string; value: string; day: string; tiene_hora: boolean; hora_por_confirmar?: boolean };
export type TenderMiDiaTramite = { key: string; titulo: string; estado: string; sin_dato: boolean; procesos: number; primer_cierre: string | null };
export type TenderMiDiaUnirnos = { opportunity_id: string; proceso: string; ref: string | null; cierre: string | null; motivo: string };
export type TenderMiDia = {
  today: string; hasta: string; procesos: number; without_access: number; hechos_disponible: boolean;
  frase: {
    observaciones: number; cierres: number; manifestaciones: { proceso: string; opportunity_id: string }[];
    sin_carta?: { proceso: string; opportunity_id: string; texto: string; day: string; dias: number }[];
    primero: { proceso: string; texto: string; value: string; day: string; tiene_hora: boolean; opportunity_id: string; hora_por_confirmar?: boolean } | null;
  };
  actividades: {
    observar: { esta_semana: number; proxima: number; items: TenderMiDiaAccion[]; proximo: TenderMiDiaAccion | null };
    presentar: { cierres: number; items: TenderMiDiaAccion[] };
    tramitar: { por_tramitar: number; sin_dato: number; total: number; items: TenderMiDiaTramite[] };
    unirnos: { total: number; items: TenderMiDiaUnirnos[] };
  };
  dias: { day: string; dias: number; items: TenderMiDiaAccion[] }[];
  pendientes: TenderMiDiaPendiente[];
  proxima: TenderMiDiaAccion[];
  entidad: TenderMiDiaEntidad[];
};

export type TenderOpenBoard = {
  today: string;
  without_access: number;
  processes: (TenderOpenBoardProcessRef & { offer_status: string | null; has_analysis: boolean; required_company_documents: number; vencidos: TenderOverdueSummary | null; cronograma_faltante?: boolean })[];
  tramites: {
    key: string; label: string; owner: string; kind: string; kind_label: string; document_name: string | null; issued_at: string | null; expires_at: string | null;
    processes: (TenderOpenBoardProcessRef & { state: string | null; age_at_close_days: number | null })[];
    pending_count: number; first_close: string | null; note: string;
  }[];
  vencimientos: { key: string; label: string; owner: string; kind: string; expires_at: string | null; already_expired: boolean; processes: (TenderOpenBoardProcessRef & { state: string })[]; note: string }[];
  por_proceso: {
    kind: string; label: string;
    items: (TenderOpenBoardProcessRef & { requirement_key: string; title: string; demand: string | null; amount_text: string | null; percent_text: string | null; status: string })[];
    clusters: { processes: string[]; span_days: number; note: string }[];
  };
  summary: { procesos: number; sin_analisis: number; tramites_compartidos: number; tramites_por_hacer: number; documentos_que_vencen: number; garantias_simultaneas: number; vencidos_que_tumban: number; no_subsanables_abiertos: number };
};

// Ofertas presentadas (encargo AGT-002 del 2026-11-07).
export type TenderOfferSubmission = {
  id: string; opportunity_id: string; kind: 'presentada' | 'no_presentada'; filing_reference: string | null; submitted_at: string | null;
  evidence_url: string | null; reason: string | null; dossier_incomplete: boolean; missing_at_submission: Record<string, unknown>; created_at: string;
};
export type TenderOfferResultKind = 'ganada' | 'perdida' | 'rechazada' | 'desierta';
export type TenderOfferResult = {
  id: string; opportunity_id: string; result: TenderOfferResultKind; source_kind: 'informe_evaluacion' | 'acto_adjudicacion' | 'otro';
  source_url: string | null; source_note: string | null; rank: number | null; bidders: number | null; awarded_value: number | string | null; created_at: string;
};
export type TenderOfferRecord = { submission: TenderOfferSubmission | null; result: TenderOfferResult | null };
export type TenderOfferIndicatorMonth = { month: string; calificadas: number; go: number; presentadas: number; valor_concursado: number; adjudicadas: number; valor_adjudicado: number };
export type TenderOfferIndicators = {
  today: string; year: number; months: TenderOfferIndicatorMonth[]; ytd: Omit<TenderOfferIndicatorMonth, 'month'>;
  goal: { target_value: number; progress: number } | null;
  reminders: Array<{ opportunity_id: string; entity: string | null; ref: string | null; close_date: string }>;
};
