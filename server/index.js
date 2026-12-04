import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { cleanFinancialImportRequest, financialImportStoragePath, listFinancialImports, processFinancialWorkbookImport, publishFinancialImport, validateFinancialImport, SIIO_FINANCIAL_IMPORT_BUCKET } from '../verticales/gerencial/siio-financial-import-service.js';
import { loadFinancialPulse } from '../verticales/gerencial/siio-financial-pulse.js';
import { loadCommercialSummary } from '../verticales/gerencial/siio-commercial-summary.js';
import { createFollowup, listFollowups, updateFollowup } from '../verticales/gerencial/siio-followups.js';
import { guardarParametro, listarParametros } from '../verticales/gerencial/siio-parametros.js';
import { agregarPresupuesto } from '../verticales/gerencial/siio-presupuesto.js';
import { addAction as addSecurityStudyAction, addRisk as addSecurityStudyRisk, addZone as addSecurityStudyZone, createStudy as createSecurityStudy, deleteAction as deleteSecurityStudyAction, deleteRisk as deleteSecurityStudyRisk, deleteZone as deleteSecurityStudyZone, getStudy as getSecurityStudy, listStudies as listSecurityStudies, updateAction as updateSecurityStudyAction, updateRisk as updateSecurityStudyRisk, updateStudy as updateSecurityStudy, updateZone as updateSecurityStudyZone } from '../verticales/estudios-seguridad/estudios.js';
import { addCharacterizationRow, deleteCharacterizationRow, editableStudy as editableSecurityStudy, seedPostsFromAvancys, updateCharacterizationRow } from '../verticales/estudios-seguridad/caracterizacion.js';
import { traerEstadisticaPolicia } from '../verticales/estudios-seguridad/estadistica-policia.js';
import { claimFieldNoteRun, confirmFieldNote as confirmSecurityStudyFieldNote, runFieldNote } from '../verticales/estudios-seguridad/agente.js';
import { loadWorkflow as loadSecurityStudyWorkflow, transitionStudy as transitionSecurityStudy } from '../verticales/estudios-seguridad/flujo.js';
import { reviewStudy as reviewSecurityStudy } from '../verticales/estudios-seguridad/revisor.js';
import { requestRevaluation as requestSecurityStudyRevaluation } from '../verticales/estudios-seguridad/vigencia.js';
import { saveAnswer as saveSecurityStudyAnswer } from '../verticales/estudios-seguridad/recorrido.js';
import { loadLetters as loadSecurityStudyLetters, markLetterSent as markSecurityStudyLetterSent, requestLetter as requestSecurityStudyLetter } from '../verticales/estudios-seguridad/cartas.js';
import { canDeliver as canDeliverSecurityStudy, createShare as createSecurityStudyShare, loadDelivery as loadSecurityStudyDelivery, recordDelivery as recordSecurityStudyDelivery, renderPublicPage as renderSecurityStudyPublicPage, resolvePublicStudy as resolveSecurityStudyPublic, revokeShare as revokeSecurityStudyShare } from '../verticales/estudios-seguridad/entrega.js';
import { addRiskFromSecurityOps, linkPuesto as linkSecurityOpsPuesto, requestRefresh as refreshSecurityOps, searchPuestos as searchSecurityOpsPuestos } from '../verticales/estudios-seguridad/securityops.js';
import { reportDownloadUrl as securityStudyReportDownloadUrl } from '../verticales/estudios-seguridad/archivo.js';
import { completeEvidenceUpload as completeSecurityStudyEvidence, deleteEvidence as deleteSecurityStudyEvidence, evidenceUrls as securityStudyEvidenceUrls, requestEvidenceUpload as requestSecurityStudyEvidenceUpload } from '../verticales/estudios-seguridad/evidencias.js';
import { generateRecommendations, loadRecommendations, setRecommendationFeedback } from '../verticales/gerencial/siio-recommendations.js';
import { claveDeRentabilidad, guardar as guardarTorre, leerGuardado } from '../torre-guardada.js';
import { askQuestion, deactivateKnowledge, listConversations, listMyQuestions, loadConversation, loadLearning } from '../verticales/gerencial/vigia-preguntas.js';
import { extractTenderDocumentText, resolveLegacyExtractedText } from '../verticales/licitaciones/tender-document-text-extraction.js';
import { buildTenderDocumentExtractionRpcParams, deriveTenderDocumentExtractionGaps, mergeCanonicalExtractionIntoDocument, publicTenderDocumentProjection, selectCanonicalExtractionsByDocumentVersion } from '../verticales/licitaciones/tender-document-extraction-persistence.js';
import { suggestAgt002DocumentRelevance } from '../verticales/licitaciones/agt002-document-relevance-suggestion.js';
import { callCreateTenderProcessingJob, callManualTenderOpportunityCreation, callTenderOpportunityConversion, callTenderOpportunityDiscard, callTenderOpportunityExit, callTenderTrackingTransition, callTenderTrackingUpdate } from '../verticales/licitaciones/tender-tracking-rpc.js';
import { planRadarPhaseIdentitySync, applyOfficialSourceLink, tenderProcessBaseReference } from '../verticales/licitaciones/tender-phase-identity.js';
import { agt002PhaseChangeOpportunityBlocker, appendAgt002ObservationLine, phaseChangeDetectedLine, phaseChangeDocumentSetHash, recordAgt002PhaseChangeDetected, recordAgt002PhaseChangeDocumentsImported } from '../verticales/licitaciones/agt002-phase-change-followup.js';
import { planObsoleteTenderDocuments, planSamePortfolioObsoleteTenderDocuments } from '../verticales/licitaciones/tender-document-obsolescence.js';
import { compareTenderFamilyRecency, isProcessFamilySupersededRow, planTenderProcessFamilySupersession, tenderProcessFamilyKey, withProcessFamilySupersededRaw } from '../verticales/licitaciones/tender-process-family.js';
import { isTenderDurablePipelineEnabled, isTenderPublicUiEnabled, isTenderAutoAnalysisEnabled } from '../verticales/licitaciones/tender-durable-flags.js';
import { filterActiveTenderCompetibilityRows, requireTenderCompetibleForConversion } from '../verticales/licitaciones/tender-competibility-policy.js';
import { fetchTenderRadarSourceRows } from '../verticales/licitaciones/tender-radar-source-fetch.js';
import { fetchTvecAggregations } from '../tvec-radar-fetch.js';
import { DIRECT_SERVICE_REASON as RADAR_DEEP_DIRECT_SERVICE_REASON, RADAR_DEEP_CATEGORY_FIELD, RADAR_DEEP_CHUNK_DAYS, RADAR_DEEP_MAX_ROWS_PER_WINDOW, RADAR_DEEP_PAGE_LIMIT, evaluateElectronicSecurityPath, isHighValueVigilanceTender, radarDeepKeywordWhere, radarDeepUnspscFamilyWhere, radarDeepWindows } from '../verticales/licitaciones/tender-radar-deep-search.js';
import { createTenderProcessingWorker } from '../verticales/licitaciones/tender-processing-worker.js';
import { TENDER_DOCUMENTS_NOT_PUBLISHED_CODE, TENDER_EMPTY_DISCOVERY_EXHAUSTED_CODE } from '../verticales/licitaciones/tender-empty-discovery.js';
import { createTenderProcessingDrain } from '../verticales/licitaciones/tender-processing-drain.js';
import { dispatchTenderProcessingAfterConversion } from '../verticales/licitaciones/tender-processing-dispatch.js';
import { appendTenderProcessingEvent, claimTenderProcessingJob, getTenderProcessingJobActor, recordTenderDocumentChunk, recordTenderImportItem, updateTenderProcessingJob } from '../verticales/licitaciones/tender-processing-worker-rpc.js';
import { buildAgt002DocumentChunks } from '../verticales/licitaciones/agt002-document-chunks.js';
import { runInConcurrentChunks } from '../verticales/licitaciones/tender-concurrency.js';
import { callTenderGoNoGoDecision, getTenderGoNoGoDecision, requireTenderGoForPreparation, syncTenderDossierFromAgt002 } from '../verticales/licitaciones/tender-go-no-go-rpc.js';
import { callTenderOfferStatusTransition, getTenderOfferStatus } from '../verticales/licitaciones/tender-offer-status-rpc.js';
import { callTenderOpportunityArchive } from '../verticales/licitaciones/tender-offer-archive-rpc.js';
import { getTenderClosureActa, callUpsertTenderClosureActa, callConfirmTenderClosureActa, callReopenTenderClosureActa } from '../verticales/licitaciones/tender-closure-acta-rpc.js';
import { draftClosureActaAfterClosure, sweepTenderClosureActas } from '../verticales/licitaciones/agt002-closure-acta-live.js';
import { proposeLessonsFromConfirmedActa } from '../verticales/licitaciones/agt002-lessons-from-acta.js';
import { buildTenderOfferIndicators, currentGoDecisions, loadTenderOfferRecord, loadTenderOfferRows, pendingSubmissionReminders, registerTenderOfferResult, registerTenderOfferSubmission } from '../verticales/licitaciones/tender-offer-records.js';
import { decideCompanyFactProposal, listPendingCompanyFactProposals, proposeCompanyFactsFromDocuments } from '../verticales/licitaciones/agt002-company-fact-proposals.js';
import {
  getTenderDossierWorkspace,
  callCreateTenderDossierItem,
  callAppendTenderDossierItemAction,
  callCreateTenderDossierArtifact,
  callAddTenderDossierArtifactVersion,
  callRequestTenderDraftSharepointCopy,
  listTenderDraftSharepointCopies,
  callRecordTenderDossierArtifactReview,
  callSeedTenderDossier,
  callSeedTenderDossierRequirements,
} from '../verticales/licitaciones/tender-dossier-rpc.js';
import { buildRequirementRows } from '../verticales/licitaciones/agt002-requirements-model.js';
import { buildTenderCompanyDocumentBridge } from '../verticales/licitaciones/tender-company-document-bridge.js';
import { TENDER_COMPLIANCE_MATRIX_HEADERS, buildTenderComplianceMatrix, tenderComplianceMatrixCsv, tenderComplianceMatrixTable } from '../verticales/licitaciones/tender-compliance-matrix.js';
import { checkEconomicOffer, ECONOMIC_OFFER_MAX_BYTES } from '../verticales/licitaciones/tender-economic-offer-check.js';
import { buildTenderOpenBoard } from '../verticales/licitaciones/tender-open-board.js';
import { buildTenderSemana } from '../verticales/licitaciones/tender-semana.js';
import { cierreMandaElPliego } from '../verticales/licitaciones/tender-cierre-pliego.js';
import { cronogramaFaltante } from '../verticales/licitaciones/tender-cronograma-faltante.js';
import { dossierItemConsequence, isOpenDossierItem, overdueSummary } from '../verticales/licitaciones/tender-dossier-vencidos.js';
import { buildTenderMiDia } from '../verticales/licitaciones/tender-mi-dia.js';
import { tenderCalendario } from '../verticales/licitaciones/tender-calendario.js';
import { isAgt002OurObservationLetter } from '../verticales/licitaciones/agt002-nuestras-observaciones.js';
import { AGT002_DRAFT_BUCKET, isAgt002DraftStoragePath } from '../verticales/licitaciones/agt002-workbench-document.js';
import { TENDER_OFFER_PACKAGE_MATRIX_NAME, buildTenderOfferPackageManifest, tenderOfferPackageIndex } from '../verticales/licitaciones/tender-offer-package.js';
import { buildTenderOfferPreparation } from '../verticales/licitaciones/tender-offer-preparation.js';
import { getCurrentTenderAnalysis, presentCurrentTenderAnalysis, registerSiioRulesAnalysis, registerTenderDocumentSnapshot } from '../verticales/licitaciones/tender-analysis-foundation.js';
import { registerAgt002ContextVersion } from '../verticales/licitaciones/tender-analysis-foundation.js';
import { isTenderAnalysisFoundationUnavailable, requireTenderAnalysisFoundation } from '../verticales/licitaciones/tender-analysis-foundation-availability.js';
import { buildTenderDeepAnalysis } from '../verticales/licitaciones/tender-deep-analysis.js';
import { can, requireAction } from '../access-control.js';
import { isReadOnlyRole } from '../access-control.js';
import { hasPermission } from '../access-control.js';
import { ACTIONS } from '../access-control.js';
import { regionalForOpportunityWrite } from '../src/regional-options.js';
import { isAgt003CommercialOpportunity } from '../src/vigia/commercial-scope.js';
import { DEFAULT_GUARD_RATES, DEFAULT_TECH_RATES, normalizeGuardRates, normalizeTechRates, quoteTotals, ratesInEffect } from '../src/vigia/quote-engine.js';
import { GUARD_OPPORTUNITY_TYPE, TECH_OPPORTUNITY_TYPE, opportunityValuesFromQuote } from '../src/vigia/quote-proposal.js';
import { calcularComisiones } from '../src/vigia/comisiones.js';
import { contratosDeClientes, inicioDeComision, resumenContratos } from '../src/vigia/contratos-clientes.js';
import { crearLectorOutlook } from '../outlook-calendario.js';
import { catalogoParaCotizar } from '../src/vigia/catalogo-avancys.js';
import { CLIENT_DEAL_FIELD, CLIENT_PROFILE_FIELDS, hasClientProfileFields, normalizeClientDeal, normalizeClientProfile, profileCompleteness } from '../src/vigia/client-profile.js';
import { LEAD_ANALYSIS_CONTRACT_VERSION, bogotaMonthStartIso, monthlyMaxFrom } from '../src/vigia/lead-analysis.js';
import { AGT003_MODEL_FAILURE, agt003ModelFailureMessage, classifyAgt003ModelFailure } from '../src/vigia/model-failures.js';
import { buildLeadAnalysisInput, fetchCompanyWebsite, profileHash as leadAnalysisProfileHash, runLeadAnalysis } from '../verticales/comercial/agt003-lead-analysis.js';
import { bogotaDay, bogotaDayStartIso, decisionQuota, DELETE_PERMISSION, isFrozen, isOutOfActivePipeline, normalizeDecisionRequest, pendingDecisions } from '../src/vigia/opportunity-decision-rules.js';
import { normalizeClientName, typeaheadMatches } from '../verticales/gerencial/siio-sales-clients.js';
import { MODULE_PERMISSION_CODES, isModulePermissionEligible } from '../module-access.js';
import { buildAgt003PrioritiesData } from '../verticales/comercial/agt003-priorities-service.js';
import { BEHAVIOR_FOLLOW_UP_TYPES, bogotaWeekStart, buildCommercialBehavior } from '../src/vigia/commercial-behavior.js';
import { createAgt003CopilotApi } from '../verticales/comercial/agt003-copilot-api.js';
import { createAgt003CopilotRuntime, getAgt003CopilotRuntimeConfig, isAgt003CopilotConfigured } from '../verticales/comercial/agt003-copilot-runtime.js';
import { resolverParaLector } from '../catalogo-fuentes.js';
import { crearLectorAvancys } from '../avancys-odoo-lectura.js';
import { medirAccesoAvancys, medirPygPorCliente, medirRentabilidadAproximada } from '../avancys-acceso.js';
import { claveDeNomina, medirNominaPorArea } from '../avancys-nomina-area.js';
import { claveDeHorasPrestadas, medirHorasPrestadas } from '../avancys-horas-prestadas.js';
import { torreAvancys } from '../avancys-torre.js';
import { veTodaLaCarteraComercial } from '../access-control.js';

// Lo que el copiloto comercial recibe resuelto antes de cada corrida. Crece una línea por entrada.
// Lo que el copiloto comercial recibe del catálogo antes de redactar. `operacion.puestos_del_cliente`
// entró el 2026-10-28: lo que ese cliente ya tiene con nosotros en Avancys, para no escribirle como
// si fuera el primer contacto a una empresa a la que ya le cuidamos puestos.
const AGT003_COPILOTO_FUENTES = Object.freeze(['empresa.identidad', 'empresa.sedes', 'operacion.puestos_del_cliente']);
import { claimAgt003CopilotRun, computeAgt003CopilotHash, findAgt003CopilotRunById, findAgt003CopilotRunByKey, recordAgt003CopilotFeedback, recordAgt003CopilotFailure, recordAgt003CopilotRun, releaseAgt003CopilotClaim } from '../verticales/comercial/agt003-copilot-persistence.js';
import { agt003PreparationDate } from '../verticales/comercial/agt003-copilot-input.js';
import { selectVigiaApprovedAssets } from '../verticales/comercial/vigia-approved-assets.js';
import { listCompanyProcurementDocuments, recordCompanyProcurementDocument } from '../company-procurement-documents.js';
import { loadCompanyBase, recordUploadAsVerification, saveCompanyEvidenceDecision, saveCompanyExperience, saveCompanySite, saveExperienceCertificate } from '../company-base.js';
import { reviewExperienceCertificate } from '../verticales/licitaciones/experience-certificate-review.js';
import { pluralReadingFor } from '../verticales/licitaciones/tender-plural-reading.js';
import { loadRequirementsBoard, saveRequirementFact, saveRequirementFocus } from '../verticales/licitaciones/tender-requirements.js';
import { assessDifferentialBenefits, findDifferentialMentions, listDifferentialConditions, saveDifferentialCondition } from '../verticales/licitaciones/differential-conditions.js';
import { deterministicDocumentFallbackId, mergeTenderDocumentRecords, normalizeTenderSourceDocumentId, refreshOfficialTenderDocument, refreshTenderDocumentBatch, runOptionalTenderAnalysis, summarizeTenderDocumentRefresh } from '../verticales/licitaciones/tender-document-versioning.js';
import { isTenderManualUploadStoragePath, tenderManualUploadStoragePath } from '../verticales/licitaciones/tender-manual-upload-path.js';
import { TENDER_DOCUMENT_ORIGINS, normalizeTenderDocumentOrigin } from '../verticales/licitaciones/tender-document-origin.js';
import { canonicalizeTenderDocuments } from '../verticales/licitaciones/tender-document-canonicalizer.js';
import { isCriticalTenderDocument } from '../verticales/licitaciones/tender-critical-documents.js';
import { selectTenderOfficialDocuments, tenderOfficialCoverageGaps } from '../verticales/licitaciones/tender-official-document-coverage.js';
import { safeOfficialFetch, validateOfficialHttpsUrl } from '../safe-official-fetch.js';
import { createSecopDownloadGate, createSupabaseSecopGateStore } from '../verticales/licitaciones/secop-descargas-control.js';
import { AGT002_INTEGRAL_V3_POLICY_VERSION, createAgt002PreviewRuntime, getAgt002PreviewRuntimeConfig, isAgt002PreviewConfigured } from '../verticales/licitaciones/agt002-preview-runtime.js';
import { AGT002_INTEGRAL_V3_CONTRACT_VERSION, appendAgt002AnalysisAttempt, claimAgt002PreviewRun, computeAgt002PreviewIdempotencyKey, countAgt002PreviewRunsToday, findAgt002PreviewRun, getLatestAgt002AnalysisAttempt, registerAgt002PreviewAnalysis, releaseAgt002PreviewClaim, renewAgt002PreviewClaim } from '../verticales/licitaciones/agt002-preview-persistence.js';
import { getAgt002WorkbenchApi, postAgt002CancelApi, postAgt002LearningReviewApi, postAgt002MessageApi, postAgt002RetryApi } from '../verticales/licitaciones/agt002-workbench-api.js';
import { isAgt002WorkbenchApiEnabled, isAgt002WorkbenchDrainEnabled, createAgt002WorkbenchDrain } from '../verticales/licitaciones/agt002-workbench-runtime.js';
import { isTenderTrackableStatus, normalizeTenderStatusText, officialTenderStatus } from '../verticales/licitaciones/tender-source-status.js';
import { collapseDuplicateTenderRows } from '../server/tender-official-rows.js';
import { TENDER_CORE_SERVICE_TERMS, TENDER_DISQUALIFYING_TERMS, TENDER_NON_COMMERCIAL_ACT_TERMS, TENDER_NON_SECURITY_CONTEXT_TERMS } from '../verticales/licitaciones/tender-relevance-terms.js';
import { evaluateTenderFit } from '../verticales/licitaciones/tender-fit-policy.js';
import { assertPublicActuationType, PUBLIC_ACTUATION_TYPES } from '../verticales/licitaciones/tender-actuation-types.js';
import { buildAgt002AnalysisConfig } from '../verticales/licitaciones/agt002-analysis-config.js';
import { decidirSesionDirectorio, firebaseLoginProjectId, isFirebaseIdTokenFor, verifyFirebaseIdToken } from '../verticales/acceso/sesion-firebase.js';
import { loginDirectorioActivo } from '../verticales/acceso/modo-directorio.js';
import { cabecerasSeguridad, lectorReporteCsp, recibirReporteCsp, CSP_REPORT_PATH, CSP_REPORT_CONTENT_TYPES } from '../verticales/acceso/cabeceras-seguridad.js';
import { getAgt002VercelControlPlaneIdentity } from '../verticales/licitaciones/agt002-vercel-control-plane-identity.js';
import { createAgt002AnalysisObservability } from '../verticales/licitaciones/agt002-analysis-observability.js';
import { runAgt002PostBridgeAnalysis } from '../verticales/licitaciones/agt002-post-bridge-observability.js';
import { AGT002_OPPORTUNITY_CONTEXT_SELECT, loadAgt002OpportunityContextV2 } from '../verticales/licitaciones/agt002-opportunity-context-v2.js';
import { loadAgt002CompanyDossier } from '../verticales/licitaciones/agt002-company-dossier.js';
import { PLATFORM_AGENTS_UNAVAILABLE_MESSAGE, isPlatformAgentsUnavailable, listPlatformAgents } from '../platform-agents.js';
import { knownModelLimits, limitsFromEffectiveConfiguration, listPlatformModelUsage } from '../platform-model-usage.js';
import { AGT003_AGENT_ID, AGT003_BRIEF_CAPABILITY, AGT003_CHAT_CAPABILITY, AGT003_ESTUDIOS_CAPABILITY, AGT003_COPILOT_CAPABILITY, AGT003_LEAD_ANALYSIS_CAPABILITY, gatewayEnvironment, recordModelRejection } from '../platform-model-gateway.js';
import { codeDefaultEffectiveConfiguration, getEffectiveAgentConfiguration } from '../platform-agent-effective-configuration.js';
import { AGT003_CAPABILITY_DISABLED_CODE, AGT003_CAPABILITY_DISABLED_MESSAGE, capabilityPolicy, claimLeadAnalysis, leadAnalysisQuotaMessage, readActorAiUsageProfile } from '../verticales/comercial/agt003-ai-quota.js';
import {
  actorNameFromProfile,
  agentAiFunctions,
  approveConfiguration,
  archiveAiUsageProfile,
  assertProfileReactivation,
  assertVersionAction,
  configurationInvalidError,
  createAiUsageProfile,
  hasPlatformAdminConnection,
  isPlatformConfigurationPublicError,
  isValidAgentId,
  isValidProfileId,
  normalizeProfileInput,
  normalizeProposedConfiguration,
  normalizeReason,
  parseVersionId,
  platformAdminUnavailableError,
  presentAgentConfiguration,
  proposeConfiguration,
  reactivateAiUsageProfile,
  reactivateConfiguration,
  readActiveAiUsageProfiles,
  readAgentConfigurationRows,
  readAiUsageProfile,
  rejectConfiguration,
} from '../platform-agent-configuration.js';
import { loadAgt002CompanyEvidenceRegistryEntries } from '../verticales/licitaciones/agt002-company-evidence-classes.js';
import { loadAgt002CompanyEvidenceInventorySnapshot } from '../verticales/licitaciones/agt002-company-evidence-sharepoint-catalog.js';
import { loadAgt002IntegralGovernanceOverrides } from '../verticales/licitaciones/agt002-integral-governance-overrides.js';
import { buildAgt002CompanyEvidenceIdentity, deriveAgt002CompanyEvidenceAsOf } from '../verticales/licitaciones/agt002-company-evidence-identity.js';
import {
  runAgt002FixedSnapshotReanalysis,
  sanitizeAgt002FixedSnapshotError,
} from '../verticales/licitaciones/agt002-fixed-snapshot-reanalysis.js';
import { adaptAgt002RetrievalDocuments } from '../verticales/licitaciones/agt002-retrieval-document-adapter.js';
import { buildAgt002TenderRequirementInventory } from '../verticales/licitaciones/agt002-preview-input.js';
import { loadAgt002TenderRequirementDocumentGaps } from '../verticales/licitaciones/agt002-tender-requirement-gaps.js';
import { tenderRequirementInventoryIdentity } from '../verticales/licitaciones/tender-requirement-inventory.js';
import { loadPublishedAgt002LegalCorpus } from '../verticales/licitaciones/agt002-legal-corpus-store.js';
import { selectAgt002ManizalesManifestSource } from '../verticales/licitaciones/agt002-manizales-manifest-source.js';
import { buildAgt002FrozenEngineInput } from '../verticales/licitaciones/agt002-reanalysis-input.js';
import { agt002CanonicalEnqueueBlockCode } from '../verticales/licitaciones/agt002-canonical-enqueue-gate.js';
import { createAgt002ReanalysisJob, findLatestAgt002ReanalysisStatusForOpportunity } from '../verticales/licitaciones/agt002-reanalysis-jobs.js';
import { presentAgt002ReanalysisStatus } from '../verticales/licitaciones/agt002-reanalysis-api.js';
import { readAgt002InitialAnalysisStatus } from '../verticales/licitaciones/agt002-initial-analysis-status.js';
import { readAgt002ManualReanalysisStatus, requestAgt002AnalysisAfterUpload, requestAgt002ManualReanalysis } from '../verticales/licitaciones/agt002-manual-reanalysis.js';
import { listAgt002Clarifications, recordAgt002Clarification } from '../verticales/licitaciones/agt002-clarifications.js';
import { decideAgt002Lesson, listAgt002Lessons } from '../verticales/licitaciones/agt002-company-lessons.js';
import { agt002CompanyClarificationSuggestion, AGT002_COMPANY_CLARIFICATION_LINE_MAX } from '../verticales/licitaciones/agt002-company-clarification.js';
import { readAgt002InitialAnalysisReport } from '../verticales/licitaciones/agt002-initial-analysis-report.js';
import { addParticipation, getAlly, listAllies, loadAlliesListing, saveAllyCapabilities, saveAllyRup, updateAlly } from '../verticales/licitaciones/tender-allies.js';
import { saveAndReadAllyWebsite } from '../verticales/licitaciones/aliados-pagina-web.js';
import { buildAllyBoard, buildProcessParticipantsBoard } from '../verticales/licitaciones/tender-allies-board.js';
import { presentExperiencePlan, proposeExperiencePlan } from '../verticales/licitaciones/tender-experience-plan.js';
import { VIGILANCE_LISTING, VIGILANCE_LISTING_SOURCE } from '../data/aliados/listado-supervigilancia-2026-11-07.js';
import { VIGILANCE_PARTICIPATIONS_SEED } from '../data/aliados/participaciones-semilla-2026-11-09.js';
import { rejectUngovernedAgt002Route } from '../verticales/licitaciones/agt002-governed-route-retirement.js';
import { ESU_FETCH_POLICY, fetchEsuHtml, fetchEsuProcesses, parseEsuProcessDetail, parseEsuProcessId, withEsuAliadosPriority } from '../esu-direct-crawl.js';
import { isTenderProcessingJobSuperseded } from '../verticales/licitaciones/tender-processing-status.js';
import { buildAgt002RadarRunReceipt, readAgt002RadarRunReceiptHistory, readLatestAgt002RadarRunReceipt, recordAgt002RadarRunReceipt } from '../verticales/licitaciones/agt002-radar-run-receipt.js';
import { buildAgt002RadarRunSnapshot, computeAgt002RadarRunDelta } from '../verticales/licitaciones/agt002-radar-run-delta.js';
import { readAgt002RadarRunDeltaPair, recordAgt002RadarRunSnapshot } from '../verticales/licitaciones/agt002-radar-run-delta-persistence.js';
import {
  ACTIONABLE_REVIEW_ATTACHMENT_DOWNLOAD_TTL_SECONDS,
  actionableReviewForbiddenError,
  actionableReviewItemNotFoundError,
  actionableReviewResource,
  attachmentContentInvalidError,
  attachmentTicketInvalidError,
  buildActionableReviewAttachmentCompleteRequestHash,
  buildActionableReviewAttachmentTicketPayloadHash,
  buildActionableReviewAttachmentUploadRequestHash,
  deriveActionableReviewItemLifecycle,
  generateActionableReviewUploadTicketNonce,
  hashActionableReviewUploadTicketNonce,
  invalidActionableReviewInputError,
  knowledgeGeneratorUnavailableError,
  knowledgeSanitizationFailedError,
  knowledgeStateConflictError,
  mapActionableReviewAttachmentRpcError,
  mapActionableReviewRpcError,
  mapEnsureActionableReviewItemRpcError,
  mapTenderKnowledgeRpcError,
  projectActionableReviewList,
  projectEnsuredActionableReviewItem,
  requireHumanActionableReviewIdentity,
  resolveActionableReviewIntegralUnitSource,
  sharepointPublicationConflictError,
  sharepointPublicationUnavailableError,
  TENDER_KNOWLEDGE_STATUS_BY_EVENT_TYPE,
  validateActionableReviewAttachmentCompleteInput,
  validateActionableReviewAttachmentUploadInput,
  validateActionableReviewCommentInput,
  validateActionableReviewOutcomeInput,
  validateActionableReviewReopenInput,
  validateEnsureActionableReviewItemInput,
  validateTenderKnowledgeApproveInput,
  validateTenderKnowledgeCandidateGenerateInput,
  validateTenderKnowledgePublishInput,
  validateTenderKnowledgeRejectInput,
  validateTenderKnowledgeSubmitInput,
  validateTenderKnowledgeVersionInput,
} from '../verticales/licitaciones/agt002-actionable-review-http.js';
import {
  isActionableReviewAttachmentStoragePath,
  validateActionableReviewAttachmentBytes,
} from '../verticales/licitaciones/agt002-actionable-review-attachment-validation.js';
import { hashActionableReviewJson } from '../verticales/licitaciones/agt002-actionable-review-canonical.js';
import { generateTenderKnowledgeCandidate } from '../verticales/licitaciones/agt002-knowledge-candidate-generator.js';
import { publishTenderKnowledgeVersion } from '../verticales/licitaciones/agt002-knowledge-sharepoint.js';
import { createTenderKnowledgeSharePointGraphAdapter } from '../verticales/licitaciones/agt002-knowledge-sharepoint-graph-adapter.js';
import { createAgt003ClaudeClient } from '../agt003-claude-client.js';
import { CHAT_HISTORY_TURNS, CHAT_SUPERSEDED_BY_KEY, assignChatRefs, buildChatInput, chatDayToIso, chatQuotaMessage, claimChatTurn, planSupersededChatProposals, runChatTurn } from '../verticales/comercial/agt003-chat-registro.js';
import { followUpDateRequirement, nextActionRequirement } from '../src/vigia/next-action-rule.js';
import { briefQuotaMessage, buildBriefInput, claimBriefRun, runBriefSummary } from '../verticales/comercial/agt003-brief-reunion.js';
import { CHAT_MESSAGE_MAX_CHARS, CHAT_REGISTRO_DEFAULT_DAILY_MAX, describeChatAction } from '../src/vigia/chat-registro.js';
import {
  CLOSURE_FORM_FIELD_KEYS, CLOSURE_FORM_FORMAT, CLOSURE_FORM_VERSION, autofillClosureForm, autofillClosureSites,
  cleanClosureFormInput, closureFormCatalog, closureFormCompleteness, closureFormDurationDays, closureFormMoney, closureFormWinVerdict, CLOSURE_FORM_REQUIRED_TO_WIN,
} from '../src/vigia/closure-form.js';
import { buildAgt002StakeholderBriefPreview } from '../verticales/licitaciones/agt002-stakeholder-brief-preview.js';
import {
  AGT002_GOVERNED_WORKSET_CAPACITY_REJECTED_CODE,
  AGT002_GOVERNED_WORKSET_CAPACITY_UNAVAILABLE_CODE,
  freezeAgt002GovernedDocumentWorkset,
  projectAgt002GovernedWorksetFreezeResult,
  validateAgt002GovernedWorksetFreezeRequest,
} from '../verticales/licitaciones/agt002-governed-document-workset-api.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Cabeceras de seguridad (27-nov-2026, verticales/acceso/cabeceras-seguridad.js): antes de todo, también para el frente.
app.disable('x-powered-by');
app.use(cabecerasSeguridad(process.env));
app.post(CSP_REPORT_PATH, lectorReporteCsp(express.json({ type: CSP_REPORT_CONTENT_TYPES, limit: '20kb' })), recibirReporteCsp);
app.use(express.json({ limit: '25mb' }));

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
const agt002AnalysisConfig = buildAgt002AnalysisConfig(process.env);
const agt002AnalysisObservability = createAgt002AnalysisObservability();

async function loadAgt002LegalCorpusContextIfEnabled(database) {
  return agt002AnalysisConfig.AGT002_LEGAL_CORPUS
    ? loadPublishedAgt002LegalCorpus(database)
    : null;
}

// AGT002_INTEGRAL_CONTRACT_V3: real, read-only DB source for the two governed maps
// createAgt002PreviewRuntime requires as explicit constructor configuration
// (companyEvidenceClassesProvider's raw rows, categoryOverrides,
// evidenceClassLinkByRequirementId) instead of the fail-closed empty defaults it used
// before this wiring existed. Mirrors loadAgt002LegalCorpusContextIfEnabled above: no DB
// round-trip at all when the flag is off, and every field the runtime needs when it is on
// — never a partial map, since buildAgt002IntegralGovernanceOverrides itself fails closed
// on any malformed curated row.
async function loadAgt002IntegralV3GovernanceIfEnabled(database, opportunityId) {
  if (!agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3) return null;
  const [companyEvidenceRegistryEntries, companyEvidenceInventorySnapshot, governanceOverrides] = await Promise.all([
    loadAgt002CompanyEvidenceRegistryEntries(database),
    loadAgt002CompanyEvidenceInventorySnapshot(database),
    loadAgt002IntegralGovernanceOverrides(database, opportunityId),
  ]);
  // F3/F4: the run-binding company evidence identity, re-derived every load from these SAME
  // registry rows via the real fail-closed builders (never a hand-rolled shadow of them) — so a
  // corrected/expired evidence row can never silently reuse a stale run's identity. `evidenceAsOf`
  // is never the wall clock: it is the single deterministic instant these same rows' own
  // updated_at derive (deriveAgt002CompanyEvidenceAsOf), so a re-run against an unchanged
  // registry snapshot always derives the identical identity. A registry that cannot even derive
  // an asOf (table absent, incomplete, malformed) must never fall back to a silent rules_fallback:
  // it fails closed here with a safe, non-PII runtime boundary code.
  let evidenceAsOf;
  let evidenceIdentity;
  try {
    evidenceAsOf = deriveAgt002CompanyEvidenceAsOf(companyEvidenceRegistryEntries);
    evidenceIdentity = buildAgt002CompanyEvidenceIdentity({ registryEntries: companyEvidenceRegistryEntries, inventorySnapshot: companyEvidenceInventorySnapshot, asOf: new Date(evidenceAsOf) });
  } catch {
    const boundaryError = new Error('AGT-002: el registro de evidencia empresarial no está disponible.');
    boundaryError.runtime_boundary_code = 'AGT002_RUNTIME_COMPANY_EVIDENCE_INVALID';
    throw boundaryError;
  }
  return {
    companyEvidenceRegistryEntries,
    companyEvidenceInventorySnapshot,
    categoryOverrides: governanceOverrides.categoryOverrides,
    evidenceClassLinkByRequirementId: governanceOverrides.evidenceClassLinkByRequirementId,
    governanceProvenance: governanceOverrides.provenance,
    evidenceAsOf,
    evidenceIdentity,
  };
}

// F3: maps the run-binding company evidence identity onto the atomic triple
// computeAgt002PreviewIdempotencyKey accepts. Reused at all three idempotency-key call sites
// (one per real analysis flow) so the SAME loaded identity — never a re-derived shadow of it —
// ever binds a run; absent governance (flag off) maps to no evidence-identity params at all.
function agt002EvidenceIdentityKeyParams(evidenceIdentity) {
  return evidenceIdentity ? {
    evidenceSourceSnapshotHash: evidenceIdentity.source_snapshot_hash,
    evidencePreviewArtifactHash: evidenceIdentity.preview_artifact_hash,
    evidenceSourceManifestVersion: evidenceIdentity.source_manifest_version,
  } : {};
}

async function enqueueAgt002CanonicalReanalysis(database, {
  opportunityId, tenderId, snapshotId, actorId, opportunity, currentDocs,
  companyProfile, deepAnalysis, contextV2Sections, companyDossierV2,
  humanEvidence = [],
}) {
  const config = getAgt002PreviewRuntimeConfig(process.env);
  // F3: governance (and the company evidence identity it carries) is loaded once, before the
  // context version is registered and before the idempotency reservation is computed/found, so
  // both can bind to it — never after, and never reloaded later in this flow.
  const integralV3Governance = await loadAgt002IntegralV3GovernanceIfEnabled(database, opportunityId);
  const legalCorpusContext = await loadAgt002LegalCorpusContextIfEnabled(database);
  const contextVersion = await registerAgt002ContextVersion(database, {
    opportunity_id: opportunityId,
    tender_id: tenderId,
    snapshot_id: snapshotId,
    actor_id: actorId,
    company_evidence_identity: integralV3Governance?.evidenceIdentity ?? null,
    context: {
      snapshot_id: snapshotId,
      ...contextV2Sections,
      company_dossier: companyDossierV2,
      human_evidence: humanEvidence,
    },
  });
  const policyVersion = agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3
    ? AGT002_INTEGRAL_V3_POLICY_VERSION
    : config.policyVersion;
  const documentRetrieval = agt002AnalysisConfig.AGT002_DOCUMENT_RETRIEVAL === true;
  const analysisDocuments = documentRetrieval
    ? adaptAgt002RetrievalDocuments(currentDocs, { opportunityId, snapshotId })
    : currentDocs;
  const documentGaps = await loadAgt002TenderRequirementDocumentGaps(database, { snapshotId });
  // The tender inventory lives inside the retrieval evidence packet. With
  // AGT002_DOCUMENT_RETRIEVAL off the envelope carries no evidence_coverage at all, so binding
  // an inventory identity into the reservation here would guarantee a mismatch against the
  // identity registerAgt002PreviewAnalysis recomputes from that envelope. Gated on the exact
  // signal — never inferred from whether documents/gaps happen to exist.
  const inventoryIdentity = documentRetrieval
    ? tenderRequirementInventoryIdentity(buildAgt002TenderRequirementInventory({
      snapshotId,
      documents: analysisDocuments,
      documentGaps,
    }))
    : {};
  const idempotencyKey = computeAgt002PreviewIdempotencyKey({
    snapshotId,
    policyVersion,
    model: config.model,
    contextVersionId: contextVersion.id,
    legalCorpusVersionId: legalCorpusContext?.legal_corpus_version_id,
    contractVersion: agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3 ? AGT002_INTEGRAL_V3_CONTRACT_VERSION : null,
    ...agt002EvidenceIdentityKeyParams(integralV3Governance?.evidenceIdentity),
    ...inventoryIdentity,
  });
  const existingRun = await findAgt002PreviewRun(database, idempotencyKey, { canonicalOnly: true });
  if (existingRun?.run_id) {
    return {
      status: 'completed', job_id: null, context_version_id: contextVersion.id,
      analysis_run_id: existingRun.run_id, analysis: presentCurrentTenderAnalysis(existingRun), reused: true,
    };
  }

  const manizalesManifestSource = await selectAgt002ManizalesManifestForTender(database, { opportunityId, tenderId });
  const analysisContext = {
    opportunity,
    documents: analysisDocuments,
    documentGaps,
    companyProfile,
    deepAnalysis,
    snapshotId,
    canonicalOnly: true,
    contextV2Sections: { ...contextV2Sections, company_dossier: companyDossierV2, human_evidence: humanEvidence },
  };
  const frozenEngineInput = buildAgt002FrozenEngineInput({
    runtimeConfig: { ...config, policyVersion },
    analysisConfig: agt002AnalysisConfig,
    analysisContext,
    legalCorpusContext,
    integralV3Governance,
    manizalesManifestSource,
    idempotencyKey,
  });
  const job = await createAgt002ReanalysisJob(database, {
    opportunityId,
    tenderId,
    snapshotId,
    contextVersionId: contextVersion.id,
    idempotencyKey,
    frozenEngineInput,
    requestedBy: actorId,
  });
  return {
    status: job.status === 'existing' ? 'running' : 'queued',
    job_id: job.jobId,
    context_version_id: contextVersion.id,
    analysis_run_id: null,
    analysis: null,
    reused: job.status === 'existing',
  };
}

function sendError(res, error, status = 500) {
  if (error?.runtime_boundary_code === 'AGT002_RUNTIME_COMPANY_EVIDENCE_INVALID') {
    console.warn('agt002_runtime_company_evidence_invalid', { event: 'agt002_runtime_company_evidence_invalid' });
    return res.status(503).json({ error: 'El registro de evidencia empresarial AGT-002 no está disponible.', code: 'AGT002_RUNTIME_COMPANY_EVIDENCE_INVALID' });
  }
  if (isTenderAnalysisFoundationUnavailable(error)) {
    console.warn('tender_analysis_foundation_unavailable', { event: 'tender_analysis_foundation_unavailable' });
    return res.status(503).json({ error: 'La fundación de análisis documental no está disponible.', code: 'TENDER_ANALYSIS_FOUNDATION_UNAVAILABLE' });
  }
  if (error?.stage && error?.code) return res.status(status).json({ error: error.message, stage: error.stage, code: error.code });
  if (error?.code === 'CLIENT_NAME_DUPLICATE' || error?.code === 'CLIENT_REFERENCE_INVALID' || error?.code === 'SIIO_SIN_PERFIL' || error?.code === 'SIIO_REQUIERE_2FA' || error?.code === 'SIIO_ENTRAR_DE_NUEVO') return res.status(status).json({ error: error.message, code: error.code });
  console.error(error);
  return res.status(status).json({ error: error?.message || String(error) });
}

async function must(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

function requireDb() {
  if (!db) throw new Error('Server environment is missing Supabase credentials.');
  return db;
}

const managementRoles = ['director','gerencia','admin'];
// Alcance global que además autoriza escrituras (segmento de cliente, PUT /api/goals). No incluye roles de solo consulta.
const globalCrmScopeRoles = new Set(['gerencia', 'admin']);
// Alcance global sólo para LEER (bootstrap, prioridades, comportamiento): gerencia, admin y el directivo de solo consulta.
const globalCrmReadScopeRoles = new Set([...globalCrmScopeRoles, 'consulta']);
const commercialAreas = ['seguridad_fisica','tecnologia','licitacion_publica'];
const customerSegments = ['cliente_nuevo','cliente_actual'];
function isManager(profile) { return managementRoles.includes(profile?.role); }
function validateCommercialArea(value) { const area = value || null; if (area && !commercialAreas.includes(area)) throw new Error('Área comercial no válida.'); return area; }
function validateCustomerSegment(value, required = false) { const segment = value || null; if (required && !segment) throw new Error('Debe clasificar la oportunidad como Cliente Nuevo o Cliente Actual.'); if (segment && !customerSegments.includes(segment)) throw new Error('Tipo de cliente no válido.'); return segment; }
function canEditCustomerSegment(profile, opportunity) { return globalCrmScopeRoles.has(profile?.role) || (profile?.can_edit_customer_segment && opportunity?.owner_id === profile.id); }
function canManageUsers(profile) { return profile?.role === 'admin'; }
export const MODULE_ENDPOINT_ACTIONS = Object.freeze({
  opportunities: ACTIONS.MODULE_OPPORTUNITIES_VIEW,
  goals: ACTIONS.MODULE_GOALS_VIEW,
  siio: ACTIONS.MODULE_SIIO_VIEW,
  vigia: ACTIONS.MODULE_VIGIA_VIEW,
  tenders: ACTIONS.LICITACIONES_VIEW,
  securityStudies: ACTIONS.MODULE_SECURITY_STUDIES_VIEW,
  users: ACTIONS.MODULE_USERS_VIEW,
});
// Canonical and Vercel-safe aliases share one auditable method+route inventory.
export const HTTP_ACTION_MATRIX = Object.freeze({
  'GET /api/opportunities/:id': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'POST /api/opportunities': ['opportunities', ACTIONS.CRM_OPPORTUNITY_CREATE],
  'PUT /api/opportunities/:id': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'POST /api/opportunities/:id/interactions': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/opportunity-detail': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'PUT /api/opportunity': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'POST /api/opportunity-interactions': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/goals': ['goals', ACTIONS.MODULE_GOALS_VIEW],
  'PUT /api/goals': ['goals', ACTIONS.MODULE_GOALS_VIEW],
  'GET /api/vigia/priorities': ['vigia', ACTIONS.MODULE_VIGIA_VIEW],
  'GET /api/vigia/commercial-behavior': ['vigia', ACTIONS.MODULE_DASHBOARD_VIEW],
  'GET /api/agt003/avancys/cobro-por-comercial': ['vigia', ACTIONS.MODULE_DASHBOARD_VIEW],
  'GET /api/agt003/avancys/comisiones': ['vigia', ACTIONS.MODULE_DASHBOARD_VIEW],
  'GET /api/agt003/contratos-clientes': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'GET /api/agt003/mi-semana/outlook': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'GET /api/agt003/catalogo': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/agt003/quote-rates': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'POST /api/agt003/quote-rates': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/agt003/quotes': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'GET /api/agt003/quote': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'POST /api/agt003/quotes': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'PUT /api/agt003/quote': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'DELETE /api/agt003/quote': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'POST /api/agt003/quote/link': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'POST /api/agt003/quote/use-in-opportunity': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/avancys/mis-clientes': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'GET /api/avancys/cliente': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'PUT /api/avancys/cliente-enlace': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'PUT /api/avancys/cliente-provision': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'POST /api/vigia/copilot/preflight': ['vigia', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/vigia/copilot/generate': ['vigia', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/vigia/copilot/feedback': ['vigia', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/agt003/lead-analysis': ['opportunities', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'GET /api/agt003/lead-analysis': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'POST /api/agt003/lead-analysis-message': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/agt003/closure-form': ['opportunities', ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW],
  'PUT /api/agt003/closure-form': ['opportunities', ACTIONS.CRM_OPPORTUNITY_EDIT],
  'GET /api/agt003/chat': ['opportunities', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/agt003/chat': ['opportunities', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/agt003/chat/confirm': ['opportunities', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/agt003/chat/discard': ['opportunities', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],
  'POST /api/agt003/meeting-brief': ['opportunities', ACTIONS.AI_COMMERCIAL_DRAFT_RUN],

  'GET /api/tenders': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Puente ficha de empresa → expediente: proyección de sólo lectura de lo que la pantalla de Empresa ya muestra.
  'GET /api/tender-dossier-company-documents': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Matriz de cumplimiento: una fila por requisito del pliego, con su soporte y su estado al cierre. Sólo lectura.
  'GET /api/tender-compliance-matrix': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Tablero de procesos abiertos: el cruce de todos los expedientes con cierre por delante. Sólo lectura.
  'GET /api/tender-open-board': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'GET /api/tender-semana': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'GET /api/tender-mi-dia': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-mi-dia/hecho': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Ofertas presentadas (encargo del 2026-11-07): registrar presentada o no con evidencia, su resultado, los
  // indicadores del año y el aviso de cierres con GO sin registro.
  'GET /api/tender-offer-record': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-offer-submission': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-offer-result': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'GET /api/tender-offer-indicators': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Paquete de la oferta: la lista de lo que va y el índice. Sin bytes y sin URLs firmadas en el cuerpo.
  'GET /api/tender-offer-package': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Mejora 5: revisar el Excel de la propuesta económica antes de radicar. Lee el archivo, no lo guarda.
  'POST /api/tender-economic-offer-check': ['tenders', ACTIONS.LICITACIONES_VIEW],
  // Crear a mano un proceso que no está en SECOP: traerlo al CRM es el mismo acto que convertirlo desde el Radar.
  'POST /api/tenders/manual': ['tenders', ACTIONS.LICITACIONES_CONVERT],
  'POST /api/tender-manual': ['tenders', ACTIONS.LICITACIONES_CONVERT],
  'POST /api/tender-documents-analyze-agent-preview': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'GET /api/agt002-reanalysis-status': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'GET /api/agt002-initial-analysis-status': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'GET /api/agt002-initial-analysis-report': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'GET /api/agt002-manual-reanalysis': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'POST /api/agt002-manual-reanalysis': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'GET /api/agt002-clarifications': ['tenders', ACTIONS.LICITACIONES_WORKBENCH_USE],
  'POST /api/agt002-clarifications': ['tenders', ACTIONS.LICITACIONES_WORKBENCH_USE],
  // Punto 4 de las aclaraciones: guardar en la ficha de la empresa lo que es de la empresa. Escribe la ficha,
  // así que pide el permiso de la ficha, no el de la Mesa.
  'POST /api/tender-company-evidence-decision': ['tenders', ACTIONS.LICITACIONES_COMPANY_EVIDENCE_DECIDE],
  // F14: lo que Vig-IA propone a la ficha desde un expediente. Se ve con la ficha y se decide con la custodia.
  'GET /api/tender-company-fact-proposals': ['tenders', ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE],
  'POST /api/tender-company-fact-proposals/decision': ['tenders', ACTIONS.LICITACIONES_COMPANY_EVIDENCE_DECIDE],
  'POST /api/agt002-clarification-to-company-profile': ['tenders', ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE],
  // Lecciones de la empresa (Juan, 2026-11-07): sólo quien tiene el permiso de lecciones las ve y las decide.
  'GET /api/tender-lessons': ['tenders', ACTIONS.LICITACIONES_LESSONS_MANAGE],
  // Aliados para uniones temporales (Juan, 2026-11-09): lo ve y lo edita quien opera Licitaciones.
  'GET /api/tender-allies': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-allies/load': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-allies/company': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-allies/participation': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-allies/rup-upload-url': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-allies/rup': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-allies/capabilities': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-allies/website': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'GET /api/tender-allies/candidates': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'GET /api/tender-allies/company': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'GET /api/tender-experience-plan': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-experience-plan/propose': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-experience-plan/selection': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'GET /api/tender-filing-folder': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-filing-folder/request': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'GET /api/tender-allies/process-participants': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'GET /api/tender-requirements': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-requirements/focus': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'POST /api/tender-requirements/facts': ['tenders', ACTIONS.LICITACIONES_GO_NO_GO_APPROVE],
  'GET /api/tender-company-differential-conditions': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-company-differential-conditions': ['tenders', ACTIONS.LICITACIONES_CONFIGURE],
  'GET /api/tender-differential-benefits': ['tenders', ACTIONS.LICITACIONES_VIEW],
  'POST /api/tender-lessons/decision': ['tenders', ACTIONS.LICITACIONES_LESSONS_MANAGE],
  'POST /api/tender-agt002-governed-document-worksets': ['tenders', ACTIONS.AI_ANALYSIS_RUN],
  'GET /api/users': ['users', ACTIONS.USERS_MANAGE],
  'GET /api/access-catalog': ['users', ACTIONS.USERS_MANAGE],
  // IT → Agentes: vista de sólo lectura de la Plataforma de Agentes, con la misma protección que Usuarios y permisos.
  'GET /api/platform/agents': ['users', ACTIONS.USERS_MANAGE],
  'GET /api/platform/model-usage': ['users', ACTIONS.USERS_MANAGE],
  // IT → Agentes → funciones, modelos y cupos: lectura y propuestas/aprobaciones (sólo funciones platform.*).
  'GET /api/platform/agent-configuration': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/agent-configuration/proposals': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/agent-configuration/versions/:id/approve': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/agent-configuration/versions/:id/reject': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/agent-configuration/versions/:id/reactivate': ['users', ACTIONS.USERS_MANAGE],
  'GET /api/platform/ai-usage-profiles': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/ai-usage-profiles': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/ai-usage-profiles/:id/archive': ['users', ACTIONS.USERS_MANAGE],
  'POST /api/platform/ai-usage-profiles/:id/reactivate': ['users', ACTIONS.USERS_MANAGE],

  'GET /api/siio/bootstrap': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/fronts': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/records': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/records': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'PATCH /api/siio/records/:id': ['siio', ACTIONS.SIIO_SUBJECT_EDIT],
  'GET /api/siio/sources': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/avancys/facturacion-por-cliente': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/avancys/devengado': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/avancys/acceso': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/avancys/pyg-por-cliente': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/avancys/rentabilidad-aproximada': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/avancys/torre': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/sources': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'GET /api/siio/decisions': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/decisions': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'PATCH /api/siio/decisions/:id': ['siio', ACTIONS.SIIO_SUBJECT_EDIT],
  'GET /api/siio/board-reports': ['siio', ACTIONS.BOARD_PUBLICATION_VIEW],
  'GET /api/siio/financial-imports': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/financial-pulse': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/commercial-summary': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/recommendations': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/recommendations/generate': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'POST /api/siio/recommendations/:id/feedback': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'GET /api/siio/preguntas': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/preguntas': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/preguntas/aprendizaje': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/preguntas/conocimiento/:id/quitar': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/vigia/conversaciones': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'GET /api/siio/vigia/conversaciones/:id': ['siio', ACTIONS.SIIO_AREA_VIEW],
  'POST /api/siio/financial-imports/upload-url': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'POST /api/siio/financial-imports/process-upload': ['siio', ACTIONS.SIIO_SUBJECT_CREATE],
  'POST /api/siio/financial-imports/:id/validate': ['siio', ACTIONS.SIIO_SUBJECT_EDIT],
  'POST /api/siio/financial-imports/:id/publish': ['siio', ACTIONS.SIIO_SUBJECT_EDIT],
});
const SIIO_MANAGEMENT_RESOURCE = Object.freeze({ area_code: 'gerencia' });
const SIIO_PUBLISHED_BOARD_RESOURCE = Object.freeze({ status: 'presentado' });
export const SIIO_ENDPOINT_ACTIONS = Object.freeze({
  'GET /api/siio/bootstrap': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'board-published' }),
  'GET /api/siio/fronts': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/records': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/records': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'PATCH /api/siio/records/:id': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_EDIT, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/sources': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/sources': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/decisions': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/decisions': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'PATCH /api/siio/decisions/:id': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_EDIT, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/board-reports': Object.freeze({ action: ACTIONS.BOARD_PUBLICATION_VIEW, resource: SIIO_PUBLISHED_BOARD_RESOURCE, policy: 'board-published' }),
  'GET /api/siio/financial-imports': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/financial-pulse': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/commercial-summary': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/recommendations': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/recommendations/generate': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/recommendations/:id/feedback': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  // Pregúntele a Vig-IA (Juan, 2026-11-19): todo el que ve la Torre puede preguntar, por eso basta con ver el área.
  'GET /api/siio/preguntas': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/preguntas': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/preguntas/aprendizaje': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/preguntas/conocimiento/:id/quitar': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  // Conversaciones (Juan, 2026-11-20): cada perfil ve solo las suyas.
  'GET /api/siio/vigia/conversaciones': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'GET /api/siio/vigia/conversaciones/:id': Object.freeze({ action: ACTIONS.SIIO_AREA_VIEW, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/financial-imports/upload-url': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/financial-imports/process-upload': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_CREATE, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/financial-imports/:id/validate': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_EDIT, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
  'POST /api/siio/financial-imports/:id/publish': Object.freeze({ action: ACTIONS.SIIO_SUBJECT_EDIT, resource: SIIO_MANAGEMENT_RESOURCE, policy: 'management' }),
});
export function requireModuleAction(profile, endpointModule) {
  return requireAction(profile, MODULE_ENDPOINT_ACTIONS[endpointModule], {});
}
export function requirePrioritiesAction(profile) {
  if (can(profile, ACTIONS.MODULE_ALERTS_VIEW) || can(profile, ACTIONS.MODULE_VIGIA_VIEW)) return true;
  return requireAction(profile, ACTIONS.MODULE_VIGIA_VIEW, {});
}
function throwSiioForbidden() {
  const error = new Error('No tiene permisos para acceder al SIIO / F2 gerencial.');
  error.status = 403;
  error.code = 'FORBIDDEN';
  throw error;
}
export function requireSiioEndpointAccess(profile, methodRoute) {
  requireModuleAction(profile, 'siio');
  const endpoint = SIIO_ENDPOINT_ACTIONS[methodRoute];
  // SIIO rows have no canonical area/subarea relation yet, so directors fail
  // closed until Task 11 can derive a resource from the server-side record.
  if (!endpoint || profile?.role === 'director') throwSiioForbidden();
  if (profile?.role === 'junta') {
    if (endpoint.policy !== 'board-published') throwSiioForbidden();
    return requireAction(profile, ACTIONS.BOARD_PUBLICATION_VIEW, SIIO_PUBLISHED_BOARD_RESOURCE);
  }
  return requireAction(profile, endpoint.action, endpoint.resource);
}

function normalizeUserRole(value) {
  const raw = String(value || 'comercial').trim().toLowerCase();
  if (raw === 'directivo') return 'director';
  if (raw === 'directivo de solo consulta' || raw === 'solo_consulta' || raw === 'solo consulta') return 'consulta';
  return raw;
}
function getBearerToken(req) {
  const raw = req.headers.authorization || '';
  const match = String(raw).match(/^Bearer\s+(.+)$/i);
  return match ? match[1] : null;
}
function isExactNonblankString(value) {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}
export function normalizeWhatsappPhone(value) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return null;
  const normalized = typeof value === 'string' ? value.trim() : '';
  if (!/^\+[1-9][0-9]{7,14}$/.test(normalized)) throw accessValidationError('El número de WhatsApp debe usar formato internacional E.164, por ejemplo +573001234567.');
  return normalized;
}
function normalizeAccessAssignments(rows) {
  if (!Array.isArray(rows)) throw new Error('Asignaciones de área inválidas.');
  const assignments = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)
      || !isExactNonblankString(row.area_code)
      || (row.subarea_code !== null && !isExactNonblankString(row.subarea_code))) {
      throw new Error('Asignaciones de área inválidas.');
    }
    const key = `${row.area_code}\u0000${row.subarea_code ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      assignments.push({ area_code: row.area_code, subarea_code: row.subarea_code });
    }
  }
  return assignments;
}
function normalizeAccessPermissions(rows) {
  if (!Array.isArray(rows)) throw new Error('Permisos inválidos.');
  const permissions = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || !isExactNonblankString(row.permission_code)) {
      throw new Error('Permisos inválidos.');
    }
    if (!seen.has(row.permission_code)) {
      seen.add(row.permission_code);
      permissions.push(row.permission_code);
    }
  }
  return permissions;
}

const PROFILE_ROLES = new Set(['admin','gerencia','director','comercial','colaborador','junta','consulta']);
const MODULE_PERMISSION_CODE_SET = new Set(MODULE_PERMISSION_CODES);
const MAX_PROFILE_ACCESS_ROWS = 100;
function accessValidationError(message) { const error = new Error(message); error.status = 400; return error; }
function profileAdministrationFailure(cause) {
  const error = new Error('No se pudo actualizar el perfil. Intente nuevamente.', { cause });
  error.status = 500;
  error.code = 'PROFILE_ADMIN_UPDATE_FAILED';
  return error;
}
function profileAdministrationConflict(cause) {
  const error = new Error('El perfil ya existe. Recargue la lista y edite el registro existente.', { cause });
  error.status = 409;
  error.code = 'PROFILE_ADMIN_CONFLICT';
  return error;
}
function normalizedProfileEmail(value) { return String(value || '').trim().toLowerCase(); }
export function assertNoAdminSelfLockout(currentProfile, { profileId, microsoftEmail, role, active, permissions }) {
  const sameProfile = Boolean(profileId && currentProfile?.id && profileId === currentProfile.id);
  const currentEmail = normalizedProfileEmail(currentProfile?.microsoft_email);
  const targetEmail = normalizedProfileEmail(microsoftEmail);
  const sameEmail = Boolean(currentEmail && targetEmail && currentEmail === targetEmail);
  const removesUsersModule = Array.isArray(permissions) && !permissions.includes('modulo_usuarios');
  if ((sameProfile || sameEmail) && (!active || role !== 'admin' || removesUsersModule)) throw accessValidationError('No puede desactivar, cambiar su propio rol de administrador ni retirarse Usuarios y Permisos.');
}
function catalogAccessFailure(cause) { const error = new Error('No se pudo validar el catálogo de acceso.', { cause }); error.status = 500; error.code = 'ACCESS_CATALOG_UNAVAILABLE'; return error; }
function profileAccessReadFailure(cause) { const error = new Error('No se pudo cargar la configuración de acceso.', { cause }); error.status = 500; error.code = 'PROFILE_ACCESS_READ_FAILED'; return error; }
function profileAccessWriteFailure(cause) { const error = new Error('No se pudo guardar el alcance de acceso. Intente nuevamente.', { cause }); error.status = 500; error.code = 'PROFILE_ACCESS_WRITE_FAILED'; return error; }
function validateAccessCatalog(catalog) {
  if (!catalog || !Array.isArray(catalog.areas) || !Array.isArray(catalog.subareas) || !Array.isArray(catalog.permissions)) throw new Error('Catálogo de acceso inválido.');
  for (const area of catalog.areas) if (!area || !isExactNonblankString(area.code) || !isExactNonblankString(area.name)) throw new Error('Catálogo de áreas inválido.');
  for (const subarea of catalog.subareas) if (!subarea || !isExactNonblankString(subarea.code) || !isExactNonblankString(subarea.area_code) || !isExactNonblankString(subarea.name)) throw new Error('Catálogo de subáreas inválido.');
  for (const permission of catalog.permissions) if (!permission || !isExactNonblankString(permission.code) || !isExactNonblankString(permission.name) || typeof permission.description !== 'string') throw new Error('Catálogo de permisos inválido.');
  return catalog;
}
export function normalizeProfileAccessRequest(body, catalog, role) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.areas)) throw accessValidationError('Debe enviar las áreas de alcance.');
  if (!Array.isArray(body.permissions)) throw accessValidationError('Debe enviar los permisos de acceso.');
  if (body.areas.length > MAX_PROFILE_ACCESS_ROWS || body.permissions.length > MAX_PROFILE_ACCESS_ROWS) throw accessValidationError(`Máximo ${MAX_PROFILE_ACCESS_ROWS} asignaciones o permisos.`);
  validateAccessCatalog(catalog);
  const areaCodes = new Set(catalog.areas.map(area => area.code));
  const subareasByCode = new Map(catalog.subareas.map(subarea => [subarea.code, subarea]));
  const permissionCodes = new Set(catalog.permissions.map(permission => permission.code));
  const areas = normalizeAccessAssignments(body.areas);
  const permissions = [];
  const seenPermissions = new Set();
  for (const permission of body.permissions) {
    if (!isExactNonblankString(permission) || !permissionCodes.has(permission)) throw accessValidationError('Permiso de acceso no válido.');
    if (!seenPermissions.has(permission)) { seenPermissions.add(permission); permissions.push(permission); }
  }
  for (const assignment of areas) {
    if (!areaCodes.has(assignment.area_code)) throw accessValidationError('Área de alcance no válida.');
    if (assignment.subarea_code !== null) {
      const subarea = subareasByCode.get(assignment.subarea_code);
      if (!subarea || subarea.area_code !== assignment.area_code) throw accessValidationError('Subárea de alcance no válida para el área seleccionada.');
    }
  }
  for (const assignment of areas) if (assignment.subarea_code === null && areas.some(other => other.area_code === assignment.area_code && other.subarea_code !== null)) throw accessValidationError('La asignación de área es ambigua: seleccione toda el área o sus subáreas.');
  for (const permission of permissions) {
    if (MODULE_PERMISSION_CODE_SET.has(permission) && !isModulePermissionEligible(role, permission)) {
      throw accessValidationError(`El módulo ${permission === 'licitaciones' ? 'Licitaciones' : 'seleccionado'} no aplica para este rol.`);
    }
    // Solo consulta = sólo módulos de lectura; nunca custodia, eliminar oportunidades ni pilotos de IA.
    if (isReadOnlyRole(role) && !MODULE_PERMISSION_CODE_SET.has(permission)) throw accessValidationError('El perfil de solo consulta no admite permisos de operación.');
  }
  return { areas, permissions };
}
// "Puede tener oportunidades propias (vista comercial)": sólo para roles humanos no comerciales y nunca para solo consulta.
// Devuelve el fragmento para p_profile; si el cliente no lo envía, el RPC conserva el valor guardado.
export function normalizeCanOwnOpportunities(body, role) {
  if (!body || !Object.hasOwn(body, 'can_own_opportunities')) return {};
  const value = body.can_own_opportunities === true;
  if (value && isReadOnlyRole(role)) throw accessValidationError('El perfil de solo consulta no puede tener oportunidades propias.');
  return { can_own_opportunities: value && role !== 'comercial' };
}
export function legacyCommercialAreaFromAssignments(areas) {
  if (!Array.isArray(areas) || areas.length !== 1 || areas[0]?.area_code !== 'comercial') return null;
  return ({ seguridad_fisica: 'seguridad_fisica', tecnologia: 'tecnologia', licitaciones: 'licitacion_publica' })[areas[0].subarea_code] || null;
}
export function enrichProfilesWithAccess(profiles, assignmentRows, permissionRows) {
  if (!Array.isArray(profiles)) throw new Error('Perfiles inválidos.');
  if (!Array.isArray(assignmentRows)) throw new Error('Asignaciones inválidas.');
  if (!Array.isArray(permissionRows)) throw new Error('Permisos inválidos.');
  const profileIds = new Set();
  for (const profile of profiles) {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile) || !isExactNonblankString(profile.id) || profileIds.has(profile.id)) throw new Error('Perfiles inválidos.');
    profileIds.add(profile.id);
  }
  const areasByProfile = new Map();
  for (const row of assignmentRows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || !isExactNonblankString(row.profile_id)) throw new Error('Asignaciones inválidas.');
    if (!profileIds.has(row.profile_id)) throw new Error('Asignación para perfil inesperado.');
    const rows = areasByProfile.get(row.profile_id) || [];
    rows.push(row);
    areasByProfile.set(row.profile_id, rows);
  }
  const permissionsByProfile = new Map();
  for (const row of permissionRows) {
    if (!row || typeof row !== 'object' || Array.isArray(row) || !isExactNonblankString(row.profile_id)) throw new Error('Permisos inválidos.');
    if (!profileIds.has(row.profile_id)) throw new Error('Permiso para perfil inesperado.');
    const rows = permissionsByProfile.get(row.profile_id) || [];
    rows.push(row);
    permissionsByProfile.set(row.profile_id, rows);
  }
  return profiles.map(profile => ({
    ...profile,
    areas: normalizeAccessAssignments(areasByProfile.get(profile.id) || []),
    permissions: normalizeAccessPermissions(permissionsByProfile.get(profile.id) || []),
  }));
}
async function getActiveAccessCatalog(database) {
  try {
    const [areas, subareas, permissions] = await Promise.all([
      must(database.from('psi_org_areas').select('code,name').eq('active', true).order('name').order('code')),
      must(database.from('psi_org_subareas').select('code,area_code,name').eq('active', true).order('area_code').order('name').order('code')),
      must(database.from('psi_access_permissions').select('code,name,description').eq('active', true).order('name').order('code')),
    ]);
    return validateAccessCatalog({ areas, subareas, permissions });
  } catch (error) { throw catalogAccessFailure(error); }
}
async function readProfileAccess(database, profileId) {
  try {
    const [areaRows, permissionRows] = await Promise.all([
      must(database.from('psi_profile_area_assignments').select('area_code,subarea_code,created_by').eq('profile_id', profileId)),
      must(database.from('psi_profile_permissions').select('permission_code,created_by').eq('profile_id', profileId)),
    ]);
    return { areas: normalizeAccessAssignments(areaRows), permissions: normalizeAccessPermissions(permissionRows), areaRows, permissionRows };
  } catch (error) { throw profileAccessWriteFailure(error); }
}
export async function replaceProfileAccess(database, { profileId, actorProfileId, before, after }) {
  try {
    // Supabase REST has no shared transaction here. If a later write fails we best-effort restore the exact old rows.
    await must(database.from('psi_profile_area_assignments').delete().eq('profile_id', profileId));
    await must(database.from('psi_profile_permissions').delete().eq('profile_id', profileId));
    if (after.areas.length) await must(database.from('psi_profile_area_assignments').insert(after.areas.map(area => ({ ...area, profile_id: profileId, created_by: actorProfileId }))));
    if (after.permissions.length) await must(database.from('psi_profile_permissions').insert(after.permissions.map(permission_code => ({ permission_code, profile_id: profileId, created_by: actorProfileId }))));
    await must(database.from('psi_access_audit_log').insert({ actor_profile_id: actorProfileId, target_profile_id: profileId, action: 'profile.access.replace', before_state: { areas: before.areas, permissions: before.permissions }, after_state: after }));
  } catch (error) {
    console.error('Profile access write failed; attempting compensation restore', error);
    try {
      await must(database.from('psi_profile_area_assignments').delete().eq('profile_id', profileId));
      await must(database.from('psi_profile_permissions').delete().eq('profile_id', profileId));
      if (before.areaRows.length) await must(database.from('psi_profile_area_assignments').insert(before.areaRows.map(({ area_code, subarea_code, created_by }) => ({ profile_id: profileId, area_code, subarea_code, created_by }))));
      if (before.permissionRows.length) await must(database.from('psi_profile_permissions').insert(before.permissionRows.map(({ permission_code, created_by }) => ({ profile_id: profileId, permission_code, created_by }))));
    } catch (restoreError) { console.error('Profile access compensation restore failed', restoreError); }
    throw profileAccessWriteFailure(error);
  }
}
const profileAdminSelect = 'id,full_name,microsoft_email,whatsapp_phone,role,active,commercial_area,can_edit_customer_segment,created_at';
function profileExpectedSnapshot(profile) {
  return {
    id: profile.id,
    full_name: profile.full_name,
    microsoft_email: profile.microsoft_email,
    role: profile.role,
    active: profile.active,
    commercial_area: profile.commercial_area ?? null,
    can_edit_customer_segment: profile.can_edit_customer_segment === true,
    whatsapp_phone: profile.whatsapp_phone ?? null,
  };
}
export async function acquireProfileAdministrationLock(database, actorProfileId) {
  try {
    const operationId = await must(database.rpc('psi_admin_acquire_profile_lock', { p_actor_profile_id: actorProfileId }));
    if (!isExactNonblankString(operationId)) throw new Error('Lock de administración inválido.');
    return operationId;
  } catch (error) {
    if (error?.code === '55P03' || error?.code === '23505') {
      const busy = new Error('Otra administración de perfiles está en curso. Intente nuevamente en unos segundos.', { cause: error });
      busy.status = 409;
      busy.code = 'PROFILE_ADMIN_BUSY';
      throw busy;
    }
    throw profileAdministrationFailure(error);
  }
}
export async function releaseProfileAdministrationLock(database, operationId, actorProfileId) {
  if (!operationId) return;
  try {
    await must(database.rpc('psi_admin_release_profile_lock', { p_operation_id: operationId, p_actor_profile_id: actorProfileId }));
  } catch (error) { console.error('Could not release profile administration lock; lease will expire', error); }
}
export async function persistProfileAccessChange(database, { mode, targetId, beforeProfile, profileValues, afterAccess, actorProfileId, operationId }) {
  try {
    const row = await must(database.rpc('psi_admin_persist_profile_access', {
      p_mode: mode,
      p_target_id: beforeProfile?.id || targetId || null,
      p_expected_profile: beforeProfile ? profileExpectedSnapshot(beforeProfile) : null,
      p_profile: profileValues,
      p_areas: afterAccess.areas,
      p_permissions: afterAccess.permissions,
      p_actor_profile_id: actorProfileId,
      p_operation_id: operationId,
    }));
    if (!row || typeof row !== 'object' || Array.isArray(row) || !isExactNonblankString(row.id)) throw new Error('Respuesta transaccional de perfil inválida.');
    return row;
  } catch (error) {
    if (error?.code === '23505') throw profileAdministrationConflict(error);
    if (error?.code === '40001') {
      const stale = new Error('El perfil cambió mientras se guardaba. Recargue y vuelva a intentar.', { cause: error });
      stale.status = 409;
      stale.code = 'PROFILE_ADMIN_STALE';
      throw stale;
    }
    if (error?.code === '55P03') {
      const busy = new Error('La operación de administración expiró o perdió el lock. Recargue y vuelva a intentar.', { cause: error });
      busy.status = 409;
      busy.code = 'PROFILE_ADMIN_BUSY';
      throw busy;
    }
    throw profileAdministrationFailure(error);
  }
}
function authContextUnavailable(cause) {
  const error = new Error('No se pudo validar el acceso del usuario.', { cause });
  error.status = 500;
  error.code = 'AUTH_CONTEXT_UNAVAILABLE';
  return error;
}
const READ_ONLY_SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export function assertReadOnlyRoleMethod(profile, method) {
  if (isReadOnlyRole(profile?.role) && !READ_ONLY_SAFE_METHODS.has(String(method || 'GET').toUpperCase())) {
    const error = new Error('Su perfil es de solo consulta; no puede modificar información.');
    error.status = 403;
    error.code = 'READ_ONLY_PROFILE';
    throw error;
  }
  return true;
}
export async function getAuthContext(req) {
  const database = requireDb();
  const token = getBearerToken(req);
  if (!token) {
    const error = new Error('Debe iniciar sesión.');
    error.status = 401;
    throw error;
  }
  // Inicio de sesión común (opción A, 25-nov): con SIIO_FIREBASE_LOGIN_PROJECT definida también se acepta la sesión
  // del directorio de SecurityOps; la persona se cruza por su correo de Microsoft. La sesión propia del SIIO no cambia.
  const firebaseProject = firebaseLoginProjectId(process.env);
  const viaFirebase = Boolean(firebaseProject && isFirebaseIdTokenFor(token, firebaseProject));
  let userData;
  let directorioClaims = null;
  if (viaFirebase) {
    let identity;
    try {
      identity = await verifyFirebaseIdToken(token, { projectId: firebaseProject });
    } catch (verifyError) {
      console.warn('siio_firebase_session_rejected', { code: verifyError?.code || 'firebase_token_error' });
      const error = new Error('Sesión inválida o vencida.');
      error.status = 401;
      throw error;
    }
    userData = { user: { id: `firebase:${identity.uid}`, email: identity.email, provider: 'firebase' } };
    directorioClaims = identity.claims;
    // Sin el acceso que da SecurityOps no se consulta nada más (ni siquiera si existe un perfil con ese correo).
    if (directorioClaims?.siio !== true) {
      const error = new Error('Esta cuenta no tiene acceso al SIIO.');
      error.status = 403;
      error.code = 'SIIO_SIN_PERFIL';
      throw error;
    }
  } else {
    // (1) Con el cambio definitivo encendido, solo vale la sesión del directorio común: una sesión vieja de Supabase
    // no puede entrar por la puerta de atrás (sin la marca de SecurityOps ni el código de los administradores).
    if (loginDirectorioActivo(process.env)) {
      const error = new Error('El SIIO cambió de inicio de sesión. Vuelva a entrar.');
      error.status = 401;
      error.code = 'SIIO_ENTRAR_DE_NUEVO';
      throw error;
    }
    const { data, error: userError } = await database.auth.getUser(token);
    if (userError || !data?.user?.id) {
      const error = new Error('Sesión inválida o vencida.');
      error.status = 401;
      throw error;
    }
    userData = data;
  }
  let profile;
  try {
    const profileQuery = database.from('psi_sales_profiles').select('id,full_name,microsoft_email,auth_user_id,role,active,commercial_area,can_edit_customer_segment,can_own_opportunities');
    profile = await must((viaFirebase ? profileQuery.eq('microsoft_email', userData.user.email) : profileQuery.eq('auth_user_id', userData.user.id)).maybeSingle());
  } catch (error) {
    throw authContextUnavailable(error);
  }
  if (!profile || profile.active !== true) {
    const error = new Error(viaFirebase ? 'Esta cuenta no tiene acceso al SIIO.' : 'El usuario no tiene perfil comercial activo.');
    error.status = 403;
    // La pantalla lo reconoce para mostrar «No tienes acceso al SIIO» (p. ej. un guarda que entra con su cuenta del directorio).
    error.code = 'SIIO_SIN_PERFIL';
    throw error;
  }
  if (viaFirebase) {
    // Acceso al SIIO decidido por SecurityOps (marca `siio`) y código de 6 dígitos para quien lo administra.
    const decisionDirectorio = decidirSesionDirectorio({ claims: directorioClaims, role: profile.role });
    if (!decisionDirectorio.permitir) {
      if (decisionDirectorio.codigo === 'SIIO_REQUIERE_2FA') console.info('siio_2fa_requerido', { cuenta: userData.user.id, perfil: profile.id });
      const error = new Error(decisionDirectorio.codigo === 'SIIO_REQUIERE_2FA'
        ? 'Para administrar el SIIO hay que entrar con el código de 6 dígitos.'
        : 'Esta cuenta no tiene acceso al SIIO.');
      error.status = 403;
      error.code = decisionDirectorio.codigo;
      throw error;
    }
  }
  // Barrera global del rol de solo consulta: cualquier método que no sea de lectura se rechaza aquí, antes de cualquier
  // ruta (CRM, SIIO, Licitaciones/AGT-002, usuarios, IA). Las acciones de access-control.js ya lo excluyen; esto es el
  // respaldo para rutas que autorizan por permiso de módulo.
  assertReadOnlyRoleMethod(profile, req?.method);
  const { auth_user_id: _internalAuthUserId, ...authorizedProfile } = profile;
  // Access scope is server-derived from trusted profile assignment tables.
  try {
    const [assignmentsResult, permissionsResult] = await Promise.all([
      database.from('psi_profile_area_assignments').select('area_code,subarea_code').eq('profile_id', profile.id),
      database.from('psi_profile_permissions').select('permission_code').eq('profile_id', profile.id)
    ]);
    if (assignmentsResult.error) throw assignmentsResult.error;
    if (permissionsResult.error) throw permissionsResult.error;
    const areas = normalizeAccessAssignments(assignmentsResult.data);
    const permissions = normalizeAccessPermissions(permissionsResult.data);
    return { user: userData.user, profile: { ...authorizedProfile, areas, permissions }, token };
  } catch (error) {
    throw authContextUnavailable(error);
  }
}
function sendAuthError(res, error) {
  sendError(res, error, error?.status || 500);
}
function sendActionableReviewError(res, error) {
  const status = error?.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: error?.message || String(error), code: error?.code || 'review_internal_error' });
}
// §12.1: una sola consulta autorizadora resuelve item -> oportunidad desde el
// ID opaco antes de evaluar §7; nunca confía en opportunity_id del cliente.
async function loadActionableReviewItemContext(database, itemId) {
  if (!isValidUuid(itemId)) return null;
  const items = await must(database.from('psi_tender_actionable_review_items').select('id,opportunity_id,tender_id,analysis_run_id,requirement_id,created_at').eq('id', itemId));
  const item = items[0];
  if (!item) return null;
  const opportunity = await must(database.from('psi_sales_opportunities').select('id,owner_id').eq('id', item.opportunity_id).single());
  return { item, opportunity };
}

// AGT-002 conocimiento — GREEN 4C: resolución server-side de la cadena
// knowledge item/version -> resolución fuente -> pendiente -> oportunidad
// (design §12.1). Nunca confía en un opportunity_id ni review_item_id
// enviado por el cliente para estas rutas: todo se deriva del ID opaco.
async function loadTenderKnowledgeItemContext(database, knowledgeItemId) {
  if (!isValidUuid(knowledgeItemId)) return null;
  const items = await must(database.from('psi_tender_knowledge_items')
    .select('id,source_review_item_id,source_resolution_event_id,scope_type,scope_value,created_at')
    .eq('id', knowledgeItemId));
  const knowledgeItem = items[0];
  if (!knowledgeItem) return null;
  const reviewContext = await loadActionableReviewItemContext(database, knowledgeItem.source_review_item_id);
  if (!reviewContext) return null;
  return { knowledgeItem, ...reviewContext };
}
async function loadTenderKnowledgeVersionContext(database, knowledgeVersionId) {
  if (!isValidUuid(knowledgeVersionId)) return null;
  const versions = await must(database.from('psi_tender_knowledge_versions')
    .select('id,knowledge_item_id,version,reusable_summary,valid_from,valid_until,review_on,tags,confidentiality,agent_reuse_allowed,responsible_profile_id,sanitization_attestation,created_at')
    .eq('id', knowledgeVersionId));
  const version = versions[0];
  if (!version) return null;
  const itemContext = await loadTenderKnowledgeItemContext(database, version.knowledge_item_id);
  if (!itemContext) return null;
  return { version, ...itemContext };
}
// §10.1: la resolución vigente es el último `outcome_recorded` cerrado no
// invalidado por una `reopened` posterior; espejo de
// `psi_agt002_review_resolution_is_vigente` en SQL, usado aquí sólo para
// derivar server-side el `resolution_event_id` que el cliente nunca envía.
const CLOSED_ACTIONABLE_REVIEW_OUTCOMES = new Set(['aclarado_con_soporte', 'riesgo_confirmado', 'no_aplica']);
async function loadVigenteActionableReviewResolutionEventId(database, reviewItemId) {
  const events = await must(database.from('psi_tender_actionable_review_events')
    .select('id,sequence,event_type,outcome')
    .eq('review_item_id', reviewItemId)
    .order('sequence', { ascending: false }));
  for (const event of events) {
    if (event.event_type === 'reopened') return null;
    if (event.event_type === 'outcome_recorded' && CLOSED_ACTIONABLE_REVIEW_OUTCOMES.has(event.outcome)) return event.id;
  }
  return null;
}

// §16/Fase 4: el adaptador SharePoint real sólo se construye cuando todas las
// credenciales/objetivos de Graph están configurados; si falta cualquiera, la
// ruta de publicación trata SharePoint como no disponible y falla cerrado
// (§16.4). `__setTenderKnowledgeSharePointAdapterForTests` sigue el mismo
// patrón de inyección de prueba que `__setAgt002WorkbenchWorkerTestBridgeClient`.
let tenderKnowledgeSharePointAdapterOverride;
export function __setTenderKnowledgeSharePointAdapterForTests(adapter) { tenderKnowledgeSharePointAdapterOverride = adapter; }
function resolveTenderKnowledgeSharePointAdapter() {
  if (tenderKnowledgeSharePointAdapterOverride !== undefined) return tenderKnowledgeSharePointAdapterOverride;
  const baseUrl = process.env.TENDER_KNOWLEDGE_SHAREPOINT_GRAPH_BASE_URL;
  const siteId = process.env.TENDER_KNOWLEDGE_SHAREPOINT_SITE_ID;
  const driveId = process.env.TENDER_KNOWLEDGE_SHAREPOINT_DRIVE_ID;
  const accessToken = process.env.TENDER_KNOWLEDGE_SHAREPOINT_ACCESS_TOKEN;
  if (!baseUrl || !siteId || !driveId || !accessToken) return null;
  return createTenderKnowledgeSharePointGraphAdapter({ baseUrl, siteId, driveId, accessToken });
}

// §14/Fase 3: el generador de candidatos sólo se activa cuando hay un modelo
// configurado; sin él, la ruta responde 503 `knowledge_generator_unavailable`
// en vez de invocar un cliente a medio configurar.
let tenderKnowledgeCandidateResponderOverride;
export function __setTenderKnowledgeCandidateResponderForTests(responder) { tenderKnowledgeCandidateResponderOverride = responder; }
function resolveTenderKnowledgeCandidateResponder() {
  if (tenderKnowledgeCandidateResponderOverride !== undefined) return tenderKnowledgeCandidateResponderOverride;
  const model = process.env.TENDER_KNOWLEDGE_CANDIDATE_MODEL;
  if (!model) return null;
  const client = createAgt003ClaudeClient();
  return Object.freeze({
    async respond(input) {
      const raw = await client.run({
        model,
        policy: input.system,
        input: { resolution: input.resolution, scope: input.scope, reference_date: input.reference_date, evidence: input.evidence },
        outputSchema: input.output_schema,
      });
      return raw.content;
    },
  });
}

function getPublicAppUrl(req) {
  const configured = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (configured) return configured.startsWith('http') ? configured : `https://${configured}`;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || (host && String(host).includes('localhost') ? 'http' : 'https');
  return host ? `${proto}://${host}` : 'https://siio.sn.premiumsecurity.ai';
}
function recomputeSummary(stages, opportunities) {
  return stages.map(stage => {
    const rows = opportunities.filter(o => o.stage_code === stage.code);
    return {
      stage_code: stage.code,
      stage_name: stage.name,
      stage_order: stage.stage_order,
      opportunities_count: rows.length,
      total_offer_value: rows.reduce((sum, o) => sum + Number(o.offer_value || 0), 0),
      weighted_pipeline_value: rows.reduce((sum, o) => sum + Number(o.weighted_pipeline_value || 0), 0)
    };
  });
}
export function clientProfileForTenderUi(profile, environment = process.env) {
  if (!profile || isTenderPublicUiEnabled(environment)) return profile;
  if (!Array.isArray(profile.permissions) || !profile.permissions.includes('licitaciones')) return profile;
  return {
    ...profile,
    permissions: profile.permissions.filter(permission => permission !== 'licitaciones'),
  };
}

export function bootstrapCapabilities(profile) {
  return Object.freeze({
    opportunities: can(profile, ACTIONS.MODULE_OPPORTUNITIES_VIEW),
    goals: can(profile, ACTIONS.MODULE_GOALS_VIEW),
    dashboard: can(profile, ACTIONS.MODULE_DASHBOARD_VIEW),
    alerts: can(profile, ACTIONS.MODULE_ALERTS_VIEW),
    vigia: can(profile, ACTIONS.MODULE_VIGIA_VIEW),
  });
}
const BOOTSTRAP_PROFILE_SELECT = 'id,full_name,role,active,can_own_opportunities,identity_type';
// Identidades técnicas (identity_type = 'agent', p. ej. la identidad de AGT-002) no son personas: no aparecen en listas
// de comerciales, usuarios ni propietarios. Nunca se borran ni se modifican desde el CRM.
function isAgentIdentity(profile) { return profile?.identity_type === 'agent'; }
export function assertEditableHumanProfile(profile) {
  if (!isAgentIdentity(profile)) return true;
  const error = new Error('Identidad técnica no editable');
  error.status = 403;
  error.code = 'AGENT_IDENTITY_READ_ONLY';
  throw error;
}
function crmResource(ownerId, assignment = {}) {
  return { area_code: assignment.area_code || 'comercial', subarea_code: assignment.subarea_code ?? null, owner_id: ownerId };
}
function assignmentsByProfile(rows = []) {
  const result = new Map();
  for (const row of rows) {
    if (!row?.profile_id || row.area_code !== 'comercial') continue;
    const assignments = result.get(row.profile_id) || [];
    assignments.push({ area_code: row.area_code, subarea_code: row.subarea_code ?? null });
    result.set(row.profile_id, assignments);
  }
  return result;
}
function canReadCrmRow(profile, row, ownerAssignments) {
  const ownerId = row?.owner_id;
  const assignments = ownerAssignments.get(ownerId) || [];
  if (assignments.some(assignment => can(profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW, crmResource(ownerId, assignment)))) return true;
  // Commercial ownership is already enforced by the action, while directors must
  // always match a canonical assignment from the server.
  return profile?.role !== 'director' && can(profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW, crmResource(ownerId));
}
function readableOwnerIds(profile, profiles, ownerAssignments, globalScope) {
  if (globalScope) return new Set(profiles.map(profileRow => profileRow.id));
  const ids = new Set([profile.id]);
  for (const profileRow of profiles) {
    if (canReadCrmRow(profile, { owner_id: profileRow.id }, ownerAssignments)) ids.add(profileRow.id);
  }
  return ids;
}
export function filterBootstrapForProfile(payload, currentProfile, environment = process.env) {
  const { profileAssignments = [], ...publicPayload } = payload;
  const capabilities = bootstrapCapabilities(currentProfile);
  const globalScope = globalCrmReadScopeRoles.has(currentProfile?.role);
  const ownerAssignments = assignmentsByProfile(profileAssignments);
  const humanProfiles = (payload.profiles || []).filter(profileRow => !isAgentIdentity(profileRow));
  const visibleOwnerIds = readableOwnerIds(currentProfile, humanProfiles, ownerAssignments, globalScope);
  const commercialData = capabilities.opportunities || capabilities.dashboard || capabilities.alerts || capabilities.vigia;
  const scopedOpportunities = globalScope ? payload.opportunities : payload.opportunities.filter(o => canReadCrmRow(currentProfile, o, ownerAssignments));
  const scopedTopClosing = globalScope ? payload.topClosing : payload.topClosing.filter(o => canReadCrmRow(currentProfile, o, ownerAssignments));
  const scopedMonthlyKpis = globalScope ? payload.monthlyKpis : payload.monthlyKpis.filter(k => visibleOwnerIds.has(k.owner_id));
  const scopedGoals = globalScope ? payload.goals : payload.goals.filter(g => !g.user_id || visibleOwnerIds.has(g.user_id));
  const needsProfiles = commercialData || capabilities.goals;
  const opportunities = commercialData ? scopedOpportunities : [];
  const stages = commercialData ? payload.stages : [];
  const services = commercialData || capabilities.goals ? payload.services : [];
  const lossReasons = capabilities.opportunities ? payload.lossReasons : [];
  const competitors = capabilities.opportunities ? (payload.competitors || []) : [];
  const summary = capabilities.dashboard || capabilities.vigia
    ? (globalScope ? payload.summary : recomputeSummary(stages, opportunities))
    : [];
  const topClosing = capabilities.dashboard ? scopedTopClosing : [];
  const monthlyKpis = capabilities.goals || capabilities.dashboard || capabilities.alerts || capabilities.vigia ? scopedMonthlyKpis : [];
  const goals = capabilities.goals || capabilities.dashboard || capabilities.alerts || capabilities.vigia ? scopedGoals : [];
  const profiles = (needsProfiles
    ? (globalScope ? humanProfiles : humanProfiles.filter(p => visibleOwnerIds.has(p.id)))
    : []).map(({ id, full_name, role, active, can_own_opportunities, identity_type }) => ({
      id,
      full_name,
      is_commercial: identity_type !== 'agent' && active !== false && (role === 'comercial' || can_own_opportunities === true),
    }));
  const totals = opportunities.reduce((acc, o) => {
    acc.count += 1;
    acc.pipeline += Number(o.offer_value || 0);
    acc.weighted += Number(o.weighted_pipeline_value || 0);
    if (o.stage_code === 'aprobado') acc.approved += Number(o.offer_value || 0);
    return acc;
  }, { count: 0, pipeline: 0, weighted: 0, approved: 0 });
  return { ...publicPayload, summary, opportunities, profiles, stages, services, lossReasons, competitors, topClosing, monthlyKpis, goals, totals: capabilities.dashboard || capabilities.vigia ? totals : { count: 0, pipeline: 0, weighted: 0, approved: 0 }, currentProfile: clientProfileForTenderUi(currentProfile, environment) };
}
function opportunityOwnerError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}
async function resolveActiveOpportunityOwner(database, ownerId) {
  if (!ownerId) throw opportunityOwnerError('El comercial responsable es obligatorio.', 400);
  const { data: owner, error } = await database.from('psi_sales_profiles').select('id,active,role,can_own_opportunities,identity_type').eq('id', ownerId).single();
  if (error) {
    if (error.code === 'PGRST116') throw opportunityOwnerError('El comercial responsable no existe.', 404);
    throw error;
  }
  if (!owner) throw opportunityOwnerError('El comercial responsable no existe.', 404);
  if (!owner.active) throw opportunityOwnerError('El comercial responsable debe estar activo.', 400);
  if (isAgentIdentity(owner)) throw opportunityOwnerError('Una identidad técnica no puede ser responsable de oportunidades.', 400);
  if (owner.role !== 'comercial' && owner.can_own_opportunities !== true) {
    throw opportunityOwnerError('El comercial responsable debe estar habilitado para ser propietario de oportunidades.', 400);
  }
  return owner;
}
async function requireExistingOpportunityAction(database, profile, ownerId, action) {
  const assignments = await must(database.from('psi_profile_area_assignments').select('area_code,subarea_code').eq('profile_id', ownerId));
  if (assignments.some(assignment => can(profile, action, crmResource(ownerId, assignment)))) return true;
  return requireAction(profile, action, crmResource(ownerId));
}
export async function requireOpportunityAction(database, profile, ownerId, action) {
  const owner = await resolveActiveOpportunityOwner(database, ownerId);
  return requireExistingOpportunityAction(database, profile, owner.id, action);
}
async function ensureOpportunityAccess(database, id, profile, action = ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW) {
  const opportunity = await must(database.from('psi_sales_opportunities').select('id,owner_id,client_id,service_type_code,company_name,customer_segment,regional_nombre,sede,quote_city,economic_sector,decision_maker_name,decision_maker_email,decision_maker_phone,stage_code,next_action_at,last_interaction_at,deleted_at').eq('id', id).single());
  if (opportunity.deleted_at) { const error = new Error('Oportunidad no encontrada.'); error.status = 404; throw error; }
  await requireExistingOpportunityAction(database, profile, opportunity.owner_id, action);
  return opportunity;
}

const opportunitySelect = '*';
const VIGIA_OPPORTUNITY_SELECT = 'id,owner_id,owner_name,company_name,stage_code,stage_name,stage_order,service_type_code,service_type_name,regional_nombre,offer_value,weighted_pipeline_value,next_action_at,last_interaction_at,updated_at,created_at,expected_close_date';
async function attachCommercialMetadata(database, rows) {
  const list = Array.isArray(rows) ? rows : [rows];
  if (!list.length) return rows;
  const ids = list.map(o => o?.id).filter(Boolean);
  const ownerIds = Array.from(new Set(list.map(o => o?.owner_id).filter(Boolean)));
  const [baseResult, profileResult, clientProfileById] = await Promise.all([
    ids.length ? database.from('psi_sales_opportunities').select('id,customer_segment').in('id', ids) : Promise.resolve({ data: [] }),
    ownerIds.length ? database.from('psi_sales_profiles').select('id,commercial_area,can_edit_customer_segment').in('id', ownerIds) : Promise.resolve({ data: [] }),
    readClientProfiles(database, ids)
  ]);
  if (baseResult.error) throw baseResult.error;
  if (profileResult.error) throw profileResult.error;
  const segmentById = new Map((baseResult.data || []).map(o => [o.id, o.customer_segment || null]));
  // El estado de la oferta y el archivo de las licitaciones (2026-11-25): el tablero contaba como activas las
  // cerradas con NO-GO y las archivadas. Sólo para las filas de licitación.
  const tenderIds = list.filter(o => o?.service_type_code === 'licitacion_publica').map(o => o.id).filter(Boolean);
  const tenderResult = tenderIds.length ? await database.from('psi_sales_opportunities').select('id,tender_offer_status,archived_at').in('id', tenderIds) : { data: [] };
  if (tenderResult.error) throw tenderResult.error;
  const tenderById = new Map((tenderResult.data || []).map(o => [o.id, { tender_offer_status: o.tender_offer_status ?? null, archived_at: o.archived_at ?? null }]));
  const profileById = new Map((profileResult.data || []).map(p => [p.id, p]));
  const enriched = list.map(o => {
    const owner = profileById.get(o.owner_id);
    return { ...o, ...(clientProfileById.get(o.id) || {}), ...(tenderById.get(o.id) || {}), customer_segment: segmentById.get(o.id) ?? o.customer_segment ?? null, owner_commercial_area: owner?.commercial_area || null, owner_can_edit_customer_segment: !!owner?.can_edit_customer_segment };
  });
  return Array.isArray(rows) ? enriched : enriched[0];
}
// AGT-003 — perfil del cliente (migración 113). Se lee y escribe aparte de la vista y del RPC de guardado: son datos
// opcionales de enriquecimiento. Si la migración aún no está aplicada (columna inexistente, 42703) se ignoran.
async function readClientProfiles(database, ids) {
  if (!ids.length) return new Map();
  const [profiles, deals] = await Promise.all([
    database.from('psi_sales_opportunities').select(['id', ...CLIENT_PROFILE_FIELDS].join(',')).in('id', ids),
    database.from('psi_sales_opportunities').select(`id,${CLIENT_DEAL_FIELD}`).in('id', ids),
  ]);
  if (profiles.error && profiles.error.code !== '42703') throw profiles.error;
  // Renovación / servicio nuevo (migración 173): con su propia tolerancia, para no perder el perfil si falta la columna.
  if (deals.error && deals.error.code !== '42703') throw deals.error;
  const byId = new Map((profiles.error ? [] : profiles.data || []).map(({ id, ...profile }) => [id, profile]));
  for (const row of deals.error ? [] : deals.data || []) byId.set(row.id, { ...(byId.get(row.id) || {}), [CLIENT_DEAL_FIELD]: row[CLIENT_DEAL_FIELD] ?? null });
  return byId;
}
async function saveClientProfile(database, opportunityId, body) {
  if (!opportunityId) return;
  if (hasClientProfileFields(body)) await must(database.from('psi_sales_opportunities').update(normalizeClientProfile(body)).eq('id', opportunityId).select('id').single());
  const deal = normalizeClientDeal(body);
  if (!deal) return;
  const { error } = await database.from('psi_sales_opportunities').update(deal).eq('id', opportunityId).select('id').single();
  if (error && error.code !== '42703') throw error;
}
// Sede y Comisión % salieron del formulario (Juan, 2026-10-08): si la edición no los envía, se conserva lo guardado.
async function keepHiddenOpportunityFields(database, opportunityId, body, payload, existing) {
  if (!Object.prototype.hasOwnProperty.call(body, 'sede')) payload.sede = existing.sede ?? null;
  if (!Object.prototype.hasOwnProperty.call(body, 'commission_rate')) {
    const stored = await must(database.from('psi_sales_opportunities').select('commission_rate').eq('id', opportunityId).single());
    payload.commission_rate = Number(stored?.commission_rate || 0);
  }
}
async function logCustomerSegmentChange(database, opportunityId, actorId, oldValue, newValue) {
  if ((oldValue || null) === (newValue || null)) return;
  await database.from('psi_sales_opportunity_audit_logs').insert({ opportunity_id: opportunityId, changed_by: actorId, field_name: 'customer_segment', old_value: oldValue || null, new_value: newValue || null, notes: 'Cambio de Cliente Nuevo / Cliente Actual' });
}
// Quién movió la etapa y cuándo. La FECHA de entrada la pone el disparador de la migración 145 (pasa por ahí
// cualquier camino, incluidas las rutas de licitaciones); esto agrega la persona, que el disparador no conoce.
async function logStageChange(database, opportunityId, actorId, oldValue, newValue) {
  if ((oldValue || null) === (newValue || null)) return;
  const { error } = await database.from('psi_sales_opportunity_audit_logs').insert({ opportunity_id: opportunityId, changed_by: actorId, field_name: 'stage_code', old_value: oldValue || null, new_value: newValue || null, notes: 'Cambio de etapa' });
  // Un fallo del registro no puede tumbar el cambio de etapa, que ya quedó guardado.
  if (error) console.warn('psi_sales_opportunity_audit_logs stage_code falló', { code: error.code || null });
}



const tenderSources = {
  'SECOP II': {
    base: 'https://www.datos.gov.co/resource/p6dx-8zbt.json',
    dateField: 'fecha_de_publicacion_del',
    select: 'entidad,departamento_entidad,ciudad_entidad,id_del_proceso,referencia_del_proceso,nombre_del_procedimiento,descripci_n_del_procedimiento,fase,estado_del_procedimiento,fecha_de_publicacion_del,fecha_de_recepcion_de,precio_base,codigo_principal_de_categoria,urlproceso,modalidad_de_contratacion,nombre_del_proveedor',
    nameFields: ['nombre_del_procedimiento','descripci_n_del_procedimiento']
  },
  'SECOP I': {
    base: 'https://www.datos.gov.co/resource/f789-7hwg.json',
    dateField: 'fecha_de_cargue_en_el_secop',
    select: 'nombre_entidad,departamento_entidad,municipio_entidad,numero_de_proceso,objeto_a_contratar,detalle_del_objeto_a_contratar,estado_del_proceso,fecha_de_cargue_en_el_secop,cuantia_proceso,ruta_proceso_en_secop_i',
    nameFields: ['objeto_a_contratar','detalle_del_objeto_a_contratar']
  }
};
const SECOP_PROCESSES_RESOURCE = 'https://www.datos.gov.co/resource/p6dx-8zbt.json';
const SECOP_DOCUMENTS_RESOURCE = 'https://www.datos.gov.co/resource/dmgg-8hin.json';
const DATOS_GOV_FETCH_POLICY = { allowedHosts: ['www.datos.gov.co'], allowedPath: /^\/resource\/[a-z0-9-]+\.json$/i };
const SECOP_DOCUMENT_FETCH_POLICY = { allowedHosts: ['community.secop.gov.co', 'secop.gov.co', '*.secop.gov.co', 'colombiacompra.gov.co', '*.colombiacompra.gov.co', 'www.datos.gov.co'] };
const TENDER_DISCOVERY_RECORD_CONCURRENCY = 5;
const TENDER_CHUNK_RECORD_CONCURRENCY = 5;
const TVEC_EVENTS_URL = 'https://operaciones.colombiacompra.gov.co/eventos-cotizacion-tvec';
const ESU_DATOS_GOV_ENTITY_TERMS = ['EMPRESA PARA LA SEGURIDAD URBANA', 'EMPRESA PARA LA SEGURIDAD Y SOLUCIONES URBANAS'];
const TVEC_RELEVANT_AGGREGATIONS = {
  'Soluciones de videovigilancia': 90,
  'Soluciones de Videovigilancia y sus mantenimientos II': 90,
  'Video-vigilancia ciudadana': 90,
  'Video Vigilancia': 85,
  'Conectividad IV': 45,
  'IAD Software por Catalogo II': 38,
  'IAD Software por Catálogo II': 38,
  'Nube pública V': 35,
  'Nube Privada IV': 35,
  'Productos y Servicios Electrónicos y Digitales de Confianza': 32
};
const tenderPositiveTerms = {
  'vigilancia y seguridad privada': 45, 'vigilancia y seguridad': 42, 'servicios de vigilancia': 40, 'servicio de vigilancia': 40,
  'vigilancia armada': 38, 'vigilancia privada': 38, 'vigilancia': 35,
  'seguridad privada': 35, 'seguridad electronica': 35, 'seguridad electrónica': 35, 'cctv': 35,
  'videovigilancia': 35, 'video vigilancia': 35, 'control de acceso': 30, 'biometrico': 22, 'biométrico': 22,
  'alarma': 22, 'monitoreo': 22, 'circuito cerrado': 30, 'guardas': 28, 'cedi': 20, 'bodega': 10
};
// Terms specific enough, on their own, to prove a process is about a PSI-offerable service.
// Bare "vigilancia" and "guardas" only rank a candidate; they require explicit physical-security context.
const tenderContextualPhysicalSecurityReason = 'vigilancia física contextual';
const tenderDirectServiceReason = 'objeto directo de seguridad ofertable';
const tenderPhysicalSecurityContextTerms = [
  'vigilancia fisica', 'puesto de vigilancia', 'puestos de vigilancia', 'proteccion de instalaciones',
  'proteccion de bienes', 'proteccion de personas', 'bienes y personas', 'custodia', 'seguridad perimetral',
  'servicio canino', 'vigilancia canina', 'con armas', 'sin armas', 'sedes institucionales'
].map(normTenderText);
const tenderNonOfferableDirectIntentTerms = [
  'servicios profesionales', 'servicio profesional', 'apoyo a la gestion', 'apoyo a la gestión',
  'consultoria', 'consultoría', 'asesoria juridica', 'asesoría jurídica', 'acompanamiento juridico', 'acompañamiento jurídico',
  'supervision', 'supervisión', 'interventoria', 'interventoría', 'asistencia tecnica', 'asistencia técnica',
  'asesoria', 'asesoría', 'acompanamiento', 'acompañamiento',
  'arrendamiento', 'cafeteria', 'cafetería', 'aire acondicionado', 'compra de inmuebles',
  'adquisicion de inmuebles', 'adquisición de inmuebles', 'compraventa de inmuebles'
].map(normTenderText);
const tenderCoreServiceTerms = new Set([
  ...TENDER_CORE_SERVICE_TERMS,
  tenderContextualPhysicalSecurityReason
]);
const tenderDisqualifyingTerms = TENDER_DISQUALIFYING_TERMS;
const tenderNonSecurityContextTerms = TENDER_NON_SECURITY_CONTEXT_TERMS;
const tenderNonCommercialActTerms = TENDER_NON_COMMERCIAL_ACT_TERMS;
const tenderFocusTerms = { 'bogotá': 22, 'bogota': 22, 'distrito capital': 20, 'medellín': 22, 'medellin': 22, 'antioquia': 14 };
const tenderInternalStatuses = ['nueva','en_revision','descartada','convertida_oportunidad'];
export function canViewTenders(profile) { return can(profile, ACTIONS.LICITACIONES_VIEW); }
const tenderRegionKeys = ['todas','bog_cundinamarca','med_antioquia','eje_cafetero','cali_valle','costa_caribe','santanderes','sur_occidente','otros'];
const tenderSectionFilters = ['todas','hacer','revisar','prioridad_baja'];
const tenderDeadlineFilters = ['todas','0_7','8_15','16_30','vencida','sin_fecha'];
const tenderValueFilters = ['todas','sin_valor','lt_50m','50m_500m','500m_plus','1000m_plus'];
export const tenderScoreFilters = ['todas','alto','medio','por_validar','bajo'];
function pickTenderFilter(value, allowed, fallback = 'todas') { const clean = String(value || fallback).trim(); return allowed.includes(clean) ? clean : fallback; }
function cleanTenderSearchProfile(body, profile) {
  const name = String(body?.name || '').trim().slice(0, 120);
  if (!name) throw new Error('Debe indicar un nombre para el perfil de búsqueda.');
  return {
    name,
    description: String(body?.description || '').trim().slice(0, 500) || null,
    region_key: pickTenderFilter(body?.region_key, tenderRegionKeys),
    source_filter: String(body?.source_filter || 'todas').trim().slice(0, 120) || 'todas',
    section_filter: pickTenderFilter(body?.section_filter, tenderSectionFilters),
    internal_status_filter: pickTenderFilter(body?.internal_status_filter, ['todas', ...tenderInternalStatuses]),
    deadline_filter: pickTenderFilter(body?.deadline_filter, tenderDeadlineFilters),
    value_filter: pickTenderFilter(body?.value_filter, tenderValueFilters),
    score_filter: pickTenderFilter(body?.score_filter, tenderScoreFilters),
    query_text: String(body?.query_text || '').trim().slice(0, 250) || null,
    is_default: Boolean(body?.is_default),
    updated_by: profile.id,
  };
}
function isMissingTenderSearchProfilesTable(error) {
  const msg = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  return msg.includes('42p01') || msg.includes('psi_tender_search_profiles');
}
async function tenderSearchProfilesTableAvailable(database) {
  const { error } = await database.from('psi_tender_search_profiles').select('id').limit(1);
  if (!error) return true;
  if (isMissingTenderSearchProfilesTable(error)) return false;
  throw error;
}
async function listTenderSearchProfiles(database) {
  if (!(await tenderSearchProfilesTableAvailable(database))) return [];
  const { data, error } = await database.from('psi_tender_search_profiles').select('*').order('is_default', { ascending: false }).order('name');
  if (error) throw error;
  return data || [];
}
async function saveTenderSearchProfile(database, body, profile) {
  if (!(await tenderSearchProfilesTableAvailable(database))) throw new Error('La tabla psi_tender_search_profiles aún no existe. Aplica la migración 013 para guardar perfiles de búsqueda.');
  const payload = { ...cleanTenderSearchProfile(body, profile), created_by: profile.id };
  const { data, error } = await database.from('psi_tender_search_profiles').upsert(payload, { onConflict: 'name', defaultToNull: false }).select('*').single();
  if (error) throw error;
  return data;
}
async function deleteTenderSearchProfile(database, id) {
  if (!(await tenderSearchProfilesTableAvailable(database))) throw new Error('La tabla psi_tender_search_profiles aún no existe.');
  const { error } = await database.from('psi_tender_search_profiles').delete().eq('id', id);
  if (error) throw error;
  return { ok: true };
}
const tenderCompanyProfileFields = ['legal_name','nit','rup_status','rup_updated_at','rup_unspsc_codes','authorized_services','supervigilancia_license','financial_capacity','organizational_capacity','experience_summary','certifications','recurring_documents','disqualifications_notes','useful_company_info','source_document_name','rup_import_notes'];
function cleanTenderCompanyProfile(body, profile) {
  const payload = { singleton_key: 'seguridad_nacional', updated_by: profile.id };
  for (const field of tenderCompanyProfileFields) {
    const value = body?.[field];
    payload[field] = value === undefined || value === null ? null : String(value).trim() || null;
  }
  if (payload.rup_updated_at && !/^\d{4}-\d{2}-\d{2}$/.test(payload.rup_updated_at)) payload.rup_updated_at = null;
  return payload;
}
function firstRupMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].replace(/\s+/g, ' ').trim().slice(0, 1200);
  }
  return null;
}
function uniqueLinesFromMatches(text, regex, limit = 30) {
  const found = new Set();
  for (const match of text.matchAll(regex)) {
    const value = String(match[0] || match[1] || '').replace(/\s+/g, ' ').trim();
    if (value) found.add(value.slice(0, 220));
    if (found.size >= limit) break;
  }
  return [...found].join('\n') || null;
}
function parseRupCompanyProfile(extractedText, existing = {}, sourceDocumentName = '') {
  const text = String(extractedText || '').replace(/\r/g, '\n');
  const compact = text.replace(/\s+/g, ' ');
  const payload = { ...existing, source_document_name: sourceDocumentName || existing.source_document_name || null };
  payload.legal_name = firstRupMatch(compact, [/Raz[oó]n social\s*[:\-]?\s*([^\n]{5,160}?)(?:\s+NIT|\s+Identificaci[oó]n|\s+C[áa]mara|$)/i, /Nombre\s*[:\-]?\s*([^\n]{5,160}?)(?:\s+NIT|\s+Identificaci[oó]n|$)/i]) || payload.legal_name || null;
  payload.nit = firstRupMatch(compact, [/(?:NIT|Identificaci[oó]n)\s*[:\-]?\s*([0-9][0-9.\- ]{7,20})/i]) || payload.nit || null;
  const date = firstRupMatch(compact, [/(?:Fecha\s+de\s+(?:expedici[oó]n|renovaci[oó]n|actualizaci[oó]n|inscripci[oó]n))\s*[:\-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/i]);
  if (date) {
    const parts = date.replace(/\//g, '-').split('-');
    payload.rup_updated_at = parts[0].length === 4 ? `${parts[0]}-${parts[1].padStart(2,'0')}-${parts[2].padStart(2,'0')}` : `${parts[2]}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
  }
  payload.rup_status = firstRupMatch(compact, [/(?:Estado\s+del\s+proponente|Estado\s+RUP|Estado)\s*[:\-]?\s*([^\n]{4,120}?)(?:\s+Fecha|\s+Clasificaci[oó]n|$)/i]) || payload.rup_status || 'Información extraída de RUP cargado; validar vigencia/firmeza.';
  payload.rup_unspsc_codes = uniqueLinesFromMatches(text, /\b\d{8}\b[^\n]{0,180}/g, 80) || payload.rup_unspsc_codes || null;
  payload.financial_capacity = firstRupMatch(compact, [/(Capacidad\s+financiera.{0,2200}?)(?:Capacidad\s+organizacional|Experiencia|Clasificaci[oó]n|$)/i]) || payload.financial_capacity || null;
  payload.organizational_capacity = firstRupMatch(compact, [/(Capacidad\s+organizacional.{0,1800}?)(?:Experiencia|Clasificaci[oó]n|Contratos|$)/i]) || payload.organizational_capacity || null;
  payload.experience_summary = firstRupMatch(compact, [/(Experiencia.{0,2600}?)(?:Capacidad\s+financiera|Capacidad\s+organizacional|Clasificaci[oó]n|$)/i]) || payload.experience_summary || null;
  const detected = tenderCompanyProfileFields.filter(field => !['source_document_name','rup_import_notes'].includes(field) && String(payload[field] || '').trim()).length;
  const snippet = compact.slice(0, 2500);
  payload.rup_import_notes = [
    `Documento RUP procesado: ${sourceDocumentName || 'archivo cargado'}`,
    `Caracteres de texto extraídos: ${compact.length}`,
    `Campos con información después de importar: ${detected}`,
    compact.length < 80 ? 'Advertencia: el archivo parece escaneado o sin texto seleccionable; cargue un PDF de texto/DOCX para extracción automática.' : 'Texto extraído del RUP disponible para validar y completar manualmente.'
  ].join('\n');
  payload.useful_company_info = [`RUP cargado para análisis de licitaciones (${new Date().toISOString().slice(0,10)}).`, payload.useful_company_info || '', snippet ? `Texto extraído del RUP:\n${snippet}` : 'No se obtuvo texto útil del RUP; validar manualmente con el documento fuente.'].filter(Boolean).join('\n\n');
  return payload;
}
async function getTenderCompanyProfile(database) {
  const { data, error } = await database.from('psi_company_procurement_profile').select('*').eq('singleton_key', 'seguridad_nacional').maybeSingle();
  if (!error && data) return await attachTenderCompanyProfileUpdater(database, data, data.updated_at, data.updated_by);
  if (error && !['PGRST205','42P01'].includes(error.code)) throw error;
  const fallback = await database.from('psi_tender_radar_runs').select('summary,run_at,triggered_by').eq('mode', 'company_profile').order('run_at', { ascending: false }).limit(1).maybeSingle();
  if (fallback.error) throw fallback.error;
  if (!fallback.data?.summary) return {};
  let parsed = {};
  try { parsed = JSON.parse(fallback.data.summary); } catch { parsed = { useful_company_info: fallback.data.summary }; }
  return await attachTenderCompanyProfileUpdater(database, parsed, fallback.data.run_at, fallback.data.triggered_by);
}
async function attachTenderCompanyProfileUpdater(database, data, updatedAt, updatedBy) {
  let updatedByName = null;
  if (updatedBy) {
    const result = await database.from('psi_sales_profiles').select('full_name').eq('id', updatedBy).maybeSingle();
    updatedByName = result.data?.full_name || null;
  }
  return { ...data, updated_at: data.updated_at || updatedAt || null, updated_by_name: updatedByName };
}
async function saveTenderCompanyProfile(database, payload) {
  await must(database.rpc('psi_upsert_company_procurement_profile', {
    p_actor_id: payload.updated_by,
    p_payload: payload,
  }));
}
async function saveTenderCompanyProfileDirect(database, payload) {
  await must(database
    .from('psi_company_procurement_profile')
    .upsert(payload, { onConflict: 'singleton_key' }));
}
function cleanCompanyDocumentMetadata(body) {
  const documentType = String(body?.documentType || body?.document_type || '').trim().toLowerCase();
  const displayName = String(body?.displayName || body?.display_name || '').trim();
  const issuedAt = String(body?.issuedAt || body?.issued_at || '').trim();
  const expiresAt = body?.expiresAt ?? body?.expires_at ?? null;
  const replaceDocumentId = body?.replaceDocumentId ?? body?.replace_document_id ?? null;
  const normalizedExpiresAt = expiresAt === null || expiresAt === '' ? null : String(expiresAt).trim();
  if (!documentType || !displayName || !isCalendarDate(issuedAt)) throw clientInputError('Tipo, nombre visible y fecha de expedición son obligatorios.');
  if (normalizedExpiresAt && !isCalendarDate(normalizedExpiresAt)) throw clientInputError('La fecha de vencimiento no es válida.');
  if (normalizedExpiresAt && normalizedExpiresAt < issuedAt) throw clientInputError('La fecha de vencimiento no puede ser anterior a la expedición.');
  return { documentType, displayName, issuedAt, expiresAt: normalizedExpiresAt, replaceDocumentId: replaceDocumentId || null };
}
function clientInputError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
function companyDocumentStoragePath(profile, name, size) {
  const id = createHash('sha256').update(`company-profile:${profile.id}:${Date.now()}:${name}:${size}`).digest('hex').slice(0, 24);
  return `company-profile/documents/${profile.id}/${id}-${name}`;
}
/** La ruta tiene que ser la que esta API firmó para ESTA oportunidad (tender-manual-upload-path.js). */
function assertTenderManualUploadStoragePath(storagePath, opportunityId, name) {
  if (!isTenderManualUploadStoragePath(storagePath, opportunityId)) {
    throw clientInputError(`Ruta de documento inválida: ${name}`);
  }
}
async function presentCompanyProcurementDocuments(database) {
  const documents = await listCompanyProcurementDocuments(database);
  return Promise.all(documents.map(async document => {
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUrl(document.storage_path, 15 * 60);
    if (error) throw error;
    return { ...document, url: data?.signedUrl || null };
  }));
}
function normTenderText(value) { return normalizeTenderStatusText(value); }
const TENDER_AWARDED_OFFICIAL_STATUS_TERMS = new Set(['seleccionado', 'seleccionada', 'adjudicado', 'adjudicada']);
function isTenderAwardedOfficialStatus(item) {
  const raw = item?.raw || item || {};
  const candidates = [item?.status, raw.estado_del_procedimiento, raw.estado_del_proceso, raw.estado, raw.fase];
  return candidates.some(value => TENDER_AWARDED_OFFICIAL_STATUS_TERMS.has(normTenderText(value).trim()));
}
export function isTenderTrackable(item) {
  const text = tenderText(item?.raw || item || {});
  const hasNonSecurityContext = tenderNonSecurityContextTerms.some(term => text.includes(normTenderText(term)));
  const isNonCommercialAct = tenderNonCommercialActTerms.some(term => text.includes(normTenderText(term)));
  return !hasNonSecurityContext && !isNonCommercialAct && isTenderTrackableStatus(item) && !isTenderAwardedOfficialStatus(item) && !tenderDisqualifyingTerms.some(term => text.includes(normTenderText(term)));
}
function tenderMoney(value) { const n = Number(String(value || '0').replace(/[^0-9.-]/g, '')); return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0; }
function tenderDate(value) { if (!value) return null; const d = new Date(value); return Number.isNaN(d.getTime()) ? null : d; }
function tenderDaysUntil(value) { const d = tenderDate(value); if (!d) return null; const today = new Date(); today.setHours(0,0,0,0); d.setHours(0,0,0,0); return Math.round((d.getTime() - today.getTime()) / 86400000); }
function tenderWindow(days) { if (days === null) return 'sin fecha de cierre reportada'; if (days <= 7) return 'urgente (0-7 días)'; if (days <= 15) return 'revisar rápido (8-15 días)'; if (days <= 30) return 'buena ventana (16-30 días)'; return 'ventana amplia'; }
// Resuelve la fecha de cierre canónica de un tender (vivo o persistido). `deadline_at` es una
// columna timestamptz: al guardar una fecha de calendario sin hora, Postgres la ancla a medianoche
// UTC, y esa misma fecha de calendario puede desplazarse un día al reconvertirse a America/Bogota
// (UTC-5) en el cliente. Cuando `raw.deadline` trae la fecha de calendario exacta (YYYY-MM-DD) de
// la fuente, esa es la autoridad y evita el desplazamiento; si no está presente o no es una fecha
// exacta, se preserva el `deadline_at`/`deadline` existente tal cual (semántica sin cambios).
export function resolveCanonicalTenderDeadline(item) {
  const rawDeadline = item?.raw?.deadline;
  if (typeof rawDeadline === 'string' && isCalendarDate(rawDeadline)) return rawDeadline;
  return item?.deadline_at ?? item?.deadline ?? null;
}
// Regla de producto del Radar: no se muestra NINGÚN proceso vencido, ni siquiera uno convertido en
// oportunidad. La conversión archiva el proceso en Oportunidades/expediente (que siguen intactos),
// no lo mantiene visible aquí. Este es el único seam de vencimiento y lo comparten la ruta viva
// (ítem ya normalizado, con `days`) y la persistida (fila de psi_public_tenders, con `deadline_at`),
// para que no puedan divergir. Sin fecha de cierre reportada no hay evidencia de vencimiento, así
// que la fila permanece visible; si la fuente oficial republica una fecha vigente, reaparece sola.
export function isExpiredRadarProcess(item) {
  const days = item?.days === undefined ? tenderDaysUntil(resolveCanonicalTenderDeadline(item)) : item.days;
  return days !== null && days !== undefined && days < 0;
}
function tenderText(row) { return normTenderText(Object.values(row || {}).filter(v => typeof v === 'string').join(' ')); }
// Scoped to the objeto/título/descripción-like fields declared per source (tenderSources[*].nameFields)
// instead of every string in the raw row, so an entity/department name or an unrelated field can never
// by itself produce a positive-term match. Falls back to the whole row only when no fields are declared.
function tenderObjectText(row, nameFields) {
  if (!Array.isArray(nameFields) || !nameFields.length) return tenderText(row);
  return normTenderText(nameFields.map(field => (typeof row?.[field] === 'string' ? row[field] : '')).join(' '));
}
function tenderObjectParts(row, nameFields) {
  const fields = Array.isArray(nameFields) && nameFields.length ? nameFields : ['title', 'desc'];
  return fields.map(field => normTenderText(typeof row?.[field] === 'string' ? row[field] : '')).filter(Boolean);
}
function stableTenderKey(tender) {
  const base = [tender.source, tender.process_id || tender.ref, tender.entity, tender.title].map(v => normTenderText(v)).join('|');
  return createHash('sha1').update(base).digest('hex').slice(0, 20);
}
function canonicalTenderProcessReference(tender) {
  const reference = normTenderText(tender?.ref || tender?.process_id || tender?.id || '');
  return reference.replace(/\s*\((?:presentacion de oferta|manifestacion de interes|presentacion de observaciones|evaluacion de ofertas|apertura de ofertas)\)\s*$/i, '').replace(/[.\s]+$/g, '').trim();
}
function canonicalTenderProcessKey(tender) {
  return [tender?.source, tender?.entity, canonicalTenderProcessReference(tender)].map(normTenderText).join('|');
}
function tenderProcessStatusRank(tender) {
  return tender?.internal_status === 'convertida_oportunidad' || tender?.converted_opportunity_id ? 4 : tender?.internal_status === 'en_revision' ? 3 : tender?.internal_status === 'nueva' ? 2 : tender?.internal_status === 'descartada' ? 1 : 0;
}
// SECOP II republica un proceso modificado como uno nuevo con la misma referencia salvo puntuación:
// la familia de proceso (tender-process-family.js) los agrupa y, a igual estado, gana la versión más reciente.
function deduplicateTenderProcesses(tenders) {
  const byKey = new Map(); const order = []; const keyByProcessId = new Map();
  for (const tender of Array.isArray(tenders) ? tenders : []) {
    // Una fila en revisión nunca se funde con otra versión de su familia: sigue visible.
    const ownKey = (tender?.internal_status !== 'en_revision' && tenderProcessFamilyKey(tender)) || canonicalTenderProcessKey(tender);
    // El mismo proceso de SECOP (mismo CO1.REQ) es uno solo aunque la referencia venga escrita distinto: «LP 005 DE 2026»
    // y «LP-005-2026» de Notariado salían en el Radar y en Oportunidades a la vez (Juan, 2026-11-15).
    const processId = tender?.internal_status !== 'en_revision' && /^CO1\.REQ\.\d+$/.test(String(tender?.process_id || '')) ? tender.process_id : null;
    const key = (processId && keyByProcessId.get(processId)) || ownKey;
    if (processId && !keyByProcessId.has(processId)) keyByProcessId.set(processId, key);
    if (!byKey.has(key)) { byKey.set(key, tender); order.push(key); continue; }
    const current = byKey.get(key);
    const currentRank = tenderProcessStatusRank(current); const nextRank = tenderProcessStatusRank(tender);
    const recency = nextRank === currentRank ? compareTenderFamilyRecency(tender, current) : 0;
    if (recency) { if (recency > 0) byKey.set(key, tender); continue; }
    const currentDate = String(current?.last_seen_at || current?.detected_at || current?.published || '');
    const nextDate = String(tender?.last_seen_at || tender?.detected_at || tender?.published || '');
    if (nextRank > currentRank || (nextRank === currentRank && (nextDate > currentDate || (nextDate === currentDate && Number(tender?.score || 0) > Number(current?.score || 0))))) byKey.set(key, tender);
  }
  return order.map(key => byKey.get(key)).filter(Boolean);
}
const tenderPositiveEntries = Object.entries(tenderPositiveTerms).map(([term, pts]) => [term, pts, normTenderText(term), tenderCoreServiceTerms.has(term)]).sort((a, b) => b[2].length - a[2].length);
// Eligibility is based on a direct offerable procurement object, not merely a service phrase in institutional/context text.
function hasTenderPhysicalSecurityContext(text) {
  return text.includes(normTenderText('vigilancia')) && tenderPhysicalSecurityContextTerms.some(term => text.includes(term));
}
function hasDirectOfferableTenderIntent(row, nameFields) {
  const parts = tenderObjectParts(row, nameFields);
  if (!parts.length) return false;
  const primary = parts[0];
  if (tenderNonOfferableDirectIntentTerms.some(term => primary.includes(term))) return false;
  const hasService = text => Array.from(tenderCoreServiceTerms).some(term => term !== tenderContextualPhysicalSecurityReason && text.includes(normTenderText(term)))
    || (text.includes(normTenderText('vigilancia')) && hasTenderPhysicalSecurityContext(text));
  if (hasService(primary)) return true;
  const directProcurementCue = /(contratar|prestacion|prestar|servicio|suministro|adquisicion|instalacion|mantenimiento|operacion|implementacion|puesta en funcionamiento)/;
  return parts.slice(1).some(part => hasService(part) && directProcurementCue.test(part));
}
export function hasTenderServiceSignal(item) {
  const reasons = item?.reasons || [];
  if (reasons.includes(tenderDirectServiceReason)) return true;
  if (item?.title || item?.desc) return hasDirectOfferableTenderIntent(item, ['title', 'desc']);
  return false;
}
export function scoreTender(row, nameFields) {
  const objectText = tenderObjectText(row, nameFields);
  const text = tenderText(row); let score = 0; const reasons = []; const risks = [];
  const matchedPositiveTerms = [];
  for (const [term, pts, normalizedTerm] of tenderPositiveEntries) {
    if (objectText.includes(normalizedTerm) && !matchedPositiveTerms.some(matched => matched.includes(normalizedTerm) || normalizedTerm.includes(matched))) {
      matchedPositiveTerms.push(normalizedTerm);
      score += pts;
      reasons.push(term);
    }
  }
  if (reasons.includes('vigilancia') && hasTenderPhysicalSecurityContext(objectText)) {
    reasons.push(tenderContextualPhysicalSecurityReason);
  }
  if (hasDirectOfferableTenderIntent(row, nameFields)) reasons.unshift(tenderDirectServiceReason);
  const matchedFocusTerms = new Set();
  for (const [term, pts] of Object.entries(tenderFocusTerms)) {
    const normalizedTerm = normTenderText(term);
    if (!matchedFocusTerms.has(normalizedTerm) && text.includes(normalizedTerm)) {
      matchedFocusTerms.add(normalizedTerm);
      score += pts;
      reasons.push(`zona foco: ${term}`);
    }
  }
  for (const term of tenderDisqualifyingTerms) if (text.includes(normTenderText(term))) risks.push(`no ofertable: ${term}`);
  const value = tenderMoney(row.precio_base || row.cuantia_proceso);
  if (value >= 500000000) { score += 25; reasons.push('valor alto'); }
  else if (value > 0 && value < 50000000) { score -= 15; risks.push('valor bajo'); }
  if (!value) risks.push('valor no reportado / $0; validar');
  return { score, reasons: [...new Set(reasons)].slice(0, 7), risks: [...new Set(risks)].slice(0, 5) };
}
function classifyTenderSection(tender) {
  if (tender.risks.some(r => r.includes('no ofertable'))) return 'prioridad_baja';
  if (tender.score < 70 || (tender.value > 0 && tender.value < 50000000)) return 'prioridad_baja';
  if (tender.days === null || tender.days === undefined) return 'revisar';
  if (tender.days <= 10 || tender.score >= 180 || tender.value >= 1000000000) return 'hacer';
  return 'revisar';
}
function normalizeTender(row, source, scored) {
  const isSecop2 = source === 'SECOP II';
  const deadline = isSecop2 ? row.fecha_de_recepcion_de : null;
  const days = tenderDaysUntil(deadline);
  const value = tenderMoney(isSecop2 ? row.precio_base : row.cuantia_proceso);
  const url = isSecop2 ? (typeof row.urlproceso === 'object' ? row.urlproceso?.url : row.urlproceso) : row.ruta_proceso_en_secop_i;
  const tender = {
    source,
    entity: isSecop2 ? row.entidad || 'Sin entidad' : row.nombre_entidad || 'Sin entidad',
    dept: row.departamento_entidad || '', city: isSecop2 ? row.ciudad_entidad || '' : row.municipio_entidad || '',
    ref: isSecop2 ? row.referencia_del_proceso || '' : row.numero_de_proceso || '', process_id: isSecop2 ? row.id_del_proceso || '' : '',
    title: isSecop2 ? row.nombre_del_procedimiento || row.descripci_n_del_procedimiento || 'Sin objeto' : row.objeto_a_contratar || row.detalle_del_objeto_a_contratar || 'Sin objeto',
    desc: isSecop2 ? row.descripci_n_del_procedimiento || '' : row.detalle_del_objeto_a_contratar || '',
    value, status: officialTenderStatus(row, source), category: isSecop2 ? row.codigo_principal_de_categoria || '' : '',
    published: (isSecop2 ? row.fecha_de_publicacion_del : row.fecha_de_cargue_en_el_secop) || null, deadline: deadline || null, days, window: tenderWindow(days),
    score: scored.score, reasons: scored.reasons, risks: scored.risks, url: url || '', raw: row
  };
  const withId = { ...tender, section: classifyTenderSection(tender) };
  return { ...withId, id: stableTenderKey(withId), stable_key: stableTenderKey(withId), internal_status: 'nueva', converted_opportunity_id: null };
}
function esuEntityField(source) { return source === 'SECOP II' ? 'entidad' : 'nombre_entidad'; }
function isEsuEntityRow(row, source) {
  const entity = normTenderText(row?.[esuEntityField(source)] || row?.entity || '');
  return entity.includes('empresa para la seguridad urbana')
    || entity.includes('empresa para la seguridad y soluciones urbanas')
    || /\bseguridad\b.*\burbana\b.*\besu\b/.test(entity);
}
function normalizeEsuDatosGovProcess(row, originalSource) {
  const scored = scoreTender(row, tenderSources[originalSource]?.nameFields);
  scored.score += 20;
  scored.reasons = [...new Set([`ESU vía datos.gov.co / ${originalSource}`, ...(scored.reasons || [])])];
  scored.risks = [...new Set([...(scored.risks || []), 'ESU vía datos.gov.co: validar fecha de cierre en SECOP/portal ESU', 'ESU vía datos.gov.co: validar documentos asociados y presupuesto antes de recomendar'])];
  const tender = normalizeTender(row, originalSource, scored);
  const withSource = {
    ...tender,
    source: 'ESU Contratación',
    source_origin: `datos.gov.co / ${originalSource}`,
    crm_next_step: 'Validar fecha de cierre y documentos en SECOP/portal ESU; si encaja, marcar en revisión o convertir desde CRM.',
    raw: { ...(tender.raw || row), source_origin: originalSource, discovery: 'datos.gov.co' }
  };
  return withEsuAliadosPriority({ ...withSource, id: stableTenderKey(withSource), stable_key: stableTenderKey(withSource), section: classifyTenderSection(withSource) });
}
function keywordWhere(fields) {
  const terms = ['vigilancia','seguridad privada','cctv','videovigilancia','control de acceso','alarma','monitoreo','camaras','cámaras','biometrico','biométrico'];
  const clauses = [];
  for (const field of fields) for (const term of terms) clauses.push(`lower(${field}) like '%${term.toLowerCase()}%'`);
  return clauses.join(' OR ');
}
// Deep daily import (moved from Hermes, owner decision 2026-10-06): Socrata offset pagination in date windows, the
// keyword + UNSPSC filter plus a dedicated UNSPSC-family query, and two extra inclusion paths ("seguridad electrónica
// ofertable" and "vigilancia ≥ $1.000 M"). The manual "Actualizar" keeps the light query below.
async function fetchSecopPage(source, cfg, where, offset, limit) {
  const params = new URLSearchParams({ '$select': cfg.select, '$where': where, '$order': `${cfg.dateField} DESC`, '$limit': String(limit), '$offset': String(offset) });
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(`${cfg.base}?${params.toString()}`, { headers: { 'User-Agent': 'SN-CRM-Tenders-Radar-Daily/1.0' } });
    if (response.ok) return response.json();
    if (attempt >= 3 || ![429, 500, 502, 503, 504].includes(response.status)) throw new Error(`${source} respondió ${response.status}`);
    await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
  }
}
async function fetchSecopPaged(source, cfg, where, maxRows) {
  const rows = [];
  for (let offset = 0; offset < maxRows; offset += RADAR_DEEP_PAGE_LIMIT) {
    const page = await fetchSecopPage(source, cfg, where, offset, Math.min(RADAR_DEEP_PAGE_LIMIT, maxRows - offset));
    rows.push(...page);
    if (page.length < RADAR_DEEP_PAGE_LIMIT) break;
  }
  return rows;
}
// Todas las fases publicadas de cada proceso SECOP II ya convertido, pedidas por entidad y referencia. La lectura
// diaria sólo trae procesos con cierre futuro que pasan el filtro de servicio; una fase nueva cuyo cierre ya pasó,
// o que llega antes de la conversión, nunca se emparejaba y la oportunidad seguía con el enlace del borrador
// (Procuraduría LP-004-2026, Cali 250-2026, Rama Judicial Bogotá; detectado 8-oct-2026). Sólo alimenta la
// continuidad de fases: estas filas no se guardan como licitaciones nuevas. Una consulta fallida se omite.
const CONVERTED_FAMILY_LOOKBACK_DAYS = 120;
export async function fetchConvertedTenderFamilies(convertedRows, { fetchPage = fetchSecopPage, now = Date.now() } = {}) {
  const cfg = tenderSources['SECOP II'];
  const minDeadline = now - CONVERTED_FAMILY_LOOKBACK_DAYS * 86400000;
  const families = new Map();
  for (const row of convertedRows || []) {
    if (row?.source !== 'SECOP II' || !row.entity) continue;
    const deadline = Date.parse(row.deadline_at || '');
    if (Number.isFinite(deadline) && deadline < minDeadline) continue;
    const base = tenderProcessBaseReference(row.ref);
    if (base.length < 4) continue;
    families.set(`${row.entity}\u0000${base}`, { entity: row.entity, base });
  }
  const quote = value => `'${String(value).replace(/'/g, "''")}'`;
  const tenders = [];
  const errors = [];
  for (const { entity, base } of families.values()) {
    try {
      const entityPattern = String(entity).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join('%');
      const where = `entidad like ${quote(`%${entityPattern}%`)} AND referencia_del_proceso like ${quote(`${base}%`)}`;
      const rows = await fetchPage('SECOP II', cfg, where, 0, 50);
      for (const row of rows || []) tenders.push(normalizeTender(row, 'SECOP II', scoreTender(row, cfg.nameFields)));
    } catch (error) {
      errors.push({ entity, ref: base, message: error?.message || String(error) });
    }
  }
  if (errors.length) console.warn(JSON.stringify({ event: 'agt002_converted_family_lookup_partial', failed: errors.length, families: families.size, errors: errors.slice(0, 5) }));
  return tenders;
}
async function fetchSecopSourceDeep(source, cfg, today = new Date()) {
  const categoryField = RADAR_DEEP_CATEGORY_FIELD[source] || null;
  const windows = radarDeepWindows(today, { chunkDays: RADAR_DEEP_CHUNK_DAYS[source] || 0 });
  const keywordFilter = radarDeepKeywordWhere(cfg.nameFields, categoryField);
  const familyFilter = radarDeepUnspscFamilyWhere(categoryField);
  const perWindow = RADAR_DEEP_MAX_ROWS_PER_WINDOW;
  const rows = [];
  for (const window of windows) {
    const dateFilter = `${cfg.dateField} >= '${window.start}T00:00:00'` + (window.end ? ` AND ${cfg.dateField} < '${window.end}T00:00:00'` : '');
    rows.push(...await fetchSecopPaged(source, cfg, `${dateFilter} AND ${keywordFilter}`, perWindow));
    if (familyFilter) rows.push(...await fetchSecopPaged(source, cfg, `${dateFilter} AND ${familyFilter}`, perWindow));
  }
  const seen = new Set();
  const tenders = [];
  for (const row of rows) {
    if (isEsuEntityRow(row, source)) continue;
    const scored = scoreTender(row, cfg.nameFields);
    let included = hasTenderServiceSignal(scored);
    if (!included) {
      const value = tenderMoney(source === 'SECOP II' ? row.precio_base : row.cuantia_proceso);
      const electronic = evaluateElectronicSecurityPath(row, value);
      if (electronic.ok) {
        scored.score = Math.max(scored.score, electronic.score);
        scored.reasons = [...new Set([RADAR_DEEP_DIRECT_SERVICE_REASON, ...electronic.reasons, ...(scored.reasons || [])])].slice(0, 7);
        scored.risks = [...new Set([...(scored.risks || []), ...electronic.risks])].slice(0, 5);
        included = true;
      }
    }
    let tender = normalizeTender(row, source, scored);
    if (!included && isHighValueVigilanceTender(tender)) {
      tender = normalizeTender(row, source, { ...scored, reasons: [...new Set([RADAR_DEEP_DIRECT_SERVICE_REASON, ...(scored.reasons || []), 'vigilancia de $1.000 millones o más'])].slice(0, 7) });
      included = true;
    }
    if (!included || (tender.days !== null && tender.days !== undefined && tender.days < 0)) continue;
    if (seen.has(tender.stable_key)) continue;
    seen.add(tender.stable_key);
    tenders.push(tender);
  }
  return tenders;
}
async function fetchSecopSource(source, cfg) {
  const start = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10) + 'T00:00:00';
  const params = new URLSearchParams({ '$select': cfg.select, '$where': `${cfg.dateField} >= '${start}' AND (${keywordWhere(cfg.nameFields)})`, '$order': `${cfg.dateField} DESC`, '$limit': '120' });
  const response = await fetch(`${cfg.base}?${params.toString()}`, { headers: { 'User-Agent': 'SN-CRM-Tenders-Radar/2.0' } });
  if (!response.ok) throw new Error(`${source} respondió ${response.status}`);
  const rows = await response.json();
  return rows.filter(row => !isEsuEntityRow(row, source)).map(row => ({ row, scored: scoreTender(row, cfg.nameFields) })).filter(x => hasTenderServiceSignal(x.scored)).map(x => normalizeTender(x.row, source, x.scored));
}
function stripTenderHtml(value) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
function parseTenderTableRows(html) {
  const rows = [];
  const trMatches = String(html || '').match(/<tr[\s\S]*?<\/tr>/gi) || [];
  for (const tr of trMatches) {
    const cells = [];
    const re = /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi;
    let match;
    while ((match = re.exec(tr))) cells.push(stripTenderHtml(match[1]));
    if (cells.length) rows.push(cells);
  }
  return rows;
}
function normalizeTvecEvent(cells, aggregation, baseScore, url) {
  const [ref, title, entity, start, end, status, instrument, _supplier, order, rawValue] = cells;
  const deadline = end || null;
  const days = tenderDaysUntil(deadline);
  const rowText = normTenderText(`${entity} ${title} ${instrument} ${status} ${ref}`);
  let score = baseScore;
  const reasons = [`TVEC: ${instrument || aggregation}`];
  const risks = ['evento TVEC/RFQ: validar requisitos en Coupa/TVEC; valor puede aparecer $0 hasta adjudicación'];
  for (const [term, pts] of Object.entries(tenderFocusTerms)) if (rowText.includes(normTenderText(term))) { score += pts; reasons.push(`zona foco: ${term}`); }
  for (const [term, pts, normalizedTerm] of tenderPositiveEntries) if (rowText.includes(normalizedTerm)) { score += Math.min(pts, 25); reasons.push(term); }
  const tender = {
    source: 'TVEC',
    entity: entity || 'Sin entidad',
    dept: '', city: '', ref: ref || '', process_id: ref || '',
    title: title || aggregation,
    desc: `Instrumento: ${instrument || aggregation}; orden de compra asociada: ${order || '0'}`,
    value: tenderMoney(rawValue),
    status: status || '', category: instrument || aggregation,
    published: start || null, deadline, days, window: tenderWindow(days),
    score, reasons: [...new Set(reasons)].slice(0, 7), risks: [...new Set(risks)].slice(0, 5), url, raw: { ref, title, entity, start, end, status, instrument, order, rawValue, aggregation }
  };
  const withId = { ...tender, section: classifyTenderSection(tender) };
  return { ...withId, id: stableTenderKey(withId), stable_key: stableTenderKey(withId), internal_status: 'nueva', converted_opportunity_id: null };
}
async function fetchTvecEvents() {
  const aggregationResults = await fetchTvecAggregations(TVEC_RELEVANT_AGGREGATIONS, { baseUrl: TVEC_EVENTS_URL });
  const candidates = [];
  const seen = new Set();
  let recordsRead = 0;
  const failedAggregations = [];
  for (const result of aggregationResults) {
    if (!result.ok) {
      failedAggregations.push({ aggregation: result.aggregation, attempts: result.attempts, status: result.status });
      continue;
    }
    const { aggregation, baseScore, url } = result;
    const rows = parseTenderTableRows(result.text);
    recordsRead += Math.max(0, rows.length - 1);
    for (const cells of rows.slice(1)) {
      if (cells.length < 10) continue;
      const [ref, title, entity, _start, _end, status] = cells;
      const active = normTenderText(status).includes('produccion') || normTenderText(status).includes('producción');
      if (!active) continue;
      const key = `${ref}:${title}:${entity}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const tender = normalizeTvecEvent(cells, aggregation, baseScore, url);
      if (isExpiredRadarProcess(tender)) continue;
      candidates.push(tender);
    }
  }
  const successfulAggregations = aggregationResults.length - failedAggregations.length;
  const status = failedAggregations.length === 0
    ? 'ok'
    : successfulAggregations === 0
      ? 'error'
      : 'partial';
  const failedSummary = failedAggregations.map(({ aggregation, attempts, status: responseStatus }) => `${aggregation} (${attempts} intento(s), ${responseStatus == null ? 'sin respuesta' : `HTTP ${responseStatus}`})`).join(' · ');
  const sortedCandidates = candidates.sort((a,b) => b.score - a.score || (a.days ?? 999) - (b.days ?? 999));
  Object.defineProperty(sortedCandidates, 'diagnostics', {
    enumerable: false,
    value: {
      status,
      pages_read: successfulAggregations,
      records_read: recordsRead,
      aggregations_attempted: aggregationResults.length,
      aggregations_succeeded: successfulAggregations,
      aggregations_failed: failedAggregations.length,
      failed_aggregations: failedAggregations,
      message: status === 'ok'
        ? `${sortedCandidates.length} candidato(s)`
        : `TVEC ${status === 'partial' ? 'parcial' : 'no disponible'}: fallaron ${failedSummary}`,
    },
  });
  return sortedCandidates;
}
async function fetchEsuDatosGovProcesses() {
  const start = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10) + 'T00:00:00';
  const candidates = [];
  const seen = new Set();
  for (const [source, cfg] of Object.entries(tenderSources)) {
    for (const term of ESU_DATOS_GOV_ENTITY_TERMS) {
      const params = new URLSearchParams({ '$select': cfg.select, '$q': term, '$where': `${cfg.dateField} >= '${start}'`, '$order': `${cfg.dateField} DESC`, '$limit': '500' });
      const response = await fetch(`${cfg.base}?${params.toString()}`, { headers: { 'User-Agent': 'SN-CRM-ESU-DatosGov-Radar/1.0' } });
      if (!response.ok) throw new Error(`ESU vía datos.gov.co ${source} respondió ${response.status}`);
      const rows = await response.json();
      for (const row of rows) {
        if (!isEsuEntityRow(row, source)) continue;
        const tender = normalizeEsuDatosGovProcess(row, source);
        if (isExpiredRadarProcess(tender) || !isTenderTrackable(tender)) continue;
        const key = `${tender.source_origin}:${tender.ref}:${tender.title}`;
        if (seen.has(key)) continue;
        seen.add(key);
        candidates.push(tender);
      }
    }
  }
  return candidates.sort((a,b) => b.score - a.score || (a.days ?? 999) - (b.days ?? 999));
}
export async function fetchPublicTenderRadar({ deep = false } = {}) {
  const tasks = [
    ...Object.entries(tenderSources).map(([source, cfg]) => ({ source, run: () => (deep ? fetchSecopSourceDeep(source, cfg) : fetchSecopSource(source, cfg)) })),
    { source: 'TVEC', run: fetchTvecEvents },
    { source: 'ESU Contratación directo', run: fetchEsuProcesses },
    { source: 'ESU vía datos.gov.co', run: fetchEsuDatosGovProcesses }
  ];
  const settled = await Promise.allSettled(tasks.map(t => t.run()));
  const diagnostics = [];
  const batches = [];
  settled.forEach((result, index) => {
    const source = tasks[index].source;
    if (result.status === 'fulfilled') {
      const batch = result.value;
      batches.push(batch);
      const visibleCount = batch.filter(t => !isExpiredRadarProcess(t) && isTenderTrackable(t)).length;
      const sourceDiagnostics = source === 'TVEC' ? batch.diagnostics : null;
      // pages_read: un ciclo de lectura real por fuente intentada en esta orquestación (no cuenta
      // la paginación interna de cada fetcher). records_read: tamaño real del lote que esa fuente
      // devolvió al orquestador en esta corrida, antes de la deduplicación entre fuentes. Ambos
      // alimentan el recibo de corrida (agt002-radar-run-receipt.js); nunca son inventados.
      diagnostics.push(sourceDiagnostics
        ? { source, ...sourceDiagnostics, count: visibleCount }
        : { source, status: 'ok', count: visibleCount, pages_read: 1, records_read: batch.length, message: visibleCount ? `${visibleCount} candidato(s)` : 'Sin candidatos relevantes hoy' });
    } else {
      const message = source === 'TVEC'
        ? `TVEC no disponible temporalmente: ${result.reason?.message || result.reason}`
        : source === 'ESU Contratación directo'
          ? `ESU Contratación no disponible temporalmente (directo): ${result.reason?.message || result.reason}`
          : `${source} no disponible temporalmente: ${result.reason?.message || result.reason}`;
      diagnostics.push({ source, status: 'error', count: 0, pages_read: 1, records_read: 0, message });
    }
  });
  // The daily import is fail-closed on SECOP (as the Hermes export was): a partial SECOP read never refreshes the Radar.
  if (deep) {
    const failedSecop = diagnostics.filter(d => Object.hasOwn(tenderSources, d.source) && d.status !== 'ok');
    if (failedSecop.length) throw new Error(`Importación diaria cancelada: ${failedSecop.map(d => d.message).join(' · ')}`);
  }
  const seen = new Set();
  const persistenceTenders = batches.flat().filter(t => {
    const key = t.stable_key || stableTenderKey(t);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  const tenders = filterActiveTenderCompetibilityRows(
    deduplicateTenderProcesses(persistenceTenders.filter(t => !isExpiredRadarProcess(t) && isTenderTrackable(t))),
  ).sort((a,b) => {
    const sectionOrder = { hacer: 0, revisar: 1, prioridad_baja: 2 };
    return sectionOrder[a.section] - sectionOrder[b.section] || b.score - a.score || (a.days ?? 999) - (b.days ?? 999);
  });
  return { tenders, persistenceTenders, diagnostics };
}
export function radarPayload(tenders, generatedAt = new Date().toISOString(), source = 'live', diagnostics = []) {
  const normalized = deduplicateTenderProcesses(tenders).map(t => ({ ...t, id: t.stable_key || t.id || stableTenderKey(t), stable_key: t.stable_key || t.id || stableTenderKey(t) }));
  return {
    generatedAt,
    source,
    diagnostics,
    totals: {
      all: normalized.length,
      hacer: normalized.filter(t => t.section === 'hacer').length,
      revisar: normalized.filter(t => t.section === 'revisar').length,
      prioridadBaja: normalized.filter(t => t.section === 'prioridad_baja').length,
      highValue: normalized.filter(t => Number(t.value || 0) >= 500000000).length,
      urgent: normalized.filter(t => t.days !== null && t.days !== undefined && t.days <= 7).length,
      enRevision: normalized.filter(t => t.internal_status === 'en_revision').length,
      convertidas: normalized.filter(t => t.internal_status === 'convertida_oportunidad' || t.converted_opportunity_id).length,
      descartadas: normalized.filter(t => t.internal_status === 'descartada').length,
      fit: {
        alto: normalized.filter(t => t.fit?.band === 'alto').length,
        medio: normalized.filter(t => t.fit?.band === 'medio').length,
        porValidar: normalized.filter(t => t.fit?.band === 'por_validar').length,
        bajo: normalized.filter(t => t.fit?.band === 'bajo').length,
        sinDatos: normalized.filter(t => !t.fit).length
      }
    },
    tenders: normalized
  };
}
function isMissingTenderTable(error) {
  const msg = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  return msg.includes('42p01') || msg.includes('psi_public_tenders') || msg.includes('psi_tender_radar_runs');
}
async function tenderTableAvailable(database) {
  const { error } = await database.from('psi_public_tenders').select('id').limit(1);
  if (!error) return true;
  if (isMissingTenderTable(error)) return false;
  throw error;
}
export function dbTenderToPublic(row, options) {
  const nowIso = options?.nowIso || new Date().toISOString();
  const deadline = resolveCanonicalTenderDeadline(row);
  const days = tenderDaysUntil(deadline);
  return {
    id: row.stable_key,
    stable_key: row.stable_key,
    source: row.source,
    section: row.section,
    entity: row.entity,
    dept: row.dept || '', city: row.city || '', ref: row.ref || '', process_id: row.process_id || '',
    title: row.title, desc: row.description || '', value: Number(row.value || 0), status: row.status || '', category: row.category || '',
    published: row.published_at, deadline, days, window: tenderWindow(days),
    score: Number(row.score || 0), reasons: row.reasons || [], risks: row.risks || [], url: row.url || '',
    internal_status: row.internal_status || 'nueva', converted_opportunity_id: row.converted_opportunity_id || null,
    reviewed_by: row.reviewed_by || null, reviewed_at: row.reviewed_at || null, detected_at: row.detected_at || row.created_at || null, last_seen_at: row.last_seen_at || null,
    // Derived, non-sensitive summaries of row.raw for successor-phase continuity (Radar Corte 1):
    // the raw provider payload itself never reaches the client past this point.
    known_phases: Array.isArray(row.raw?.phase_continuity?.known_phases) ? row.raw.phase_continuity.known_phases : [],
    identity_review_required: Boolean(row.raw?.phase_identity_review),
    // deadline_at se alinea con la fecha de cierre canónica para que el eje "tiempo" del fit
    // (días hábiles hasta el cierre) nunca diverja de lo que el Radar muestra en pantalla.
    fit: evaluateTenderFit({ ...row, deadline_at: deadline }, { nowIso })
  };
}
function isConvertedTenderRecord(row) {
  return row?.internal_status === 'convertida_oportunidad';
}
async function readAllConvertedTenderRows(database) {
  const pageSize = 1000;
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const result = await database.from('psi_public_tenders').select('*')
      .eq('internal_status', 'convertida_oportunidad')
      .order('last_seen_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data || [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
// NO-GO is a business decision on the linked opportunity, never on the tender row itself: it is
// archival (the expediente, analysis and decision history all stay queryable elsewhere), not
// deletion, and it must not be conflated with expiry or with other "closed" outcomes like
// adjudicada/no_adjudicada. `tender_offer_status` is the single column psi_record_tender_go_no_go
// (migration 022) keeps authoritative on every decision write, including reversals, so reading it
// here avoids re-deriving the supersession chain.
async function readNoGoOpportunityIds(database, rows) {
  const opportunityIds = Array.from(new Set(rows.filter(isConvertedTenderRecord).map(row => row.converted_opportunity_id).filter(Boolean)));
  if (!opportunityIds.length) return new Set();
  let opportunities;
  try {
    opportunities = await must(database.from('psi_sales_opportunities').select('id,tender_offer_status').in('id', opportunityIds));
  } catch {
    console.warn('tender_radar_no_go_lookup_failed', { event: 'tender_radar_no_go_lookup_failed' });
    return new Set();
  }
  return new Set((opportunities || []).filter(opportunity => opportunity.tender_offer_status === 'cerrada_no_go').map(opportunity => opportunity.id));
}
const tenderFitBandOrder = { alto: 0, medio: 1, por_validar: 2, bajo: 3 };
const tenderRadarUrgency = t => t.days === null || t.days === undefined ? Number.POSITIVE_INFINITY : t.days;
export function compareTenderRadarRows(a, b) {
  const statusOrder = { nueva: 0, en_revision: 1, convertida_oportunidad: 2, descartada: 3 };
  const sectionOrder = { hacer: 0, revisar: 1, prioridad_baja: 2 };
  return (statusOrder[a.internal_status] ?? 9) - (statusOrder[b.internal_status] ?? 9)
    || (tenderFitBandOrder[a.fit?.band] ?? 9) - (tenderFitBandOrder[b.fit?.band] ?? 9)
    || (b.fit?.score ?? 0) - (a.fit?.score ?? 0)
    || sectionOrder[a.section] - sectionOrder[b.section]
    || tenderRadarUrgency(a) - tenderRadarUrgency(b)
    || b.score - a.score;
}
export async function readPersistedTenderRadar(database) {
  const latestRunResult = await database.from('psi_tender_radar_runs').select('run_at,mode').order('run_at', { ascending: false }).limit(1).maybeSingle();
  if (latestRunResult.error && !isMissingTenderTable(latestRunResult.error)) throw latestRunResult.error;
  const latestRunAt = latestRunResult.data?.run_at || null;
  const cutoff = latestRunAt;
  const activeDeadlineCutoff = new Date();
  activeDeadlineCutoff.setUTCHours(0, 0, 0, 0);
  let data;
  try {
    data = await fetchTenderRadarSourceRows(database, cutoff
      ? { cutoffIso: cutoff, activeDeadlineIso: activeDeadlineCutoff.toISOString() }
      : {});
  } catch (error) {
    if (isMissingTenderTable(error)) return null;
    throw error;
  }
  if ((!data || !data.length) && cutoff) {
    data = await fetchTenderRadarSourceRows(database, {});
  }
  let convertedRows;
  try {
    convertedRows = await readAllConvertedTenderRows(database);
  } catch (convertedError) {
    if (isMissingTenderTable(convertedError)) return null;
    throw convertedError;
  }
  const mergedRows = Array.from(new Map([...(data || []), ...convertedRows].map((row, index) => [row.stable_key || row.id || `radar-row-${index}`, row])).values());
  // El vencimiento se aplica antes que cualquier otra regla de visibilidad: una convertida vencida
  // sale del Radar igual que una no convertida, sin tocar su oportunidad ni su expediente.
  const trackableRows = mergedRows.filter(row => !isExpiredRadarProcess(row) && (isConvertedTenderRecord(row) || isTenderTrackable(row)))
    // Una versión anterior de un proceso republicado (marcada al importar) no se lista: sólo la vigente.
    .filter(row => !isProcessFamilySupersededRow(row));
  // AGT-002's preanalysis ledger may annotate/inform candidates, but it must never govern which
  // trackable candidates the main Radar shows: visibleRows is always every trackable row.
  const visibleRows = trackableRows;
  const noGoOpportunityIds = await readNoGoOpportunityIds(database, visibleRows);
  const nowIso = new Date().toISOString();
  // La competibilidad se filtra sobre las filas crudas de la BD, antes de dbTenderToPublic: las
  // convertidas siempre pasan (bypass), y una no convertida en no_competible/por_verificar se
  // oculta del Radar sin tocar su persistencia.
  const rows = filterActiveTenderCompetibilityRows(
    visibleRows.filter(row => !isConvertedTenderRecord(row) || !noGoOpportunityIds.has(row.converted_opportunity_id)),
    { nowIso },
  )
    .map(row => dbTenderToPublic(row, { nowIso })).filter(t => isConvertedTenderRecord(t) || !['SECOP I','SECOP II'].includes(t.source) || hasTenderServiceSignal(t)).sort(compareTenderRadarRows);
  return radarPayload(rows, latestRunAt || rows[0]?.last_seen_at || new Date().toISOString(), 'supabase', [{ source: 'Supabase', status: 'ok', count: rows.length, message: latestRunAt ? `Radar historizado desde última corrida (${latestRunResult.data?.mode || 'run'})` : 'Radar historizado' }]);
}
async function enrichLiveTendersWithConversions(database, tenders) {
  const keys = tenders.map(t => `secop_radar:${t.source}:${stableTenderKey(t)}`);
  if (!keys.length) return tenders;
  const { data } = await database.from('psi_sales_opportunities').select('id,external_source').in('external_source', keys);
  const bySource = new Map((data || []).map(o => [o.external_source, o.id]));
  return tenders.map(t => {
    const opportunityId = bySource.get(`secop_radar:${t.source}:${stableTenderKey(t)}`) || null;
    return { ...t, converted_opportunity_id: opportunityId, internal_status: opportunityId ? 'convertida_oportunidad' : (t.internal_status || 'nueva') };
  });
}
// Sin tabla de persistencia: el estado de conversión solo se sabe tras enriquecer, así que el
// enriquecimiento va primero y el filtrado de vencimiento/trazabilidad/competibilidad después,
// para que una fila convertida no quede oculta por haberse evaluado antes de saber que está convertida.
async function buildLiveNoTableTenderRows(database, fetchedPayload) {
  const persistenceTenders = fetchedPayload.persistenceTenders || fetchedPayload.tenders;
  const enriched = await enrichLiveTendersWithConversions(database, persistenceTenders);
  const trackable = enriched.filter(t => !isExpiredRadarProcess(t) && (isConvertedTenderRecord(t) || isTenderTrackable(t)));
  const active = filterActiveTenderCompetibilityRows(trackable);
  return deduplicateTenderProcesses(active).sort((a, b) => {
    const sectionOrder = { hacer: 0, revisar: 1, prioridad_baja: 2 };
    return sectionOrder[a.section] - sectionOrder[b.section] || b.score - a.score || (a.days ?? 999) - (b.days ?? 999);
  });
}
const TENDER_PERSISTENCE_SECTIONS = new Set(['hacer', 'revisar', 'prioridad_baja']);
export function normalizeTenderPersistenceSection(section) {
  return TENDER_PERSISTENCE_SECTIONS.has(section) ? section : 'prioridad_baja';
}
// Reuses the existing `raw` jsonb column to carry phase-continuity metadata (Radar Corte 1)
// without a migration: either the ambiguous-identity flag or the known-phases summary, never both,
// and never anything the provider's own raw payload didn't already have alongside it.
function withPhaseIdentityRaw(baseRaw, { identityReview = false, knownPhases = [] } = {}) {
  if (identityReview) return { ...(baseRaw || {}), phase_identity_review: true };
  if (knownPhases.length > 1) return { ...(baseRaw || {}), phase_continuity: { known_phases: knownPhases } };
  return baseRaw || null;
}
function radarRunReceiptSourcesFromDiagnostics(diagnostics) {
  return (diagnostics || []).map(d => ({
    name: d.source, attempted: true, succeeded: d.status === 'ok',
    status: d.status === 'partial' ? 'partial' : d.status === 'ok' ? 'ok' : 'error',
    pages_read: d.pages_read || 0, records_read: d.records_read || 0, candidates_found: d.count || 0,
    error: d.status !== 'ok' ? d.message : null,
  }));
}
// Fecha de cierre canónica (YYYY-MM-DD) o `null` si el valor crudo de `deadline_at` no es una fecha
// parseable; nunca lanza, nunca filtra el valor crudo (sólo su recorte a fecha).
function canonicalRadarSnapshotDeadline(value) {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
}
// Proyecta el recibo real de esta corrida (Corte 3) a partir de las filas ya resueltas de
// `psi_public_tenders` (post identity-sync, el estado final que de verdad se persiste) y del mismo
// `diagnostics` por fuente que alimenta el recibo del Corte 2. Reusa `evaluateTenderFit` (política
// de encaje ya existente, sin reclasificar nada) como `fit_band`/`fit_reasons` del contrato puro.
function buildAgt002RadarRunSnapshotReceiptFromRun({ runId, finishedAt, diagnostics, rows, nowIso }) {
  const rowsBySource = new Map();
  for (const row of rows) {
    const list = rowsBySource.get(row.source) || [];
    list.push(row);
    rowsBySource.set(row.source, list);
  }
  return {
    run_id: runId,
    finished_at: finishedAt,
    sources: (diagnostics || []).map(d => {
      if (d.status !== 'ok') return { source: d.source, status: 'failed' };
      const candidates = (rowsBySource.get(d.source) || []).map(row => {
        const canonicalDeadline = resolveCanonicalTenderDeadline(row);
        const fit = evaluateTenderFit({ ...row, deadline_at: canonicalDeadline }, { nowIso });
        return {
          stable_key: row.stable_key, source: row.source, title: row.title, entity: row.entity,
          deadline: canonicalRadarSnapshotDeadline(canonicalDeadline), fit_band: fit.band,
          fit_reasons: fit.reasons.map(reason => reason.detail),
          known_phases: Array.isArray(row.raw?.phase_continuity?.known_phases) ? row.raw.phase_continuity.known_phases : [],
        };
      });
      return { source: d.source, status: 'success', candidates };
    }),
  };
}
// Marca "detectado" de cada cambio de fuente seguible del plan; devuelve las oportunidades cuya marca no se pudo
// escribir (su enlace no se cambia en esta corrida).
export async function recordAgt002RadarPhaseChanges(database, opportunityPatches, { now } = {}) {
  const deferred = new Set();
  for (const patch of opportunityPatches) {
    const change = patch.sourceChange;
    if (!change || !patch.converted_opportunity_id) continue;
    // Sólo oportunidades ACTIVAS (Por decidir / En curso): una NO GO, perdida o descartada nunca recibe marca, aviso
    // ni correo. El bloqueo queda en el cambio para que tampoco se agregue el aviso visible.
    if (!change.blocker) {
      try { change.blocker = await agt002PhaseChangeOpportunityBlocker(database, patch.converted_opportunity_id, patch.tender_id || null); }
      catch (error) { change.blocker = 'opportunity_stage_unknown'; console.warn(JSON.stringify({ event: 'agt002_phase_change_stage_read_failed', opportunityId: patch.converted_opportunity_id, message: error?.message })); }
    }
    if (change.blocker) {
      console.log(JSON.stringify({ event: 'agt002_phase_change_not_followed', opportunityId: patch.converted_opportunity_id, reason: change.blocker, url: change.url }));
      continue;
    }
    try {
      await recordAgt002PhaseChangeDetected(database, patch.converted_opportunity_id, change, now ? { now: new Date(now) } : {});
      console.log(JSON.stringify({ event: 'agt002_phase_change_detected', opportunityId: patch.converted_opportunity_id, change: change.change, url: change.url }));
    } catch (error) {
      deferred.add(patch.converted_opportunity_id);
      console.warn(JSON.stringify({ event: 'agt002_phase_change_detect_failed', opportunityId: patch.converted_opportunity_id, message: error?.message }));
    }
  }
  return deferred;
}
// Enlace y fecha de cierre de la oportunidad convertida (comportamiento de siempre) y, después, el aviso visible del
// cambio seguido (append atómico del lado SQL, migración 116: nunca pisa texto escrito por personas; best-effort).
async function applyConvertedOpportunityPatches(database, opportunityPatches, { pliego = new Set() } = {}) {
  if (opportunityPatches.length) {
    const ids = opportunityPatches.map(patch => patch.converted_opportunity_id).filter(Boolean);
    const { data: opportunities, error: opportunityReadError } = await database.from('psi_sales_opportunities').select('id,observaciones,expected_close_date').in('id', ids);
    if (opportunityReadError) throw opportunityReadError;
    const byId = new Map((opportunities || []).map(row => [row.id, row]));
    for (const patch of opportunityPatches) {
      const opportunity = byId.get(patch.converted_opportunity_id);
      if (!opportunity) continue;
      const observaciones = applyOfficialSourceLink(opportunity.observaciones, { officialUrl: patch.officialUrl, historicalUrl: patch.historicalUrl, phaseChange: patch.phaseChange });
      const expected_close_date = patch.deadline && !pliego.has(opportunity.id) ? String(patch.deadline).slice(0, 10) : opportunity.expected_close_date;
      const { error: opportunityWriteError } = await database.from('psi_sales_opportunities').update({ observaciones, expected_close_date }).eq('id', opportunity.id);
      if (opportunityWriteError) throw opportunityWriteError;
    }
  }
  for (const patch of opportunityPatches) {
    const change = patch.sourceChange;
    if (!change || change.blocker) continue;
    try { await appendAgt002ObservationLine(database, patch.converted_opportunity_id, phaseChangeDetectedLine({ change: change.change, newPhase: change.newPhase, ref: change.ref, url: change.url, detectedAt: change.detectedAt, noticeUid: noticeUidFromSecopUrl(change.url) })); }
    catch (noticeError) { console.warn(JSON.stringify({ event: 'agt002_phase_change_notice_failed', opportunityId: patch.converted_opportunity_id, message: noticeError?.message })); }
  }
}
const CONVERTED_TENDER_COLUMNS = 'id,stable_key,source,entity,ref,process_id,title,url,status,deadline_at,internal_status,converted_opportunity_id,tracking_owner_id,section,dept,city,description,value,category,published_at,score,reasons,risks,raw';
// Detección en la revisión programada (agt002-phase-change-review, todos los días): sólo la continuidad de fase de las
// convertidas ACTIVAS (Por decidir / En curso). Idempotente con la cadena diaria (misma marca, mismo plan; un enlace ya
// cambiado no vuelve a cambiar) y nunca escribe licitaciones nuevas: sólo actualiza la fila convertida (enlace,
// proceso, estado, cierre, fases conocidas) y su oportunidad. `isActive(row)` decide la etapa
// (agt002-phase-change-followup.js). Las activas de otra fuente (no SECOP II) no tienen seguimiento automático
// (limitación conocida): se devuelven en `other_sources` para que la revisión lo deje en el log, sin tocarlas.
export async function syncConvertedTenderPhaseLinks(database, { isActive, now = new Date().toISOString(), fetchFamilies = fetchConvertedTenderFamilies } = {}) {
  if (typeof isActive !== 'function') throw new Error('isActive es obligatorio.');
  const { data: converted, error } = await database.from('psi_public_tenders').select(CONVERTED_TENDER_COLUMNS).eq('internal_status', 'convertida_oportunidad');
  if (error) throw error;
  const active = [];
  const otherSources = [];
  for (const row of converted || []) {
    if (!row?.converted_opportunity_id || !(await isActive(row))) continue;
    if (row.source === 'SECOP II') active.push(row);
    else otherSources.push({ opportunity_id: row.converted_opportunity_id, source: row.source || null });
  }
  if (!active.length) return { active: 0, changed: 0, other_sources: otherSources };
  const familyRows = await fetchFamilies(active);
  const plan = planRadarPhaseIdentitySync({ fetched: familyRows, existing: active, now });
  const deferred = await recordAgt002RadarPhaseChanges(database, plan.opportunityPatches || [], { now });
  const byKey = new Map(active.map(row => [row.stable_key, row]));
  let changed = 0;
  for (const override of plan.convertedOverrides || []) {
    const row = byKey.get(override.stable_key);
    if (!row || deferred.has(row.converted_opportunity_id)) continue;
    const update = {};
    if (override.url && override.url !== row.url) update.url = override.url;
    if (override.process_id && override.process_id !== row.process_id) update.process_id = override.process_id;
    if (override.status && override.status !== row.status) update.status = override.status;
    // El cierre lo manda el pliego (2026-11-15): con `deadline_source = 'pliego'` la revisión de fases no lo mueve.
    if (override.deadline_at && !cierreMandaElPliego(row.raw) && Date.parse(override.deadline_at) !== Date.parse(row.deadline_at)) update.deadline_at = override.deadline_at;
    // Fases conocidas del proceso (insignia del Radar): la revisión las mantiene al día, ya que el Radar diario no toca convertidas.
    const knownPhases = override.known_phases || [];
    if (knownPhases.length > 1 && JSON.stringify(knownPhases) !== JSON.stringify(row.raw?.phase_continuity?.known_phases || [])) {
      update.raw = withPhaseIdentityRaw(row.raw || null, { knownPhases });
    }
    if (!Object.keys(update).length) continue;
    const { error: updateError } = await database.from('psi_public_tenders').update(update).eq('stable_key', row.stable_key).eq('internal_status', 'convertida_oportunidad');
    if (updateError) throw updateError;
    changed += 1;
  }
  const pliego = new Set(active.filter(row => cierreMandaElPliego(row.raw)).map(row => row.converted_opportunity_id));
  await applyConvertedOpportunityPatches(database, (plan.opportunityPatches || []).filter(patch => !deferred.has(patch.converted_opportunity_id)), { pliego });
  return { active: active.length, changed, patches: (plan.opportunityPatches || []).length, deferred: deferred.size, other_sources: otherSources };
}
export async function persistTenderRadar(database, actorProfile, mode = 'manual', { deep = false } = {}) {
  // run_id se genera antes de tocar el pipeline real para que, incluso si la corrida resulta
  // fatal, el recibo fallido pueda referenciarla de forma estable e idempotente (Corte 2).
  const radarRunId = randomUUID();
  const radarRunStartedAt = new Date().toISOString();
  // Inicializado en [] antes del try: si fetchPublicTenderRadar mismo revienta (fallo fatal antes
  // de que el pipeline reporte nada por fuente), el catch sigue pudiendo construir un recibo
  // 'failed' válido en vez de reventar al armar el recibo del propio fallo.
  let diagnostics = [];
  try {
  const fetchedPayload = await fetchPublicTenderRadar({ deep });
  const fetched = fetchedPayload.tenders;
  const persistenceTenders = fetchedPayload.persistenceTenders || fetched;
  diagnostics = fetchedPayload.diagnostics;
  if (!(await tenderTableAvailable(database))) {
    const live = await buildLiveNoTableTenderRows(database, fetchedPayload);
    return radarPayload(live, new Date().toISOString(), 'live_no_table', diagnostics);
  }
  const now = new Date().toISOString();
  const tagged = persistenceTenders.map(t => ({ ...t, stable_key: t.stable_key || stableTenderKey(t) }));
  const { data: existingConverted, error: convertedReadError } = await database.from('psi_public_tenders').select('id,stable_key,source,entity,ref,process_id,title,url,status,deadline_at,internal_status,converted_opportunity_id,tracking_owner_id,section,dept,city,description,value,category,published_at,score,reasons,risks,raw').eq('internal_status', 'convertida_oportunidad');
  if (convertedReadError) throw convertedReadError;
  const taggedKeys = new Set(tagged.map(t => t.stable_key));
  const familyRows = (await fetchConvertedTenderFamilies(existingConverted || [])).filter(t => t.stable_key && !taggedKeys.has(t.stable_key));
  const fetchedKeys = [...new Set([...tagged, ...familyRows].map(t => t.stable_key).filter(Boolean))];
  let existingFetched = [];
  // In groups: the full daily import fetches 700+ keys, and a single `in (...)` that long exceeds the URL limit
  // (Supabase answers "fetch failed" from ~700 keys; observed 6-oct-2026).
  for (let index = 0; index < fetchedKeys.length; index += 200) {
    const { data, error } = await database.from('psi_public_tenders').select('id,stable_key,source,entity,ref,process_id,title,url,status,deadline_at,internal_status,converted_opportunity_id,tracking_owner_id,section,dept,city,description,value,category,published_at,score,reasons,risks,raw').in('stable_key', fetchedKeys.slice(index, index + 200));
    if (error) throw error;
    existingFetched.push(...(data || []));
  }
  const existingByKey = new Map();
  for (const row of [...(existingConverted || []), ...existingFetched]) {
    if (row?.stable_key) existingByKey.set(row.stable_key, row);
  }
  const plan = planRadarPhaseIdentitySync({ fetched: [...tagged, ...familyRows], existing: [...existingByKey.values()], now });
  // Decisión del dueño (8-oct-2026): el Radar diario sólo DESCUBRE licitaciones nuevas y nunca escribe en una licitación
  // convertida ni en su oportunidad (enlace, proceso, estado, cierre, observaciones, marcas). Las convertidas ACTIVAS
  // las sigue sólo la revisión programada (agt002-phase-change-review → syncConvertedTenderPhaseLinks); las demás no se
  // tocan. Del plan de continuidad el Radar sólo usa lo que evita que una versión de un proceso ya convertido reaparezca
  // como licitación nueva (omitir / descartar / revisión de identidad).
  const convertedKeys = new Set((existingConverted || []).map(row => row?.stable_key).filter(Boolean));
  const convertedOverrides = [];
  const opportunityPatches = [];
  const omit = new Set(plan.omitStableKeys || []);
  const overrides = new Map(convertedOverrides.map(row => [row.stable_key, row]));
  const identityReview = new Set(plan.identityReviewStableKeys || []);
  // Familias de proceso sin convertida: la versión vigente es la más reciente; las anteriores quedan
  // marcadas como reemplazadas (no se borran) y la vigente nueva hereda la revisión humana previa.
  const familyPlan = planTenderProcessFamilySupersession({
    rows: [
      ...tagged.filter(t => !omit.has(t.stable_key)).map(t => ({ ...t, internal_status: existingByKey.get(t.stable_key)?.internal_status || null, converted_opportunity_id: existingByKey.get(t.stable_key)?.converted_opportunity_id || null })),
      ...(existingConverted || []),
    ],
    existingStableKeys: new Set(existingByKey.keys()),
  });
  const supersededBy = new Map(familyPlan.supersededMarks.map(mark => [mark.stable_key, mark.superseded_by]));
  const rows = tagged.map(t => {
    if (omit.has(t.stable_key) || convertedKeys.has(t.stable_key)) return null;
    const override = overrides.get(t.stable_key);
    return {
      stable_key: t.stable_key || stableTenderKey(t), source: t.source, section: normalizeTenderPersistenceSection(t.section), entity: t.entity, dept: t.dept || null, city: t.city || null,
      ref: t.ref || null, process_id: override?.process_id || t.process_id || null, title: t.title, description: t.desc || null, value: Number(t.value || 0),
      category: t.category || null, published_at: t.published || null,
      ...((override?.status || t.status) ? { status: override?.status || t.status } : {}), ...((override?.deadline_at || t.deadline) ? { deadline_at: override?.deadline_at || t.deadline } : {}),
      score: Number(t.score || 0), reasons: t.reasons || [], risks: t.risks || [],
      url: override?.url || t.url || null,
      raw: withProcessFamilySupersededRaw(withPhaseIdentityRaw(t.raw || null, { identityReview: identityReview.has(t.stable_key), knownPhases: override?.known_phases || [] }), supersededBy.get(t.stable_key) || null),
      last_seen_at: now
    };
  }).filter(Boolean);
  for (const override of convertedOverrides) {
    if (rows.some(row => row.stable_key === override.stable_key)) continue;
    const converted = existingByKey.get(override.stable_key);
    if (!converted) continue;
    rows.push({
      stable_key: override.stable_key, source: converted.source, section: normalizeTenderPersistenceSection(converted.section), entity: converted.entity, dept: converted.dept || null, city: converted.city || null,
      ref: converted.ref || null, process_id: override.process_id || converted.process_id || null, title: converted.title, description: converted.description || converted.desc || null, value: Number(converted.value || 0),
      category: converted.category || null, published_at: converted.published_at || converted.published || null,
      ...((override.status || converted.status) ? { status: override.status || converted.status } : {}), ...((override.deadline_at || converted.deadline_at) ? { deadline_at: override.deadline_at || converted.deadline_at } : {}),
      score: Number(converted.score || 0), reasons: converted.reasons || [], risks: converted.risks || [],
      url: override.url || converted.url || null,
      raw: withPhaseIdentityRaw(converted.raw || null, { knownPhases: override.known_phases || [] }),
      last_seen_at: now
    });
  }
  // In batches: the full daily import upserts ~500 rows with their raw SECOP payloads; one request that large
  // was cut by the connection ("fetch failed") on 6-oct-2026.
  for (let index = 0; index < rows.length; index += 100) {
    const { error: upsertError } = await database.from('psi_public_tenders').upsert(rows.slice(index, index + 100), { onConflict: 'stable_key', defaultToNull: false });
    if (upsertError) throw upsertError;
  }
  // Sólo filas que no existían antes de esta corrida (y siguen en 'nueva'): nunca pisa una decisión humana.
  for (const { stable_key: key, internal_status: inheritedStatus } of familyPlan.inheritedStatuses) {
    const { error: inheritError } = await database.from('psi_public_tenders').update({ internal_status: inheritedStatus }).eq('stable_key', key).eq('internal_status', 'nueva');
    if (inheritError) throw inheritError;
  }
  for (const key of plan.discardStableKeys || []) {
    const { error: discardError } = await database.from('psi_public_tenders').update({ internal_status: 'descartada' }).eq('stable_key', key).neq('internal_status', 'convertida_oportunidad');
    if (discardError) throw discardError;
  }
  await applyConvertedOpportunityPatches(database, opportunityPatches);
  const radarRunReceipt = buildAgt002RadarRunReceipt({
    runId: radarRunId, startedAt: radarRunStartedAt, finishedAt: new Date().toISOString(),
    sources: radarRunReceiptSourcesFromDiagnostics(diagnostics),
  });
  await recordAgt002RadarRunReceipt(database, radarRunReceipt, {
    run_at: now, triggered_by: actorProfile?.id || null, mode, count_total: fetched.length, count_hacer: fetched.filter(r => r.section === 'hacer').length,
    count_revisar: fetched.filter(r => r.section === 'revisar').length, count_prioridad_baja: fetched.filter(r => r.section === 'prioridad_baja').length,
    summary: `Radar multifuente sincronizado: ${fetched.length} procesos/eventos visibles; ${rows.length} actualizados. ${diagnostics.map(d => `${d.source}: ${d.status}`).join(' · ')}`,
  });
  // Corte 3: snapshot mínimo de esta corrida para el delta contra la anterior. Se construye y
  // graba aquí (camino feliz/parcial, con filas reales ya resueltas), nunca en el catch fatal, que
  // no tiene candidatos confiables con los que proyectar un snapshot válido. Aislado en su propio
  // try/catch local: el recibo feliz/parcial ya se grabó arriba, así que una falla aquí es
  // best-effort y nunca debe relanzar, volver a grabar el recibo, ni cambiar licitaciones.
  try {
    const radarRunSnapshot = buildAgt002RadarRunSnapshot(buildAgt002RadarRunSnapshotReceiptFromRun({
      runId: radarRunId, finishedAt: radarRunReceipt.finished_at, diagnostics, rows, nowIso: radarRunReceipt.finished_at,
    }));
    await recordAgt002RadarRunSnapshot(database, radarRunSnapshot);
  } catch (snapshotError) {
    console.warn('agt002_radar_run_snapshot_failed', { event: 'agt002_radar_run_snapshot_failed', message: snapshotError?.message });
  }
  const persisted = await readPersistedTenderRadar(database);
  return { ...persisted, diagnostics, run_receipt: radarRunReceipt };
  } catch (fatalError) {
    // Corrida fatal (§ Corte 2): aunque algunas fuentes hubieran terminado antes del fallo, el
    // recibo entero queda 'failed' -- nunca se reporta 'complete'/'partial' para una corrida que no
    // terminó. La escritura del recibo es best-effort: si también falla, nunca enmascara el error
    // real, que siempre se vuelve a lanzar tal cual para no cambiar el comportamiento ya existente
    // de los llamadores de persistTenderRadar.
    const fatalReceipt = buildAgt002RadarRunReceipt({
      runId: radarRunId, startedAt: radarRunStartedAt, finishedAt: new Date().toISOString(),
      sources: radarRunReceiptSourcesFromDiagnostics(diagnostics), fatalError,
    });
    try {
      await recordAgt002RadarRunReceipt(database, fatalReceipt, {
        triggered_by: actorProfile?.id || null, mode, count_total: 0, count_hacer: 0, count_revisar: 0, count_prioridad_baja: 0,
        summary: 'Corrida de Radar fallida; ver recibo de corrida (run_receipt).',
      });
    } catch { /* best-effort: nunca enmascara fatalError */ }
    throw fatalError;
  }
}
async function buildTenderRadar(database, currentProfile, forceRefresh = false) {
  if (forceRefresh) return await persistTenderRadar(database, currentProfile, 'manual');
  if (await tenderTableAvailable(database)) {
    const persisted = await readPersistedTenderRadar(database);
    if (persisted?.tenders?.length) return persisted;
    return await persistTenderRadar(database, currentProfile, 'auto_empty');
  }
  const fetchedPayload = await fetchPublicTenderRadar();
  const live = await buildLiveNoTableTenderRows(database, fetchedPayload);
  return radarPayload(live, new Date().toISOString(), 'live_no_table', fetchedPayload.diagnostics);
}
async function findTenderOwner(database, currentProfile) {
  const { data } = await database.from('psi_sales_profiles').select('id,full_name,microsoft_email,role,active').ilike('microsoft_email', 'directora.licitaciones@seguridadnacional.co').eq('active', true).maybeSingle();
  return data || currentProfile;
}
function buildTenderOpportunityPayload(tender, owner) {
  const notes = [
    `Origen: ${tender.source} / Radar Licitaciones`,
    `Referencia: ${tender.ref || tender.process_id || '—'}`,
    `Objeto: ${tender.title}`,
    `Entidad: ${tender.entity}`,
    `Ubicación: ${tender.city || tender.dept || '—'}`,
    `Score radar: ${tender.score}`,
    `Razones: ${(tender.reasons || []).join(', ') || '—'}`,
    tender.url ? `Link fuente: ${tender.url}` : '',
  ].filter(Boolean).join('\n');
  return {
    company_name: tender.entity,
    owner_id: owner.id,
    stage_code: 'prospecto',
    service_type_code: 'licitacion_publica',
    offer_value: Number(tender.value || 0),
    expected_close_date: tender.deadline || null,
    quote_city: tender.city || tender.dept || null,
    regional_nombre: tender.dept || null,
    sede: tender.ref || tender.process_id || null,
    economic_sector: 'Sector público',
    tipo_producto_original: 'Licitación Pública',
    observaciones: notes,
    external_source: `secop_radar:${tender.source}:${stableTenderKey(tender)}`
  };
}
async function getPersistedTenderByStableKey(database, stableKey) {
  const { data, error } = await database.from('psi_public_tenders')
    .select('*')
    .eq('stable_key', stableKey)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw trackingError('La licitación persistida no existe; no se puede omitir la trazabilidad de seguimiento.', 409);
  return data;
}
function escapeSocrataLiteral(value) { return String(value || '').replaceAll("'", "''"); }
async function revalidateTenderOfficialStatus(tender) {
  if (!['SECOP I', 'SECOP II'].includes(tender?.source)) return tender;
  const isSecop2 = tender.source === 'SECOP II';
  const cfg = tenderSources[tender.source];
  const identityField = isSecop2 ? 'id_del_proceso' : 'numero_de_proceso';
  const identityValue = isSecop2 ? tender.process_id : tender.ref;
  if (!cfg || !identityValue) throw trackingError('No se pudo verificar el estado oficial vigente. Actualice el radar antes de convertir.', 409);
  const params = new URLSearchParams({
    '$select': cfg.select,
    '$where': `${identityField}='${escapeSocrataLiteral(identityValue)}'`,
    '$limit': '2',
  });
  // datos.gov.co intermittently rejects requests from shared serverless addresses (owner report 2026-10-06): retry a
  // few times with a short pause before giving up, and log what SECOP answered so a persistent refusal is diagnosable.
  let response = null;
  let lastFailure = 'sin respuesta';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      response = await fetch(`${cfg.base}?${params.toString()}`, { headers: { 'User-Agent': 'SN-CRM-Tender-Conversion-Guard/1.0' } });
      if (response.ok) break;
      lastFailure = `HTTP ${response.status}`;
    } catch (error) {
      response = null;
      lastFailure = error?.name || 'fetch_failed';
    }
    console.warn(JSON.stringify({ event: 'tender_conversion_secop_check_failed', attempt, failure: lastFailure, process: identityValue }));
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 700 * attempt));
  }
  if (!response) throw trackingError('SECOP no está disponible para verificar el estado vigente. Actualice el radar e intente nuevamente.', 409);
  if (!response.ok) throw trackingError('SECOP no pudo verificar el estado vigente. Actualice el radar e intente nuevamente.', 409);
  const rows = await response.json();
  if (!Array.isArray(rows)) throw trackingError('No se pudo confirmar un único proceso vigente en SECOP. Actualice el radar antes de convertir.', 409);
  const { rows: collapsedRows, duplicatesCollapsed } = collapseDuplicateTenderRows(rows);
  if (duplicatesCollapsed > 0) {
    console.warn(JSON.stringify({ event: 'tender_conversion_secop_duplicate_rows_collapsed', process: identityValue, originalCount: rows.length, duplicatesCollapsed }));
  }
  if (collapsedRows.length !== 1) throw trackingError('No se pudo confirmar un único proceso vigente en SECOP. Actualice el radar antes de convertir.', 409);
  return { ...tender, status: officialTenderStatus(collapsedRows[0], tender.source), raw: collapsedRows[0] };
}
async function setTenderStatus(database, stableKey, internalStatus, currentProfile) {
  if (!tenderInternalStatuses.includes(internalStatus)) throw new Error('Estado interno de licitación inválido.');
  if (!(await tenderTableAvailable(database))) throw new Error('La tabla psi_public_tenders aún no existe. Aplica la migración para guardar estados internos.');
  if (internalStatus === 'convertida_oportunidad') throw trackingError('La conversión debe usar el flujo de convertir a oportunidad.', 400);
  const tender = await getPersistedTenderByStableKey(database, stableKey);
  if (tender.internal_status === 'convertida_oportunidad' && (internalStatus === 'descartada' || internalStatus === 'nueva')) {
    throw trackingError('Una licitación convertida debe descartarse con Sacar de oportunidad.', 409);
  }
  const updated = internalStatus === 'en_revision'
    ? await callTenderTrackingUpdate(database, tender.id, {
      tracking_owner_id: currentProfile.id,
      tracking_status: 'pendiente_revision',
      expected_tracking_updated_at: tender.internal_status === 'nueva' ? null : tender.tracking_updated_at,
    }, currentProfile)
    : await callTenderTrackingTransition(database, tender.id, {
      internal_status: internalStatus,
      expected_tracking_updated_at: tender.tracking_updated_at,
    }, currentProfile);
  return dbTenderToPublic(updated);
}

const tenderTrackingIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function trackingError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireTenderTrackingId(value) {
  const tenderId = String(value || '').trim();
  if (!tenderTrackingIdPattern.test(tenderId)) throw trackingError('Debe indicar una licitación válida.');
  return tenderId;
}

async function getTenderTrackingTender(database, tenderReferenceId) {
  const { data, error } = await database.from('psi_public_tenders').select('*').or(`id.eq.${tenderReferenceId},converted_opportunity_id.eq.${tenderReferenceId}`).maybeSingle();
  if (error) throw error;
  if (!data) throw trackingError('La licitación no existe.', 404);
  return data;
}

function requireTenderTrackingAccess(profile) {
  if (!canViewTenders(profile)) throw trackingError('Solo dirección o licitaciones puede gestionar seguimiento.', 403);
}

app.get('/api/tender-tracking', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireTenderTrackingAccess(currentProfile);
    const tenders = await must(requireDb().from('psi_public_tenders').select('*').eq('internal_status', 'en_revision').order('tracking_due_at', { ascending: true, nullsFirst: false }).order('tracking_updated_at', { ascending: false }));
    // La fila conserva su id (las transiciones lo usan); se agregan el cierre canónico y el encaje como en el Radar,
    // y el payload crudo del proveedor nunca sale al cliente.
    const nowIso = new Date().toISOString();
    res.json((tenders || []).map(({ raw: _raw, ...row }) => {
      const deadline = resolveCanonicalTenderDeadline({ ...row, raw: _raw });
      return { ...row, deadline, fit: evaluateTenderFit({ ...row, raw: _raw, deadline_at: deadline }, { nowIso }) };
    }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

const TENDER_TRACKING_EVENTS_DEFAULT_LIMIT = 50;
const TENDER_TRACKING_EVENTS_MAX_LIMIT = 200;
const TENDER_BUSINESS_EVENT_TYPES = [
  'entered_tracking', 'tracking_updated', 'assigned', 'blocked', 'unblocked', 'returned_to_radar', 'converted', 'discarded',
  'requirement_pending', 'information_requested', 'addendum_reviewed', 'observation_recorded', 'internal_meeting', 'case_note',
  'go_decided', 'no_go_decided', 'offer_preparation_started', 'offer_submitted', 'awarded', 'not_awarded', 'cancelled', 'deserted',
  'dossier_seeded', 'dossier_artifact_approved', 'offer_ready_for_submission',
];
const TENDER_TECHNICAL_EVENT_TYPES = [
  'detected', 'pipeline_queued', 'document_discovery_started', 'document_import_progress', 'document_import_completed',
  'document_import_partial', 'document_import_failed', 'snapshot_published', 'analysis_queued', 'analysis_started',
  'analysis_completed', 'analysis_failed', 'analysis_rules_fallback_shown',
];

function parseTenderTrackingEventsCursor(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const separatorIndex = raw.lastIndexOf(',');
  const createdAt = separatorIndex > 0 ? raw.slice(0, separatorIndex) : '';
  const id = separatorIndex > 0 ? raw.slice(separatorIndex + 1) : '';
  if (!createdAt || Number.isNaN(Date.parse(createdAt)) || !tenderTrackingIdPattern.test(id)) throw trackingError('Cursor de historial inválido.');
  return { createdAt, id };
}

app.get('/api/tender-tracking-events', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireTenderTrackingAccess(currentProfile);
    const database = requireDb();
    const tenderId = requireTenderTrackingId(req.query.id);
    const tender = await getTenderTrackingTender(database, tenderId);
    const limit = Math.min(TENDER_TRACKING_EVENTS_MAX_LIMIT, Math.max(1, Number.parseInt(req.query.limit, 10) || TENDER_TRACKING_EVENTS_DEFAULT_LIMIT));
    const cursor = parseTenderTrackingEventsCursor(req.query.cursor);
    const scope = String(req.query.scope || 'business');
    if (!['business', 'technical'].includes(scope)) throw trackingError('Alcance de historial inválido.');
    const eventTypes = scope === 'technical' ? TENDER_TECHNICAL_EVENT_TYPES : TENDER_BUSINESS_EVENT_TYPES;
    let query = database.from('psi_tender_tracking_events').select('*').eq('tender_id', tender.id)
      .in('event_type', eventTypes)
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit + 1);
    if (cursor) query = query.or(`created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`);
    const rows = (await must(query)) || [];
    const events = rows.slice(0, limit);
    const next_cursor = rows.length > limit ? `${events[events.length - 1].created_at},${events[events.length - 1].id}` : null;
    res.json({ events, next_cursor });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-actuation', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireTenderTrackingAccess(currentProfile);
    const database = requireDb();
    const tenderId = requireTenderTrackingId(req.body?.tender_id);
    const tender = await getTenderTrackingTender(database, tenderId);
    const actuationType = String(req.body?.type || '').trim();
    assertPublicActuationType(actuationType);
    const note = String(req.body?.note || '').trim();
    if (!note) throw trackingError('La descripción de la actuación es obligatoria.');
    const { data, error } = await database.rpc('psi_append_tender_tracking_event', {
      p_tender_id: tender.id,
      p_event_type: actuationType,
      p_actor_kind: 'human',
      p_created_by: currentProfile.id,
      p_source_ref_type: null,
      p_source_ref_id: null,
      p_metadata: null,
      p_note: note,
      p_singular: false,
    });
    if (error) throw error;
    res.json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-tracking-update', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireTenderTrackingAccess(currentProfile);
    const tenderId = requireTenderTrackingId(req.body?.id);
    res.json(await callTenderTrackingUpdate(requireDb(), tenderId, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-tracking-transition', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireTenderTrackingAccess(currentProfile);
    const tenderId = requireTenderTrackingId(req.body?.id);
    res.json(await callTenderTrackingTransition(requireDb(), tenderId, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tenders', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    // El directivo de solo consulta lee el radar persistido; nunca dispara una sincronización por GET.
    res.json(await buildTenderRadar(database, currentProfile, req.query.refresh === '1' && !isReadOnlyRole(currentProfile.role)));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/tender-search-profiles', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver perfiles de búsqueda.'); error.status = 403; throw error; }
    res.json(await listTenderSearchProfiles(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-search-profiles', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.status(201).json(await saveTenderSearchProfile(requireDb(), req.body, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.delete('/api/tender-search-profiles/:id', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.json(await deleteTenderSearchProfile(requireDb(), req.params.id));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-company-profile', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.json(await getTenderCompanyProfile(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/tender-company-documents', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.json(await presentCompanyProcurementDocuments(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-document-upload-url', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const metadata = cleanCompanyDocumentMetadata(req.body);
    const name = cleanFileName(req.body?.name || metadata.displayName);
    const size = Number(req.body?.size);
    if (!Number.isFinite(size) || size <= 0) throw clientInputError('Debe seleccionar un documento empresarial válido.');
    if (size > RUP_MAX_BYTES) throw clientInputError('El documento empresarial supera 50MB.');
    const database = requireDb();
    await ensureTenderBucket(database);
    const path = companyDocumentStoragePath(currentProfile, name, size);
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(path);
    if (error) throw error;
    res.json({ path, token: data.token });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-document-process-upload', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const metadata = cleanCompanyDocumentMetadata(req.body);
    const storagePath = String(req.body?.storage_path || '');
    if (!storagePath.startsWith(`company-profile/documents/${currentProfile.id}/`) || storagePath.includes('..')) throw clientInputError('Ruta de documento empresarial inválida.');
    const name = cleanFileName(req.body?.name || storagePath.split('/').at(-1) || metadata.displayName);
    const database = requireDb();
    const { data, error } = await database.storage.from(tenderDocumentBucket).download(storagePath);
    if (error) throw error;
    const buffer = Buffer.from(await data.arrayBuffer());
    if (!buffer.length) throw clientInputError('El documento empresarial cargado está vacío.');
    if (buffer.length > RUP_MAX_BYTES) throw clientInputError('El documento empresarial supera 50MB.');
    const recorded = await recordCompanyProcurementDocument(database, { ...metadata, content: buffer, storagePath, mimeType: req.body?.mime_type || 'application/octet-stream', sizeBytes: buffer.length, uploadedBy: currentProfile.id });
    // Quien carga decide: una persona que escoge el bloque y sube el archivo ya verificó. La ficha
    // queda aprobada en el mismo acto, amarrada a ESTE documento, así que una versión nueva no
    // hereda la aprobación. Si falla, la carga no se pierde: el documento ya quedó registrado.
    await recordUploadAsVerification(database, {
      entryId: metadata.documentType,
      documentId: recorded?.id,
      actorId: currentProfile.id,
      actorName: currentProfile.full_name,
      displayName: metadata.displayName,
      issuedAt: metadata.issuedAt,
    });
    if (metadata.documentType === 'rup') {
      const extractedText = await extractTextFromTenderFile(buffer, name, req.body?.mime_type || '');
      const existing = await getTenderCompanyProfile(database);
      await saveTenderCompanyProfile(database, cleanTenderCompanyProfile(parseRupCompanyProfile(extractedText, existing, name), currentProfile));
    }
    res.status(201).json({ profile: await getTenderCompanyProfile(database), documents: await presentCompanyProcurementDocuments(database) });
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/tender-company-base', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.json(await loadCompanyBase(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-sites', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.status(req.body?.id ? 200 : 201).json(await saveCompanySite(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-evidence-decision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_COMPANY_EVIDENCE_DECIDE);
    res.json(await saveCompanyEvidenceDecision(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

// F14: lo que Vig-IA propuso a la ficha desde un expediente, por decidir; y la decisión (confirmar o descartar).
app.get('/api/tender-company-fact-proposals', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE);
    res.set('Cache-Control', 'private, no-store');
    res.json({ proposals: await listPendingCompanyFactProposals(requireDb()) });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-fact-proposals/decision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_COMPANY_EVIDENCE_DECIDE);
    res.json(await decideCompanyFactProposal(requireDb(), { actorId: currentProfile.id, proposalId: req.body?.proposal_id, decision: req.body?.decision }));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-experience', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.status(req.body?.id ? 200 : 201).json(await saveCompanyExperience(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

// Mejora 9 (Juan, 2026-11-10): el estado del certificado de cada experiencia, para saber qué pedirle a cada cliente.
app.post('/api/tender-company-experience/certificate', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.json(await saveExperienceCertificate(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

// Mejora 9, segunda parte (Juan, 2026-11-10; migración 199): el PDF del certificado en la fila del contrato. Si trae
// texto, Vig-IA lo revisa al subirlo; si es escaneado, lo lee el OCR del servidor (agt002-auto-initial) y la revisión
// corre después. Vig-IA sólo sugiere: el estado lo pone una persona.
const experienceCertificatePrefix = experienceId => `company-profile/experience-certificates/${experienceId}/`;
const EXPERIENCE_CERTIFICATE_MISSING = 'El certificado en PDF aún no está habilitado (falta aplicar la migración 199).';
const isColumnAbsent = error => ['42703', 'PGRST204'].includes(String(error?.code || ''));

app.post('/api/tender-company-experience/certificate-upload-url', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const experienceId = String(req.body?.id || '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(experienceId)) throw clientInputError('Falta el contrato.');
    const name = cleanFileName(req.body?.name || 'certificado.pdf');
    const size = Number(req.body?.size);
    if (!Number.isFinite(size) || size <= 0) throw clientInputError('Seleccione el PDF del certificado.');
    if (size > RUP_MAX_BYTES) throw clientInputError('El certificado supera 50MB.');
    const database = requireDb();
    await ensureTenderBucket(database);
    const path = `${experienceCertificatePrefix(experienceId)}${Date.now()}-${name}`;
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(path);
    if (error) throw error;
    res.json({ path, token: data.token });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-experience/certificate-process', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const experienceId = String(req.body?.id || '').trim();
    const storagePath = String(req.body?.storage_path || '');
    if (!/^[0-9a-f-]{36}$/i.test(experienceId) || !storagePath.startsWith(experienceCertificatePrefix(experienceId)) || storagePath.includes('..')) throw clientInputError('Ruta del certificado inválida.');
    const name = cleanFileName(req.body?.name || storagePath.split('/').at(-1));
    const database = requireDb();
    const { data: blob, error: downloadError } = await database.storage.from(tenderDocumentBucket).download(storagePath);
    if (downloadError) throw downloadError;
    const buffer = Buffer.from(await blob.arrayBuffer());
    if (!buffer.length) throw clientInputError('El certificado cargado está vacío.');
    let text = '';
    try { text = String(await extractTextFromTenderFile(buffer, name, req.body?.mime_type || 'application/pdf') || '').trim(); } catch { text = ''; }
    const hasText = text.length >= 200;
    const { data: current, error: readError } = await database.from('psi_company_experience').select('id,certificate_status').eq('id', experienceId).maybeSingle();
    if (readError) throw isColumnAbsent(readError) ? Object.assign(new Error(EXPERIENCE_CERTIFICATE_MISSING), { status: 409 }) : readError;
    if (!current) throw Object.assign(new Error('Ese contrato no está en la ficha.'), { status: 404 });
    const update = {
      certificate_storage_path: storagePath, certificate_file_name: name, certificate_uploaded_at: new Date().toISOString(),
      // Sin texto: lo lee el OCR del servidor (la columna nula es la cola).
      certificate_text: hasText ? text.slice(0, 200000) : null, certificate_text_source: hasText ? 'pdf' : null,
      certificate_review: null, certificate_reviewed_at: null, updated_by: currentProfile.id,
      ...(['falta', 'pedido'].includes(current.certificate_status) ? { certificate_status: 'recibido', certificate_updated_at: new Date().toISOString() } : {}),
    };
    const { error: saveError } = await database.from('psi_company_experience').update(update).eq('id', experienceId);
    if (saveError) throw isColumnAbsent(saveError) ? Object.assign(new Error(EXPERIENCE_CERTIFICATE_MISSING), { status: 409 }) : saveError;
    const review = hasText ? await reviewExperienceCertificate(database, experienceId) : { status: 'skipped', reason: 'esperando_lectura' };
    res.status(201).json({ review });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-experience/certificate-review', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.json(await reviewExperienceCertificate(requireDb(), String(req.body?.id || '')));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/tender-company-experience/certificate-file', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const { data: row, error } = await database.from('psi_company_experience').select('certificate_storage_path,certificate_file_name').eq('id', String(req.query?.id || '')).maybeSingle();
    if (error) throw isColumnAbsent(error) ? Object.assign(new Error(EXPERIENCE_CERTIFICATE_MISSING), { status: 409 }) : error;
    if (!row?.certificate_storage_path) throw Object.assign(new Error('Ese contrato no tiene certificado subido.'), { status: 404 });
    const { data, error: signError } = await database.storage.from(tenderDocumentBucket).createSignedUrl(row.certificate_storage_path, 15 * 60, { download: row.certificate_file_name || 'certificado.pdf' });
    if (signError) throw signError;
    res.set('Cache-Control', 'private, no-store');
    res.json({ url: data.signedUrl });
  } catch (error) { sendAuthError(res, error); }
});

// Pestaña «Requisitos» (Juan, 2026-11-11; migración 210): el catálogo histórico de requisitos y «lo que nos frena». Lo
// ve quien entra a Licitaciones; el estado de cada requisito lo cambia quien decide GO/NO-GO, como en Aliados.
app.get('/api/tender-requirements', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.set('Cache-Control', 'private, no-store');
    res.json(await loadRequirementsBoard(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-requirements/focus', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    res.json(await saveRequirementFocus(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

// Juan, 2026-11-15 (migración 220): el dato que falta se carga en la ficha desde la tarjeta y la pantalla decide sola.
app.post('/api/tender-requirements/facts', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    res.json(await saveRequirementFact(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

// Mejora 10 (Juan, 2026-11-10; migración 200): las condiciones diferenciales en la ficha, y en cada licitación dónde el
// pliego las premia. Los datos los pone quien configura Licitaciones; el aviso sale de leer el texto de los documentos.
app.get('/api/tender-company-differential-conditions', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.set('Cache-Control', 'private, no-store');
    res.json(await listDifferentialConditions(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-differential-conditions', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    res.json(await saveDifferentialCondition(requireDb(), req.body, currentProfile.id));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/tender-differential-benefits', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    const { installed, conditions } = await listDifferentialConditions(database);
    const { documents } = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
    res.json({ installed, benefits: assessDifferentialBenefits(conditions, findDifferentialMentions(documents)) });
  } catch (error) { sendAuthError(res, error); }
});

app.put('/api/tender-company-profile', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE);
    const database = requireDb();
    const payload = cleanTenderCompanyProfile(req.body, currentProfile);
    if (can(currentProfile, ACTIONS.LICITACIONES_CONFIGURE)) await saveTenderCompanyProfile(database, payload);
    else await saveTenderCompanyProfileDirect(database, payload);
    res.json(await getTenderCompanyProfile(database));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-profile-upload-url', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const database = requireDb();
    const name = cleanFileName(req.body?.name || 'rup-actualizado.pdf');
    const size = Number(req.body?.size);
    if (!Number.isFinite(size) || size <= 0) throw clientInputError('Debe seleccionar un archivo RUP válido.');
    if (size > RUP_MAX_BYTES) throw clientInputError('El RUP supera 50MB. Reduzca el archivo o cargue una versión PDF/DOCX más liviana.');
    await ensureTenderBucket(database);
    const id = createHash('sha256').update(`company-profile:${Date.now()}:${name}:${size}`).digest('hex').slice(0, 24);
    const storagePath = `company-profile/rup/${id}-${name}`;
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(storagePath);
    if (error) throw error;
    res.json({ path: storagePath, token: data.token });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-profile-process-upload', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const database = requireDb();
    const storagePath = String(req.body?.storage_path || '');
    if (!storagePath.startsWith('company-profile/rup/')) throw clientInputError('Ruta de RUP inválida.');
    const name = cleanFileName(req.body?.name || storagePath.split('/').at(-1) || 'rup-actualizado.pdf');
    const { data, error } = await database.storage.from(tenderDocumentBucket).download(storagePath);
    if (error) throw error;
    const buffer = Buffer.from(await data.arrayBuffer());
    if (!buffer.length) throw clientInputError('El RUP cargado está vacío.');
    if (buffer.length > RUP_MAX_BYTES) throw clientInputError('El RUP supera 50MB. Reduzca el archivo o cargue una versión PDF/DOCX más liviana.');
    const extractedText = await extractTextFromTenderFile(buffer, name, req.body?.mime_type || '');
    const existing = await getTenderCompanyProfile(database);
    const payload = cleanTenderCompanyProfile(parseRupCompanyProfile(extractedText, existing, name), currentProfile);
    await recordCompanyProcurementDocument(database, { documentType: 'rup', displayName: name, issuedAt: payload.rup_updated_at || new Date().toISOString().slice(0, 10), expiresAt: null, content: buffer, storagePath, mimeType: req.body?.mime_type || 'application/octet-stream', sizeBytes: buffer.length, uploadedBy: currentProfile.id });
    await saveTenderCompanyProfile(database, payload);
    res.json(await getTenderCompanyProfile(database));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-company-profile-upload', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONFIGURE);
    const database = requireDb();
    const name = cleanFileName(req.body?.name || 'rup-actualizado.pdf');
    const buffer = Buffer.from(String(req.body?.content_base64 || ''), 'base64');
    if (!buffer.length) throw new Error('Debe cargar un archivo RUP válido.');
    if (buffer.length > RUP_MAX_BYTES) throw new Error('El RUP supera 50MB.');
    const extractedText = await extractTextFromTenderFile(buffer, name, req.body?.mime_type || '');
    const existing = await getTenderCompanyProfile(database);
    const payload = cleanTenderCompanyProfile(parseRupCompanyProfile(extractedText, existing, name), currentProfile);
    await saveTenderCompanyProfile(database, payload);
    res.json(await getTenderCompanyProfile(database));
  } catch (error) { sendAuthError(res, error); }
});

// The "Sincronizar fuentes oficiales" button requests the SAME full import as the daily one (owner decision
// 2026-10-06). It takes ~5 minutes, so the host job runs it: the request is recorded and the current Radar returned.
// Before migration 109 exists the button keeps the previous light refresh.
function isMissingRadarImportRequestsTable(error) {
  const msg = `${error?.code || ''} ${error?.message || ''}`.toLowerCase();
  return msg.includes('42p01') || msg.includes('pgrst205') || msg.includes('psi_agt002_radar_import_requests');
}
async function requestTenderRadarFullImport(database, currentProfile) {
  const readOpen = () => database.from('psi_agt002_radar_import_requests').select('id,status,requested_at').in('status', ['pending', 'running']).maybeSingle();
  const open = await readOpen();
  if (open.error) {
    if (isMissingRadarImportRequestsTable(open.error)) return null;
    throw open.error;
  }
  let request = open.data;
  if (!request) {
    const inserted = await database.from('psi_agt002_radar_import_requests').insert({ requested_by: currentProfile?.id || null }).select('id,status,requested_at').single();
    if (inserted.error && inserted.error.code !== '23505') throw inserted.error;
    request = inserted.data || (await readOpen()).data;
  }
  const persisted = await readPersistedTenderRadar(database);
  return { ...persisted, sync_request: { id: request?.id || null, status: request?.status || 'pending', requested_at: request?.requested_at || null, already_open: Boolean(open.data) } };
}
async function tenderRadarManualSync(database, currentProfile) {
  return (await requestTenderRadarFullImport(database, currentProfile)) || persistTenderRadar(database, currentProfile, 'manual');
}

app.post('/api/tenders/refresh', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    res.json(await tenderRadarManualSync(database, currentProfile));
  } catch (error) { sendAuthError(res, error); }
});

app.patch('/api/tenders/:id/status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    res.json(await setTenderStatus(database, decodeURIComponent(req.params.id), req.body.internal_status, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tenders/convert', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONVERT);
    const database = requireDb();
    const tender = req.body?.tender || req.body;
    const result = await convertTenderToOpportunity(database, tender, currentProfile);
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (error) { sendError(res, error, error?.status || 400); }
});


// Crear a mano un proceso que no está en SECOP. Misma autorización que convertir desde el Radar: traer un proceso al
// CRM es el mismo acto, venga del Radar o de la mano de quien lo encontró en otra plataforma.
app.post('/api/tenders/manual', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONVERT);
    const database = requireDb();
    res.status(201).json(await createManualTenderProcess(database, req.body?.process || req.body, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-refresh', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    res.json(await tenderRadarManualSync(database, currentProfile));
  } catch (error) { sendAuthError(res, error); }
});

// Nunca reenvía al cliente un error.message crudo de Supabase/PostgREST: esos mensajes pueden
// traer credenciales/DSN embebidos (ver fixture de prueba). 401/403 de autorización sí conservan
// su mensaje controlado (nunca viene de Supabase/PostgREST); cualquier otro error se registra
// internamente y se responde con un mensaje genérico y un código estable del recibo.
function sendRadarRunReceiptError(res, error) {
  if (error?.status === 401 || error?.status === 403) return sendAuthError(res, error);
  console.error(error);
  return res.status(500).json({ error: 'No fue posible leer el recibo de corrida del Radar.', code: 'AGT002_RADAR_RUN_RECEIPT_READ_FAILED' });
}

// Corte 2 (backend): lectura de sólo lectura del recibo de la última corrida real del Radar.
// Misma autorización que GET /api/tenders. Nunca escribe; `null` cuando la fila más reciente de
// psi_tender_radar_runs todavía no trae un recibo (filas previas a este cambio).
app.get('/api/tenders/radar-runs/latest', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    res.json({ run_receipt: await readLatestAgt002RadarRunReceipt(database) });
  } catch (error) { sendRadarRunReceiptError(res, error); }
});

// Corte 2 (backend): historial de sólo lectura de recibos de corrida, acotado siempre a un máximo
// de 10 (ver AGT002_RADAR_RUN_RECEIPT_HISTORY_MAX), sin importar lo que pida el cliente. Misma
// autorización que GET /api/tenders. `[]` cuando todavía no hay ningún recibo nuevo.
app.get('/api/tenders/radar-runs/history', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    res.json({ run_receipts: await readAgt002RadarRunReceiptHistory(database, Number.isInteger(requestedLimit) ? { limit: requestedLimit } : undefined) });
  } catch (error) { sendRadarRunReceiptError(res, error); }
});

// Corte 3 (backend): delta de sólo lectura entre las dos corridas persistidas más recientes con
// snapshot válido. Misma autorización que GET /api/tenders. Nunca escribe; `null` si todavía no hay
// ninguna corrida con snapshot, `baseline_available:false` si sólo hay una.
app.get('/api/tenders/radar-runs/delta', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    const pair = await readAgt002RadarRunDeltaPair(database);
    res.json({ delta: pair.latest ? computeAgt002RadarRunDelta(pair.previous, pair.latest) : null });
  } catch (error) { sendAuthError(res, error); }
});

app.patch('/api/tender-status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!canViewTenders(currentProfile)) { const error = new Error('Solo dirección o licitaciones puede ver este radar.'); error.status = 403; throw error; }
    const database = requireDb();
    const stableKey = String(req.query.id || '');
    if (!stableKey) throw new Error('Debe indicar la licitación.');
    res.json(await setTenderStatus(database, stableKey, req.body.internal_status, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-convert', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONVERT);
    const database = requireDb();
    const tender = req.body?.tender || req.body;
    const result = await convertTenderToOpportunity(database, tender, currentProfile);
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Alias plano de POST /api/tenders/manual, el mismo par que tienen convertir y el refresco del Radar.
app.post('/api/tender-manual', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONVERT);
    const database = requireDb();
    res.status(201).json(await createManualTenderProcess(database, req.body?.process || req.body, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

const siioTables = {
  fronts: 'siio_fronts',
  sources: 'siio_sources',
  records: 'siio_gerencial_records',
  decisions: 'siio_decisions_commitments',
  boardReports: 'siio_monthly_board_reports',
  boardSections: 'siio_board_sections',
  financialMetrics: 'siio_financial_metrics_current',
  commercialSignals: 'siio_commercial_signals',
  payrollAggregates: 'siio_payroll_aggregates',
  strategicOpportunities: 'siio_strategic_opportunities',
  operationsMetrics: 'siio_operations_metrics_current'
};
function siioFoundationUnavailable(error) {
  const message = String(error?.message || '').toLowerCase();
  return error?.code === '42P01'
    || error?.code === 'PGRST205'
    || message.includes('does not exist')
    || message.includes('schema cache');
}
async function requiredSiioList(database, table, select = '*', order = 'created_at') {
  const query = database.from(table).select(select).limit(1000);
  if (order) query.order(order, { ascending: table === 'siio_board_sections' });
  const { data, error } = await query;
  if (error) {
    if (siioFoundationUnavailable(error)) {
      const unavailable = new Error('La fundación de datos SIIO no está disponible.');
      unavailable.status = 503;
      unavailable.code = 'SIIO_FOUNDATION_UNAVAILABLE';
      throw unavailable;
    }
    throw error;
  }
  return data || [];
}
// AGT-004: Operaciones es una fuente nueva (migración 128). Mientras la vista no exista o esté
// vacía, la Torre muestra el bloque como pendiente en vez de caerse entera.
async function optionalSiioOperationsMetrics(database) {
  const { data, error } = await database.from(siioTables.operationsMetrics)
    .select('period_month,client_key,client_label,regional,metric,value,data_quality,extracted_at')
    .order('period_month', { ascending: true })
    .limit(5000);
  if (error) {
    if (siioFoundationUnavailable(error)) return [];
    throw error;
  }
  return data || [];
}
function cleanSiioRecord(body = {}, profile) {
  const allowedPriority = ['crítica','alta','media','baja'];
  const allowedSemaforo = ['verde','amarillo','rojo'];
  const priority = allowedPriority.includes(body.priority) ? body.priority : 'media';
  const semaforo = allowedSemaforo.includes(body.semaforo) ? body.semaforo : 'amarillo';
  return {
    id: String(body.id || '').trim(),
    front_id: String(body.front_id || 'F2').trim(),
    title: String(body.title || '').trim(),
    record_type: String(body.record_type || 'iniciativa').trim(),
    objective: String(body.objective || '').trim(),
    area: body.area || null,
    owner: body.owner || null,
    sponsor: body.sponsor || null,
    status: String(body.status || 'diseño').trim(),
    priority,
    semaforo,
    next_milestone: body.next_milestone || null,
    next_action: body.next_action || null,
    commitment_date: body.commitment_date || null,
    blockers: body.blockers || null,
    risks: body.risks || null,
    decision_required: body.decision_required || null,
    decision_owner: body.decision_owner || null,
    source_ids: Array.isArray(body.source_ids) ? body.source_ids : [],
    executive_notes: body.executive_notes || null,
    updated_by: profile.id
  };
}
function cleanSiioSource(body = {}) {
  return {
    id: String(body.id || '').trim(),
    name: String(body.name || '').trim(),
    source_type: String(body.source_type || 'documento').trim(),
    related_fronts: Array.isArray(body.related_fronts) ? body.related_fronts : [],
    related_records: Array.isArray(body.related_records) ? body.related_records : [],
    url: body.url || null,
    owner: body.owner || null,
    responsible_area: body.responsible_area || null,
    trust_level: body.trust_level || 'pendiente',
    status: body.status || 'activa',
    permissions: body.permissions || '',
    allowed_agent_use: body.allowed_agent_use || '',
    restrictions: body.restrictions || '',
    update_frequency: body.update_frequency || 'bajo demanda'
  };
}
function cleanSiioDecision(body = {}, profile) {
  const allowedTypes = ['decision','compromiso','bloqueo','riesgo'];
  const allowedStatus = ['pendiente','en_proceso','bloqueado','cerrado','vencido'];
  const item_type = allowedTypes.includes(body.item_type) ? body.item_type : 'decision';
  const status = allowedStatus.includes(body.status) ? body.status : 'pendiente';
  return {
    item_type,
    origin: body.origin || 'gerencia',
    related_record_id: body.related_record_id || null,
    description: String(body.description || '').trim(),
    owner: body.owner || null,
    due_date: body.due_date || null,
    status,
    impact: body.impact || null,
    source_ids: Array.isArray(body.source_ids) ? body.source_ids : [],
    updated_by: profile.id
  };
}

function filterBoardReportsForProfile(profile, rows) {
  if (profile?.role !== 'junta') return rows;
  return rows.filter(row => can(profile, ACTIONS.BOARD_PUBLICATION_VIEW, {
    status: row?.status,
  }));
}

const SIIO_MANAGEMENT_PAYROLL_VISIBILITY = new Set(['gerencia', 'junta_agregado']);

function filterPayrollAggregatesForManagement(rows) {
  return rows.filter(row => SIIO_MANAGEMENT_PAYROLL_VISIBILITY.has(row?.visibility_level));
}

// Cotizador de modelos de servicio (Gerencia, junto a la Torre; migración 235). Los datos del cliente viven solo en la
// base. Hace falta la Torre y además el permiso de capacidad `siio_cotizador_modelos`: lleva precios, costos y márgenes.
const SERVICE_MODEL_PERMISSION = 'siio_cotizador_modelos';
const SERVICE_MODEL_PARAMS_MAX = 20000;
function requireServiceModelAccess(profile) {
  requireModuleAction(profile, 'siio');
  if (profile?.role === 'junta' || profile?.role === 'director' || !hasPermission(profile, SERVICE_MODEL_PERMISSION)) {
    const error = new Error('No tiene permiso para el cotizador de modelos de servicio.');
    error.status = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }
}
function cleanServiceModelClient(value) {
  const key = String(value ?? '').trim();
  if (!/^[\p{L}\p{N}_ .-]{1,40}$/u.test(key)) {
    const error = new Error('Cliente no válido.');
    error.status = 400;
    throw error;
  }
  return key;
}
app.get('/api/siio/cotizador-modelos', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireServiceModelAccess(profile);
    const database = requireDb();
    const clients = await database.from('psi_service_model_stores').select('client_key,cutoff').order('cutoff', { ascending: false }).limit(5000);
    if (clients.error) {
      if (siioFoundationUnavailable(clients.error)) return res.json({ disponible: false, clientes: [], cliente: null, corte: null, tiendas: [], escenarios: [] });
      throw clients.error;
    }
    const keys = [...new Set((clients.data || []).map(row => row.client_key))];
    const client = req.query.cliente ? cleanServiceModelClient(req.query.cliente) : keys[0] ?? null;
    if (!client) return res.json({ disponible: true, clientes: [], cliente: null, corte: null, tiendas: [], escenarios: [] });
    const cutoff = (clients.data || []).find(row => row.client_key === client)?.cutoff ?? null;
    const [stores, scenarios] = await Promise.all([
      must(database.from('psi_service_model_stores').select('zone,risk_level,new_store,guard_posts,contracted_value,unknown_shrink').eq('client_key', client).eq('cutoff', cutoff).limit(5000)),
      must(database.from('psi_service_model_scenarios').select('id,name,params,is_baseline,created_at').eq('client_key', client).order('created_at', { ascending: false }).limit(100)),
    ]);
    res.json({
      disponible: true, clientes: keys, cliente: client, corte: cutoff,
      tiendas: (stores || []).map(row => ({ zona: row.zone, nivel: row.risk_level, nueva: row.new_store === true, puestos: Number(row.guard_posts) || 0, valor: Number(row.contracted_value) || 0, merma: Number(row.unknown_shrink) || 0 })),
      escenarios: scenarios || [],
    });
  } catch (error) { sendAuthError(res, error); }
});
app.post('/api/siio/cotizador-modelos/escenarios', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireServiceModelAccess(profile);
    const client = cleanServiceModelClient(req.body?.cliente);
    const name = String(req.body?.nombre ?? '').trim();
    if (name.length < 1 || name.length > 120) throw Object.assign(new Error('Ponga un nombre de 1 a 120 caracteres.'), { status: 400 });
    const params = req.body?.params;
    if (!params || typeof params !== 'object' || Array.isArray(params) || JSON.stringify(params).length > SERVICE_MODEL_PARAMS_MAX) {
      throw Object.assign(new Error('Los supuestos del escenario no son válidos.'), { status: 400 });
    }
    const row = await must(requireDb().from('psi_service_model_scenarios')
      .insert({ client_key: client, name, params, created_by: profile.id })
      .select('id,name,params,is_baseline,created_at').single());
    res.json(row);
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/bootstrap', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/bootstrap');
    const database = requireDb();
    if (profile.role === 'junta') {
      const boardReports = filterBoardReportsForProfile(profile, await requiredSiioList(database, siioTables.boardReports, '*', 'period_month'));
      return res.json({ fronts: [], records: [], sources: [], decisions: [], boardReports, boardSections: [], financialMetrics: [], commercialSignals: [], payrollAggregates: [], strategicOpportunities: [], operationsMetrics: [], currentProfile: profile });
    }
    const [fronts, records, sources, decisions, boardReports, boardSections, financialMetrics, commercialSignals, payrollAggregates, strategicOpportunities, operationsMetrics] = await Promise.all([
      requiredSiioList(database, siioTables.fronts, '*', 'id'),
      requiredSiioList(database, siioTables.records, '*', 'updated_at'),
      requiredSiioList(database, siioTables.sources, '*', 'id'),
      requiredSiioList(database, siioTables.decisions, '*', 'created_at'),
      requiredSiioList(database, siioTables.boardReports, '*', 'period_month'),
      requiredSiioList(database, siioTables.boardSections, '*', 'section_order'),
      requiredSiioList(database, siioTables.financialMetrics, '*', 'period_month'),
      requiredSiioList(database, siioTables.commercialSignals, '*', 'period_month'),
      requiredSiioList(database, siioTables.payrollAggregates, 'id,period_month,area,total_people,total_accrued,total_deductions,net_total,variation_abs,alert,source_id,visibility_level', 'period_month'),
      requiredSiioList(database, siioTables.strategicOpportunities, '*', 'id'),
      optionalSiioOperationsMetrics(database)
    ]);
    const visiblePayrollAggregates = filterPayrollAggregatesForManagement(payrollAggregates);
    res.json({ fronts, records, sources, decisions, boardReports, boardSections, financialMetrics, commercialSignals, payrollAggregates: visiblePayrollAggregates, strategicOpportunities, operationsMetrics, currentProfile: profile });
  } catch (error) { sendAuthError(res, error); }
});
app.get('/api/siio/fronts', async (req, res) => {
  try { const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'GET /api/siio/fronts'); res.json(await requiredSiioList(requireDb(), siioTables.fronts, '*', 'id')); }
  catch (error) { sendAuthError(res, error); }
});
app.get('/api/siio/records', async (req, res) => {
  try { const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'GET /api/siio/records'); res.json(await requiredSiioList(requireDb(), siioTables.records, '*', 'updated_at')); }
  catch (error) { sendAuthError(res, error); }
});
app.post('/api/siio/records', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'POST /api/siio/records');
    const payload = { ...cleanSiioRecord(req.body, profile), created_by: profile.id };
    if (!payload.id || !payload.title) throw new Error('ID y título son obligatorios.');
    res.json(await must(requireDb().from(siioTables.records).insert(payload).select('*').single()));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.patch('/api/siio/records/:id', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'PATCH /api/siio/records/:id');
    const payload = cleanSiioRecord({ ...req.body, id: req.params.id }, profile); delete payload.id; delete payload.created_by;
    res.json(await must(requireDb().from(siioTables.records).update(payload).eq('id', req.params.id).select('*').single()));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/sources', async (req, res) => {
  try { const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'GET /api/siio/sources'); res.json(await requiredSiioList(requireDb(), siioTables.sources, '*', 'id')); }
  catch (error) { sendAuthError(res, error); }
});
app.post('/api/siio/sources', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'POST /api/siio/sources');
    const payload = cleanSiioSource(req.body);
    if (!payload.id || !payload.name) throw new Error('ID y nombre de fuente son obligatorios.');
    res.json(await must(requireDb().from(siioTables.sources).upsert(payload).select('*').single()));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/decisions', async (req, res) => {
  try { const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'GET /api/siio/decisions'); res.json(await requiredSiioList(requireDb(), siioTables.decisions, '*', 'created_at')); }
  catch (error) { sendAuthError(res, error); }
});
app.post('/api/siio/decisions', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'POST /api/siio/decisions');
    const payload = { ...cleanSiioDecision(req.body, profile), created_by: profile.id };
    if (!payload.description) throw new Error('La descripción es obligatoria.');
    res.json(await must(requireDb().from(siioTables.decisions).insert(payload).select('*').single()));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.patch('/api/siio/decisions/:id', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req); requireSiioEndpointAccess(profile, 'PATCH /api/siio/decisions/:id');
    res.json(await must(requireDb().from(siioTables.decisions).update(cleanSiioDecision(req.body, profile)).eq('id', req.params.id).select('*').single()));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/board-reports', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/board-reports');
    res.json(filterBoardReportsForProfile(profile, await requiredSiioList(requireDb(), siioTables.boardReports, '*', 'period_month')));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/siio/financial-imports', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/financial-imports');
    res.json(await listFinancialImports(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/siio/financial-pulse', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/financial-pulse');
    res.json(await loadFinancialPulse(requireDb(), req.query.period ? String(req.query.period) : null));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/siio/commercial-summary', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/commercial-summary');
    res.json(await loadCommercialSummary(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

// Seguimiento gerencial: dueños y Junta crean; sólo dueños cierran; el directivo de consulta sólo lee.
app.get('/api/siio/followups', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireModuleAction(profile, 'siio');
    res.json(await listFollowups(requireDb(), profile));
  } catch (error) { sendAuthError(res, error); }
});
app.post('/api/siio/followups', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireModuleAction(profile, 'siio');
    res.json(await createFollowup(requireDb(), req.body || {}, profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.patch('/api/siio/followups/:id', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireModuleAction(profile, 'siio');
    res.json(await updateFollowup(requireDb(), req.params.id, req.body || {}, profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Parámetros de la Torre (migración 219): lo que Avancys no tiene y debe ingresar una persona, con encargado e historial.
// Ve todo el que entra al SIIO; cambian sólo admin y gerencia (verticales/gerencial/siio-parametros.js).
app.get('/api/siio/parametros', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireModuleAction(profile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    res.json(await listarParametros(requireDb(), profile));
  } catch (error) { sendError(res, error, error?.status || 500); }
});
app.put('/api/siio/parametros/:clave', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireModuleAction(profile, 'siio');
    res.json(await guardarParametro(requireDb(), req.params.clave, req.body || {}, profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Estudios de Seguridad Física, tramo 1 (Juan, 2026-11-05): registrar el estudio en SIIO en vez de un Excel.
// La lógica y las validaciones viven en verticales/estudios-seguridad/estudios.js; aquí sólo autenticación y permiso.
function securityStudyRoute(method, route, handler) {
  app[method](route, async (req, res) => {
    try {
      const { profile } = await getAuthContext(req);
      requireModuleAction(profile, 'securityStudies');
      res.set('Cache-Control', 'private, no-store');
      res.json(await handler(requireDb(), req, profile));
    } catch (error) { sendError(res, error, error?.status || 400); }
  });
}
securityStudyRoute('get', '/api/estudios-seguridad', db => listSecurityStudies(db).then(studies => ({ studies })));
securityStudyRoute('post', '/api/estudios-seguridad', (db, req, profile) => createSecurityStudy(db, req.body || {}, profile));
// Clientes para elegir: sólo los de Avancys, con su NIT (Juan, 2026-11-12: "estudios de seguridad debe usar solo los
// clientes que avancys le va a traer"). Si Avancys no responde, no se ofrece otra fuente: se dice por qué.
securityStudyRoute('get', '/api/estudios-seguridad/clientes', async (db, req) => {
  const consulta = String(req.query.q || '');
  let clients = [];
  let avancys = 'ok';
  try {
    const lector = crearLectorAvancys();
    if (!lector) avancys = 'sin_configurar';
    else {
      const { clientes } = await lector.buscarClientes({ texto: consulta, limite: 25 });
      clients = clientes
        .filter(cliente => cliente.nombre && cliente.identificacion?.numero)
        .map(cliente => ({ source: 'avancys', ref: cliente.identificacion.numero, name: cliente.nombre, nit: cliente.identificacion.numero, city: cliente.departamento || null, site: null }));
    }
  } catch (error) {
    avancys = 'no_disponible';
    console.warn('security_study_clients_avancys_unavailable', { event: 'security_study_clients_avancys_unavailable', code: error?.codigo || 'desconocido' });
  }
  return { clients, avancys };
});
// Puestos de un cliente de Avancys, agrupados por contrato, para elegir la sede del estudio.
// Enlace del cliente (migración 206): página PÚBLICA, sin sesión. El token es la llave (256 bits; la base guarda su huella),
// vence y se puede anular. Sólo muestra lo que el cliente ya recibe en el informe y el estado de hoy de las recomendaciones.
app.get('/api/estudios-seguridad/publico/:token', async (req, res) => {
  res.set({
    'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  try {
    const result = await resolveSecurityStudyPublic(requireDb(), req.params.token);
    res.status(result.ok ? 200 : 404).type('html').send(renderSecurityStudyPublicPage(result));
  } catch (error) {
    console.warn('security_study_public_failed', { event: 'security_study_public_failed', code: error?.code || 'desconocido' });
    res.status(503).type('html').send(renderSecurityStudyPublicPage({ ok: false, reason: 'error' }));
  }
});
// SecurityOps (migración 201): buscar el puesto en el directorio que copia el servidor de tareas. Sin unidades de
// monitoreo salvo que se pidan: el 72 % del directorio son cuentas de alarma.
securityStudyRoute('get', '/api/estudios-seguridad/securityops/puestos', (db, req) => searchSecurityOpsPuestos(db, String(req.query.q || '').slice(0, 120), { todos: req.query.todos === '1' }));
securityStudyRoute('get', '/api/estudios-seguridad/puestos', async (_db, req) => {
  const lector = crearLectorAvancys();
  if (!lector) return { encontrado: false, contratos: [], avancys: 'sin_configurar' };
  try {
    const resultado = await lector.puestosDelCliente({ identificacion: String(req.query.nit || '') });
    return { ...resultado, avancys: 'ok' };
  } catch (error) {
    console.warn('security_study_posts_avancys_unavailable', { event: 'security_study_posts_avancys_unavailable', code: error?.codigo || 'desconocido' });
    return { encontrado: false, contratos: [], avancys: 'no_disponible' };
  }
});
securityStudyRoute('get', '/api/estudios-seguridad/:id', async (db, req, profile) => {
  const detail = await getSecurityStudy(db, req.params.id);
  // Tramo 9: el revisor de inconsistencias sólo lee; señala y no cambia nada.
  const [workflow, review, entrega, cartas] = await Promise.all([loadSecurityStudyWorkflow(db, detail.study, profile), reviewSecurityStudy(db, detail), loadSecurityStudyDelivery(db, detail.study, profile), loadSecurityStudyLetters(db, detail.study, profile)]);
  return { ...detail, workflow, review, entrega, cartas };
});
// Nota de campo con Vig-IA (AGT-003, agt003.estudios-nota-campo; Juan, 2026-11-05). Propone; no guarda. El cupo y los
// avisos de falla son los del brief de reunión: lo fallido no gasta cupo y nunca se cae a otra forma de llamar al modelo.
app.post('/api/estudios-seguridad/:id/agente/proponer', async (req, res) => {
  let runId = null;
  let database = null;
  try {
    const { profile } = await getAuthContext(req);
    requireModuleAction(profile, 'securityStudies');
    database = requireDb();
    const detail = await getSecurityStudy(database, req.params.id);
    if (!detail.editable) throw chatError('El estudio no está en borrador: no se puede modificar.', 409);
    if (!isAgt003CopilotConfigured(process.env)) throw chatError('Vig-IA no está disponible en este momento.', 503);
    const policy = await resolveAgt003CapabilityPolicy(database, AGT003_ESTUDIOS_CAPABILITY, profile);
    if (!policy) throw new Error('No se pudo leer la configuración de Vig-IA.');
    if (!policy.enabled) {
      await recordModelRejection({ capability: AGT003_ESTUDIOS_CAPABILITY, model: policy.model, failureCode: AGT003_CAPABILITY_DISABLED_CODE, correlationId: randomUUID() });
      throw chatError(AGT003_CAPABILITY_DISABLED_MESSAGE, 503, AGT003_CAPABILITY_DISABLED_CODE);
    }
    const claim = await claimFieldNoteRun(database, { actorId: profile.id, studyId: detail.study.id, quota: policy.quota });
    if (claim?.status === 'in_progress') throw chatError('Vig-IA ya está preparando una propuesta. Espere un momento.', 409);
    if (claim?.status === 'quota') {
      const personal = claim.scope === 'actor';
      const code = personal ? 'AGT003_ESTUDIOS_PERSONAL_QUOTA' : 'AGT003_ESTUDIOS_QUOTA';
      await recordModelRejection({ capability: AGT003_ESTUDIOS_CAPABILITY, model: policy.model, failureCode: code, correlationId: randomUUID() });
      throw chatError(`${personal ? 'Su cupo personal' : 'El cupo del equipo'} de notas de campo con Vig-IA por hoy está agotado (${claim.used} de ${claim.max}). Puede registrar los riesgos a mano.`, 429, code);
    }
    if (claim?.status !== 'claimed' || !claim.id) throw new Error('No se pudo reservar la propuesta.');
    runId = claim.id;
    let result;
    try {
      result = await runFieldNote({ detail, note: req.body?.nota, today: bogotaDay(new Date()), idempotencyKey: runId, environment: process.env, model: policy.model });
    } catch (runError) {
      await database.from('psi_security_study_agent_runs').update({ status: 'failed', failure_code: String(runError?.code || 'AGT003_ESTUDIOS_FAILED').toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 96), finished_at: new Date().toISOString() }).eq('id', runId);
      runId = null;
      if (runError?.status === 400) throw runError;
      const category = classifyAgt003ModelFailure(runError) || AGT003_MODEL_FAILURE.MODEL_ERROR;
      throw chatError(`${agt003ModelFailureMessage(category, 'estudios')} No se descontó de su cupo.`, category === AGT003_MODEL_FAILURE.MODEL_ERROR ? 502 : 503);
    }
    const { error: finishError } = await database.from('psi_security_study_agent_runs').update({
      status: 'completed', model: result.model, input_tokens: result.usage.input_tokens, output_tokens: result.usage.output_tokens, finished_at: new Date().toISOString(),
    }).eq('id', runId);
    if (finishError) throw finishError;
    runId = null;
    res.set('Cache-Control', 'private, no-store');
    res.json(result.output);
  } catch (error) {
    if (runId && database) {
      try { await database.from('psi_security_study_agent_runs').update({ status: 'failed', failure_code: 'AGT003_ESTUDIOS_INTERNAL', finished_at: new Date().toISOString() }).eq('id', runId); } catch { /* best effort */ }
    }
    if (!error?.status) {
      console.error(error);
      return res.status(503).json({ error: 'Vig-IA no pudo preparar la propuesta por ahora. Intente de nuevo en unos minutos o registre los riesgos a mano.' });
    }
    sendError(res, error, error.status);
  }
});
securityStudyRoute('post', '/api/estudios-seguridad/:id/agente/confirmar', (db, req, profile) => confirmSecurityStudyFieldNote(db, req.params.id, req.body || {}, profile));
// Tramo 3: enviar, devolver, marcar revisado, aprobar (congela la versión) y reabrir.
securityStudyRoute('post', '/api/estudios-seguridad/:id/flujo', (db, req, profile) => transitionSecurityStudy(db, req.params.id, req.body || {}, profile));
securityStudyRoute('patch', '/api/estudios-seguridad/:id', (db, req, profile) => updateSecurityStudy(db, req.params.id, req.body || {}, profile));
securityStudyRoute('post', '/api/estudios-seguridad/:id/zonas', (db, req, profile) => addSecurityStudyZone(db, req.params.id, req.body || {}, profile));
securityStudyRoute('patch', '/api/estudios-seguridad/:id/zonas/:zoneId', (db, req, profile) => updateSecurityStudyZone(db, req.params.id, req.params.zoneId, req.body || {}, profile));
securityStudyRoute('delete', '/api/estudios-seguridad/:id/zonas/:zoneId', (db, req, profile) => deleteSecurityStudyZone(db, req.params.id, req.params.zoneId, profile));
// "Llevar al estudio" una alerta o nota de SecurityOps: el riesgo lleva source_ref y las calificaciones del analista.
securityStudyRoute('post', '/api/estudios-seguridad/:id/riesgos', (db, req, profile) => (req.body?.source_ref
  ? addRiskFromSecurityOps(db, req.params.id, req.body, profile, addSecurityStudyRisk)
  : addSecurityStudyRisk(db, req.params.id, req.body || {}, profile)));
// Vincular el estudio a un puesto de SecurityOps (o desvincularlo con null) y pedir que se traigan sus antecedentes.
securityStudyRoute('post', '/api/estudios-seguridad/:id/securityops', async (db, req) => {
  const detail = await getSecurityStudy(db, req.params.id);
  if (!detail.editable) throw Object.assign(new Error('El estudio no está en borrador: no se puede cambiar el puesto.'), { status: 409 });
  return linkSecurityOpsPuesto(db, detail.study, req.body?.puesto_id ?? null);
});
// Socialización con el cliente y enlaces en línea (migración 206).
// Recorrido guiado (migración 214): una respuesta por pregunta, sólo mientras el estudio se puede editar.
securityStudyRoute('put', '/api/estudios-seguridad/:id/recorrido/:code', async (db, req, profile) => {
  const detail = await getSecurityStudy(db, req.params.id);
  if (!detail.editable) throw Object.assign(new Error('El estudio no está en borrador: no se puede modificar.'), { status: 409 });
  return saveSecurityStudyAnswer(db, detail.study.id, req.params.code, req.body || {}, profile);
});
// Cartas de recomendación al cliente (migración 213): se piden aquí; las arma y sube el servidor de tareas; el envío lo
// hace una persona y lo registra aquí.
securityStudyRoute('post', '/api/estudios-seguridad/:id/cartas', async (db, req, profile) => requestSecurityStudyLetter(db, (await getSecurityStudy(db, req.params.id)).study, req.body || {}, profile));
securityStudyRoute('post', '/api/estudios-seguridad/:id/cartas/:letterId/enviada', async (db, req, profile) => markSecurityStudyLetterSent(db, (await getSecurityStudy(db, req.params.id)).study, req.params.letterId, req.body || {}, profile));
// Pedir revaloración de un estudio aprobado (cambio de instalaciones u otro motivo; migración 209).
securityStudyRoute('post', '/api/estudios-seguridad/:id/revaloracion', async (db, req, profile) => {
  const { study } = await getSecurityStudy(db, req.params.id);
  if (!canDeliverSecurityStudy(profile, study)) throw Object.assign(new Error('Sólo quien preparó, revisa o aprueba estudios pide revaloración.'), { status: 403 });
  if (!['aprobado', 'archivado'].includes(study.status)) throw Object.assign(new Error('Sólo se pide revaloración de un estudio aprobado.'), { status: 409 });
  return requestSecurityStudyRevaluation(db, study, req.body || {});
});
securityStudyRoute('post', '/api/estudios-seguridad/:id/socializacion', async (db, req, profile) => recordSecurityStudyDelivery(db, (await getSecurityStudy(db, req.params.id)).study, req.body || {}, profile));
securityStudyRoute('post', '/api/estudios-seguridad/:id/enlaces', async (db, req, profile) => createSecurityStudyShare(db, (await getSecurityStudy(db, req.params.id)).study, req.body || {}, profile));
securityStudyRoute('post', '/api/estudios-seguridad/:id/enlaces/:shareId/anular', async (db, req, profile) => revokeSecurityStudyShare(db, (await getSecurityStudy(db, req.params.id)).study, req.params.shareId, profile));
securityStudyRoute('post', '/api/estudios-seguridad/:id/securityops/actualizar', async (db, req) => {
  const detail = await getSecurityStudy(db, req.params.id);
  if (['aprobado', 'archivado'].includes(detail.study.status)) throw Object.assign(new Error('El estudio está aprobado: su versión ya guardó los antecedentes.'), { status: 409 });
  return refreshSecurityOps(db, detail.study);
});
securityStudyRoute('patch', '/api/estudios-seguridad/:id/riesgos/:riskId', (db, req, profile) => updateSecurityStudyRisk(db, req.params.id, req.params.riskId, req.body || {}, profile));
securityStudyRoute('delete', '/api/estudios-seguridad/:id/riesgos/:riskId', (db, req, profile) => deleteSecurityStudyRisk(db, req.params.id, req.params.riskId, profile));
securityStudyRoute('post', '/api/estudios-seguridad/:id/acciones', (db, req, profile) => addSecurityStudyAction(db, req.params.id, req.body || {}, profile));
securityStudyRoute('patch', '/api/estudios-seguridad/:id/acciones/:actionId', (db, req, profile) => updateSecurityStudyAction(db, req.params.id, req.params.actionId, req.body || {}, profile));
securityStudyRoute('delete', '/api/estudios-seguridad/:id/acciones/:actionId', (db, req, profile) => deleteSecurityStudyAction(db, req.params.id, req.params.actionId, profile));
// Tramo 5: caracterización de la sede — estadística de delitos, contactos y dispositivo (este, sembrable desde Avancys).
for (const section of ['estadisticas', 'contactos', 'dispositivo']) {
  securityStudyRoute('post', `/api/estudios-seguridad/:id/${section}`, (db, req) => addCharacterizationRow(db, req.params.id, section, req.body || {}));
  securityStudyRoute('patch', `/api/estudios-seguridad/:id/${section}/:rowId`, (db, req) => updateCharacterizationRow(db, req.params.id, section, req.params.rowId, req.body || {}));
  securityStudyRoute('delete', `/api/estudios-seguridad/:id/${section}/:rowId`, (db, req) => deleteCharacterizationRow(db, req.params.id, section, req.params.rowId));
}
// Estadística de delitos del municipio desde los datos abiertos de la Policía (Juan, 2026-11-14: "esto me gusta").
securityStudyRoute('post', '/api/estudios-seguridad/:id/estadistica-policia', (db, req) => traerEstadisticaPolicia(db, req.params.id, req.body || {}, { editableStudy: editableSecurityStudy }));
securityStudyRoute('post', '/api/estudios-seguridad/:id/dispositivo-desde-avancys', (db, req) => seedPostsFromAvancys(db, req.params.id, crearLectorAvancys()));
// Tramo 2: fotos y evidencias. Permiso firmado para subir → el navegador sube → el servidor verifica y registra.
securityStudyRoute('post', '/api/estudios-seguridad/:id/evidencias/upload-url', (db, req) => requestSecurityStudyEvidenceUpload(db, req.params.id, req.body || {}));
securityStudyRoute('post', '/api/estudios-seguridad/:id/evidencias', (db, req, profile) => completeSecurityStudyEvidence(db, req.params.id, req.body || {}, profile));
securityStudyRoute('get', '/api/estudios-seguridad/:id/evidencias/urls', (db, req) => securityStudyEvidenceUrls(db, req.params.id));
// El informe aprobado, directo desde el SIIO (Juan, 2026-11-20): enlace de un minuto, sin pasar por SharePoint.
securityStudyRoute('get', '/api/estudios-seguridad/:id/versiones/:version/informe', (db, req) => securityStudyReportDownloadUrl(db, req.params.id, req.params.version));
securityStudyRoute('delete', '/api/estudios-seguridad/:id/evidencias/:evidenceId', (db, req) => deleteSecurityStudyEvidence(db, req.params.id, req.params.evidenceId));

// Recomendaciones de Vig-IA Gerencia: lunes automático (timer del servidor) y botón con tope diario.
app.get('/api/siio/recommendations', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/recommendations');
    res.json(await loadRecommendations(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});
app.post('/api/siio/recommendations/generate', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/recommendations/generate');
    res.json(await generateRecommendations(requireDb(), { trigger: 'boton', profile }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/siio/recommendations/:id/feedback', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/recommendations/:id/feedback');
    res.json(await setRecommendationFeedback(requireDb(), req.params.id, req.body || {}, profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
// Pregúntele a Vig-IA: cada perfil registra y lee solo sus preguntas; responde el trabajador ops/agt001-preguntas.
app.get('/api/siio/preguntas', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/preguntas');
    res.json(await listMyQuestions(requireDb(), profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/siio/preguntas', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/preguntas');
    res.json(await askQuestion(requireDb(), profile, req.body || {}));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/preguntas/aprendizaje', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/preguntas/aprendizaje');
    res.json(await loadLearning(requireDb(), profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/vigia/conversaciones', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/vigia/conversaciones');
    res.json(await listConversations(requireDb(), profile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/siio/vigia/conversaciones/:id', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'GET /api/siio/vigia/conversaciones/:id');
    res.json(await loadConversation(requireDb(), profile, req.params.id));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/siio/preguntas/conocimiento/:id/quitar', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/preguntas/conocimiento/:id/quitar');
    res.json(await deactivateKnowledge(requireDb(), profile, req.params.id));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/siio/recommendations/weekly', async (req, res) => {
  const authorization = String(req.headers.authorization || '');
  // Lo llama el timer agt001-recommendations-weekly del servidor de puentes (ops/agt001-recommendations-weekly/).
  if (!secretMatches(process.env.AGT001_WEEKLY_SECRET, authorization.startsWith('Bearer ') ? authorization.slice(7) : '')) return res.status(401).json({ error: 'No autorizado.' });
  try {
    const result = await generateRecommendations(requireDb(), { trigger: 'semanal' });
    res.json({ ok: true, recommendations: result.recommendations.length });
  } catch (error) { sendError(res, error, error?.status || 500); }
});

app.post('/api/siio/financial-imports/upload-url', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/financial-imports/upload-url');
    const metadata = cleanFinancialImportRequest(req.body);
    const storagePath = financialImportStoragePath(profile, metadata);
    const { data, error } = await requireDb().storage.from(SIIO_FINANCIAL_IMPORT_BUCKET).createSignedUploadUrl(storagePath);
    if (error) throw error;
    res.json({ path: storagePath, token: data.token });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/siio/financial-imports/process-upload', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/financial-imports/process-upload');
    const metadata = cleanFinancialImportRequest(req.body);
    const result = await processFinancialWorkbookImport(requireDb(), profile, req.body?.storage_path, metadata);
    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/siio/financial-imports/:id/publish', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/financial-imports/:id/publish');
    res.json(await publishFinancialImport(requireDb(), profile, req.params.id));
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/siio/financial-imports/:id/validate', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireSiioEndpointAccess(profile, 'POST /api/siio/financial-imports/:id/validate');
    res.json(await validateFinancialImport(requireDb(), profile, req.params.id));
  } catch (error) { sendAuthError(res, error); }
});

const VIGIA_PAGE_SIZE = 1000;
const VIGIA_OWNER_BATCH_SIZE = 100;
function throwVigiaScopeForbidden() {
  const error = new Error('No tiene un alcance comercial vigente para consultar Vig-IA.');
  error.status = 403;
  error.code = 'FORBIDDEN';
  throw error;
}
async function resolveVigiaOwnerScope(database, profile) {
  if (globalCrmReadScopeRoles.has(profile?.role)) return null;
  if (!profile?.areas?.some(area => area.area_code === 'comercial')) throwVigiaScopeForbidden();
  const rows = await must(database.from('psi_profile_area_assignments').select('profile_id,area_code,subarea_code').eq('area_code', 'comercial'));
  const ownerAssignments = assignmentsByProfile(rows);
  const ownerIds = Array.from(ownerAssignments.keys()).filter(ownerId => canReadCrmRow(profile, { owner_id: ownerId }, ownerAssignments));
  if (!ownerIds.length) throwVigiaScopeForbidden();
  return ownerIds.sort();
}
async function fetchVigiaRows(database, ownerIds, select = VIGIA_OPPORTUNITY_SELECT) {
  const batches = ownerIds === null
    ? [null]
    : Array.from({ length: Math.ceil(ownerIds.length / VIGIA_OWNER_BATCH_SIZE) }, (_, index) => ownerIds.slice(index * VIGIA_OWNER_BATCH_SIZE, (index + 1) * VIGIA_OWNER_BATCH_SIZE));
  const rows = [];
  for (const ownerBatch of batches) {
    for (let offset = 0; ; offset += VIGIA_PAGE_SIZE) {
      let query = database.from('v_psi_sales_opportunity_enriched').select(select).order('updated_at', { ascending: false }).order('id', { ascending: true });
      if (ownerBatch) query = query.in('owner_id', ownerBatch);
      const page = await must(query.range(offset, offset + VIGIA_PAGE_SIZE - 1));
      rows.push(...page);
      if (page.length < VIGIA_PAGE_SIZE) break;
    }
  }
  return rows;
}

async function fetchVigiaCustomerSegments(database, ownerIds) {
  const batches = ownerIds === null
    ? [null]
    : Array.from({ length: Math.ceil(ownerIds.length / VIGIA_OWNER_BATCH_SIZE) }, (_, index) => ownerIds.slice(index * VIGIA_OWNER_BATCH_SIZE, (index + 1) * VIGIA_OWNER_BATCH_SIZE));
  const rows = [];
  for (const ownerBatch of batches) {
    for (let offset = 0; ; offset += VIGIA_PAGE_SIZE) {
      let query = database.from('psi_sales_opportunities').select('id,customer_segment,frozen_until,delete_requested_at').order('id', { ascending: true });
      if (ownerBatch) query = query.in('owner_id', ownerBatch);
      const page = await must(query.range(offset, offset + VIGIA_PAGE_SIZE - 1));
      rows.push(...page);
      if (page.length < VIGIA_PAGE_SIZE) break;
    }
  }
  return rows;
}

function attachVigiaCustomerSegments(rows, segmentRows) {
  const baseById = new Map(segmentRows.map(row => [row.id, row]));
  return rows.map(row => {
    const base = baseById.get(row.id);
    return { ...row, customer_segment: base?.customer_segment || null, frozen_until: base?.frozen_until || null, delete_requested_at: base?.delete_requested_at || null };
  });
}

const VIGIA_COPILOT_OPPORTUNITY_SELECT = 'id,owner_id,owner_name,company_name,stage_name,service_type_name,offer_value,expected_close_date,next_action_at,updated_at,decision_maker_name,frozen_until';
const VIGIA_APPROVED_ASSETS_PATH = path.join(__dirname, '..', 'config', 'vigia-approved-assets.v1.json');

async function resolveAgt003OpportunityResource(database, opportunityId, profile) {
  const opportunity = await must(database.from('psi_sales_opportunities').select('id,owner_id').eq('id', opportunityId).single());
  const assignments = await must(database.from('psi_profile_area_assignments').select('area_code,subarea_code').eq('profile_id', opportunity.owner_id));
  const authorized = assignments.find(assignment => can(profile, ACTIONS.AI_COMMERCIAL_DRAFT_RUN, crmResource(opportunity.owner_id, assignment)));
  return crmResource(opportunity.owner_id, authorized);
}

// El NIT del cliente de la oportunidad, para preguntarle a Avancys qué tiene ya con nosotros.
//
// Vive en `psi_sales_opportunities.company_nit` (migración 113) y es OPCIONAL: no cuenta para el
// perfil completo, así que muchas oportunidades no lo tienen. Tampoco está en la vista enriquecida
// —se lee aparte, como dice esa migración—, y por eso no viaja en el contexto del copiloto.
//
// Falla en silencio a `null` a propósito: sin NIT el catálogo sirve la fuente como `no_verificado`
// y escribe por qué. Una oportunidad sin NIT, o un fallo de esta consulta, no deben impedir que el
// comercial reciba su borrador.
async function loadAgt003OpportunityClientNit(database, opportunityId) {
  if (typeof opportunityId !== 'string' || opportunityId.trim() === '') return null;
  try {
    const { data, error } = await database
      .from('psi_sales_opportunities')
      .select('company_nit')
      .eq('id', opportunityId)
      .maybeSingle();
    if (error) return null;
    const nit = typeof data?.company_nit === 'string' ? data.company_nit.trim() : '';
    return nit === '' ? null : nit;
  } catch {
    return null;
  }
}

async function loadAgt003OpportunityContext(database, opportunityId, now = () => new Date()) {
  const row = await must(database.from('v_psi_sales_opportunity_enriched').select(VIGIA_COPILOT_OPPORTUNITY_SELECT).eq('id', opportunityId).single());
  // El cargo no está en la vista. Juan, 2026-11-25: Vig-IA dijo «no hay decisor verificado» de un cliente que tiene
  // nombre y cargo (Gerente General) en la ficha: no se los pasábamos.
  const { data: contact } = await database.from('psi_sales_opportunities').select('decision_maker_title').eq('id', opportunityId).maybeSingle();
  const interactions = await must(database.from('psi_sales_interactions')
    .select('id,interaction_type,occurred_at,created_at,notes')
    .eq('opportunity_id', opportunityId)
    .order('occurred_at', { ascending: false })
    .limit(20));
  const opportunity = {
    id: row.id,
    title: row.company_name,
    company_name: row.company_name,
    stage: row.stage_name,
    service: row.service_type_name,
    owner_name: row.owner_name,
    offer_value: row.offer_value,
    expected_close_date: row.expected_close_date,
    next_action_date: row.next_action_at,
    decision_maker: row.decision_maker_name || null,
    decision_maker_title: contact?.decision_maker_title || null,
    frozen_until: isFrozen(row, now()) ? row.frozen_until : null,
    preparation_date: agt003PreparationDate(now),
  };
  return {
    opportunity,
    interactions,
    snapshotId: computeAgt003CopilotHash({ opportunity, interactions }),
  };
}

// §16.3 fail-closed adapter: never surface raw RPC error details (may include
// query/connection internals) to callers, and never fall back to a partial
// asset list on failure.
function createVigiaKnowledgeAssetsDbAdapter(database) {
  return {
    async queryEligiblePublishedKnowledgeAssets({ asOf }) {
      const { data, error } = await database.rpc('psi_select_tender_knowledge_assets', { p_as_of: asOf });
      if (error) {
        console.error('psi_select_tender_knowledge_assets RPC failed', error);
        throw new Error('No fue posible consultar los activos de conocimiento aprobados.');
      }
      return Array.isArray(data) ? data : [];
    },
  };
}

// Puerta única de modelos (Paso 2, parte 3): política vigente de una función de Vig-IA Comercial para quien pide —
// encendida/apagada, modelo y cupos del equipo y de la persona (perfil de uso de IA + excepciones), en hora de Bogotá.
// Falla abierta: sin plataforma usa la última configuración conocida o los valores del código.
async function resolveAgt003CapabilityPolicy(database, capability, profile) {
  const [effective, aiUsageProfile] = await Promise.all([
    getEffectiveAgentConfiguration(AGT003_AGENT_ID),
    readActorAiUsageProfile(database, profile.id),
  ]);
  let environmentModel = null;
  try { environmentModel = getAgt003CopilotRuntimeConfig(process.env).model; } catch { environmentModel = null; }
  return capabilityPolicy({
    effective,
    fallbackEffective: codeDefaultEffectiveConfiguration(AGT003_AGENT_ID),
    capability,
    aiUsageProfile,
    personId: profile.id,
    environmentModel,
  });
}

function createBackendAgt003CopilotApi(database) {
  return createAgt003CopilotApi({
    isConfigured: () => isAgt003CopilotConfigured(process.env),
    getConfig: () => getAgt003CopilotRuntimeConfig(process.env),
    resolvePolicy: ({ profile }) => resolveAgt003CapabilityPolicy(database, AGT003_COPILOT_CAPABILITY, profile),
    resolveOpportunityResource: (opportunityId, profile) => resolveAgt003OpportunityResource(database, opportunityId, profile),
    loadOpportunityContext: opportunityId => loadAgt003OpportunityContext(database, opportunityId),
    loadApprovedAssets: () => selectVigiaApprovedAssets({
      db: createVigiaKnowledgeAssetsDbAdapter(database),
      asOf: new Date().toISOString(),
      jsonPath: VIGIA_APPROVED_ASSETS_PATH,
    }),
    claimRun: options => claimAgt003CopilotRun(database, options),
    findRunByKey: idempotencyKey => findAgt003CopilotRunByKey(database, idempotencyKey),
    findRunById: runId => findAgt003CopilotRunById(database, runId),
    createRuntime: ({ model } = {}) => createAgt003CopilotRuntime({
      environment: process.env,
      model,
      // Catálogo de fuentes, segundo lector: el copiloto comercial recibe quiénes somos y dónde
      // tenemos presencia autorizada. Antes su único campo de empresa era el nombre del CLIENTE.
      resolveSources: async ({ opportunityId } = {}) => resolverParaLector(database, {
        lector: 'agt003.copiloto',
        nombres: AGT003_COPILOTO_FUENTES,
        clienteIdentificacion: await loadAgt003OpportunityClientNit(database, opportunityId),
      }),
    }),
    recordRun: options => recordAgt003CopilotRun(database, options),
    recordFailure: options => recordAgt003CopilotFailure(database, options),
    releaseClaim: options => releaseAgt003CopilotClaim(database, options),
    recordFeedback: options => recordAgt003CopilotFeedback(database, options),
    // Puerta única de modelos: cupo (equipo o persona), función apagada o saturación → evento `rejected` (mejor esfuerzo, sin contenido).
    recordRejection: ({ failureCode, model, correlationId }) => recordModelRejection({ capability: AGT003_COPILOT_CAPABILITY, model, failureCode, correlationId }),
  });
}

app.get('/api/vigia/priorities', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requirePrioritiesAction(currentProfile);
    const database = requireDb();
    const ownerIds = await resolveVigiaOwnerScope(database, currentProfile);
    const [viewRows, segmentRows] = await Promise.all([
      fetchVigiaRows(database, ownerIds),
      fetchVigiaCustomerSegments(database, ownerIds),
    ]);
    // AGT-003 prioriza sólo el pipeline comercial privado; las licitaciones públicas son dominio de AGT-002.
    // Congeladas vigentes y pendientes de eliminación ya tienen decisión: no generan alertas.
    const now = new Date();
    const scopedRows = attachVigiaCustomerSegments(viewRows, segmentRows)
      .filter(row => isAgt003CommercialOpportunity(row) && !isOutOfActivePipeline(row, now))
      .map(({ frozen_until: _frozenUntil, delete_requested_at: _deleteRequestedAt, ...row }) => row);
    res.json(buildAgt003PrioritiesData(scopedRows));
  } catch (error) { sendAuthError(res, error); }
});
app.all('/api/vigia/priorities', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// "¿Quién necesita ayuda?" del Dashboard comercial: comportamiento por comercial (regla pura en
// src/vigia/commercial-behavior.js). Exige el módulo Dashboard comercial; el comercial no lo tiene y recibe 403.
// El alcance es el mismo de lectura del CRM: global para gerencia/admin/solo consulta, asignaciones para el director.
export function requireCommercialBehaviorAccess(profile) {
  return requireAction(profile, ACTIONS.MODULE_DASHBOARD_VIEW, {});
}
const BEHAVIOR_OPPORTUNITY_SELECT = 'id,owner_id,service_type_code,stage_code,offer_value,next_action_at,approved_at,updated_at';
const BEHAVIOR_PAGE_SIZE = 1000;
const BEHAVIOR_LATEST_FOLLOW_UP_LOOKBACK = 25;
function isMissingRelation(error) {
  return error?.code === '42P01' || error?.code === 'PGRST205' || /does not exist|could not find the table/i.test(String(error?.message || ''));
}
async function fetchBehaviorPages(buildQuery) {
  const rows = [];
  for (let offset = 0; ; offset += BEHAVIOR_PAGE_SIZE) {
    const page = await must(buildQuery().range(offset, offset + BEHAVIOR_PAGE_SIZE - 1));
    rows.push(...page);
    if (page.length < BEHAVIOR_PAGE_SIZE) break;
  }
  return rows;
}
// Sólo columnas de conteo y fecha: el texto de los seguimientos (notes) nunca se lee aquí.
const BEHAVIOR_INTERACTION_SELECT = 'opportunity_id,created_by,interaction_type,created_at';
export async function loadCommercialBehavior(database, profile, now = new Date()) {
  const ownerIds = await resolveVigiaOwnerScope(database, profile);
  const ownerScope = ownerIds === null ? null : new Set(ownerIds);
  const profiles = await must(database.from('psi_sales_profiles').select(BOOTSTRAP_PROFILE_SELECT).eq('active', true).order('full_name'));
  const salespeople = profiles
    .filter(row => !isAgentIdentity(row) && (row.role === 'comercial' || row.can_own_opportunities === true))
    .filter(row => !ownerScope || ownerScope.has(row.id))
    .map(({ id, full_name, role }) => ({ id, full_name, role }));
  const ids = salespeople.map(row => row.id);
  if (!ids.length) return buildCommercialBehavior({ salespeople, now });
  // Desde cuándo cuenta la actividad de un perfil reasignado (migración 237). Sin la columna, cuenta todo.
  {
    const { data: since, error } = await database.from('psi_sales_profiles').select('id,activity_since').in('id', ids);
    if (error && error.code !== '42703') throw error;
    const sinceById = new Map((since || []).map(row => [row.id, row.activity_since || null]));
    for (const person of salespeople) person.activity_since = sinceById.get(person.id) || null;
  }
  const [viewRows, segmentRows] = await Promise.all([
    fetchVigiaRows(database, ids.slice().sort(), BEHAVIOR_OPPORTUNITY_SELECT),
    fetchVigiaCustomerSegments(database, ids.slice().sort()),
  ]);
  const opportunities = attachVigiaCustomerSegments(viewRows, segmentRows);
  const commercialIds = new Set(opportunities.filter(isAgt003CommercialOpportunity).map(row => row.id));
  // Ventana amplia (31 días) para los conteos; la semana y los 30 días se recortan en la regla pura.
  const windowStart = new Date(now.getTime() - 31 * 86_400_000).toISOString();
  const weekStartIso = new Date(Date.parse(`${bogotaWeekStart(now)}T00:00:00-05:00`) - 86_400_000).toISOString();
  const [windowInteractions, decisionLogs] = await Promise.all([
    fetchBehaviorPages(() => database.from('psi_sales_interactions').select(BEHAVIOR_INTERACTION_SELECT)
      .in('created_by', ids).in('interaction_type', BEHAVIOR_FOLLOW_UP_TYPES).gte('created_at', windowStart)
      .order('created_at', { ascending: false }).order('id', { ascending: true })),
    fetchBehaviorPages(() => database.from('psi_sales_opportunity_audit_logs').select('opportunity_id,changed_by,created_at,field_name')
      .eq('field_name', 'decision').in('changed_by', ids).gte('created_at', weekStartIso)
      .order('created_at', { ascending: false }).order('id', { ascending: true })),
  ]);
  // Último seguimiento de quien no tiene ninguno en la ventana: consulta acotada por comercial (índice created_by, created_at).
  const withRecent = new Set(windowInteractions.filter(row => commercialIds.has(row.opportunity_id)).map(row => row.created_by));
  const olderLatest = await Promise.all(ids.filter(id => !withRecent.has(id)).map(async id => {
    const rows = await must(database.from('psi_sales_interactions').select(BEHAVIOR_INTERACTION_SELECT)
      .eq('created_by', id).in('interaction_type', BEHAVIOR_FOLLOW_UP_TYPES).lt('created_at', windowStart)
      .order('created_at', { ascending: false }).limit(BEHAVIOR_LATEST_FOLLOW_UP_LOOKBACK));
    const latest = rows.find(row => commercialIds.has(row.opportunity_id));
    return latest ? [latest] : [];
  }));
  let lastSeen = [];
  let lastSeenAvailable = true;
  try {
    lastSeen = await must(database.from('psi_profile_last_seen').select('profile_id,last_seen_at').in('profile_id', ids));
  } catch (error) {
    // Sin la migración 111 el último ingreso queda desconocido (nunca "inactivo" por eso).
    if (!isMissingRelation(error)) throw error;
    lastSeenAvailable = false;
  }
  // El mes (Bogotá) se recorta en la regla pura; aquí sólo se traen las metas más recientes de estos comerciales.
  const goals = await must(database.from('psi_sales_goals').select('user_id,period_month,sales_budget,service_type_code').in('user_id', ids).order('period_month', { ascending: false }).limit(1000));
  const report = buildCommercialBehavior({
    salespeople,
    opportunities,
    interactions: [...windowInteractions, ...olderLatest.flat()],
    decisionLogs,
    lastSeen,
    goals,
    now,
    onlyWithPortfolio: true,
  });
  return { ...report, lastSeenAvailable };
}
app.get('/api/vigia/commercial-behavior', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireCommercialBehaviorAccess(currentProfile);
    res.json(await loadCommercialBehavior(requireDb(), currentProfile));
  } catch (error) { sendAuthError(res, error); }
});
app.all('/api/vigia/commercial-behavior', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// Revisión previa de Vig-IA retirada (puerta única de modelos, 2026-10-09): la interfaz nunca la llamaba. Responde 410
// sin llamar al puente ni consumir cupo; el motor (agt003-preflight-*.js) se conserva con sus pruebas.
const AGT003_PREFLIGHT_RETIRED_MESSAGE = 'La revisión previa de Vig-IA está retirada.';
app.post('/api/vigia/copilot/preflight', async (req, res) => {
  try {
    await getAuthContext(req);
    res.status(410).json({ error: AGT003_PREFLIGHT_RETIRED_MESSAGE });
  } catch (error) {
    sendAuthError(res, error);
  }
});
app.all('/api/vigia/copilot/preflight', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));
app.post('/api/vigia/copilot/generate', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    const result = await createBackendAgt003CopilotApi(requireDb()).generate({ profile, body: req.body });
    res.status(result.reused ? 200 : 201).json(result);
  } catch (error) { sendAuthError(res, error); }
});
app.all('/api/vigia/copilot/generate', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.post('/api/vigia/copilot/feedback', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    const result = await createBackendAgt003CopilotApi(requireDb()).feedback({ profile, body: req.body });
    res.status(201).json(result);
  } catch (error) { sendAuthError(res, error); }
});
app.all('/api/vigia/copilot/feedback', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// AGT-003 — premio "análisis profundo" (agt003.lead-deep-analysis, Juan 2026-10-08). Se gana con perfil completo;
// tope mensual del equipo aparte del tope diario de Vig-IA; cada ejecución queda en psi_agt003_lead_analyses.
const LEAD_ANALYSIS_PUBLIC_FIELDS = 'id,opportunity_id,actor_id,status,model,website_url,website_status,output,usage,created_at,finished_at';
// Cupo del equipo que se muestra en la ficha: el de la configuración vigente (o los valores del código), en hora de Bogotá.
async function leadAnalysisTeamQuota() {
  const policy = capabilityPolicy({
    effective: await getEffectiveAgentConfiguration(AGT003_AGENT_ID),
    fallbackEffective: codeDefaultEffectiveConfiguration(AGT003_AGENT_ID),
    capability: AGT003_LEAD_ANALYSIS_CAPABILITY,
  });
  return policy?.quota?.team || { per: 'month', max: monthlyMaxFrom(process.env), period_start: bogotaMonthStartIso(new Date()) };
}
async function leadAnalysisState(database, opportunityId, opportunity = null) {
  const teamQuota = await leadAnalysisTeamQuota();
  const [latest, used] = await Promise.all([
    database.from('psi_agt003_lead_analyses').select(`${LEAD_ANALYSIS_PUBLIC_FIELDS},profile_hash`).eq('opportunity_id', opportunityId).eq('status', 'completed').order('created_at', { ascending: false }).limit(1),
    database.from('psi_agt003_lead_analyses').select('id', { count: 'exact', head: true }).eq('status', 'completed').gte('created_at', teamQuota.period_start),
  ]);
  if (latest.error) { if (latest.error.code === '42P01') return { available: false }; throw latest.error; }
  if (used.error) throw used.error;
  const { profile_hash: analysisHash, ...analysis } = latest.data?.[0] || {};
  const current = opportunity ? leadAnalysisProfileHash(opportunity) : null;
  let messageEvent = null;
  if (analysis.id) {
    const event = await database.from('psi_agt003_lead_analysis_message_events').select('action,created_at').eq('analysis_id', analysis.id).maybeSingle();
    if (event.error && event.error.code !== '42P01') throw event.error;
    messageEvent = event.data || null;
  }
  return {
    available: isAgt003CopilotConfigured(process.env),
    analysis: analysis.id ? { ...analysis, message_event: messageEvent } : null,
    profile_changed: Boolean(analysis.id && current && current !== analysisHash),
    used: used.count || 0,
    max: teamQuota.max,
    period: teamQuota.per,
  };
}
async function loadLeadAnalysisOpportunity(database, opportunityId) {
  const opportunity = await attachCommercialMetadata(database, await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('id', opportunityId).single()));
  const observaciones = await must(database.from('psi_sales_opportunities').select('observaciones').eq('id', opportunityId).single());
  return { ...opportunity, observaciones: observaciones?.observaciones ?? opportunity.observaciones ?? null };
}
app.get('/api/agt003/lead-analysis', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '');
    if (!id) { const error = new Error('Debe indicar la oportunidad.'); error.status = 400; throw error; }
    await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
    const state = await leadAnalysisState(database, id, await loadLeadAnalysisOpportunity(database, id));
    res.set('Cache-Control', 'private, no-store');
    res.json(state);
  } catch (error) { sendError(res, error, error?.status || 400); }
});
// "Ya lo usé" / "Descartar" del mensaje sugerido (Juan, 2026-10-08). "Ya lo usé" lo anota en el historial como
// contacto por el canal del mensaje (cuenta como seguimiento); "Descartar" sólo lo oculta. Un evento por análisis.
app.post('/api/agt003/lead-analysis-message', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '');
    const analysisId = String(req.body?.analysis_id || '');
    const action = req.body?.action;
    if (!id || !analysisId || !['used', 'dismissed'].includes(action)) { const error = new Error('Solicitud inválida.'); error.status = 400; throw error; }
    const target = await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    const analysis = await must(database.from('psi_agt003_lead_analyses').select('id,opportunity_id,status,output').eq('id', analysisId).maybeSingle());
    if (!analysis || analysis.opportunity_id !== id || analysis.status !== 'completed') { const error = new Error('Análisis no encontrado.'); error.status = 404; throw error; }
    const existing = await must(database.from('psi_agt003_lead_analysis_message_events').select('id').eq('analysis_id', analysisId).maybeSingle());
    if (existing) return res.json(await leadAnalysisState(database, id, await loadLeadAnalysisOpportunity(database, id)));
    let interactionId = null;
    if (action === 'used') {
      const message = analysis.output?.mensaje_sugerido || {};
      const occurredAt = new Date().toISOString();
      const interaction = await must(database.from('psi_sales_interactions').insert({
        opportunity_id: id, created_by: currentProfile.id, interaction_type: message.canal === 'correo' ? 'correo' : 'whatsapp',
        notes: `Envié el mensaje sugerido por Vig-IA (${message.canal === 'correo' ? 'correo' : 'WhatsApp'}):\n${String(message.texto || '').slice(0, 1500)}`,
        occurred_at: occurredAt,
      }).select('id').single());
      interactionId = interaction.id;
      const advanced = advancedLastInteraction(target?.last_interaction_at, occurredAt);
      if (advanced) await must(database.from('psi_sales_opportunities').update({ last_interaction_at: advanced }).eq('id', id).select('id').single());
    }
    const { error } = await database.from('psi_agt003_lead_analysis_message_events').insert({ analysis_id: analysisId, actor_id: currentProfile.id, action, interaction_id: interactionId });
    if (error && error.code !== '23505') throw error;
    res.json(await leadAnalysisState(database, id, await loadLeadAnalysisOpportunity(database, id)));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/agt003/lead-analysis', async (req, res) => {
  let claimedId = null;
  let database = null;
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    database = requireDb();
    const id = String(req.query.id || '');
    if (!id) { const error = new Error('Debe indicar la oportunidad.'); error.status = 400; throw error; }
    const resource = await resolveAgt003OpportunityResource(database, id, currentProfile);
    requireAction(currentProfile, ACTIONS.AI_COMMERCIAL_DRAFT_RUN, resource);
    if (!isAgt003CopilotConfigured(process.env)) { const error = new Error('Vig-IA no está disponible en este momento.'); error.status = 503; throw error; }
    // Configuración vigente de la plataforma: apagada → rechazo sin llamar al modelo; modelo y cupos aprobados.
    const policy = await resolveAgt003CapabilityPolicy(database, AGT003_LEAD_ANALYSIS_CAPABILITY, currentProfile);
    if (!policy) throw new Error('No se pudo leer la configuración de Vig-IA.');
    if (!policy.enabled) {
      await recordModelRejection({ capability: AGT003_LEAD_ANALYSIS_CAPABILITY, model: policy.model, failureCode: AGT003_CAPABILITY_DISABLED_CODE, correlationId: randomUUID() });
      const error = new Error(AGT003_CAPABILITY_DISABLED_MESSAGE); error.status = 503; error.code = AGT003_CAPABILITY_DISABLED_CODE; throw error;
    }
    const opportunity = await loadLeadAnalysisOpportunity(database, id);
    if (opportunity.service_type_code === 'licitacion_publica') { const error = new Error('El análisis profundo es sólo para oportunidades comerciales.'); error.status = 400; throw error; }
    const completeness = profileCompleteness(opportunity);
    if (!completeness.complete) { const error = new Error(`Complete el perfil del cliente para ganar el análisis. Falta: ${completeness.missing.join(', ')}.`); error.status = 409; error.code = 'AGT003_LEAD_ANALYSIS_PROFILE_INCOMPLETE'; throw error; }
    const hash = leadAnalysisProfileHash(opportunity);
    const claim = await claimLeadAnalysis(database, {
      opportunityId: id, actorId: currentProfile.id, profileHash: hash, contractVersion: LEAD_ANALYSIS_CONTRACT_VERSION, quota: policy.quota,
    });
    if (claim?.status === 'existing') return res.status(200).json(await leadAnalysisState(database, id, opportunity));
    if (claim?.status === 'in_progress') { const error = new Error('El análisis de esta oportunidad ya se está preparando. Espere un momento.'); error.status = 409; throw error; }
    if (claim?.status === 'quota') {
      // Puerta única de modelos: el cupo agotado (equipo o persona) queda como `rejected` sin llamar al modelo (mejor esfuerzo).
      const personal = claim.scope === 'actor';
      const code = personal ? 'AGT003_LEAD_ANALYSIS_PERSONAL_QUOTA' : 'AGT003_LEAD_ANALYSIS_QUOTA';
      await recordModelRejection({ capability: AGT003_LEAD_ANALYSIS_CAPABILITY, model: policy.model, failureCode: code, correlationId: randomUUID() });
      const per = personal ? policy.quota.actor?.per : policy.quota.team.per;
      const error = new Error(leadAnalysisQuotaMessage(personal ? 'actor' : 'team', per || 'month', claim.used, claim.max)); error.status = 429; error.code = code; throw error;
    }
    if (claim?.status !== 'claimed' || !claim.id) throw new Error('No se pudo reservar el análisis.');
    claimedId = claim.id;
    const [website, interactions, services, owner] = await Promise.all([
      fetchCompanyWebsite(opportunity.company_website),
      must(database.from('psi_sales_interactions').select('occurred_at,notes').eq('opportunity_id', id).order('occurred_at', { ascending: false }).limit(3)),
      must(database.from('psi_sales_service_types').select('name').eq('active', true).order('name')),
      must(database.from('psi_sales_profiles').select('full_name').eq('id', opportunity.owner_id).maybeSingle()),
    ]);
    const input = buildLeadAnalysisInput({ opportunity, ownerName: owner?.full_name, services, interactions, website, today: bogotaDay(new Date()) });
    let result;
    try {
      result = await runLeadAnalysis({ input, idempotencyKey: claimedId, environment: process.env, model: policy.model });
    } catch (runError) {
      await database.rpc('psi_finish_agt003_lead_analysis', { p_id: claimedId, p_status: 'failed', p_model: null, p_website_url: website.url || null, p_website_status: website.status, p_output: null, p_usage: null, p_failure_code: String(runError?.code || 'AGT003_LEAD_ANALYSIS_FAILED').slice(0, 64) });
      claimedId = null;
      // Plan B "avisar" (Paso 3): mensaje en lenguaje común según la categoría de la falla; no cambia de modelo ni de
      // proveedor. La falla ya quedó en el libro central con su categoría (puerta de modelos) y el fallido no consume cupo.
      const category = classifyAgt003ModelFailure(runError) || AGT003_MODEL_FAILURE.MODEL_ERROR;
      const error = new Error(`${agt003ModelFailureMessage(category, 'lead_analysis')} No se descontó de tu cupo.`);
      error.status = category === AGT003_MODEL_FAILURE.MODEL_ERROR ? 502 : 503;
      throw error;
    }
    const { error: finishError } = await database.rpc('psi_finish_agt003_lead_analysis', {
      p_id: claimedId, p_status: 'completed', p_model: result.model, p_website_url: website.url || null, p_website_status: website.status,
      p_output: result.output, p_usage: { ...result.usage, cost_usd_estimate: result.costUsd, website_status: website.status }, p_failure_code: null,
    });
    if (finishError) throw finishError;
    claimedId = null;
    res.status(201).json(await leadAnalysisState(database, id, opportunity));
  } catch (error) {
    if (claimedId && database) {
      try { await database.rpc('psi_finish_agt003_lead_analysis', { p_id: claimedId, p_status: 'failed', p_model: null, p_website_url: null, p_website_status: null, p_output: null, p_usage: null, p_failure_code: 'AGT003_LEAD_ANALYSIS_INTERNAL' }); } catch { /* best effort */ }
    }
    // Un error interno sin estado (base de datos, configuración) nunca se muestra como error técnico.
    if (!error?.status) {
      console.error(error);
      return res.status(503).json({ error: 'Vig-IA no pudo preparar el análisis por ahora. Intenta de nuevo en unos minutos.' });
    }
    sendError(res, error, error.status);
  }
});

// Chat de registro: al confirmar se guarda con los MISMOS pasos de las rutas del formulario y de la ficha
// (POST /api/opportunities, PUT /api/opportunity, POST /api/opportunity-interactions). Si cambian esas rutas, cambiar
// también estas funciones (tests/agt003-chat-registro.test.mjs vigila que conserven los mismos controles).
// Crear oportunidad (igual que POST /api/opportunities).
async function createOpportunityForProfile(database, currentProfile, body) {
  const payload = cleanOpportunity(body);
  if (hasClientProfileFields(body)) normalizeClientProfile(body);
  if (payload.service_type_code !== 'licitacion_publica') normalizeClientDeal(body);
  if (currentProfile.role === 'comercial') payload.owner_id = currentProfile.id;
  await requireOpportunityAction(database, currentProfile, payload.owner_id, ACTIONS.CRM_OPPORTUNITY_CREATE);
  const isPublicTender = payload.service_type_code === 'licitacion_publica';
  rejectWinOnCreate(payload, isPublicTender);
  if (currentProfile.role === 'comercial' && !isPublicTender) await requireNoPendingDecisions(database, currentProfile.id);
  if (!isPublicTender) await adoptLinkedAvancysClient(database, body);
  const requestedClientId = isPublicTender ? null : (body.client_id || null);
  const authorizedSiblingIds = isPublicTender ? null : await prepareClientForNewOpportunity(database, currentProfile, payload, requestedClientId);
  const data = await persistSalesOpportunity(database, {
    mode: 'create',
    opportunityId: null,
    actorProfileId: currentProfile.id,
    requestedClientId,
    opportunity: payload,
    client: isPublicTender ? null : pickClientMasterFields(payload),
    authorizedSiblingIds,
  });
  if (!isPublicTender) await saveClientProfile(database, data.id, body);
  if (!isPublicTender) await linkAvancysClient(database, currentProfile, data?.client_id, body);
  return data;
}

// Editar oportunidad (igual que PUT /api/opportunity).
async function updateOpportunityForProfile(database, currentProfile, id, body) {
  const existing = await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
  const payload = cleanOpportunity(body, existing.regional_nombre);
  if (hasClientProfileFields(body)) normalizeClientProfile(body);
  if (payload.service_type_code !== 'licitacion_publica') normalizeClientDeal(body);
  await keepHiddenOpportunityFields(database, existing.id, body, payload, existing);
  if (currentProfile.role === 'comercial') payload.owner_id = currentProfile.id;
  if (payload.owner_id !== existing.owner_id) await requireOpportunityAction(database, currentProfile, payload.owner_id, ACTIONS.CRM_OPPORTUNITY_REASSIGN);
  const isPublicTender = (payload.service_type_code || existing.service_type_code) === 'licitacion_publica';
  if (!isPublicTender && payload.stage_code === 'aprobado' && existing.stage_code !== 'aprobado') await requireClosureFormForWin(database, existing.id);
  if (!isPublicTender) await adoptLinkedAvancysClient(database, body);
  const clientPlan = isPublicTender
    ? { kind: 'noop', clientId: null }
    : await prepareClientForOpportunityUpdate(database, existing, payload, body.client_id || null, body);
  if ((payload.customer_segment || null) !== (existing.customer_segment || null) && !canEditCustomerSegment(currentProfile, existing)) { const error = new Error('No tiene permiso para cambiar Cliente Nuevo / Cliente Actual en oportunidades ya creadas.'); error.status = 403; throw error; }
  if (!isPublicTender && (payload.stage_code || null) !== (existing.stage_code || null)) {
    requireNextAction({ stageCode: payload.stage_code, currentNextActionAt: existing.next_action_at, proposedNextActionAt: payload.next_action_at || null });
  } else if (!isPublicTender && payload.next_action_at && payload.next_action_at !== existing.next_action_at) {
    // Aunque la etapa no cambie, una próxima gestión nueva pasa por la misma regla: antes, guardar la ficha con la
    // fecha a dos años no tocaba ninguna validación.
    requireNextAction({ stageCode: payload.stage_code || existing.stage_code, currentNextActionAt: existing.next_action_at, proposedNextActionAt: payload.next_action_at });
  }
  const { requestedClientId, client, authorizedSiblingIds } = isPublicTender
    ? { requestedClientId: null, client: null, authorizedSiblingIds: null }
    : await resolveClientArgsForOpportunityUpdate(database, currentProfile, clientPlan, payload, id);
  const data = await persistSalesOpportunity(database, {
    mode: 'update',
    opportunityId: id,
    actorProfileId: currentProfile.id,
    requestedClientId,
    opportunity: payload,
    client,
    authorizedSiblingIds,
  });
  await logCustomerSegmentChange(database, id, currentProfile.id, existing.customer_segment, payload.customer_segment);
  await logStageChange(database, id, currentProfile.id, existing.stage_code, payload.stage_code);
  if (!isPublicTender) await saveClientProfile(database, id, body);
  if (!isPublicTender) await linkAvancysClient(database, currentProfile, data?.client_id, body);
  return data;
}

// Registrar seguimiento (igual que POST /api/opportunity-interactions).
// F4 (Juan, 2026-10-22): ninguna oportunidad abierta queda sin próxima gestión. Se exige al registrar un seguimiento
// y al mover la etapa; no se exige si el negocio quedó cerrado o si ya hay una fecha futura vigente.
/**
 * "Última gestión" es la más reciente, no la última escrita (Juan, 2026-10-22). Las cuatro rutas que registran una
 * gestión sobrescribían `last_interaction_at` a ciegas, así que registrar hoy una visita de la semana pasada hacía
 * retroceder la fecha. Caso real en Frontier: la nota del 22 a mediodía se registró a las 7:33 y el WhatsApp de las
 * 9:05, escrito después, la dejó en 9:05. Devuelve el valor nuevo sólo cuando de verdad avanza.
 */
function advancedLastInteraction(currentValue, occurredAt) {
  const next = Date.parse(occurredAt || '');
  if (!Number.isFinite(next)) return null;
  const current = Date.parse(currentValue || '');
  return Number.isFinite(current) && current >= next ? null : occurredAt;
}

function requireNextAction({ stageCode, currentNextActionAt, proposedNextActionAt }) {
  const verdict = nextActionRequirement({ stageCode, currentNextActionAt, proposedNextActionAt });
  if (verdict.ok) return;
  const error = new Error(verdict.message);
  error.status = 400;
  error.code = verdict.code;
  throw error;
}
// Hermano del anterior, para la fecha del seguimiento. Las dos reglas viven en `next-action-rule.js` y las comparten
// la pantalla y el servidor: por no tener esta, entraron seguimientos fechados en 2027 y 2030 que dejaron una
// oportunidad activa invisible para Mi día.
function requireFollowUpDate(occurredAt) {
  const verdict = followUpDateRequirement({ occurredAt });
  if (verdict.ok) return;
  const error = new Error(verdict.message);
  error.status = 400;
  error.code = verdict.code;
  throw error;
}
async function addInteractionForProfile(database, currentProfile, id, body) {
  const existing = await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
  requireNextAction({ stageCode: existing.stage_code, currentNextActionAt: existing.next_action_at, proposedNextActionAt: body.next_action_at || null });
  if (body.created_by && body.created_by !== currentProfile.id) { const error = new Error('No puede registrar seguimientos a nombre de otro usuario.'); error.status = 403; throw error; }
  const notes = preparePublicInteractionNotes(body.notes);
  requireFollowUpDate(body.occurred_at || null);
  const occurred_at = body.occurred_at || new Date().toISOString();
  const interaction_type = body.interaction_type || 'nota';
  const created_by = currentProfile.id;
  const next_action_at = body.next_action_at || null;
  const row = { opportunity_id: id, notes, occurred_at, interaction_type, created_by };
  const data = await must(database.from('psi_sales_interactions').insert(row).select('id').single());
  const update = {};
  const advanced = advancedLastInteraction(existing?.last_interaction_at, occurred_at);
  if (advanced) update.last_interaction_at = advanced;
  if (next_action_at) update.next_action_at = next_action_at;
  if (Object.keys(update).length) await must(database.from('psi_sales_opportunities').update(update).eq('id', id).select('id').single());
  return data;
}

// AGT-003 — Formulario de cierre, formato GGC-FO-001 (Juan, 2026-10-23). El comercial deja de mandarlo por correo en
// un Word: vive aquí, se autocompleta con lo que el CRM ya sabe y él llena el resto. Las reglas —qué pide, cuándo está
// completo, cuánto vale— viven en src/vigia/closure-form.js, no aquí: las comparten la pantalla, el chat y la puerta
// que impide marcar ganado sin el formulario completo (`requireClosureFormForWin`).
const CLOSURE_FORM_SELECT = ['id', 'opportunity_id', 'status', ...CLOSURE_FORM_FIELD_KEYS, 'created_by', 'created_at', 'updated_by', 'updated_at', 'completed_by', 'completed_at'].join(',');
const CLOSURE_SITE_SELECT = 'id,address,city,phone,contact_name,position';
const CLOSURE_POST_SELECT = 'id,description,shift_start,shift_end,days_per_month,guards_required,armed,service_value,notes,position';
// Lo que el formulario autocompleta. `ensureOpportunityAccess` no trae el NIT ni el cargo del decisor, así que se leen
// aquí en vez de dejar al comercial escribiendo datos que el CRM ya tiene.
const CLOSURE_OPPORTUNITY_SELECT = 'id,company_name,company_nit,economic_sector,quote_city,decision_maker_name,decision_maker_title,decision_maker_email,decision_maker_phone,service_type_code,stage_code,offer_value';

async function closureFormOpportunity(database, id, profile, action) {
  const access = await ensureOpportunityAccess(database, id, profile, action);
  if (access.service_type_code === 'licitacion_publica') {
    const error = new Error('Las licitaciones públicas no usan este formulario: su cierre se registra en Licitaciones.');
    error.status = 400;
    throw error;
  }
  return must(database.from('psi_sales_opportunities').select(CLOSURE_OPPORTUNITY_SELECT).eq('id', id).single());
}

async function closureFormChildren(database, formId) {
  const [sites, posts] = await Promise.all([
    must(database.from('psi_sales_closure_form_sites').select(CLOSURE_SITE_SELECT).eq('form_id', formId).order('position', { ascending: true })),
    must(database.from('psi_sales_closure_form_posts').select(CLOSURE_POST_SELECT).eq('form_id', formId).order('position', { ascending: true })),
  ]);
  return { sites: sites || [], posts: posts || [] };
}

/**
 * El estado que leen la pantalla y el chat. Si el formulario no existe todavía NO se guarda nada: se devuelve el
 * borrador autocompletado, para que abrir la oportunidad no cree filas vacías en la base.
 */
async function closureFormState(database, opportunity) {
  const stored = await must(database.from('psi_sales_closure_forms').select(CLOSURE_FORM_SELECT).eq('opportunity_id', opportunity.id).maybeSingle());
  const children = stored ? await closureFormChildren(database, stored.id) : { sites: [], posts: [] };
  const form = stored || { opportunity_id: opportunity.id, status: 'borrador', ...autofillClosureForm(opportunity) };
  const sites = stored ? children.sites : autofillClosureSites(opportunity);
  const posts = children.posts;
  return {
    saved: Boolean(stored),
    format: { code: CLOSURE_FORM_FORMAT, version: CLOSURE_FORM_VERSION },
    // `service_type_code` viaja porque de él depende si el valor que se escribe es mensual o el total del proyecto.
    opportunity: { id: opportunity.id, company_name: opportunity.company_name, stage_code: opportunity.stage_code, offer_value: opportunity.offer_value, service_type_code: opportunity.service_type_code },
    form,
    sites,
    posts,
    money: closureFormMoney({ posts }),
    completeness: closureFormCompleteness({ form, sites, posts }),
    duration_days: closureFormDurationDays(form.service_start_date, form.service_end_date),
    catalog: closureFormCatalog(form),
  };
}

// La cartera del comercial: los clientes que Avancys le tiene asignados hoy.
//
// Hasta ahora el CRM sólo mostraba el embudo de lo nuevo —341 clientes, en su mayoría prospectos—
// mientras los 1.411 clientes actuales de la empresa no aparecían por ninguna parte. Esto los trae,
// sin copiarlos: el reparto vive en Avancys y se lee en vivo.
//
// La equivalencia entre el comercial de Odoo y el perfil del CRM sale de la base
// (`psi_avancys_salesperson_map`), no de Avancys: incluye a quién se le muestran los clientes de
// quienes ya no están en la empresa, que es una decisión de negocio y no un dato del ERP.
//
// Falla blanda en los dos puntos donde puede faltar algo: un comercial sin equivalencia y un
// despliegue sin credenciales devuelven una lista vacía CON su razón escrita, nunca un error. Que
// Avancys no conteste no puede tumbarle la pantalla a nadie.
// AGT-003 — Catálogo de Avancys para el cotizador (entrega 5a; Juan, 2026-11-26: «si ya está en Avancys, ¿por qué no
// se trae todo y ya?»). Todo el catálogo vendible, con su costo; el cotizador le aplica el margen de las tarifas. Lo
// usa quien cotiza. El último catálogo leído se guarda para mostrarlo al instante si Avancys no responde.
app.get('/api/agt003/catalogo', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireQuoteWriter(currentProfile);
    const database = requireDb();
    res.set('Cache-Control', 'private, no-store');
    const lector = crearLectorAvancys();
    if (!lector) {
      const guardado = await leerGuardado(database, 'catalogo-avancys');
      return res.json(guardado || { productos: [], motivo: 'Avancys no está configurado en este ambiente.' });
    }
    try {
      const leido = await lector.catalogoDeProductos();
      const respuesta = { productos: catalogoParaCotizar(leido.productos), as_of: leido.as_of, motivo: null, medido_en: new Date().toISOString() };
      await guardarTorre(database, 'catalogo-avancys', respuesta);
      return res.json(respuesta);
    } catch (falla) {
      if (!falla?.codigo) throw falla;
      const guardado = await leerGuardado(database, 'catalogo-avancys');
      return res.json(guardado ? { ...guardado, motivo: `Avancys no respondió (${falla.codigo}): catálogo del último cargue.` } : { productos: [], motivo: `Avancys no respondió: ${falla.codigo}` });
    }
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-003 — Contratos de los clientes: estado y vencimiento (Juan, 2026-11-26). Las fechas salen de Avancys cuando las
// tenga y, mientras tanto, del archivo cargado en psi_client_contracts (migración 238); cada fila dice su fuente. El
// alcance es el de «Mis clientes»: el comercial ve los clientes que tiene asignados en Avancys; dirección, todos, salvo
// que pida `alcance=propios` (Mi día). Si Avancys no responde, salen las fechas del archivo y sin comercial.
app.get('/api/agt003/contratos-clientes', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    res.set('Cache-Control', 'private, no-store');
    const { data: archivo, error } = await database.from('psi_client_contracts')
      .select('nit,razon_social,fecha_inicio,fecha_ultima_renovacion,fecha_fin,observacion,fuente').order('razon_social');
    if (error) {
      if (error.code === '42P01') return res.json({ contratos: [], resumen: {}, motivo: 'La tabla de contratos todavía no existe (migración 238).' });
      throw error;
    }
    const { data: mapa, error: errorMapa } = await database.from('psi_avancys_salesperson_map').select('odoo_user_id').eq('profile_id', currentProfile.id);
    if (errorMapa) throw errorMapa;
    const propios = new Set((mapa || []).map(fila => fila.odoo_user_id));
    const todos = veTodaLaCarteraComercial(currentProfile) && req.query.alcance !== 'propios';
    let avancys = {};
    let motivo = null;
    const lector = crearLectorAvancys();
    if (lector) {
      try { avancys = await lector.clientesPorNit({ nits: (archivo || []).map(fila => fila.nit) }); } catch (falla) {
        if (!falla?.codigo) throw falla;
        motivo = `Avancys no respondió (${falla.codigo}): se muestran las fechas del archivo, sin el comercial de cada cliente.`;
      }
    } else motivo = 'Avancys no está configurado en este ambiente: se muestran las fechas del archivo, sin el comercial.';
    const contratos = contratosDeClientes(archivo || [], avancys, bogotaDay(new Date()))
      .filter(c => todos || (c.comercial_id !== null && propios.has(c.comercial_id)));
    res.json({ alcance: todos ? 'todos' : 'propios', hoy: bogotaDay(new Date()), contratos, resumen: resumenContratos(contratos), motivo });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-003 — Mi semana: las citas de Outlook del comercial en la grilla de Mi día (Juan, 2026-12-04). Cada quien ve
// su calendario; dirección puede pedir el de otro comercial con `perfil=` (la vista de equipo). Sin el permiso de
// aplicación de Microsoft configurado, responde `conectado: false` con el motivo y la pantalla sigue con el CRM.
app.get('/api/agt003/mi-semana/outlook', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    res.set('Cache-Control', 'private, no-store');
    const lunes = String(req.query.lunes || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lunes)) return res.status(400).json({ error: 'Falta la semana (lunes=AAAA-MM-DD).' });
    let correo = currentProfile.microsoft_email;
    const pedido = String(req.query.perfil || '');
    if (pedido && pedido !== currentProfile.id) {
      if (!veTodaLaCarteraComercial(currentProfile)) return res.status(403).json({ error: 'Sólo dirección ve el calendario de otro comercial.' });
      const { data: otro, error } = await requireDb().from('psi_sales_profiles').select('microsoft_email').eq('id', pedido).maybeSingle();
      if (error) throw error;
      correo = otro?.microsoft_email || null;
    }
    const lector = crearLectorOutlook();
    if (!lector) return res.json({ conectado: false, citas: [], motivo: 'Outlook todavía no está conectado: falta que un administrador de Microsoft 365 apruebe el permiso de lectura de calendarios.' });
    if (!correo || /\.invalid$/i.test(correo)) return res.json({ conectado: false, citas: [], motivo: 'Este perfil no tiene correo de Microsoft.' });
    // La semana de Bogotá (UTC−5, sin horario de verano): del lunes 00:00 al lunes siguiente 00:00.
    const desde = new Date(`${lunes}T05:00:00Z`);
    const hasta = new Date(desde.getTime() + 7 * 86_400_000);
    try {
      const citas = await lector.citas({ correo, desde: desde.toISOString(), hasta: hasta.toISOString() });
      res.json({ conectado: true, citas, motivo: null });
    } catch (falla) {
      if (!falla?.codigo) throw falla;
      res.json({ conectado: false, citas: [], motivo: falla.codigo === 'ErrorAccessDenied' || falla.codigo === 'Authorization_RequestDenied'
        ? 'Microsoft no da acceso a este calendario: el permiso no incluye a esta persona.'
        : `Outlook no respondió (${falla.codigo}).` });
    }
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/avancys/mis-clientes', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const { data, error } = await database
      .from('psi_avancys_salesperson_map')
      .select('odoo_user_id,odoo_user_name,nota')
      .eq('profile_id', currentProfile.id);
    if (error) throw error;
    const asignaciones = Array.isArray(data) ? data : [];
    // El alcance lo manda la Vista Admin / Vista Comercial que ya existe en el CRM, no una casilla
    // nueva. Juan la señaló el 2026-10-29: él entra en Vista Admin y ve todo, en Vista Comercial ve
    // lo suyo, y el gerente comercial debe funcionar igual. La pantalla manda qué vista tiene.
    //
    // La primera versión leyó sólo el rol y le mostró a Luis Fernando los 1.439 clientes de la
    // compañía, ignorándole sus 877 —los suyos más los de quienes salieron—.
    //
    // Pedir MENOS siempre se concede: estrechar nunca abre nada. Pedir MÁS se comprueba contra el
    // rol, así que un comercial que mande `alcance=todos` sigue viendo sólo lo suyo.
    const puedeVerTodo = veTodaLaCarteraComercial(currentProfile);
    const pedido = String(req.query.alcance || '');
    const todos = pedido === 'propios'
      ? false
      : puedeVerTodo && (pedido === 'todos' || asignaciones.length === 0);
    res.set('Cache-Control', 'private, no-store');
    if (!todos && asignaciones.length === 0) {
      return res.json({
        total: 0, clientes: [], as_of: null, recortada: false, alcance: 'propios',
        motivo: 'Este perfil no tiene comercial equivalente en Avancys.',
      });
    }
    const lector = crearLectorAvancys();
    if (!lector) {
      return res.json({
        total: 0, clientes: [], as_of: null, recortada: false, alcance: todos ? 'todos' : 'propios',
        puede_ver_todo: puedeVerTodo,
        motivo: 'Avancys no esta configurado en este ambiente.',
      });
    }
    const leido = await lector.clientesDelComercial({
      odooUserIds: asignaciones.map(fila => fila.odoo_user_id),
      todos,
      // La pantalla pide la lista primero y los servicios después; ver `serviciosPorCliente`.
      conServicios: req.query.sin_servicios !== '1',
    });
    return res.json({
      ...leido,
      alcance: todos ? 'todos' : 'propios',
      // Para que la pantalla sepa si ofrecer el interruptor, sin adivinarlo por el rol.
      puede_ver_todo: puedeVerTodo,
      // Quien ve clientes de otro comercial debe saber por qué, no deducirlo.
      heredados: asignaciones.filter(fila => fila.nota).map(fila => ({
        comercial: fila.odoo_user_name, motivo: fila.nota,
      })),
    });
  } catch (error) {
    if (error?.codigo) {
      // Avancys no respondió. Se declara y la pantalla queda vacía con su razón.
      return res.json({ total: 0, clientes: [], as_of: null, recortada: false, alcance: null, motivo: `Avancys no respondio: ${error.codigo}` });
    }
    sendError(res, error, error?.status || 400);
  }
});

// El núcleo del nombre de un cliente, para buscarlo en el CRM.
//
// Los nombres de Avancys son los largos y formales —"PAPELES NACIONALES S.A"— y los del CRM los
// cortos —"PAPELES NACIONALES"—. La primera versión buscaba oportunidades que CONTUVIERAN el
// nombre de Avancys, así que el corto nunca calzaba y Papeles Nacionales salía sin ninguna
// coincidencia teniendo dos. Lo vio Juan en producción el 2026-10-29.
//
// Se quitan las formas societarias y se toman las dos primeras palabras con sustancia: es lo que
// tienen en común los dos mundos. Deliberadamente tosco, porque de ahí en adelante decide una
// persona con el enlace, no esta heurística.
const FORMAS_SOCIETARIAS = new Set(['sa', 'sas', 'ltda', 'ph', 'esp', 'sca', 'bic', 'cia', 'eu', 'limitada', 'y', 'de', 'del', 'la', 'el', 'los', 'las', 'en']);
function palabrasDelNombre(nombre) {
  return String(nombre || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter(palabra => palabra.length > 1 && !FORMAS_SOCIETARIAS.has(palabra))
    .slice(0, 2);
}
// La búsqueda va por la PRIMERA palabra y el filtro exige las dos, en cualquier orden. Buscar
// "camara comercio" como texto seguido tampoco calzaba con "Cámara DE Comercio de Pereira": las
// palabras que comparten los dos mundos casi nunca están pegadas.
function nombreCoincide(nombreCrm, palabras) {
  const texto = String(nombreCrm || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return palabras.every(palabra => texto.includes(palabra));
}

// Las oportunidades de la tabla base, con los nombres que la vista enriquecida les pone. Se lee de
// la tabla y no de la vista porque la vista no expone `client_id`, que es lo que necesita el enlace.
async function enriquecerOportunidades(database, filas) {
  const base = Array.isArray(filas) ? filas : [];
  if (base.length === 0) return [];
  const { data } = await database.from('v_psi_sales_opportunity_enriched')
    .select('id,company_name,stage_name,service_type_name,offer_value,owner_name,expected_close_date,last_interaction_at')
    .in('id', base.map(fila => fila.id));
  const porId = new Map((Array.isArray(data) ? data : []).map(fila => [fila.id, fila]));
  return base.map(fila => {
    const rica = porId.get(fila.id) || {};
    return {
      id: fila.id, client_id: fila.client_id || null,
      company_name: rica.company_name || fila.company_name,
      stage_name: rica.stage_name ?? null, service_type_name: rica.service_type_name ?? null,
      offer_value: rica.offer_value ?? null, owner_name: rica.owner_name ?? null,
      expected_close_date: rica.expected_close_date ?? null,
      last_interaction_at: rica.last_interaction_at ?? null,
    };
  });
}

// El cliente del CRM que más veces aparece entre las coincidencias por nombre. Es un candidato a
// proponer, no una conclusión: quien decide si son el mismo cliente es una persona.
function clienteMasFrecuente(oportunidades) {
  const cuenta = new Map();
  for (const o of oportunidades) {
    if (!o.client_id) continue;
    cuenta.set(o.client_id, (cuenta.get(o.client_id) || 0) + 1);
  }
  let mejor = null;
  for (const [clientId, veces] of cuenta) {
    if (!mejor || veces > mejor.veces) mejor = { client_id: clientId, veces };
  }
  return mejor;
}

// Un cliente actual, abierto: lo que tiene con nosotros en Avancys y lo que el CRM sabe de él.
//
// Es el modelo que pidió Juan el 2026-10-29: el cliente es lo primero y la oportunidad cuelga de
// él. Hasta ahora la lista de Clientes no hacía nada —se miraba y ya—, así que no servía para
// hacer seguimiento, que era justo para lo que se pidió.
//
// Las oportunidades se emparejan por NOMBRE NORMALIZADO y no por NIT: el NIT lo tienen 2 de 411
// oportunidades, así que emparejar por él no encontraría casi nada. Es un emparejamiento
// aproximado y la respuesta lo dice, para que nadie lo lea como una verdad del sistema.
app.get('/api/avancys/cliente', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const identificacion = String(req.query.nit || '').trim();
    const nombre = String(req.query.nombre || '').trim();
    if (!identificacion && !nombre) {
      const error = new Error('Debe indicar el cliente.');
      error.status = 400;
      throw error;
    }

    // Lo del CRM primero: no depende de Avancys y es lo que sostiene la pantalla si el ERP falla.
    //
    // Si alguien ya confirmó que este cliente de Avancys es tal cliente del CRM, se usa ese enlace
    // y el emparejamiento es EXACTO. Si no, se cae al parecido por nombre, que es lo que había.
    const { data: enlace } = identificacion
      ? await database.from('psi_cliente_avancys').select('client_id').eq('avancys_ref_num', identificacion).maybeSingle()
      : { data: null };

    // Si a este cliente se le provisiona el mes. Lo declara una persona: Avancys no distingue al
    // cliente público, y de eso depende que el servicio de un mes cuente en ese mes o en el
    // siguiente, cuando sale la factura.
    const { data: provision } = identificacion
      ? await database.from('psi_cliente_provision').select('activo,nota,marcado_at').eq('avancys_ref_num', identificacion).maybeSingle()
      : { data: null };

    let oportunidades = [];
    let emparejamiento = 'sin_coincidencias';
    if (enlace?.client_id) {
      const { data } = await database.from('psi_sales_opportunities')
        .select('id,company_name,client_id').eq('client_id', enlace.client_id).limit(50);
      oportunidades = await enriquecerOportunidades(database, data);
      emparejamiento = 'enlace_confirmado';
    } else if (palabrasDelNombre(nombre).length > 0) {
      const palabras = palabrasDelNombre(nombre);
      const { data } = await database.from('psi_sales_opportunities')
        .select('id,company_name,client_id').ilike('company_name', `%${palabras[0]}%`).limit(100);
      const candidatas = (Array.isArray(data) ? data : []).filter(fila => nombreCoincide(fila.company_name, palabras));
      oportunidades = await enriquecerOportunidades(database, candidatas);
      if (oportunidades.length > 0) emparejamiento = 'nombre_aproximado';
    }
    // El candidato a enlazar: el cliente del CRM que más veces aparece entre las coincidencias.
    // Se propone, no se guarda: lo confirma una persona.
    const candidato = enlace?.client_id ? null : clienteMasFrecuente(oportunidades);

    let avancys = null;
    let motivo = null;
    try {
      const lector = crearLectorAvancys();
      if (!lector) motivo = 'Avancys no esta configurado en este ambiente.';
      else if (!identificacion) motivo = 'Este cliente no tiene identificacion en Avancys.';
      else avancys = await lector.puestosDelCliente({ identificacion });
    } catch (error) {
      motivo = `Avancys no respondio: ${error?.codigo || 'error'}`;
    }

    res.set('Cache-Control', 'private, no-store');
    return res.json({
      avancys,
      motivo,
      oportunidades,
      // Que quien lea sepa de dónde salió esta lista: de un enlace que alguien confirmó, o de un
      // parecido de nombres.
      emparejamiento,
      candidato_enlace: candidato,
      // `null` es "nadie lo ha dicho", distinto de `false`, que es "alguien dijo que no".
      se_provisiona: provision ? provision.activo === true : null,
    });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// El devengado del mes: el servicio prestado a los clientes de mes vencido, esté facturado o no.
//
// Es lo que hoy se calcula a mano en un Excel después de bajar un archivo de Avancys. A quién se le
// aplica no sale del ERP —Avancys no distingue al cliente público, medido el 2026-10-29— sino de la
// lista declarada en `psi_cliente_provision`, que marca una persona.
//
// Se entrega como CÁLCULO PROPIO, no como "la provisión de Contabilidad". Contra la hoja de agosto
// el total queda dentro del 4% y siete de diez clientes dentro del 8%, pero tres se separan y
// todavía no se sabe por qué. Mientras no se sepa, decir que son el mismo número sería mentir.
// Qué puede leer hoy el usuario de integración de Avancys. Las credenciales son sensibles en
// Vercel y no se pueden descargar, así que la medición la hace la aplicación desplegada.
// Solo lectura sobre Odoo; cada llamada hace ~30 consultas, por eso no se dispara sola.
app.get('/api/siio/avancys/acceso', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    res.json(await medirAccesoAvancys());
  } catch (error) { sendError(res, error, error?.status || 500); }
});

// Estado de resultados de un mes por cliente, desde las líneas analíticas de Avancys. A pedido,
// como la medición: unas diez consultas a Odoo, y el mes se escoge (AAAA-MM; por omisión, el
// anterior al actual).
app.get('/api/siio/avancys/pyg-por-cliente', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    res.json(await medirPygPorCliente({ mes: typeof req.query.mes === 'string' ? req.query.mes : undefined }));
  } catch (error) { sendError(res, error, error?.status || 500); }
});

// Rentabilidad aproximada por cliente: ingreso real y costo de vigilantes repartido por las horas
// vendidas a cada cliente. A pedido, como las mediciones de arriba.
app.get('/api/siio/avancys/rentabilidad-aproximada', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    const mes = typeof req.query.mes === 'string' ? req.query.mes : undefined;
    // `guardada=1`: el último cálculo de ese mes, al instante (Juan, 2026-11-20); la pantalla pide después el vivo.
    if (req.query.guardada === '1') {
      const guardado = await leerGuardado(requireDb(), claveDeRentabilidad(mes));
      if (guardado) return res.json(guardado);
    }
    const datos = await medirRentabilidadAproximada({ mes });
    await guardarTorre(requireDb(), claveDeRentabilidad(datos?.mes || mes), datos);
    res.json(datos);
  } catch (error) { sendError(res, error, error?.status || 500); }
});

// Nómina por área de un mes, en vivo desde Avancys (Juan, 2026-12-01). Primero lo guardado, como la rentabilidad.
app.get('/api/siio/avancys/nomina-por-area', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    const mes = String(req.query.mes || '').trim();
    if (!claveDeNomina(mes)) return res.status(400).json({ error: 'Debe indicar el mes en formato AAAA-MM.' });
    if (req.query.guardada === '1') {
      const guardado = await leerGuardado(requireDb(), claveDeNomina(mes));
      if (guardado) return res.json(guardado);
    }
    const datos = await medirNominaPorArea({ mes });
    await guardarTorre(requireDb(), claveDeNomina(mes), datos);
    res.json(datos);
  } catch (error) { sendError(res, error, error?.status || 500); }
});

// Pregunta 1 de Operación: horas facturadas frente a horas pagadas en nómina, por ciudad (Juan, 2026-12-02). Tarda
// ≈70 s en vivo: la pantalla muestra primero lo guardado, como la rentabilidad.
app.get('/api/siio/avancys/horas-prestadas', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    const mes = String(req.query.mes || '').trim();
    if (!claveDeHorasPrestadas(mes)) return res.status(400).json({ error: 'Debe indicar el mes en formato AAAA-MM.' });
    if (req.query.guardada === '1') {
      const guardado = await leerGuardado(requireDb(), claveDeHorasPrestadas(mes));
      if (guardado) return res.json(guardado);
    }
    const datos = await medirHorasPrestadas({ mes });
    await guardarTorre(requireDb(), claveDeHorasPrestadas(mes), datos);
    res.json(datos);
  } catch (error) { sendError(res, error, error?.status || 500); }
});

// La vista de gerencia de la Torre: resultado de los últimos meses y clientes del último mes
// cerrado, en vivo desde Avancys. Se guarda 30 minutos en memoria; `refrescar=1` lo recalcula.
// `guardada=1` devuelve al instante el último cálculo guardado en la base (Juan, 2026-11-20: «que al entrar esté
// cargado lo del último cargue y que se actualice después»); cada cálculo en vivo que sale bien lo reemplaza.
app.get('/api/siio/avancys/torre', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    res.set('Cache-Control', 'private, no-store');
    // El presupuesto contra ejecución se arma aquí porque el mapeo y el presupuesto viven en Parámetros.
    if (req.query.guardada === '1') {
      const guardada = await leerGuardado(requireDb(), 'torre');
      if (guardada) return res.json(await agregarPresupuesto(requireDb(), guardada));
    }
    const torre = await torreAvancys({ refrescar: req.query.refrescar === '1', db: requireDb() });
    if (!torre.desde_memoria) await guardarTorre(requireDb(), 'torre', torre);
    res.json(await agregarPresupuesto(requireDb(), torre));
  } catch (error) { sendError(res, error, error?.status || 500); }
});

app.get('/api/siio/avancys/devengado', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    const database = requireDb();
    const mes = String(req.query.mes || '').trim();
    if (!/^\d{4}-\d{2}$/.test(mes)) {
      const error = new Error('Debe indicar el mes en formato AAAA-MM.');
      error.status = 400;
      throw error;
    }
    const { data: declarados } = await database.from('psi_cliente_provision')
      .select('avancys_ref_num,avancys_nombre').eq('activo', true);
    const lista = Array.isArray(declarados) ? declarados : [];
    res.set('Cache-Control', 'private, no-store');
    if (lista.length === 0) {
      return res.json({ mes, total: 0, clientes: [], sin_encontrar: [], declarados: 0, as_of: null,
        motivo: 'Nadie ha declarado todavia a que clientes se les provisiona el mes.' });
    }
    const lector = crearLectorAvancys();
    if (!lector) {
      return res.json({ mes, total: 0, clientes: [], sin_encontrar: [], declarados: lista.length, as_of: null,
        motivo: 'Avancys no esta configurado en este ambiente.' });
    }
    const leido = await lector.devengadoDelMes({
      mes, identificaciones: lista.map(fila => fila.avancys_ref_num),
    });
    return res.json({ ...leido, declarados: lista.length, motivo: null });
  } catch (error) {
    if (error?.codigo) {
      return res.json({ mes: String(req.query.mes || ''), total: 0, clientes: [], sin_encontrar: [], declarados: 0, as_of: null, motivo: `Avancys no respondio: ${error.codigo}` });
    }
    sendError(res, error, error?.status || 400);
  }
});

// La facturación del mes por cliente, leída de Avancys.
//
// La Torre declaraba "Concentración de clientes" como pendiente, y el dato que faltaba era
// literalmente "ingresos por cliente desde Avancys". Ya se puede: medido el 2026-10-29, dos
// clientes son cerca de la mitad de la facturación, y eso hoy no aparece en ninguna pantalla.
//
// No reemplaza la hoja contable: esto es lo FACTURADO, y la hoja es la provisión de cierre. Son
// dos números distintos y la pantalla dice cuál está mostrando.
//
// Tarda unos veinte segundos: son más de dos mil facturas leídas por páginas contra un ERP ajeno.
// Por eso se pide cuando alguien abre la sección, no al cargar la Torre.
app.get('/api/siio/avancys/facturacion-por-cliente', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'siio');
    const mes = String(req.query.mes || '').trim();
    if (!/^\d{4}-\d{2}$/.test(mes)) {
      const error = new Error('Debe indicar el mes en formato AAAA-MM.');
      error.status = 400;
      throw error;
    }
    const lector = crearLectorAvancys();
    res.set('Cache-Control', 'private, no-store');
    if (!lector) {
      return res.json({ mes, total: 0, clientes: [], concentracion: null, as_of: null, motivo: 'Avancys no esta configurado en este ambiente.' });
    }
    const leido = await lector.facturacionPorCliente({ mes });
    return res.json({ ...leido, motivo: null });
  } catch (error) {
    if (error?.codigo) {
      return res.json({ mes: String(req.query.mes || ''), total: 0, clientes: [], concentracion: null, as_of: null, motivo: `Avancys no respondio: ${error.codigo}` });
    }
    sendError(res, error, error?.status || 400);
  }
});

// AGT-003 — Tarifas del cotizador, con vigencia (entrega 2; Juan, 2026-11-11). Las publica la Superintendencia a más
// tardar el 31 de diciembre; las carga el administrador (Juan: "por ahora déjemelo a mí") y nunca se sobrescriben: cada
// juego rige desde su fecha y el anterior queda como historia. Las lee cualquiera que pueda cotizar.
const QUOTE_RATE_KINDS = Object.freeze({ vigilancia: normalizeGuardRates, tecnologia: normalizeTechRates });
const QUOTE_RATE_DEFAULTS = Object.freeze({ vigilancia: DEFAULT_GUARD_RATES, tecnologia: DEFAULT_TECH_RATES });
async function readQuoteRates(database) {
  const { data, error } = await database.from('psi_quote_rates').select('id,kind,valid_from,params,notes,created_at').order('valid_from', { ascending: false });
  // Sin la migración 204 se cotiza con las tarifas de 2026 del código y se dice.
  if (error) { if (error.code === '42P01') return null; throw error; }
  return data || [];
}
app.get('/api/agt003/quote-rates', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const today = bogotaDay(new Date());
    const rows = await readQuoteRates(database);
    const result = {};
    for (const kind of Object.keys(QUOTE_RATE_KINDS)) {
      const history = (rows || []).filter(row => row.kind === kind);
      const current = ratesInEffect(history, today);
      result[kind] = { current: current ? { ...current, params: QUOTE_RATE_KINDS[kind](current.params) } : { valid_from: null, params: QUOTE_RATE_DEFAULTS[kind], notes: 'Tarifas del código (no hay tarifas cargadas).' }, history };
    }
    res.set('Cache-Control', 'private, no-store');
    res.json({ today, rates: result, canEdit: currentProfile.role === 'admin', motivo: rows === null ? 'La tabla de tarifas todavía no existe (migración 204).' : null });
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/agt003/quote-rates', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    if (currentProfile.role !== 'admin') { const error = new Error('Sólo el administrador carga tarifas del cotizador.'); error.status = 403; throw error; }
    const database = requireDb();
    const kind = String(req.body?.kind || '');
    const normalize = QUOTE_RATE_KINDS[kind];
    if (!normalize) { const error = new Error('El tipo de tarifa es vigilancia o tecnologia.'); error.status = 400; throw error; }
    const validFrom = String(req.body?.valid_from || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(validFrom) || bogotaDay(`${validFrom}T12:00:00-05:00`) !== validFrom) { const error = new Error('La fecha de vigencia no es válida.'); error.status = 400; throw error; }
    const params = normalize(req.body?.params || {});
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) || null : null;
    const { data, error } = await database.from('psi_quote_rates').insert({ kind, valid_from: validFrom, params, notes, created_by: currentProfile.id }).select('id,kind,valid_from,params,notes,created_at').single();
    if (error) {
      if (error.code === '23505') { const conflict = new Error('Ya hay tarifas de ese tipo con esa fecha de vigencia. Use otra fecha.'); conflict.status = 409; throw conflict; }
      throw error;
    }
    res.status(201).json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-003 — Cotizaciones (entrega 3; Juan, 2026-11-11). Se cotiza desde el menú (sin oportunidad, para un precio rápido)
// o desde la oportunidad, y una cotización suelta se liga después. Una cotización puede llevar puestos de vigilancia y
// líneas de tecnología a la vez. El dinero no se guarda: lo calcula el motor con la copia de tarifas de la cotización,
// que se toma de las vigentes cada vez que se guarda. Quien la hizo la ve; gerencia y administración ven todas; si está
// ligada a una oportunidad, también quien puede ver esa oportunidad.
const QUOTE_SELECT = 'id,opportunity_id,client_name,title,status,guard_rates,tech_rates,created_by,created_at,updated_at';
// Migración 236 (2026-11-25): la segunda oportunidad de una cotización mixta y el plazo de instalación. El código
// funciona sin ella: lee sin esas columnas y no divide la cotización mixta.
const QUOTE_SELECT_236 = `${QUOTE_SELECT},paired_opportunity_id,tech_delivery_terms`;
let quoteColumns236 = null;
async function hasQuoteColumns236(database) {
  if (quoteColumns236) return true;
  const { error } = await database.from('psi_quotes').select('paired_opportunity_id,tech_delivery_terms').limit(1);
  if (error && (error.code === '42703' || /column/i.test(error.message || ''))) return false;
  if (error) throw error;
  quoteColumns236 = true;
  return true;
}
function deliveryTermsOf(body) {
  return typeof body?.tech_delivery_terms === 'string' ? body.tech_delivery_terms.trim().slice(0, 300) || null : undefined;
}
async function currentQuoteRates(database) {
  const rows = await readQuoteRates(database);
  const today = bogotaDay(new Date());
  const pick = kind => ratesInEffect((rows || []).filter(row => row.kind === kind), today);
  const guard = pick('vigilancia');
  const tech = pick('tecnologia');
  return { guardRates: guard ? normalizeGuardRates(guard.params) : DEFAULT_GUARD_RATES, techRates: tech ? normalizeTechRates(tech.params) : DEFAULT_TECH_RATES };
}
function quoteInput(body = {}) {
  const guardPosts = (Array.isArray(body.guardPosts) ? body.guardPosts : []).slice(0, 50).map(post => ({
    name: typeof post?.name === 'string' ? post.name.trim().slice(0, 160) : '',
    start: String(post?.start ?? ''), end: String(post?.end ?? ''),
    dayTypes: Array.isArray(post?.dayTypes) ? post.dayTypes.map(String) : [],
    guards: Number(post?.guards), modality: String(post?.modality || ''),
  }));
  const techLines = (Array.isArray(body.techLines) ? body.techLines : []).slice(0, 200).map(line => ({
    description: typeof line?.description === 'string' ? line.description.trim().slice(0, 500) : '',
    category: String(line?.category || ''), quantity: Number(line?.quantity), unitCost: Number(line?.unitCost),
  }));
  if (!guardPosts.length && !techLines.length) { const error = new Error('Agregue al menos un puesto o una línea de tecnología.'); error.status = 400; throw error; }
  return { guardPosts, techLines };
}
async function loadQuote(database, id, profile) {
  const quote = await must(database.from('psi_quotes').select(await hasQuoteColumns236(database) ? QUOTE_SELECT_236 : QUOTE_SELECT).eq('id', id).maybeSingle());
  if (!quote) { const error = new Error('Cotización no encontrada.'); error.status = 404; throw error; }
  if (quote.created_by !== profile.id && !globalCrmScopeRoles.has(profile.role)) {
    if (!quote.opportunity_id) { const error = new Error('No tiene acceso a esta cotización.'); error.status = 403; throw error; }
    try { await ensureOpportunityAccess(database, quote.opportunity_id, profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW); } catch (error) {
      // Quien ve la segunda oportunidad de una cotización mixta también la ve.
      if (!quote.paired_opportunity_id) throw error;
      await ensureOpportunityAccess(database, quote.paired_opportunity_id, profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
    }
  }
  const [posts, lines] = await Promise.all([
    must(database.from('psi_quote_guard_posts').select('name,start_time,end_time,day_types,guards,modality,position').eq('quote_id', id).order('position', { ascending: true })),
    must(database.from('psi_quote_tech_lines').select('description,category,quantity,unit_cost,position').eq('quote_id', id).order('position', { ascending: true })),
  ]);
  const input = {
    guardPosts: (posts || []).map(p => ({ name: p.name || '', start: p.start_time, end: p.end_time, dayTypes: p.day_types, guards: p.guards, modality: p.modality })),
    techLines: (lines || []).map(l => ({ description: l.description || '', category: l.category, quantity: Number(l.quantity), unitCost: Number(l.unit_cost) })),
  };
  const totals = quoteTotals(input, { guardRates: normalizeGuardRates(quote.guard_rates || DEFAULT_GUARD_RATES), techRates: normalizeTechRates(quote.tech_rates || DEFAULT_TECH_RATES) });
  return { ...quote, ...input, totals };
}
async function saveQuoteItems(database, quoteId, input) {
  await must(database.from('psi_quote_guard_posts').delete().eq('quote_id', quoteId).select('id'));
  await must(database.from('psi_quote_tech_lines').delete().eq('quote_id', quoteId).select('id'));
  if (input.guardPosts.length) await must(database.from('psi_quote_guard_posts').insert(input.guardPosts.map((p, i) => ({ quote_id: quoteId, position: i + 1, name: p.name || null, start_time: p.start, end_time: p.end, day_types: p.dayTypes, guards: p.guards, modality: p.modality }))).select('id'));
  if (input.techLines.length) await must(database.from('psi_quote_tech_lines').insert(input.techLines.map((l, i) => ({ quote_id: quoteId, position: i + 1, description: l.description || null, category: l.category, quantity: l.quantity, unit_cost: l.unitCost }))).select('id'));
}
function requireQuoteWriter(profile) {
  requireModuleAction(profile, 'opportunities');
  if (isReadOnlyRole(profile.role)) { const error = new Error('El perfil de solo consulta no puede cotizar.'); error.status = 403; throw error; }
}
app.get('/api/agt003/quotes', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '').trim();
    let query = database.from('psi_quotes').select('id,opportunity_id,client_name,title,status,created_by,created_at,updated_at').order('updated_at', { ascending: false }).limit(200);
    if (opportunityId) {
      await ensureOpportunityAccess(database, opportunityId, currentProfile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
      // La cotización mixta también se ve en su segunda oportunidad (la de proyecto o la de seguridad física).
      query = await hasQuoteColumns236(database)
        ? query.or(`opportunity_id.eq.${opportunityId},paired_opportunity_id.eq.${opportunityId}`)
        : query.eq('opportunity_id', opportunityId);
    } else {
      // Juan, 2026-11-25: la lista de Cotizar es de las cotizaciones sueltas; la que ya tiene oportunidad vive dentro
      // de la oportunidad.
      query = query.is('opportunity_id', null);
      if (!globalCrmScopeRoles.has(currentProfile.role)) query = query.eq('created_by', currentProfile.id);
    }
    const { data, error } = await query;
    if (error) { if (error.code === '42P01') return res.json({ quotes: [], motivo: 'Las tablas del cotizador todavía no existen (migración 204).' }); throw error; }
    res.set('Cache-Control', 'private, no-store');
    res.json({ quotes: data || [], motivo: null });
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.get('/api/agt003/quote', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '').trim();
    if (!id) { const error = new Error('Debe indicar la cotización.'); error.status = 400; throw error; }
    res.set('Cache-Control', 'private, no-store');
    res.json(await loadQuote(database, id, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/agt003/quotes', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireQuoteWriter(currentProfile);
    const database = requireDb();
    const input = quoteInput(req.body);
    const rates = await currentQuoteRates(database);
    quoteTotals(input, rates); // valida todo con el motor antes de guardar nada
    const opportunityId = typeof req.body?.opportunity_id === 'string' && req.body.opportunity_id.trim() ? req.body.opportunity_id.trim() : null;
    let clientName = typeof req.body?.client_name === 'string' ? req.body.client_name.trim().slice(0, 200) : '';
    if (opportunityId) {
      const opportunity = await ensureOpportunityAccess(database, opportunityId, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
      clientName ||= opportunity.company_name || '';
    }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 200) || null : null;
    const row = { opportunity_id: opportunityId, client_name: clientName || null, title, guard_rates: rates.guardRates, tech_rates: rates.techRates, created_by: currentProfile.id };
    const terms = deliveryTermsOf(req.body);
    if (terms !== undefined && await hasQuoteColumns236(database)) row.tech_delivery_terms = terms;
    const quote = await must(database.from('psi_quotes').insert(row).select('id').single());
    await saveQuoteItems(database, quote.id, input);
    res.status(201).json(await loadQuote(database, quote.id, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.put('/api/agt003/quote', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireQuoteWriter(currentProfile);
    const database = requireDb();
    const id = String(req.query.id || '').trim();
    const existing = await loadQuote(database, id, currentProfile);
    if (existing.created_by !== currentProfile.id && !globalCrmScopeRoles.has(currentProfile.role)) { const error = new Error('Sólo quien hizo la cotización la puede cambiar.'); error.status = 403; throw error; }
    const input = quoteInput(req.body);
    const rates = await currentQuoteRates(database);
    quoteTotals(input, rates);
    const patch = { guard_rates: rates.guardRates, tech_rates: rates.techRates, updated_at: new Date().toISOString() };
    if (typeof req.body?.client_name === 'string') patch.client_name = req.body.client_name.trim().slice(0, 200) || null;
    if (typeof req.body?.title === 'string') patch.title = req.body.title.trim().slice(0, 200) || null;
    const terms = deliveryTermsOf(req.body);
    if (terms !== undefined && await hasQuoteColumns236(database)) patch.tech_delivery_terms = terms;
    // Ligar a una oportunidad (una cotización rápida del menú que ya tiene cliente en el CRM).
    if (typeof req.body?.opportunity_id === 'string' && req.body.opportunity_id.trim() && req.body.opportunity_id.trim() !== existing.opportunity_id) {
      const opportunity = await ensureOpportunityAccess(database, req.body.opportunity_id.trim(), currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
      patch.opportunity_id = opportunity.id;
      if (!patch.client_name && !existing.client_name) patch.client_name = opportunity.company_name || null;
    }
    await must(database.from('psi_quotes').update(patch).eq('id', id).select('id').single());
    await saveQuoteItems(database, id, input);
    res.json(await loadQuote(database, id, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
// Juan, 2026-11-25: "se pueden guardar pero luego no se pueden eliminar; deberíamos tener un botón de eliminar y otro
// de asignar a oportunidad". Las dos acciones salen de la lista, sin abrir el editor. Sólo quien hizo la cotización
// (o gerencia y administración) la borra o la liga. Borrar se lleva sus puestos y líneas (on delete cascade); el valor
// que ya se pasó a una oportunidad se queda en la oportunidad.
function requireQuoteOwner(quote, profile, message) {
  if (quote.created_by !== profile.id && !globalCrmScopeRoles.has(profile.role)) { const error = new Error(message); error.status = 403; throw error; }
}
app.delete('/api/agt003/quote', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireQuoteWriter(currentProfile);
    const database = requireDb();
    const id = String(req.query.id || '').trim();
    if (!id) { const error = new Error('Debe indicar la cotización.'); error.status = 400; throw error; }
    const existing = await loadQuote(database, id, currentProfile);
    requireQuoteOwner(existing, currentProfile, 'Sólo quien hizo la cotización la puede eliminar.');
    await must(database.from('psi_quotes').delete().eq('id', id).select('id'));
    res.json({ id, deleted: true });
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/agt003/quote/link', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireQuoteWriter(currentProfile);
    const database = requireDb();
    const id = String(req.query.id || '').trim();
    const opportunityId = typeof req.body?.opportunity_id === 'string' ? req.body.opportunity_id.trim() : '';
    if (!id || !opportunityId) { const error = new Error('Debe indicar la cotización y la oportunidad.'); error.status = 400; throw error; }
    const existing = await loadQuote(database, id, currentProfile);
    requireQuoteOwner(existing, currentProfile, 'Sólo quien hizo la cotización la puede ligar a una oportunidad.');
    const opportunity = await ensureOpportunityAccess(database, opportunityId, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    if (opportunity.service_type_code === 'licitacion_publica') { const error = new Error('Las licitaciones toman su valor del proceso, no de una cotización.'); error.status = 400; throw error; }
    const patch = { opportunity_id: opportunity.id, updated_at: new Date().toISOString() };
    if (!existing.client_name) patch.client_name = opportunity.company_name || null;
    await must(database.from('psi_quotes').update(patch).eq('id', id).select('id').single());
    res.json({ id, opportunity_id: opportunity.id, client_name: patch.client_name ?? existing.client_name ?? null });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-003 — la cotización le pone el valor a su oportunidad (entrega 4; Juan, 2026-11-16): vigilancia = lo mensual antes
// de IVA; tecnología = el total antes de IVA (regla en src/vigia/quote-proposal.js). Se toma de la cotización GUARDADA,
// con sus tarifas, y sólo en oportunidades abiertas: el valor de una ganada o perdida ya es historia de ventas.
//
// Cotización mixta (Juan, 2026-11-25): "se deben hacer dos oportunidades diferentes o que el sistema las divida para
// poder tener seguimiento de seguridad física y de proyectos independiente". La vigilancia va a la oportunidad de
// seguridad física y la tecnología a una de tipo «proyecto» del mismo cliente. La segunda es, en este orden: la que la
// cotización ya tiene guardada; una abierta del mismo cliente, del mismo comercial y del tipo que falta (la más
// reciente); o una nueva que nace con los datos de la primera. Queda guardada en la cotización.
async function findOrCreatePairedOpportunity(database, profile, quote, primary, serviceType) {
  if (quote.paired_opportunity_id) {
    const { data } = await database.from('psi_sales_opportunities').select('id,deleted_at').eq('id', quote.paired_opportunity_id).maybeSingle();
    if (data && !data.deleted_at) return { opportunity: await ensureOpportunityAccess(database, data.id, profile, ACTIONS.CRM_OPPORTUNITY_EDIT), created: false };
  }
  let query = database.from('psi_sales_opportunities').select('id').is('deleted_at', null).eq('owner_id', primary.owner_id)
    .eq('service_type_code', serviceType).not('stage_code', 'in', '(aprobado,descartado,perdido)').neq('id', primary.id)
    .order('updated_at', { ascending: false }).limit(1);
  query = primary.client_id ? query.eq('client_id', primary.client_id) : query.eq('company_name', primary.company_name);
  const [found] = await must(query);
  if (found) return { opportunity: await ensureOpportunityAccess(database, found.id, profile, ACTIONS.CRM_OPPORTUNITY_EDIT), created: false };

  await requireOpportunityAction(database, profile, primary.owner_id, ACTIONS.CRM_OPPORTUNITY_CREATE);
  const number = `SN-COT-${String(quote.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const payload = cleanOpportunity({
    company_name: primary.company_name, owner_id: primary.owner_id, service_type_code: serviceType,
    stage_code: primary.stage_code, next_action_at: primary.next_action_at, customer_segment: primary.customer_segment,
    regional_nombre: primary.regional_nombre, sede: primary.sede, quote_city: primary.quote_city, economic_sector: primary.economic_sector,
    decision_maker_name: primary.decision_maker_name, decision_maker_email: primary.decision_maker_email, decision_maker_phone: primary.decision_maker_phone,
    observaciones: `Creada por el sistema al dividir la cotización mixta ${number}: ${serviceType === TECH_OPPORTUNITY_TYPE ? 'la tecnología' : 'la vigilancia'} se sigue aparte.`,
    external_source: 'cotizador',
  }, primary.regional_nombre);
  const requestedClientId = primary.client_id || (await findClientMasterByName(database, primary.company_name))?.id || null;
  const authorizedSiblingIds = await prepareClientForNewOpportunity(database, profile, payload, requestedClientId);
  const created = await persistSalesOpportunity(database, {
    mode: 'create', opportunityId: null, actorProfileId: profile.id, requestedClientId,
    opportunity: payload, client: pickClientMasterFields(payload), authorizedSiblingIds,
  });
  return { opportunity: await ensureOpportunityAccess(database, created.id, profile, ACTIONS.CRM_OPPORTUNITY_EDIT), created: true };
}
async function setOpportunityValue(database, opportunity, value, explanation, extra = {}) {
  const before = await must(database.from('psi_sales_opportunities').select('offer_value').eq('id', opportunity.id).single());
  await must(database.from('psi_sales_opportunities').update({ offer_value: value }).eq('id', opportunity.id).select('id').single());
  return { opportunity_id: opportunity.id, company_name: opportunity.company_name, service_type_code: opportunity.service_type_code, previous_value: before?.offer_value ?? null, offer_value: value, explanation, created: false, ...extra };
}
app.post('/api/agt003/quote/use-in-opportunity', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireQuoteWriter(currentProfile);
    const database = requireDb();
    const quote = await loadQuote(database, String(req.query.id || '').trim(), currentProfile);
    if (!quote.opportunity_id) { const error = new Error('Primero ligue la cotización a una oportunidad.'); error.status = 400; throw error; }
    const opportunity = await ensureOpportunityAccess(database, quote.opportunity_id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    if (opportunity.service_type_code === 'licitacion_publica') { const error = new Error('Las licitaciones toman su valor del proceso, no de una cotización.'); error.status = 400; throw error; }
    if (CHAT_CLOSED_STAGES.has(opportunity.stage_code)) { const error = new Error('La oportunidad ya está cerrada: su valor no se cambia desde una cotización.'); error.status = 409; throw error; }
    const values = opportunityValuesFromQuote(quote.totals);
    if (!values) { const error = new Error('La cotización no tiene puestos ni líneas.'); error.status = 400; throw error; }
    if (!values.mixed) {
      const only = values.guard || values.tech;
      return res.json({ results: [await setOpportunityValue(database, opportunity, only.value, only.explanation, { part: values.guard ? 'vigilancia' : 'tecnologia' })] });
    }
    if (!await hasQuoteColumns236(database)) { const error = new Error('La división de cotizaciones mixtas todavía no está activa (migración 236).'); error.status = 409; throw error; }
    // La primera oportunidad se queda con lo suyo: si es de proyecto, la tecnología; si no, la vigilancia.
    const primaryIsTech = opportunity.service_type_code === TECH_OPPORTUNITY_TYPE;
    const paired = await findOrCreatePairedOpportunity(database, currentProfile, quote, opportunity, primaryIsTech ? GUARD_OPPORTUNITY_TYPE : TECH_OPPORTUNITY_TYPE);
    if (quote.paired_opportunity_id !== paired.opportunity.id) await must(database.from('psi_quotes').update({ paired_opportunity_id: paired.opportunity.id }).eq('id', quote.id).select('id').single());
    const guardTarget = primaryIsTech ? paired.opportunity : opportunity;
    const techTarget = primaryIsTech ? opportunity : paired.opportunity;
    const results = [];
    for (const [part, target, value] of [['vigilancia', guardTarget, values.guard], ['tecnologia', techTarget, values.tech]]) {
      const created = target.id === paired.opportunity.id && paired.created;
      if (CHAT_CLOSED_STAGES.has(target.stage_code)) { results.push({ part, opportunity_id: target.id, company_name: target.company_name, service_type_code: target.service_type_code, skipped: 'La oportunidad ya está cerrada: su valor no se cambió.', created }); continue; }
      results.push(await setOpportunityValue(database, target, value.value, value.explanation, { part, created }));
    }
    res.json({ results });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-003 — el cobro de lo facturado, por comercial (comisiones; Juan, 2026-11-10). El otrosí paga la comisión cuando
// el cliente paga; esto muestra, por vendedor de Avancys, lo facturado en el mes, cuánto está pagado y cuánto
// pendiente. Es una REFERENCIA: el número que se paga es el de cartera (decisión de Juan). Si Avancys no entrega el
// estado de pago, se dice en `motivo`: eso es justamente lo que se quería comprobar.
app.get('/api/agt003/avancys/cobro-por-comercial', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireCommercialBehaviorAccess(currentProfile);
    const mes = String(req.query.mes || '').trim();
    if (!/^\d{4}-\d{2}$/.test(mes)) {
      const error = new Error('Debe indicar el mes en formato AAAA-MM.');
      error.status = 400;
      throw error;
    }
    res.set('Cache-Control', 'private, no-store');
    // `guardada=1`: el último cálculo de ese mes, al instante (2026-11-20); el panel pide después el vivo.
    if (req.query.guardada === '1') {
      const guardado = await leerGuardado(requireDb(), `cobro:${mes}`);
      if (guardado) return res.json(guardado);
    }
    const lector = crearLectorAvancys();
    if (!lector) return res.json({ mes, facturas: 0, estados: [], comerciales: [], as_of: null, motivo: 'Avancys no esta configurado en este ambiente.' });
    const leido = { ...(await lector.cobroPorComercial({ mes })), motivo: null, medido_en: new Date().toISOString() };
    await guardarTorre(requireDb(), `cobro:${mes}`, leido);
    return res.json(leido);
  } catch (error) {
    if (error?.codigo) {
      return res.json({ mes: String(req.query.mes || ''), facturas: 0, estados: [], comerciales: [], as_of: null, motivo: `Avancys no respondio: ${error.codigo}` });
    }
    sendError(res, error, error?.status || 400);
  }
});

// AGT-003 — comisiones por pagos recibidos (Juan, 2026-11-25): «se les paga por lo que ya haya pagado el cliente; si
// paga parcial se le paga parcial». Lee de Avancys lo que entró a cartera en el mes y calcula con src/vigia/comisiones.js.
// El salario mínimo sale de las tarifas del cotizador vigentes a la fecha de cada factura. Es una REFERENCIA: el número
// que se paga es el de cartera. Mismo acceso que el cobro por comercial.
app.get('/api/agt003/avancys/comisiones', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireCommercialBehaviorAccess(currentProfile);
    const mes = String(req.query.mes || '').trim();
    if (!/^\d{4}-\d{2}$/.test(mes)) { const error = new Error('Debe indicar el mes en formato AAAA-MM.'); error.status = 400; throw error; }
    res.set('Cache-Control', 'private, no-store');
    const database = requireDb();
    if (req.query.guardada === '1') {
      const guardado = await leerGuardado(database, `comisiones:${mes}`);
      if (guardado) return res.json(guardado);
    }
    const lector = crearLectorAvancys();
    if (!lector) return res.json({ mes, comerciales: [], motivo: 'Avancys no esta configurado en este ambiente.' });
    const leido = await lector.pagosDelMes({ mes });
    const filasTarifa = (await readQuoteRates(database) || []).filter(row => row.kind === 'vigilancia');
    const salarioMinimoDe = dia => normalizeGuardRates(ratesInEffect(filasTarifa, String(dia || '').slice(0, 10))?.params || DEFAULT_GUARD_RATES).smlmv;
    // Regla base 2026: la firma del contrato (archivo de contratos, migración 238), la lista de la tabla de Juan Carlos
    // Martínez (migración 239) y quién cobra con la tabla de licitaciones (su perfil del CRM es de licitaciones). Sin
    // alguna de las tablas, el cálculo sigue y lo que falta se dice.
    const tolerante = async consulta => { const { data, error } = await consulta; if (error && error.code !== '42P01') throw error; return data || []; };
    const contratos = await tolerante(database.from('psi_client_contracts').select('nit,fecha_inicio,fecha_ultima_renovacion'));
    const mitad = await tolerante(database.from('psi_commission_half_table_clients').select('nit'));
    const equivalencias = await tolerante(database.from('psi_avancys_salesperson_map').select('odoo_user_id,profile_id'));
    const perfilesLicitaciones = new Set((await tolerante(database.from('psi_sales_profiles').select('id,commercial_area').eq('commercial_area', 'licitacion_publica'))).map(fila => fila.id));
    const calculo = calcularComisiones({
      recaudos: leido.recaudos, facturas: leido.facturas, servicioMensual: leido.servicioMensual, salarioMinimoDe, mes,
      inicioContrato: Object.fromEntries(contratos.map(fila => [fila.nit, inicioDeComision(fila)]).filter(([, inicio]) => inicio)),
      primerServicio: leido.primerServicio || {}, primeraMonitoreo: leido.primeraMonitoreo || {}, ultimoAbono: leido.ultimoAbono || {},
      nitsTablaMitad: new Set(mitad.map(fila => fila.nit)),
      comercialesLicitaciones: new Set(equivalencias.filter(fila => perfilesLicitaciones.has(fila.profile_id)).map(fila => fila.odoo_user_id)),
    });
    const respuesta = { mes, ...calculo, tabla_mitad_cargada: mitad.length, contratos_cargados: contratos.length, recaudos: leido.recaudos.length, recortado: leido.recortado, as_of: leido.as_of, motivo: null, medido_en: new Date().toISOString() };
    await guardarTorre(database, `comisiones:${mes}`, respuesta);
    return res.json(respuesta);
  } catch (error) {
    if (error?.codigo) return res.json({ mes: String(req.query.mes || ''), comerciales: [], motivo: `Avancys no respondio: ${error.codigo}` });
    sendError(res, error, error?.status || 400);
  }
});

// Declarar si a un cliente se le provisiona el servicio del mes.
//
// Contabilidad lo explicó el 2026-10-29: sólo los clientes públicos se facturan mes vencido, así
// que su servicio de agosto se registra en agosto aunque la factura salga en septiembre. A los
// demás se les factura actualizado y no hay nada que provisionar.
//
// Avancys no distingue al cliente público —medido, sus etiquetas son ciclos de facturación— así
// que esto se declara, no se deduce. Y queda escrito quién lo declaró: de esta marca depende en
// qué mes cuenta la plata.
//
// Quitar no borra la fila: deja `activo = false`, para que quede el rastro de que alguien lo quitó.
app.put('/api/avancys/cliente-provision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const refNum = String(req.body?.avancys_ref_num || '').trim();
    if (!refNum) {
      const error = new Error('Debe indicar la identificacion del cliente en Avancys.');
      error.status = 400;
      throw error;
    }
    const activo = req.body?.activo !== false;
    const { error } = await database.from('psi_cliente_provision').upsert({
      avancys_ref_num: refNum,
      avancys_nombre: String(req.body?.avancys_nombre || '').trim() || null,
      activo,
      nota: String(req.body?.nota || '').trim() || null,
      marcado_por: currentProfile.id,
      marcado_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'avancys_ref_num' });
    if (error) {
      const fallo = new Error('No fue posible guardar la marca.');
      fallo.status = 500;
      throw fallo;
    }
    res.set('Cache-Control', 'private, no-store');
    return res.json({ avancys_ref_num: refNum, activo });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Confirmar que un cliente del CRM y uno de Avancys son el mismo.
//
// Lo guarda una persona, no un algoritmo de parecido: el sistema propone el candidato y alguien
// dice que sí. A partir de ahí el emparejamiento deja de ser aproximado.
//
// Pide permiso de edición, no de lectura: esto afirma algo sobre los datos de la empresa.
app.put('/api/avancys/cliente-enlace', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const clientId = String(req.body?.client_id || '').trim();
    const refNum = String(req.body?.avancys_ref_num || '').trim();
    if (!clientId || !refNum) {
      const error = new Error('Debe indicar el cliente del CRM y la identificacion de Avancys.');
      error.status = 400;
      throw error;
    }
    // Que el cliente exista de verdad: un enlace a un id inventado no vale nada.
    const { data: cliente } = await database.from('psi_sales_clients').select('id,company_name').eq('id', clientId).maybeSingle();
    if (!cliente) {
      const error = new Error('El cliente del CRM no existe.');
      error.status = 404;
      throw error;
    }
    const { error } = await database.from('psi_cliente_avancys').upsert({
      client_id: clientId,
      avancys_ref_num: refNum,
      avancys_nombre: String(req.body?.avancys_nombre || '').trim() || null,
      confirmado_por: currentProfile.id,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'client_id' });
    // 23505: ese cliente de Avancys ya está enlazado a OTRO cliente del CRM. Son dos registros del
    // CRM para el mismo cliente; eso se arregla allá, no duplicando el enlace.
    if (error) {
      const conflicto = new Error(error.code === '23505'
        ? 'Ese cliente de Avancys ya esta enlazado a otro cliente del CRM.'
        : 'No fue posible guardar el enlace.');
      conflicto.status = error.code === '23505' ? 409 : 500;
      throw conflicto;
    }
    // Cliente único (Juan, 2026-11-12): enlazado, el cliente lleva el nombre de Avancys. Si otro cliente del CRM ya
    // tiene ese nombre, son dos registros del mismo cliente: el enlace queda y se avisa, no se pisa al otro.
    const nombreAvancys = String(req.body?.avancys_nombre || '').trim();
    let nombre = cliente.company_name;
    let aviso = null;
    if (nombreAvancys && nombreAvancys !== cliente.company_name) {
      const { error: renombre } = await database.from('psi_sales_clients').update({ company_name: nombreAvancys, updated_at: new Date().toISOString() }).eq('id', clientId);
      if (!renombre) nombre = nombreAvancys;
      else aviso = renombre.code === '23505'
        ? `Quedó enlazado, pero otro cliente del CRM ya se llama "${nombreAvancys}": es un duplicado y hay que unificarlos.`
        : 'Quedó enlazado, pero no se pudo poner el nombre de Avancys.';
    }
    res.set('Cache-Control', 'private, no-store');
    return res.json({ client_id: clientId, avancys_ref_num: refNum, company_name: nombre, aviso });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Cliente único (Juan, 2026-11-12): "el cliente sea el de avancys en cualquier parte que este". Un cliente del CRM
// que ya es cliente (marcado así, o con un negocio ganado) tiene que estar enlazado a su registro de Avancys; sólo los
// prospectos viven sin enlace. Esta es la lista de trabajo: los que faltan, y para cada uno los candidatos de Avancys.
// Confirma una persona con PUT /api/avancys/cliente-enlace; el sistema sólo propone. El 2026-11-12 había 1 de 327.
app.get('/api/avancys/clientes-por-vincular', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    if (!veTodaLaCarteraComercial(currentProfile)) {
      const error = new Error('Sólo dirección y gerencia comercial vinculan clientes.');
      error.status = 403;
      throw error;
    }
    const database = requireDb();
    const [clientes, enlaces, ganadas] = await Promise.all([
      must(database.from('psi_sales_clients').select('id,company_name,customer_segment,quote_city').order('company_name', { ascending: true })),
      must(database.from('psi_cliente_avancys').select('client_id')),
      must(database.from('psi_sales_opportunities').select('client_id').eq('stage_code', 'aprobado')),
    ]);
    const enlazados = new Set((enlaces || []).map(fila => fila.client_id));
    const conGanada = new Set((ganadas || []).map(fila => fila.client_id).filter(Boolean));
    const pendientes = (clientes || [])
      .filter(cliente => !enlazados.has(cliente.id) && (cliente.customer_segment === 'cliente_actual' || conGanada.has(cliente.id)))
      .map(cliente => ({ ...cliente, negocio_ganado: conGanada.has(cliente.id) }));
    res.set('Cache-Control', 'private, no-store');
    return res.json({ pendientes, enlazados: enlazados.size, total_clientes: (clientes || []).length });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Candidatos de Avancys para un nombre. Nunca enlaza: sólo propone, y confirma una persona.
//
// Buscar por la primera palabra no servía (Juan, 2026-11-13: "no me esta presentando con quien vincularlos"): con
// "CONJUNTO MONTEVEDRA" se pedía "conjunto", Avancys devolvía los 25 primeros conjuntos en orden alfabético y Montevedra
// nunca entraba; y exigir todas las palabras descartaba "HADA INTERNATIONAL" para "Hada Internacional". Ahora se busca
// por cada palabra que distingue (sin "conjunto", "edificio", "hotel"…), se juntan los resultados y se ordenan por
// cuántas palabras coinciden; una palabra coincide también por su raíz (las 5 primeras letras).
const PALABRAS_GENERICAS = new Set(['conjunto', 'residencial', 'edificio', 'torre', 'torres', 'hotel', 'constructora', 'consorcio',
  'club', 'centro', 'comercial', 'sede', 'principal', 'parcelacion', 'liceo', 'colegio', 'clinica', 'hospital', 'empresa',
  'empresas', 'grupo', 'colombia', 'internacional', 'international', 'nacional', 'industrial', 'industriales', 'compania',
  'sociedad', 'asociacion', 'corporacion', 'fundacion', 'comite', 'unidad', 'planta', 'zona', 'cartago', 'pereira', 'manizales',
  'medellin', 'bogota', 'dosquebradas', 'cali', 'armenia', 'risaralda', 'caldas', 'antioquia', 'quindio', 'valle', 'cauca',
  'cundinamarca', 'tolima', 'huila', 'santander', 'boyaca', 'atlantico', 'bolivar', 'narino', 'meta', 'occidente', 'oriente',
  'norte', 'sur', 'eje', 'cafetero', 'servicios', 'inversiones', 'comercializadora', 'distribuidora', 'administracion', 'propiedad',
  'horizontal', 'copropiedad', 'agrupacion', 'urbanizacion', 'ciudadela', 'sucursal', 'almacen', 'oficina']);
function palabrasQueDistinguen(nombre) {
  const todas = String(nombre || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(palabra => palabra.length > 1 && !FORMAS_SOCIETARIAS.has(palabra));
  const propias = todas.filter(palabra => !PALABRAS_GENERICAS.has(palabra) && palabra.length >= 3);
  return { todas, propias: propias.length ? propias : todas.filter(palabra => palabra.length >= 3) };
}
const raiz = palabra => palabra.slice(0, 5);
app.get('/api/avancys/candidatos-enlace', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const consulta = String(req.query.q || '').trim();
    const lector = crearLectorAvancys();
    if (!lector) {
      const error = new Error('Avancys no está configurado.');
      error.status = 503;
      throw error;
    }
    const { todas, propias } = palabrasQueDistinguen(consulta);
    // Las más largas primero: suelen ser las que distinguen. Máximo tres consultas por cliente.
    const buscadas = [...new Set(propias)].sort((a, b) => b.length - a.length).slice(0, 3);
    if (!buscadas.length) return res.json({ candidatos: [] });
    const porNit = new Map();
    for (const palabra of buscadas) {
      const { clientes } = await lector.buscarClientes({ texto: palabra, limite: 25 });
      for (const cliente of clientes || []) {
        const nit = cliente.identificacion?.numero;
        if (!nit || porNit.has(nit)) continue;
        const suyas = palabrasQueDistinguen(cliente.nombre).todas;
        const coinciden = todas.filter(palabra => suyas.some(suya => suya === palabra || (palabra.length >= 5 && suya.startsWith(raiz(palabra)))));
        const propiasQueCoinciden = coinciden.filter(palabra => propias.includes(palabra)).length;
        // Juan, 2026-11-13: proponía cualquier empresa "de Risaralda". Con dos o más palabras propias, tienen que
        // coincidir al menos dos; con una sola, esa.
        if (propiasQueCoinciden < Math.min(2, propias.length)) continue;
        porNit.set(nit, { cliente, puntos: propiasQueCoinciden * 10 + coinciden.length });
      }
    }
    const candidatos = [...porNit.values()]
      .sort((a, b) => b.puntos - a.puntos || String(a.cliente.nombre).localeCompare(String(b.cliente.nombre)))
      .slice(0, 5)
      .map(({ cliente }) => ({ nombre: cliente.nombre, nit: cliente.identificacion.numero, departamento: cliente.departamento || null, atendido_por: cliente.atendido_por || null }));
    res.set('Cache-Control', 'private, no-store');
    return res.json({ candidatos });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// El bloqueo al ganar (etapa 3; Juan, 2026-11-04: "encienda sin probar"). Un negocio sólo se marca ganado con el
// formulario de cierre completo, porque ese formulario es lo que operaciones y facturación necesitan para montar los
// puestos y facturar. Lo consultan TODAS las puertas que llevan una oportunidad a `aprobado`: la decisión (botón
// "Decidir" y chat) y la edición de la ficha. El mensaje dice qué falta, no un "no se puede" a secas.
// Desde el 2026-11-09 está apagado por decisión de Juan (`CLOSURE_FORM_REQUIRED_TO_WIN`): las puertas siguen llamando
// aquí para que encenderlo otra vez sea cambiar una constante, no volver a cablear seis lugares.
async function requireClosureFormForWin(database, opportunityId) {
  if (!CLOSURE_FORM_REQUIRED_TO_WIN) return;
  const stored = await must(database.from('psi_sales_closure_forms').select(CLOSURE_FORM_SELECT).eq('opportunity_id', opportunityId).maybeSingle());
  const children = stored ? await closureFormChildren(database, stored.id) : { sites: [], posts: [] };
  const verdict = closureFormWinVerdict({ form: stored, sites: children.sites, posts: children.posts });
  if (verdict.ok) return;
  const error = new Error(verdict.message);
  error.status = 409;
  error.code = verdict.code;
  throw error;
}
// Crear una oportunidad ya ganada no se permite (Juan, 2026-11-04): el formulario de cierre sólo existe cuando la
// oportunidad existe, así que nacer ganada sería ganar sin formulario.
function rejectWinOnCreate(payload, isPublicTender) {
  if (!CLOSURE_FORM_REQUIRED_TO_WIN || isPublicTender || payload.stage_code !== 'aprobado') return;
  const error = new Error('Una oportunidad no se puede crear ya ganada: créela en otra etapa, llene el formulario de cierre y después márquela como ganada.');
  error.status = 400;
  error.code = 'AGT003_WIN_ON_CREATE';
  throw error;
}

// Guardar el formulario: la misma puerta para la pantalla y para el chat (etapa 3). Semántica de parche: la cabecera
// se mezcla con lo guardado, y las listas se reemplazan SÓLO si vienen en el cuerpo. Con `append` (el chat), los
// puestos y direcciones que llegan se AGREGAN a los guardados: dictar un puesto no puede borrar los que ya estaban.
async function saveClosureFormForProfile(database, currentProfile, id, body, { append = false } = {}) {
  const opportunity = await closureFormOpportunity(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
  const { form: patch, sites: cleanSites, posts: cleanPosts, avisos } = cleanClosureFormInput(body);
  const sendsSites = Array.isArray(body?.sites) && (!append || cleanSites.length > 0);
  const sendsPosts = Array.isArray(body?.posts) && (!append || cleanPosts.length > 0);
  const stored = await must(database.from('psi_sales_closure_forms').select(CLOSURE_FORM_SELECT).eq('opportunity_id', id).maybeSingle());
  const previous = stored ? await closureFormChildren(database, stored.id) : { sites: [], posts: [] };
  const base = stored || autofillClosureForm(opportunity);
  const merged = Object.fromEntries(CLOSURE_FORM_FIELD_KEYS.map(key => [key, Object.prototype.hasOwnProperty.call(patch, key) ? patch[key] : (base?.[key] ?? null)]));
  const renumber = list => list.map(({ id: _id, ...item }, index) => ({ ...item, position: index + 1 }));
  const sites = sendsSites ? (append ? renumber([...previous.sites, ...cleanSites]) : cleanSites) : previous.sites;
  const posts = sendsPosts ? (append ? renumber([...previous.posts, ...cleanPosts]) : cleanPosts) : previous.posts;
  const completeness = closureFormCompleteness({ form: merged, sites, posts });
  const now = new Date().toISOString();
  const row = {
    ...merged,
    opportunity_id: id,
    status: completeness.complete ? 'completo' : 'borrador',
    updated_by: currentProfile.id,
    updated_at: now,
    // Queda la primera vez que estuvo completo: si después se le quita un dato, no se borra ese hecho.
    completed_at: stored?.completed_at || (completeness.complete ? now : null),
    completed_by: stored?.completed_by || (completeness.complete ? currentProfile.id : null),
    ...(stored ? {} : { created_by: currentProfile.id }),
  };
  const saved = stored
    ? await must(database.from('psi_sales_closure_forms').update(row).eq('id', stored.id).select('id').single())
    : await must(database.from('psi_sales_closure_forms').insert(row).select('id').single());
  if (sendsSites) {
    await must(database.from('psi_sales_closure_form_sites').delete().eq('form_id', saved.id).select('id'));
    if (sites.length) await must(database.from('psi_sales_closure_form_sites').insert(sites.map(site => ({ ...site, form_id: saved.id }))).select('id'));
  }
  if (sendsPosts) {
    await must(database.from('psi_sales_closure_form_posts').delete().eq('form_id', saved.id).select('id'));
    if (posts.length) await must(database.from('psi_sales_closure_form_posts').insert(posts.map(post => ({ ...post, form_id: saved.id }))).select('id'));
  }
  const state = await closureFormState(database, opportunity);
  return avisos.length ? { ...state, avisos } : state;
}

app.get('/api/agt003/closure-form', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.opportunity_id || req.query.id || '');
    if (!id) { const error = new Error('Debe indicar la oportunidad.'); error.status = 400; throw error; }
    const opportunity = await closureFormOpportunity(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
    res.set('Cache-Control', 'private, no-store');
    res.json(await closureFormState(database, opportunity));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.put('/api/agt003/closure-form', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.opportunity_id || req.query.id || '');
    if (!id) { const error = new Error('Debe indicar la oportunidad.'); error.status = 400; throw error; }
    res.json(await saveClosureFormForProfile(database, currentProfile, id, req.body));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-003 — Chat de registro en Mi día (agt003.chat-registro; decisión del 2026-10-15). El comercial cuenta lo que hizo;
// Vig-IA propone cambios sobre SUS oportunidades y nada se guarda hasta que pulsa "Confirmar". Al confirmar se usan las
// mismas reglas del formulario y de la ficha (createOpportunityForProfile, updateOpportunityForProfile,
// addInteractionForProfile). Cupo propio de 100 mensajes al día para el equipo (configurable en IT → Agentes).
const CHAT_TURN_PUBLIC_FIELDS = 'id,user_text,status,reply_text,proposal,proposal_status,applied,decided_at,created_at,finished_at';
const CHAT_CLOSED_STAGES = new Set(['aprobado', 'descartado', 'perdido']);
const CHAT_FORM_KEYS = [
  'company_name', 'client_id', 'owner_id', 'stage_code', 'service_type_code', 'offer_value', 'expected_close_date', 'next_action_at',
  'quote_city', 'regional_nombre', 'sede', 'economic_sector', 'decision_maker_name', 'decision_maker_email', 'decision_maker_phone',
  'loss_reason_code', 'loss_notes', 'observaciones', 'commission_rate', 'customer_segment', ...CLIENT_PROFILE_FIELDS,
];
function chatError(message, status, code) { const error = new Error(message); error.status = status; if (code) error.code = code; return error; }
async function requireChatAccess(database, profile) {
  requireModuleAction(profile, 'opportunities');
  const assignments = await must(database.from('psi_profile_area_assignments').select('area_code,subarea_code').eq('profile_id', profile.id));
  const allowed = [{}, ...(assignments || [])].some(assignment => can(profile, ACTIONS.AI_COMMERCIAL_DRAFT_RUN, crmResource(profile.id, assignment)));
  if (!allowed) throw chatError('No tiene acceso al chat de Vig-IA.', 403);
}
async function chatTeamQuota() {
  const policy = capabilityPolicy({
    effective: await getEffectiveAgentConfiguration(AGT003_AGENT_ID),
    fallbackEffective: codeDefaultEffectiveConfiguration(AGT003_AGENT_ID),
    capability: AGT003_CHAT_CAPABILITY,
  });
  return policy?.quota?.team || { per: 'day', max: CHAT_REGISTRO_DEFAULT_DAILY_MAX, period_start: bogotaDayStartIso(new Date()) };
}
async function chatState(database, profile) {
  const teamQuota = await chatTeamQuota();
  const [turns, used] = await Promise.all([
    database.from('psi_agt003_chat_turns').select(CHAT_TURN_PUBLIC_FIELDS).eq('actor_id', profile.id).gte('created_at', bogotaDayStartIso(new Date())).order('created_at', { ascending: true }).limit(60),
    database.from('psi_agt003_chat_turns').select('id', { count: 'exact', head: true }).eq('status', 'completed').gte('created_at', teamQuota.period_start),
  ]);
  if (turns.error) { if (turns.error.code === '42P01') return { available: false, turns: [] }; throw turns.error; }
  if (used.error) throw used.error;
  return { available: isAgt003CopilotConfigured(process.env), turns: turns.data || [], used: used.count || 0, max: teamQuota.max };
}
// Oportunidades comerciales abiertas del propio comercial (más recientes primero), con los datos del perfil.
async function loadChatOpportunities(database, profile) {
  const rows = await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('owner_id', profile.id).order('updated_at', { ascending: false }).limit(400));
  const open = (rows || []).filter(row => row.service_type_code !== 'licitacion_publica' && !CHAT_CLOSED_STAGES.has(row.stage_code));
  return open.length ? attachCommercialMetadata(database, open) : [];
}
// Una propuesta vieja sin confirmar deja de ser confirmable cuando Vig-IA propone algo nuevo: el comercial veía dos
// tarjetas con "Confirmar" y podía guardar la vieja encima de la nueva. Queda como reemplazada, no como descartada por
// él. Nunca rompe el turno: si no se puede marcar, se avisa en el log y la tarjeta vieja sigue como estaba.
async function supersedeOlderChatProposals(database, { actorId, turnId, now = new Date() }) {
  try {
    const { data, error } = await database.from('psi_agt003_chat_turns').select('id,proposal,proposal_status')
      .eq('actor_id', actorId).eq('proposal_status', 'pendiente').neq('id', turnId).order('created_at', { ascending: true }).limit(60);
    if (error) throw error;
    const plan = planSupersededChatProposals(data, { turnId, now });
    for (const { id, patch } of plan) {
      const { error: patchError } = await database.from('psi_agt003_chat_turns').update(patch).eq('id', id).eq('proposal_status', 'pendiente');
      if (patchError) throw patchError;
    }
    return plan.length;
  } catch (error) {
    console.warn('agt003 chat: no se pudo reemplazar la propuesta anterior', { code: error?.code || null });
    return 0;
  }
}
async function chatCanCreate(database, profile) {
  if (profile.role !== 'comercial') return true;
  try { await requireNoPendingDecisions(database, profile.id); return true; }
  catch (error) { if (error?.code === 'CRM_PENDING_DECISIONS') return false; throw error; }
}
// Traduce las referencias a oportunidades reales, revisa duplicados y la regla de pendientes, y deja cada acción con su
// descripción para la tarjeta.
async function resolveChatProposal(database, { output, refs, services, canCreate }) {
  const serviceName = code => services.find(service => service.code === code)?.name || code;
  const avisos = [...output.avisos];
  const acciones = [];
  let clients = null;
  for (const action of output.acciones) {
    if (action.tipo === 'crear_oportunidad') {
      if (!canCreate) { avisos.push(`No incluí el cliente nuevo ${action.nueva.company_name}: primero decida sus pendientes en Mi día.`); continue; }
      clients ||= await must(database.from('psi_sales_clients').select('id,company_name'));
      const normalized = normalizeClientName(action.nueva.company_name);
      if (clients.some(client => normalizeClientName(client.company_name) === normalized)) {
        avisos.push(`${action.nueva.company_name} ya existe en el CRM, así que no lo creé de nuevo. Si es suyo, cuénteme sobre esa oportunidad; si es de otro comercial, hable con su gerente.`);
        continue;
      }
      const parecidos = typeaheadMatches(clients, action.nueva.company_name).map(client => client.company_name).slice(0, 3);
      const { cliente, lineas } = describeChatAction(action, { serviceName });
      acciones.push({ ...action, cliente, lineas, ...(parecidos.length ? { parecidos } : {}) });
      continue;
    }
    const target = refs.get(action.ref);
    if (!target) continue;
    const { ref, ...rest } = action;
    void ref;
    const { lineas } = describeChatAction(action, { labelFor: () => target.label });
    acciones.push({ ...rest, opportunity_id: target.id, cliente: target.city ? `${target.label} · ${target.city}` : target.label, lineas });
  }
  return { acciones, avisos };
}
async function applyChatAction(database, profile, action) {
  if (action.tipo === 'registrar_seguimiento') {
    await addInteractionForProfile(database, profile, action.opportunity_id, { notes: action.nota, occurred_at: chatDayToIso(action.fecha), interaction_type: action.canal });
    return { opportunity_id: action.opportunity_id };
  }
  if (action.tipo === 'proximo_seguimiento') {
    await ensureOpportunityAccess(database, action.opportunity_id, profile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    // Agendar un contacto reactiva una oportunidad congelada (Juan, 2026-11-25: «active la oportunidad y
    // agéndeme una llamada»): congelada no sale en Mi día, y la llamada se perdía. Queda la constancia en la auditoría.
    const { data: current } = await database.from('psi_sales_opportunities').select('frozen_until').eq('id', action.opportunity_id).maybeSingle();
    const patch = { next_action_at: chatDayToIso(action.fecha) };
    const wasFrozen = isFrozen(current);
    if (wasFrozen) Object.assign(patch, { frozen_until: null, frozen_reason: null, frozen_at: null, frozen_by: null });
    await must(database.from('psi_sales_opportunities').update(patch).eq('id', action.opportunity_id).select('id').single());
    if (wasFrozen) {
      const { error } = await database.from('psi_sales_opportunity_audit_logs').insert({ opportunity_id: action.opportunity_id, changed_by: profile.id, field_name: 'frozen_until', old_value: String(current.frozen_until), new_value: null, notes: 'Reactivada desde el chat de Vig-IA al agendar un contacto' });
      if (error) console.error('No se pudo registrar la reactivación en la auditoría', error);
      // La reactivación queda también en la historia del cliente, como el congelamiento (cambio_estado). Sin esta nota,
      // Vig-IA leía «Congelada hasta …» como lo último que pasó y le ofrecía al cliente esperar hasta esa fecha
      // (Juan, 2026-11-25).
      const nota = `Reactivada: próxima gestión el ${String(action.fecha).slice(0, 10).split('-').reverse().join('/')}.`;
      const { error: historia } = await database.from('psi_sales_interactions').insert({ opportunity_id: action.opportunity_id, created_by: profile.id, interaction_type: 'cambio_estado', notes: nota, occurred_at: new Date().toISOString() });
      if (historia) console.error('No se pudo registrar la reactivación en la historia', historia);
    }
    return { opportunity_id: action.opportunity_id, ...(wasFrozen ? { reactivated: true } : {}) };
  }
  if (action.tipo === 'actualizar_datos') {
    const current = await loadLeadAnalysisOpportunity(database, action.opportunity_id);
    const body = Object.fromEntries(CHAT_FORM_KEYS.map(key => [key, current[key] ?? (key === 'current_security_provider_none' ? false : '')]));
    Object.assign(body, action.datos);
    if (action.datos.current_security_provider) body.current_security_provider_none = false;
    await updateOpportunityForProfile(database, profile, action.opportunity_id, body);
    return { opportunity_id: action.opportunity_id };
  }
  if (action.tipo === 'mover_etapa') {
    // El chat sólo propone; aquí se aplica por la MISMA puerta que el botón "Decidir" de la ficha, incluidas la nota
    // obligatoria, la próxima gestión de una etapa que no cierra y el competidor opcional de la pérdida.
    const body = action.decision === 'avanzar'
      ? { decision: 'advance', stage_code: action.etapa, notes: action.nota, next_action_at: chatDayToIso(action.proxima_fecha) || null }
      : { decision: 'lose', loss_reason_code: action.motivo, notes: action.nota, ...(action.competidor ? { competitor_name: action.competidor } : {}) };
    await recordOpportunityDecision(database, profile, action.opportunity_id, body);
    return { opportunity_id: action.opportunity_id };
  }
  if (action.tipo === 'formulario_cierre') {
    // La misma puerta que la pantalla del formulario, con los puestos y direcciones dictados agregados a los que había.
    await saveClosureFormForProfile(database, profile, action.opportunity_id, { form: action.formulario || {}, posts: action.puestos || [], sites: action.sedes || [] }, { append: true });
    return { opportunity_id: action.opportunity_id };
  }
  if (action.tipo === 'crear_oportunidad') {
    const created = await createOpportunityForProfile(database, profile, {
      ...action.nueva, owner_id: profile.id, stage_code: 'prospecto', customer_segment: 'cliente_nuevo', offer_value: 0,
      next_action_at: chatDayToIso(action.proxima_fecha) || null,
    });
    if (action.nota) await addInteractionForProfile(database, profile, created.id, { notes: action.nota, occurred_at: chatDayToIso(action.fecha), interaction_type: action.canal || 'nota' });
    return { opportunity_id: created.id };
  }
  throw chatError('Acción no reconocida.', 400);
}

app.get('/api/agt003/chat', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireChatAccess(database, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    res.json(await chatState(database, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/agt003/chat', async (req, res) => {
  let turnId = null;
  let database = null;
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    database = requireDb();
    await requireChatAccess(database, currentProfile);
    const mensaje = typeof req.body?.mensaje === 'string' ? req.body.mensaje.trim() : '';
    if (!mensaje) throw chatError('Escriba un mensaje.', 400);
    if (mensaje.length > CHAT_MESSAGE_MAX_CHARS) throw chatError(`El mensaje es muy largo (máximo ${CHAT_MESSAGE_MAX_CHARS} caracteres). Divídalo en dos.`, 400);
    if (!isAgt003CopilotConfigured(process.env)) throw chatError('Vig-IA no está disponible en este momento.', 503);
    const policy = await resolveAgt003CapabilityPolicy(database, AGT003_CHAT_CAPABILITY, currentProfile);
    if (!policy) throw new Error('No se pudo leer la configuración de Vig-IA.');
    if (!policy.enabled) {
      await recordModelRejection({ capability: AGT003_CHAT_CAPABILITY, model: policy.model, failureCode: AGT003_CAPABILITY_DISABLED_CODE, correlationId: randomUUID() });
      throw chatError(AGT003_CAPABILITY_DISABLED_MESSAGE, 503, AGT003_CAPABILITY_DISABLED_CODE);
    }
    const claim = await claimChatTurn(database, { actorId: currentProfile.id, userText: mensaje, quota: policy.quota });
    if (claim?.status === 'in_progress') throw chatError('Vig-IA todavía está respondiendo su mensaje anterior. Espere un momento.', 409);
    if (claim?.status === 'quota') {
      const personal = claim.scope === 'actor';
      const code = personal ? 'AGT003_CHAT_PERSONAL_QUOTA' : 'AGT003_CHAT_QUOTA';
      await recordModelRejection({ capability: AGT003_CHAT_CAPABILITY, model: policy.model, failureCode: code, correlationId: randomUUID() });
      throw chatError(chatQuotaMessage(personal ? 'actor' : 'team', claim.used, claim.max), 429, code);
    }
    if (claim?.status !== 'claimed' || !claim.id) throw new Error('No se pudo reservar el mensaje.');
    turnId = claim.id;
    const today = bogotaDay(new Date());
    const [opportunities, services, stages, lossReasons, competitors, history, canCreate] = await Promise.all([
      loadChatOpportunities(database, currentProfile),
      must(database.from('psi_sales_service_types').select('code,name').eq('active', true).order('name')),
      // Las etapas, los motivos y los competidores salen de la base en cada turno: el chat no puede proponer un valor
      // que no exista, y un motivo que se desactive deja de ofrecerse sin tocar código.
      must(database.from('psi_sales_pipeline_stages').select('code,name,stage_order,is_terminal').order('stage_order')),
      must(database.from('psi_sales_loss_reasons').select('code,name').eq('active', true).order('name')),
      must(database.from('psi_sales_competitors').select('name').order('name').limit(60)),
      must(database.from('psi_agt003_chat_turns').select('user_text,reply_text,proposal_status').eq('actor_id', currentProfile.id).eq('status', 'completed').gte('created_at', bogotaDayStartIso(new Date())).order('created_at', { ascending: false }).limit(CHAT_HISTORY_TURNS)),
      chatCanCreate(database, currentProfile),
    ]);
    const { refs, rows } = assignChatRefs(opportunities);
    const commercialServices = (services || []).filter(service => service.code !== 'licitacion_publica');
    const input = buildChatInput({ today, comercial: currentProfile.full_name, canCreate, rows, services: commercialServices, stages: stages || [], lossReasons: lossReasons || [], competitors: competitors || [], history: [...(history || [])].reverse(), mensaje });
    let result;
    try {
      result = await runChatTurn({ input, refs, today, serviceCodes: commercialServices.map(service => service.code), stages: stages || [], lossReasons: lossReasons || [], idempotencyKey: turnId, environment: process.env, model: policy.model });
    } catch (runError) {
      await database.from('psi_agt003_chat_turns').update({ status: 'failed', failure_code: String(runError?.code || 'AGT003_CHAT_FAILED').toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 96), finished_at: new Date().toISOString() }).eq('id', turnId);
      turnId = null;
      const category = classifyAgt003ModelFailure(runError) || AGT003_MODEL_FAILURE.MODEL_ERROR;
      throw chatError(`${agt003ModelFailureMessage(category, 'chat')} No se descontó de su cupo.`, category === AGT003_MODEL_FAILURE.MODEL_ERROR ? 502 : 503);
    }
    const proposal = await resolveChatProposal(database, { output: result.output, refs, services: commercialServices, canCreate });
    const hasProposal = proposal.acciones.length > 0 || proposal.avisos.length > 0;
    const { error: finishError } = await database.from('psi_agt003_chat_turns').update({
      status: 'completed', reply_text: result.output.respuesta.slice(0, 2000), proposal: hasProposal ? proposal : null,
      proposal_status: proposal.acciones.length ? 'pendiente' : null, model: result.model,
      input_tokens: result.usage.input_tokens, output_tokens: result.usage.output_tokens, finished_at: new Date().toISOString(),
    }).eq('id', turnId);
    if (finishError) throw finishError;
    if (proposal.acciones.length) await supersedeOlderChatProposals(database, { actorId: currentProfile.id, turnId });
    turnId = null;
    res.status(201).json(await chatState(database, currentProfile));
  } catch (error) {
    if (turnId && database) {
      try { await database.from('psi_agt003_chat_turns').update({ status: 'failed', failure_code: 'AGT003_CHAT_INTERNAL', finished_at: new Date().toISOString() }).eq('id', turnId); } catch { /* best effort */ }
    }
    if (!error?.status) {
      console.error(error);
      return res.status(503).json({ error: 'Vig-IA no pudo responder por ahora. Intente de nuevo en unos minutos.' });
    }
    sendError(res, error, error.status);
  }
});
// "Confirmar": aplica la propuesta con las reglas del CRM. Una propuesta se aplica una sola vez (paso atómico
// pendiente → aplicando). Si ninguna acción se pudo guardar, vuelve a quedar pendiente con el motivo.
app.post('/api/agt003/chat/confirm', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireChatAccess(database, currentProfile);
    const turnId = String(req.body?.turn_id || '');
    if (!turnId) throw chatError('Solicitud inválida.', 400);
    const { data: claimed, error: claimError } = await database.from('psi_agt003_chat_turns').update({ proposal_status: 'aplicando' })
      .eq('id', turnId).eq('actor_id', currentProfile.id).eq('proposal_status', 'pendiente').select('id,proposal').maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) {
      const { data: current } = await database.from('psi_agt003_chat_turns').select('proposal').eq('id', turnId).eq('actor_id', currentProfile.id).maybeSingle();
      throw chatError(current?.proposal?.[CHAT_SUPERSEDED_BY_KEY]
        ? 'Esta propuesta quedó reemplazada por lo que contó después. Confirme la tarjeta más reciente.'
        : 'Esta propuesta ya fue confirmada o descartada.', 409);
    }
    const applied = [];
    // La próxima gestión se guarda ANTES del seguimiento: desde F4 un seguimiento sobre una oportunidad abierta exige
    // fecha futura, y la propuesta del chat trae las dos cosas como acciones separadas. El índice original se conserva
    // porque la tarjeta muestra el resultado por índice.
    const chatActionsInOrder = [...(claimed.proposal?.acciones || []).entries()]
      .sort(([, a], [, b]) => Number(b?.tipo === 'proximo_seguimiento') - Number(a?.tipo === 'proximo_seguimiento'));
    for (const [index, action] of chatActionsInOrder) {
      try {
        applied.push({ index, ok: true, ...(await applyChatAction(database, currentProfile, action)) });
      } catch (error) {
        if (!error?.status) console.error(error);
        applied.push({ index, ok: false, error: error?.status ? String(error.message || 'No se pudo guardar.').slice(0, 300) : 'No se pudo guardar este cambio.' });
      }
    }
    const anyOk = applied.some(item => item.ok);
    const { error: finishError } = await database.from('psi_agt003_chat_turns').update({
      proposal_status: anyOk ? 'confirmada' : 'pendiente', applied, decided_at: anyOk ? new Date().toISOString() : null,
    }).eq('id', turnId);
    if (finishError) throw finishError;
    res.json(await chatState(database, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// F12 con IA (Juan, 2026-10-22): el bloque "qué quedó pendiente y qué proponer" del brief. Lee SÓLO las notas de esa
// oportunidad y no guarda el resultado: la fila de `psi_agt003_brief_runs` existe para contar el cupo, nada más.
app.post('/api/agt003/meeting-brief', async (req, res) => {
  let runId = null;
  let database = null;
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    database = requireDb();
    await requireChatAccess(database, currentProfile);
    const id = String(req.query.id || '');
    if (!id) throw chatError('Falta la oportunidad.', 400);
    const access = await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
    if (access.service_type_code === 'licitacion_publica') throw chatError('El brief es sólo para oportunidades comerciales.', 400);
    if (!isAgt003CopilotConfigured(process.env)) throw chatError('Vig-IA no está disponible en este momento.', 503);
    const policy = await resolveAgt003CapabilityPolicy(database, AGT003_BRIEF_CAPABILITY, currentProfile);
    if (!policy) throw new Error('No se pudo leer la configuración de Vig-IA.');
    if (!policy.enabled) {
      await recordModelRejection({ capability: AGT003_BRIEF_CAPABILITY, model: policy.model, failureCode: AGT003_CAPABILITY_DISABLED_CODE, correlationId: randomUUID() });
      throw chatError(AGT003_CAPABILITY_DISABLED_MESSAGE, 503, AGT003_CAPABILITY_DISABLED_CODE);
    }
    const claim = await claimBriefRun(database, { actorId: currentProfile.id, opportunityId: id, quota: policy.quota });
    if (claim?.status === 'in_progress') throw chatError('Ya hay un resumen preparándose. Espere un momento.', 409);
    if (claim?.status === 'quota') {
      const personal = claim.scope === 'actor';
      const code = personal ? 'AGT003_BRIEF_PERSONAL_QUOTA' : 'AGT003_BRIEF_QUOTA';
      await recordModelRejection({ capability: AGT003_BRIEF_CAPABILITY, model: policy.model, failureCode: code, correlationId: randomUUID() });
      throw chatError(briefQuotaMessage(personal ? 'actor' : 'team', claim.used, claim.max), 429, code);
    }
    if (claim?.status !== 'claimed' || !claim.id) throw new Error('No se pudo reservar el resumen.');
    runId = claim.id;
    const [opportunity, interactions] = await Promise.all([
      loadLeadAnalysisOpportunity(database, id),
      must(database.from('psi_sales_interactions').select('interaction_type,notes,occurred_at').eq('opportunity_id', id).order('occurred_at', { ascending: false }).limit(30)),
    ]);
    const input = buildBriefInput({
      cliente: opportunity.company_name, etapa: opportunity.stage_name, servicio: opportunity.service_type_name,
      hoy: bogotaDay(new Date()), interactions: interactions || [],
    });
    let result;
    try {
      result = await runBriefSummary({ input, idempotencyKey: runId, environment: process.env, model: policy.model });
    } catch (runError) {
      await database.from('psi_agt003_brief_runs').update({ status: 'failed', failure_code: String(runError?.code || 'AGT003_BRIEF_FAILED').toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 96), finished_at: new Date().toISOString() }).eq('id', runId);
      runId = null;
      const category = classifyAgt003ModelFailure(runError) || AGT003_MODEL_FAILURE.MODEL_ERROR;
      throw chatError(`${agt003ModelFailureMessage(category, 'brief')} No se descontó de su cupo.`, category === AGT003_MODEL_FAILURE.MODEL_ERROR ? 502 : 503);
    }
    const { error: finishError } = await database.from('psi_agt003_brief_runs').update({
      status: 'completed', model: result.model, input_tokens: result.usage.input_tokens, output_tokens: result.usage.output_tokens, finished_at: new Date().toISOString(),
    }).eq('id', runId);
    if (finishError) throw finishError;
    runId = null;
    res.json({ ...result.output, prepared_at: new Date().toISOString(), notes_used: input.notas.length });
  } catch (error) {
    if (runId && database) {
      try { await database.from('psi_agt003_brief_runs').update({ status: 'failed', failure_code: 'AGT003_BRIEF_INTERNAL', finished_at: new Date().toISOString() }).eq('id', runId); } catch { /* best effort */ }
    }
    if (!error?.status) {
      console.error(error);
      return res.status(503).json({ error: 'Vig-IA no pudo preparar el resumen por ahora. Intente de nuevo en unos minutos.' });
    }
    sendError(res, error, error.status);
  }
});

app.post('/api/agt003/chat/discard', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireChatAccess(database, currentProfile);
    const turnId = String(req.body?.turn_id || '');
    if (!turnId) throw chatError('Solicitud inválida.', 400);
    const { error } = await database.from('psi_agt003_chat_turns').update({ proposal_status: 'descartada', decided_at: new Date().toISOString() })
      .eq('id', turnId).eq('actor_id', currentProfile.id).eq('proposal_status', 'pendiente');
    if (error) throw error;
    res.json(await chatState(database, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Último ingreso al CRM: una marca por día de Bogotá vía psi_touch_profile_last_seen (migración 111). Se dispara sin
// esperar y nunca rompe el bootstrap; el Map evita repetir la llamada en el mismo proceso durante el día. No se usa
// auth.users.last_sign_in_at porque las sesiones persisten y ese dato queda viejo.
const lastSeenTouchedDayByProfile = new Map();
export function touchProfileLastSeen(database, profileId, now = new Date()) {
  const day = bogotaDay(now);
  if (!database || !profileId || !day || lastSeenTouchedDayByProfile.get(profileId) === day) return false;
  lastSeenTouchedDayByProfile.set(profileId, day);
  Promise.resolve()
    .then(() => database.rpc('psi_touch_profile_last_seen', { p_profile_id: profileId }))
    .then(result => { if (result?.error) console.warn('psi_touch_profile_last_seen falló', { code: result.error.code || null }); })
    .catch(error => console.warn('psi_touch_profile_last_seen falló', { code: error?.code || null }));
  return true;
}
export function __resetLastSeenTouchesForTests() { lastSeenTouchedDayByProfile.clear(); }

// Inicio de sesión común (ensayo, 26-nov): la pantalla de entrada pregunta si puede ofrecer «Entrar con la cuenta de
// SecurityOps». Solo responde habilitado donde están las dos variables (Cloud Run); en Vercel responde apagado.
// La llave es la llave pública de navegador de Firebase de SecurityOps (restringida por dirección y por API).
// Constancia en el servidor de que alguien activó el código de 6 dígitos desde el SIIO (la inscripción ocurre entre el
// navegador y Google). Solo con una sesión válida del directorio; no recibe ni guarda ningún secreto.
app.post('/api/acceso/codigo-activado', async (req, res) => {
  try {
    const projectId = firebaseLoginProjectId(process.env);
    const token = getBearerToken(req);
    if (!projectId || !token || !isFirebaseIdTokenFor(token, projectId)) return res.status(204).end();
    const identity = await verifyFirebaseIdToken(token, { projectId });
    console.info('siio_codigo_activado', { cuenta: `firebase:${identity.uid}`, correo: identity.email });
    res.status(204).end();
  } catch { res.status(204).end(); }
});
app.get('/api/acceso/securityops', (_req, res) => {
  const projectId = firebaseLoginProjectId(process.env);
  const apiKey = typeof process.env.SIIO_FIREBASE_LOGIN_API_KEY === 'string' ? process.env.SIIO_FIREBASE_LOGIN_API_KEY.trim() : '';
  res.set('Cache-Control', 'no-store');
  // modo «directorio» = cambio definitivo (la entrada normal usa el directorio común); «ensayo» = enlace aparte.
  res.json(projectId && apiKey ? { enabled: true, projectId, apiKey, modo: loginDirectorioActivo(process.env) ? 'directorio' : 'ensayo' } : { enabled: false });
});
app.get('/api/bootstrap', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    touchProfileLastSeen(database, currentProfile.id);
    const [summary, opportunities, profiles, profileAssignments, stages, services, lossReasons, competitors, topClosing, monthlyKpis, goals] = await Promise.all([
      must(database.from('v_psi_sales_pipeline_summary').select('*').order('stage_order')),
      must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).order('updated_at', { ascending: false }).limit(1000)),
      must(database.from('psi_sales_profiles').select(BOOTSTRAP_PROFILE_SELECT).eq('active', true).order('full_name')),
      must(database.from('psi_profile_area_assignments').select('profile_id,area_code,subarea_code')),
      must(database.from('psi_sales_pipeline_stages').select('*').order('stage_order')),
      must(database.from('psi_sales_service_types').select('*').eq('active', true).order('name')),
      must(database.from('psi_sales_loss_reasons').select('*').eq('active', true).order('name')),
      must(database.from('psi_sales_competitors').select('id,name').eq('active', true).order('name')),
      must(database.from('v_psi_sales_top3_closing').select(opportunitySelect).order('owner_name')),
      must(database.from('v_psi_sales_kpis_by_commercial_month').select('*').order('period_month', { ascending: false }).limit(80)),
      must(database.from('psi_sales_goals').select('*').order('period_month', { ascending: false }).limit(500)),
    ]);
    const enrichedOpportunities = await attachCommercialMetadata(database, opportunities);
    const enrichedTopClosing = await attachCommercialMetadata(database, topClosing);
    const totals = enrichedOpportunities.reduce((acc, o) => {
      acc.count += 1;
      acc.pipeline += Number(o.offer_value || 0);
      acc.weighted += Number(o.weighted_pipeline_value || 0);
      if (o.stage_code === 'aprobado') acc.approved += Number(o.offer_value || 0);
      return acc;
    }, { count: 0, pipeline: 0, weighted: 0, approved: 0 });
    const decisionsToday = currentProfile.role === 'comercial' ? await countDecisionsToday(database, currentProfile.id) : 0;
    const leadAnalysesToday = await listLeadAnalysesToday(database, currentProfile.id);
    res.json({ ...filterBootstrapForProfile({ summary, opportunities: enrichedOpportunities, profiles, profileAssignments, stages, services, lossReasons, competitors, topClosing: enrichedTopClosing, monthlyKpis, goals, totals }, currentProfile), decisionsToday, leadAnalysesToday });
  } catch (error) { sendAuthError(res, error); }
});
app.all('/api/bootstrap', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.get('/api/opportunities/:id', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = req.params.id;
    await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
    const opportunity = await attachCommercialMetadata(database, await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('id', id).single()));
    const tenderSource = opportunity.service_type_code === 'licitacion_publica'
      ? await must(database.from('psi_public_tenders').select('url').eq('converted_opportunity_id', id).maybeSingle())
      : null;
    opportunity.source_url = tenderSource?.url || getTenderSourceUrlFromOpportunity(opportunity) || null;
    const interactions = await must(database.from('psi_sales_interactions').select('*, psi_sales_profiles(full_name)').eq('opportunity_id', id).order('occurred_at', { ascending: false }));
    res.json({ opportunity, interactions });
  } catch (error) { sendAuthError(res, error); }
});


const TENDER_PIPELINE_VERSION = 'v1';
const tenderDocumentBucket = 'tender-documents';
const RUP_MAX_BYTES = 50 * 1024 * 1024;
const tenderDocumentTypes = ['pliego','estudios_previos','anexo_tecnico','adenda','formatos','otro'];
// Vigencia de la capacidad de descarga documental: lo justo para que el navegador
// siga el 302 recién emitido. No se persiste, no se reutiliza y no viaja jamás en
// un listado del expediente.
const TENDER_DOCUMENT_DOWNLOAD_TTL_SECONDS = 120;
const TENDER_QUESTION_RESPONSE_ATTACHMENT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
];
const TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;
const TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_COUNT = 8;
const TENDER_QUESTION_RESPONSE_ATTACHMENT_DOWNLOAD_TTL_SECONDS = 300;
const TENDER_QUESTION_RESPONSE_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TENDER_QUESTION_RESPONSE_SHA256_PATTERN = /^[0-9a-f]{64}$/;
function isValidUuid(value) { return TENDER_QUESTION_RESPONSE_UUID_PATTERN.test(String(value || '')); }
function tenderQuestionResponseAttachmentPhysicalPath(opportunityId, responseId, uniqueName) {
  return `${opportunityId}/question-responses/${responseId}/${uniqueName}`;
}
function tenderQuestionResponseAttachmentStoragePath(opportunityId, responseId, uniqueName) {
  return `${tenderDocumentBucket}/${tenderQuestionResponseAttachmentPhysicalPath(opportunityId, responseId, uniqueName)}`;
}
function tenderQuestionResponseAttachmentBucketRelativePath(storagePath) {
  const prefix = `${tenderDocumentBucket}/`;
  return storagePath.startsWith(prefix) ? storagePath.slice(prefix.length) : storagePath;
}
const TENDER_QUESTION_RESPONSE_TICKET_TTL_MS = 30 * 60 * 1000;
function signTenderQuestionResponseTicket({ opportunityId, responseId, profileId, expiresAt }) {
  return createHmac('sha256', serviceKey).update(`${opportunityId}:${responseId}:${profileId}:${expiresAt}`).digest('hex');
}
function mintTenderQuestionResponseTicket({ opportunityId, responseId, profileId }) {
  const expiresAt = Date.now() + TENDER_QUESTION_RESPONSE_TICKET_TTL_MS;
  return `${expiresAt}.${signTenderQuestionResponseTicket({ opportunityId, responseId, profileId, expiresAt })}`;
}
function verifyTenderQuestionResponseTicket(ticket, { opportunityId, responseId, profileId }) {
  const raw = String(ticket || '');
  const separatorIndex = raw.indexOf('.');
  if (separatorIndex <= 0) return false;
  const expiresAt = Number(raw.slice(0, separatorIndex));
  const signature = raw.slice(separatorIndex + 1);
  if (!Number.isFinite(expiresAt) || !signature) return false;
  if (Date.now() > expiresAt) return false;
  const expected = Buffer.from(signTenderQuestionResponseTicket({ opportunityId, responseId, profileId, expiresAt }), 'hex');
  const provided = Buffer.from(signature, 'hex');
  if (!expected.length || expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}
function requireTenderQuestionResponseTicket(ticket, context) {
  if (!verifyTenderQuestionResponseTicket(ticket, context)) {
    const error = new Error('El ticket de la respuesta no es válido o expiró.');
    error.status = 403;
    throw error;
  }
}
function requireHumanTenderIdentity(profile) {
  if (profile?.identity_type != null && profile?.identity_type !== 'human') {
    const error = new Error('Las respuestas humanas de licitaciones no están disponibles para esta identidad.');
    error.status = 403;
    throw error;
  }
}
async function verifyTenderQuestionResponseAttachmentContent(database, attachment) {
  const bucketRelativePath = tenderQuestionResponseAttachmentBucketRelativePath(attachment.storage_path);
  const { data, error } = await database.storage.from(tenderDocumentBucket).download(bucketRelativePath);
  if (error) throw clientInputError(`No se pudo verificar el adjunto ${attachment.name}.`);
  const buffer = Buffer.from(await data.arrayBuffer());
  if (buffer.length !== attachment.size_bytes) throw clientInputError(`El tamaño del adjunto ${attachment.name} no coincide con el archivo cargado.`);
  const actualHash = createHash('sha256').update(buffer).digest('hex');
  if (actualHash !== attachment.content_hash) throw clientInputError(`El contenido del adjunto ${attachment.name} no coincide con el archivo cargado.`);
  const actualMimeType = String(data.type || '').split(';')[0].trim().toLowerCase();
  if (actualMimeType && actualMimeType !== attachment.mime_type) throw clientInputError(`El tipo de archivo del adjunto ${attachment.name} no coincide con el archivo cargado.`);
  return { ...attachment, content_hash: actualHash };
}
function parseInteractionJson(notes) {
  try { return JSON.parse(notes || '{}'); } catch { return null; }
}
const RESERVED_TENDER_INTERACTION_KINDS = new Set([
  'tender_document_upload', 'tender_document_analysis', 'tender_document_import_error',
  'tender_document_clarification', 'tender_offer_preparation',
]);
function assertPublicInteractionPayload(notes) {
  const payload = typeof notes === 'string' ? parseInteractionJson(notes) : notes;
  if (payload?.kind && RESERVED_TENDER_INTERACTION_KINDS.has(payload.kind)) {
    const error = new Error('Este tipo de evento solo puede crearse por la ruta interna autorizada.');
    error.status = 403;
    throw error;
  }
}
function preparePublicInteractionNotes(notes) {
  assertPublicInteractionPayload(notes);
  const preparedNotes = typeof notes === 'object' && notes !== null ? JSON.stringify(notes) : String(notes || '');
  const normalizedNotes = preparedNotes.trim();
  if (!normalizedNotes) throw new Error('La nota del seguimiento es obligatoria.');
  return normalizedNotes;
}
function normalizeDocumentType(value, filename = '') {
  if (tenderDocumentTypes.includes(value)) return value;
  const name = normTenderText(filename);
  if (name.includes('adenda')) return 'adenda';
  if (name.includes('estudio')) return 'estudios_previos';
  if (name.includes('anexo') || name.includes('tecnico')) return 'anexo_tecnico';
  if (name.includes('formato') || name.endsWith('.zip')) return 'formatos';
  if (name.includes('pliego')) return 'pliego';
  return 'otro';
}
function cleanFileName(name) { return String(name || 'documento').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 140); }
async function ensureTenderBucket(database) {
  const existing = await database.storage.getBucket(tenderDocumentBucket);
  if (!existing.error) {
    const currentLimit = Number(existing.data?.file_size_limit ?? existing.data?.fileSizeLimit);
    if (!Number.isFinite(currentLimit) || currentLimit <= 0 || currentLimit !== RUP_MAX_BYTES || existing.data?.public !== false) {
      const { error: updateError } = await database.storage.updateBucket(tenderDocumentBucket, { public: false, fileSizeLimit: RUP_MAX_BYTES });
      if (updateError) throw updateError;
    }
    return;
  }
  const { error } = await database.storage.createBucket(tenderDocumentBucket, { public: false, fileSizeLimit: RUP_MAX_BYTES });
  if (error && !String(error.message || '').toLowerCase().includes('already')) throw error;
}
async function extractTypedTextFromTenderFile(buffer, filename, mime = '') {
  return extractTenderDocumentText(buffer, filename, mime);
}
// Legacy interaction uploads still carry a plain string until they receive a
// governed document-version identity. Official/versioned documents retain the
// typed result and persist it through migration 065 below.
async function extractTextFromTenderFile(buffer, filename, mime = '') {
  const result = await extractTypedTextFromTenderFile(buffer, filename, mime);
  return resolveLegacyExtractedText(result, filename);
}
function tenderDocumentExtractionRelationMissing(response) {
  const code = String(response?.error?.code || '');
  const message = String(response?.error?.message || '');
  return Number(response?.status) === 404
    || ['42P01', 'PGRST205'].includes(code)
    || (/psi_tender_document_extractions/i.test(message) && /does not exist|could not find|schema cache/i.test(message));
}
async function loadTenderDocumentExtractionRows(database, documentVersionIds) {
  if (!documentVersionIds.length) return { available: true, rows: [] };
  const response = await database.from('psi_tender_document_extractions')
    .select('id,document_version_id,extractor_version,status,parser,extracted_text,text_hash,char_count,text_byte_count,gap_reason,created_at')
    .in('document_version_id', documentVersionIds)
    .order('created_at', { ascending: false });
  if (response.error) {
    if (tenderDocumentExtractionRelationMissing(response)) return { available: false, rows: [] };
    throw response.error;
  }
  return { available: true, rows: response.data || [] };
}
async function recordTenderDocumentExtraction(database, extraction, { opportunityId, tenderId, documentVersionId, actorId }) {
  const response = await database.rpc('psi_record_tender_document_extraction', buildTenderDocumentExtractionRpcParams(extraction, {
    opportunityId, tenderId, documentVersionId, actorId,
  }));
  if (response.error) throw response.error;
  return response.data;
}
function tenderProfileSearchText(companyProfile = {}) {
  return normTenderText(Object.entries(companyProfile || {}).filter(([key]) => !['id','updated_by','updated_at','singleton_key'].includes(key)).map(([, value]) => Array.isArray(value) ? value.join(' ') : String(value || '')).join(' '));
}
function buildTenderGoNoGoVerdict(opportunity, documents, context = {}) {
  const text = context.text || documents.map(d => `\n--- ${d.document_type}: ${d.name} ---\n${d.extracted_text || ''}`).join('\n').slice(0, 220000);
  const normalized = context.normalized || normTenderText(text);
  const companyProfile = context.companyProfile || {};
  const profileText = tenderProfileSearchText(companyProfile);
  const hasPliego = !!context.hasPliego;
  const hasTechnical = !!context.hasTechnical;
  const hasAdenda = !!context.hasAdenda;
  const hasFormats = !!context.hasFormats;
  const finds = context.finds || { smmlv: [], money: [], years: [] };
  const serviceSignals = ['vigilancia','seguridad privada','seguridad fisica','seguridad física','cctv','videovigilancia','monitoreo','control de acceso','alarma','sistema de seguridad','supervision','supervisión'];
  const positiveSignals = serviceSignals.filter(term => normalized.includes(normTenderText(term))).slice(0, 8);
  const profileHits = serviceSignals.filter(term => normalized.includes(normTenderText(term)) && profileText.includes(normTenderText(term))).slice(0, 8);
  const profileGaps = [];
  if (!profileText) profileGaps.push('Ficha/RUP SN no disponible o sin texto suficiente para cruce automático.');
  if (normalized.includes('rup') && !profileText.includes('rup')) profileGaps.push('El proceso menciona RUP; confirmar que la ficha/RUP SN cargada esté vigente y completa.');
  if (finds.smmlv.length && !/(smmlv|experiencia)/.test(profileText)) profileGaps.push('Hay SMMLV/experiencia exigida; falta evidencia automática equivalente en ficha/RUP.');
  if (normalized.includes('capital de trabajo') && !profileText.includes('capital de trabajo')) profileGaps.push('Validar capital de trabajo exigido contra capacidad financiera SN.');
  const blockers = [];
  if (!hasPliego) blockers.push('Falta pliego vigente para validar causales de rechazo.');
  if (!hasTechnical) blockers.push('Falta anexo técnico para validar alcance, puestos, equipos y ANS.');
  const hasCoreFit = positiveSignals.length > 0;
  const urgencyText = opportunity?.expected_close_date ? `Cierre ${opportunity.expected_close_date}` : 'Fecha de cierre por confirmar';
  let finalDecision = 'REVISAR CON LICITACIONES';
  if (blockers.length >= 2) finalDecision = 'NO GO temporal / completar documentos';
  else if (!hasCoreFit) finalDecision = 'DESCARTAR salvo señal comercial externa';
  else if (profileGaps.length >= 2 || finds.smmlv.length) finalDecision = 'GO condicionado a validación RUP/financiera';
  else finalDecision = 'GO condicionado';
  const risk = blockers.length ? 'Alto' : profileGaps.length >= 2 ? 'Medio-Alto' : hasAdenda ? 'Medio' : 'Medio';
  const executive_semaphore = [
    { label: 'Decisión', value: finalDecision, tone: finalDecision.startsWith('GO') ? 'green' : finalDecision.startsWith('DESCARTAR') ? 'red' : 'amber' },
    { label: 'Riesgo', value: risk, tone: risk.includes('Alto') ? 'red' : 'amber' },
    { label: 'Urgencia', value: urgencyText, tone: 'blue' },
    { label: 'Documentos', value: `${documents.length} archivo(s)`, tone: documents.length ? 'green' : 'red' }
  ];
  const commercial_fit = {
    status: hasCoreFit ? 'Encaje detectado' : 'Encaje débil',
    positives: positiveSignals.length ? [`El objeto y los documentos incluyen ${positiveSignals.join(', ')}; esto indica un encaje preliminar con servicios de seguridad que debe confirmarse contra las capacidades y requisitos de SN.`] : ['No se encontró evidencia textual suficiente para establecer un encaje preliminar con servicios de seguridad.'],
    concerns: [!hasCoreFit && 'Objeto podría estar fuera del core SN.', hasAdenda && 'Existe adenda: usar versión vigente antes de decidir.'].filter(Boolean)
  };
  const company_profile_crosscheck = {
    status: profileHits.length ? 'Cruce parcial positivo' : profileText ? 'Cruce pendiente/manual' : 'Sin ficha suficiente',
    matches: profileHits.length ? profileHits.map(s => `Documento y ficha/RUP comparten señal: ${s}.`) : ['No hay coincidencias automáticas suficientes; revisar ficha/RUP manualmente.'],
    gaps: profileGaps.length ? profileGaps : ['Cruce automático sin alertas críticas; validar manualmente antes de oferta.'],
    profile_source: companyProfile?.source_document_name || 'Ficha/RUP SN cargada en CRM'
  };
  const habilitating_requirements = [
    { front: 'Jurídico', status: hasPliego ? 'Validar' : 'Pendiente', action: hasPliego ? 'Revisar causales de rechazo, inhabilidades y cronograma.' : 'Cargar/descargar pliego vigente.' },
    { front: 'Técnico', status: hasTechnical ? 'Validar' : 'Pendiente', action: hasTechnical ? 'Extraer alcance, puestos, equipos, ANS y personal mínimo.' : 'Ubicar anexo técnico o especificaciones.' },
    { front: 'Financiero', status: normalized.includes('capital de trabajo') || finds.money.length ? 'Validar contra RUP' : 'Confirmar', action: 'Cruzar capital de trabajo, liquidez, endeudamiento y presupuesto contra ficha SN.' },
    { front: 'Experiencia', status: normalized.includes('experiencia') || finds.smmlv.length ? 'Validar contra RUP' : 'Confirmar', action: finds.smmlv.length ? `Revisar equivalencia de ${finds.smmlv.join(' / ')} en contratos SN.` : 'Confirmar contratos similares exigidos.' },
    { front: 'Formatos y pólizas', status: hasFormats ? 'Cargados/parcial' : 'Pendiente', action: 'Listar formatos obligatorios, póliza de seriedad y anexos firmables.' }
  ];
  const next_action = finalDecision.startsWith('DESCARTAR') ? 'Marcar como descartada si no hay señal comercial adicional.' : blockers.length ? 'Completar documentos críticos y actualizar la conclusión preliminar.' : 'Enviar a revisión de licitaciones con pliego, anexos y cruce RUP/financiero.';
  const committee_summary = `GO / NO GO SN — ${finalDecision}. ${opportunity.company_name}: ${hasCoreFit ? 'encaje preliminar con servicios SN' : 'encaje comercial débil'}; riesgo ${risk}. ${blockers.length ? `Bloqueadores: ${blockers.join(' ')}` : 'Base documental mínima disponible.'} Siguiente acción: ${next_action}`;
  return { decision: finalDecision, risk, executive_semaphore, commercial_fit, company_profile_crosscheck, habilitating_requirements, blockers, next_action, committee_summary };
}
function buildTenderDocumentAnalysis(opportunity, documents, companyProfile = {}) {
  const deepAnalysis = buildTenderDeepAnalysis(documents, companyProfile, { governedRequirements: agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3 });
  const text = documents.map(d => `\n--- ${d.document_type}: ${d.name} ---\n${d.extracted_text || ''}`).join('\n').slice(0, 220000);
  const normalized = normTenderText(text);
  const hasPliego = documents.some(d => d.document_type === 'pliego' || normTenderText(d.name).includes('pliego'));
  const hasTechnical = documents.some(d => d.document_type === 'anexo_tecnico' || /anexo|tecnico/i.test(normTenderText(d.name)));
  const hasAdenda = documents.some(d => d.document_type === 'adenda' || normTenderText(d.name).includes('adenda'));
  const hasFormats = documents.some(d => d.document_type === 'formatos');
  const finds = {
    smmlv: Array.from(text.matchAll(/(\d{2,4}(?:[.,]\d+)?)\s*SMMLV/gi)).slice(0, 5).map(m => m[0]),
    money: Array.from(text.matchAll(/\$\s?[0-9][0-9.]{5,}(?:,[0-9]{1,2})?/g)).slice(0, 5).map(m => m[0]),
    years: Array.from(text.matchAll(/(\d+)\s*años?/gi)).slice(0, 5).map(m => m[0]),
  };
  const signals = [
    normalized.includes('coordinador') ? 'El alcance documental incluye coordinación o supervisión operativa; falta validar perfiles y dedicación exigidos.' : 'No se encontró evidencia textual suficiente para confirmar una función de coordinación.',
    normalized.includes('capital de trabajo') ? 'El análisis detectó una referencia al capital de trabajo; falta validar el valor exigido y el soporte financiero de SN.' : 'El capital de trabajo exigido continúa pendiente de verificación documental.',
    normalized.includes('rup') ? 'El análisis detectó una referencia al RUP o a experiencia habilitante; falta validar su vigencia y equivalencia.' : 'La experiencia habilitante y el RUP continúan pendientes de verificación documental.',
    normalized.includes('cctv') || normalized.includes('videovigilancia') ? 'El alcance documental incluye videovigilancia; falta confirmar los requisitos técnicos y la capacidad aplicable de SN.' : 'No se encontró evidencia textual suficiente para confirmar un componente de videovigilancia.',
    normalized.includes('poliza') || normalized.includes('póliza') ? 'El análisis detectó una referencia a pólizas o seriedad de oferta; falta confirmar tipo, cobertura, cuantía y vigencia.' : 'Las pólizas requeridas continúan pendientes de verificación documental.'
  ];
  const missingCritical = [!hasPliego && 'pliego', !hasTechnical && 'anexo técnico'].filter(Boolean);
  const goNoGo = buildTenderGoNoGoVerdict(opportunity, documents, { text, normalized, hasPliego, hasTechnical, hasAdenda, hasFormats, finds, companyProfile });
  const recommendation = goNoGo.decision;
  const risk = goNoGo.risk;
  const matrix = [
    { category: 'Jurídico', status: hasPliego ? 'Cumplimiento por validar' : 'Pendiente', detail: hasPliego ? 'Pliego disponible para revisar causales de rechazo y habilitantes.' : 'Falta pliego vigente.' },
    { category: 'Técnico', status: hasTechnical ? 'Cumplimiento por validar' : 'Pendiente', detail: hasTechnical ? 'Anexo técnico disponible para puestos, ANS, equipos y personal.' : 'Falta anexo técnico vigente.' },
    { category: 'Versiones', status: hasAdenda ? 'Revisión prioritaria' : 'Confirmar', detail: hasAdenda ? 'Hay adenda: usar siempre la versión más reciente.' : 'Confirmar si existen adendas posteriores.' },
    { category: 'Financiero', status: 'Validar', detail: finds.money.length ? `Valores detectados: ${finds.money.join(' · ')}` : 'Extraer presupuesto, indicadores y capital de trabajo.' },
    { category: 'Experiencia', status: 'Validar', detail: finds.smmlv.length ? `SMMLV detectados: ${finds.smmlv.join(' · ')}` : 'Validar experiencia exigida en SMMLV / contratos similares.' },
    { category: 'Formatos', status: hasFormats ? 'Cargados' : 'Pendiente', detail: hasFormats ? 'Formatos disponibles para checklist de entrega.' : 'Cargar formatos anexos antes de ofertar.' },
  ];
  return {
    kind: 'tender_document_analysis', report_title: 'Preanálisis por reglas SIIO', status: 'analisis_generado', recommendation, risk, generated_at: new Date().toISOString(), deep_analysis: deepAnalysis,
    summary: `${recommendation} para ${opportunity.company_name}. ${missingCritical.length ? `Faltan documentos críticos: ${missingCritical.join(', ')}.` : 'Hay base documental mínima para revisión comercial y licitatoria.'} ${hasAdenda ? 'Priorizar Adenda como versión vigente.' : 'Confirmar si existen adendas.'}`,
    findings: signals, detected_values: finds, matrix, go_no_go: goNoGo,
    executive_semaphore: goNoGo.executive_semaphore,
    commercial_fit: goNoGo.commercial_fit,
    company_profile_crosscheck: goNoGo.company_profile_crosscheck,
    habilitating_requirements: goNoGo.habilitating_requirements,
    committee_summary: goNoGo.committee_summary,
    next_action: goNoGo.next_action,
    checklist: [
      'Confirmar versión vigente de pliego/adendas antes de preparar oferta.',
      'Validar experiencia certificada/RUP y equivalencia en SMMLV.',
      'Revisar indicadores financieros: capital de trabajo, liquidez, endeudamiento y rentabilidad.',
      'Confirmar coordinador, supervisores, puestos, turnos, ANS y medios tecnológicos.',
      'Completar formatos obligatorios, pólizas y anexos firmados.'
    ],
    documents: documents.map(d => ({ id: d.id, name: d.name, type: d.document_type, current: d.current }))
  };
}
// `includeExtractedText: true` marca una lectura INTERNA (snapshot inmutable,
// chunking, paquete de análisis); la lectura por defecto es la que responde al
// navegador y pasa por publicTenderDocumentProjection.
//
// Ninguna de las dos acuña URLs firmadas, ni una ni N. Una URL firmada es una
// CAPACIDAD de descarga, no un campo del expediente: listar el expediente emitía
// una por documento —para todos, aunque el usuario no fuera a abrir ninguno— y
// las dejaba en el JSON de la respuesta, en su caché y en el snapshot cuando la
// lectura era interna. La descarga se pide ahora documento a documento en
// GET /api/tender-documents/:documentId/download, que autentica, autoriza la
// oportunidad y solo entonces firma, para ese único documento y por 120 segundos.
async function getTenderDocumentRecords(database, opportunityId, { includeExtractedText = false } = {}) {
  await requireTenderAnalysisFoundation(database);
  const interactions = await must(database.from('psi_sales_interactions').select('id,notes,occurred_at,created_at,created_by,psi_sales_profiles(full_name)').eq('opportunity_id', opportunityId).eq('interaction_type', 'documento').order('created_at', { ascending: true }));
  const typedVersionsResponse = await database.from('psi_tender_document_versions')
    .select('id,opportunity_id,name,document_type,content_hash,storage_path,mime_type,size_bytes,current,source,source_document_id,source_url,version,extracted_text,created_at,origin')
    .eq('opportunity_id', opportunityId)
    .eq('current', true);
  if (typedVersionsResponse.error) throw typedVersionsResponse.error;
  const typedVersions = typedVersionsResponse.data || [];
  const extractionRows = await loadTenderDocumentExtractionRows(database, typedVersions.map(version => version.id));
  const canonicalExtractions = selectCanonicalExtractionsByDocumentVersion(extractionRows.rows);
  const typedDocuments = typedVersions.map(version => mergeCanonicalExtractionIntoDocument({
    id: version.id, name: version.name, size: version.size_bytes, mime_type: version.mime_type,
    document_type: version.document_type, current: version.current, storage_path: version.storage_path,
    uploaded_at: version.created_at, auto_import: true,
    source: version.source, source_url: version.source_url, source_document_id: version.source_document_id,
    opportunity_id: version.opportunity_id, version: version.version, content_hash: version.content_hash,
    // Quién produjo el documento (migración 150). `null` = sin declarar, y la pantalla lo muestra como tal:
    // es lo que hay que corregir para que el análisis deje de tratarlo como de un tercero.
    origin: version.origin || null,
  }, canonicalExtractions.get(version.id), version.extracted_text));
  const documents = [];
  const analyses = [];
  const importErrors = [];
  for (const row of interactions) {
    const payload = parseInteractionJson(row.notes);
    if (payload?.kind === 'tender_document_upload') documents.push(...(payload.documents || []).map(doc => ({ ...doc, interaction_id: row.id, uploaded_by: row.psi_sales_profiles?.full_name || null })));
    if (payload?.kind === 'tender_document_analysis') analyses.push({ ...payload, interaction_id: row.id, created_at: row.created_at, created_by_name: row.psi_sales_profiles?.full_name || null });
    if (payload?.kind === 'tender_document_import_error') importErrors.push({ kind: payload.kind, source: payload.source || null, created_at: row.created_at, failure_marker: 'fallo_importacion' });
  }
  const compatibleDocuments = mergeTenderDocumentRecords(typedDocuments, documents);
  const canonicalOnly = agt002AnalysisConfig.AGT002_CANONICAL_ONLY === true;
  const currentAnalysis = await getCurrentTenderAnalysis(
    database,
    opportunityId,
    compatibleDocuments.filter(document => document.current !== false),
    { canonicalOnly },
  );
  const latestAnalysisAttempt = canonicalOnly ? await getLatestAgt002AnalysisAttempt(database, opportunityId) : null;
  const questionResponses = currentAnalysis?.run_id ? await getTenderQuestionResponses(database, opportunityId, currentAnalysis.run_id) : [];
  const presentedAnalysis = presentCurrentTenderAnalysis(currentAnalysis, questionResponses);
  return {
    documents: includeExtractedText ? compatibleDocuments : compatibleDocuments.map(document => publicTenderDocumentProjection({ ...document, analysis_suggestion: suggestAgt002DocumentRelevance(document) }, { opportunityId })),
    analysis: presentedAnalysis,
    analyses,
    question_responses: questionResponses,
    // Literal server-owned del flag (§17/AC22): nunca llega del cliente ni de la base de datos.
    decision_axis_surface_enabled: agt002AnalysisConfig.AGT002_DECISION_AXIS_SURFACE === true,
    import_error: importErrors.at(-1) || null,
    ...(canonicalOnly ? { analysis_attempt: latestAnalysisAttempt } : {}),
  };
}

// --- Descarga documental autenticada ----------------------------------------
//
// Un solo error para "no existe", "no es de esta oportunidad" y "la ruta guardada
// no es utilizable": desde fuera no se puede distinguir la existencia de un
// documento ajeno probando identificadores.
function tenderDocumentDownloadNotFound() {
  const error = new Error('El documento solicitado no está disponible en esta oportunidad.');
  error.status = 404;
  return error;
}

// La clave del objeto tiene que quedar dentro del prefijo de ESTA oportunidad. Las
// filas tipadas la guardan con el nombre del bucket delante y las cargas
// históricas sin él; cualquier otra forma —incluido un `..` heredado de un payload
// antiguo— no se firma.
function tenderDocumentObjectKeyForOpportunity(storagePath, opportunityId) {
  const key = String(storagePath || '').trim();
  if (!key || key.includes('..') || key.includes('\\')) return '';
  const accepted = [`${opportunityId}/`, `${tenderDocumentBucket}/${opportunityId}/`];
  return accepted.some(prefix => key.startsWith(prefix)) ? key : '';
}

// Resuelve el documento pedido EXCLUSIVAMENTE dentro de la oportunidad ya
// autorizada, sobre las mismas dos fuentes que alimentan el listado: la versión
// tipada vigente y la carga histórica de psi_sales_interactions. Nunca hay una
// consulta por id suelto que pueda cruzar de oportunidad.
async function findTenderDocumentForDownload(database, opportunityId, documentId) {
  const typedResponse = await database.from('psi_tender_document_versions')
    .select('id,name,storage_path')
    .eq('opportunity_id', opportunityId)
    .eq('current', true);
  if (typedResponse.error) throw typedResponse.error;
  const typed = (typedResponse.data || []).find(row => String(row.id) === documentId);
  if (typed) return { name: typed.name, storage_path: typed.storage_path };
  const interactions = await must(database.from('psi_sales_interactions').select('id,notes,created_at').eq('opportunity_id', opportunityId).eq('interaction_type', 'documento').order('created_at', { ascending: true }));
  let legacy = null;
  for (const row of interactions) {
    const payload = parseInteractionJson(row.notes);
    if (payload?.kind !== 'tender_document_upload') continue;
    for (const document of payload.documents || []) {
      // La última carga con ese id es la vigente, igual que en el listado.
      if (String(document?.id || '') === documentId) legacy = { name: document?.name, storage_path: document?.storage_path };
    }
  }
  return legacy;
}

function normalizeTenderQuestionResponseAttachment(item, opportunityId, responseId) {
  const name = cleanFileName(item?.name);
  if (!name.trim()) throw clientInputError('El nombre del adjunto no es válido.');
  const mimeType = String(item?.mime_type || '');
  if (!TENDER_QUESTION_RESPONSE_ATTACHMENT_ALLOWED_MIME_TYPES.includes(mimeType)) throw clientInputError('El tipo de archivo del adjunto no está permitido.');
  const sizeBytes = Number(item?.size_bytes);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_BYTES) throw clientInputError('El tamaño del adjunto no es válido.');
  const contentHash = String(item?.content_hash || '').trim().toLowerCase();
  if (!TENDER_QUESTION_RESPONSE_SHA256_PATTERN.test(contentHash)) throw clientInputError('El hash SHA-256 del adjunto no es válido.');
  const storagePath = String(item?.storage_path || '').trim();
  const expectedPrefix = tenderQuestionResponseAttachmentStoragePath(opportunityId, responseId, '');
  if (!storagePath.startsWith(expectedPrefix) || storagePath.includes('..') || storagePath.includes('\\')) {
    throw clientInputError('La ruta de almacenamiento del adjunto no es válida.');
  }
  return { name, mime_type: mimeType, size_bytes: sizeBytes, content_hash: contentHash, storage_path: storagePath };
}
async function cleanupTenderQuestionResponseAttachments(database, attachments) {
  if (!attachments.length) return;
  try {
    await database.storage.from(tenderDocumentBucket).remove(attachments.map(item => tenderQuestionResponseAttachmentBucketRelativePath(item.storage_path)));
  } catch (cleanupError) {
    console.warn('tender_question_response_attachment_cleanup_failed', { event: 'tender_question_response_attachment_cleanup_failed', message: cleanupError?.message });
  }
}
async function getTenderQuestionResponseAttachments(database, opportunityId, responseIds) {
  if (!responseIds.length) return new Map();
  const response = await database.from('psi_tender_question_response_attachments')
    .select('id,response_id,name,mime_type,size_bytes,storage_path,uploaded_by,uploaded_at,psi_sales_profiles(full_name)')
    .eq('opportunity_id', opportunityId)
    .in('response_id', responseIds)
    .order('uploaded_at', { ascending: false });
  if (response.error) {
    const code = String(response.error.code || '');
    const message = String(response.error.message || '');
    const missingRelation = Number(response.status) === 404 || ['42P01', 'PGRST205'].includes(code) || (/psi_tender_question_response_attachments/i.test(message) && /does not exist|could not find|unhandled/i.test(message));
    if (missingRelation) return new Map();
    throw response.error;
  }
  const grouped = new Map();
  for (const row of response.data || []) {
    const { data } = await database.storage.from(tenderDocumentBucket).createSignedUrl(tenderQuestionResponseAttachmentBucketRelativePath(row.storage_path), TENDER_QUESTION_RESPONSE_ATTACHMENT_DOWNLOAD_TTL_SECONDS, { download: row.name });
    const list = grouped.get(row.response_id) || [];
    list.push({
      id: row.id, name: row.name, mime_type: row.mime_type, size_bytes: row.size_bytes,
      uploaded_by: row.uploaded_by, uploaded_by_name: row.psi_sales_profiles?.full_name || null,
      uploaded_at: row.uploaded_at, signed_url: data?.signedUrl || null,
    });
    grouped.set(row.response_id, list);
  }
  return grouped;
}
async function getTenderQuestionResponses(database, opportunityId, analysisRunId) {
  let query = database.from('psi_tender_question_responses')
    .select('id,opportunity_id,analysis_run_id,question_id,question_text,status,response,evidence_notes,responded_by,responded_at,psi_sales_profiles(full_name)')
    .eq('opportunity_id', opportunityId);
  if (analysisRunId) query = query.eq('analysis_run_id', analysisRunId);
  const response = await query.order('responded_at', { ascending: false }).limit(200);
  if (response.error) {
    const code = String(response.error.code || '');
    const message = String(response.error.message || '');
    const missingRelation = Number(response.status) === 404 || ['42P01', 'PGRST205'].includes(code) || (/psi_tender_question_responses/i.test(message) && /does not exist|could not find|unhandled/i.test(message));
    if (missingRelation) return [];
    throw response.error;
  }
  const rows = (response.data || []).map(row => ({ ...row, responded_by_name: row.psi_sales_profiles?.full_name || null, psi_sales_profiles: undefined }));
  const attachmentsByResponse = await getTenderQuestionResponseAttachments(database, opportunityId, rows.map(row => row.id));
  return rows.map(row => ({ ...row, attachments: attachmentsByResponse.get(row.id) || [] }));
}

function agt002HumanEvidenceFromResponses(responses) {
  const effective = new Map();
  for (const row of responses) {
    const identity = JSON.stringify([
      row.analysis_run_id, row.question_id, row.question_text, row.status,
      row.response, row.evidence_notes ?? null, row.responded_by,
    ]);
    const order = `${row.responded_at}\0${row.id}`;
    const previous = effective.get(identity);
    if (!previous || order < previous.order) effective.set(identity, { order, row });
  }
  return [...effective.values()].map(({ row }) => ({
    answer_id: row.id, question_id: row.question_id, question_text: row.question_text, status: row.status,
    response: row.response, evidence_notes: row.evidence_notes, responded_by: row.responded_by_name,
    responded_at: row.responded_at, analysis_run_id: row.analysis_run_id,
    source: { type: 'human', reference: `psi_tender_question_responses:${row.id}`, observed_at: row.responded_at },
  }));
}

/**
 * Connects a newly recorded human answer to a new append-only, versioned AGT-002
 * reanalysis: a new context version (carrying the human evidence) plus a new
 * canonical run, reusing the same Preview engine/persistence as the manual button.
 * Never creates or touches a GO/NO-GO decision; that stays exclusively human.
 */
async function reanalyzeAgt002AfterHumanAnswer(database, { opportunityId, analysisRunId, currentProfile }) {
  if (currentProfile?.identity_type === 'agent') return null;
  const canonicalOnly = agt002AnalysisConfig.AGT002_CANONICAL_ONLY === true;
  // A configuration this host cannot use must skip the automatic reanalysis exactly like an
  // absent one does — never fail the human answer that was already recorded.
  if (!canonicalOnly || agt002CanonicalEnqueueBlockCode(process.env)) return null;
  const priorRun = await must(database.from('psi_tender_analysis_runs').select('snapshot_id,tender_id').eq('id', analysisRunId).single());
  const snapshotId = priorRun.snapshot_id;
  const tenderId = priorRun.tender_id || await getTenderIdForOpportunity(database, opportunityId);

  const opportunity = await must(database.from('v_psi_sales_opportunity_enriched').select(AGT002_OPPORTUNITY_CONTEXT_SELECT).eq('id', opportunityId).single());
  const contextV2Sections = await loadAgt002OpportunityContextV2(database, { opportunityId, tenderId, opportunity });
  const companyDossierV2 = await loadAgt002CompanyDossier(database);
  const records = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
  const currentDocs = records.documents.filter(document => document.current !== false);
  const companyProfile = await getTenderCompanyProfile(database);
  const deepAnalysis = buildTenderDocumentAnalysis(opportunity, currentDocs, companyProfile);
  const humanEvidence = agt002HumanEvidenceFromResponses(await getTenderQuestionResponses(database, opportunityId, analysisRunId));
  let queued;
  try {
    queued = await enqueueAgt002CanonicalReanalysis(database, {
      opportunityId,
      tenderId,
      snapshotId,
      actorId: currentProfile.id,
      opportunity,
      currentDocs,
      companyProfile,
      deepAnalysis,
      contextV2Sections,
      companyDossierV2,
      humanEvidence,
    });
  } catch (error) {
    const activeConflict = error?.code === '55000'
      && String(error?.message || '').includes('otro trabajo AGT-002 activo');
    if (!activeConflict) throw error;
    const activeJob = await findLatestAgt002ReanalysisStatusForOpportunity(database, opportunityId);
    return {
      status: 'busy',
      job_id: activeJob?.jobId || null,
      context_version_id: null,
      analysis: null,
      reused: true,
    };
  }
  agt002AnalysisObservability.record('reanalysis_triggered', {
    opportunity_id: opportunityId,
    tender_id: tenderId,
    analysis_run_id: queued.analysis_run_id,
    context_version_id: queued.context_version_id,
    status: queued.status,
  });
  return {
    status: queued.status,
    job_id: queued.job_id,
    context_version_id: queued.context_version_id,
    analysis: queued.analysis,
    reused: queued.reused,
  };
}

async function getTenderOfferPreparationRecords(database, opportunityId) {
  const interactions = await must(database.from('psi_sales_interactions').select('id,notes,occurred_at,created_at,created_by,psi_sales_profiles(full_name)').eq('opportunity_id', opportunityId).eq('interaction_type', 'documento').order('created_at', { ascending: true }));
  const preparations = [];
  const notes = [];
  for (const row of interactions) {
    const payload = parseInteractionJson(row.notes);
    if (payload?.kind === 'tender_offer_preparation') preparations.push({ ...payload, interaction_id: row.id, created_at: row.created_at, created_by_name: row.psi_sales_profiles?.full_name || null });
    if (payload?.kind === 'tender_offer_preparation_note') notes.push({ ...payload, interaction_id: row.id, created_at: row.created_at, created_by_name: row.psi_sales_profiles?.full_name || null });
  }
  return { preparation: preparations.at(-1) || null, preparations, notes };
}

async function ensureTenderOpportunity(database, id, profile) {
  await ensureOpportunityAccess(database, id, profile);
  const opportunity = await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('id', id).single());
  if (opportunity.service_type_code !== 'licitacion_publica') { const error = new Error('La revisión documental aplica solo para oportunidades de licitación pública.'); error.status = 400; throw error; }
  return opportunity;
}

async function getTenderIdForOpportunity(database, opportunityId) {
  const tender = await must(database.from('psi_public_tenders')
    .select('id')
    .eq('converted_opportunity_id', opportunityId)
    .maybeSingle());
  if (!tender?.id) throw new Error('La oportunidad no está vinculada a una licitación para registrar el preanálisis.');
  return tender.id;
}

async function selectAgt002ManizalesManifestForTender(database, { opportunityId, tenderId }) {
  if (agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3 !== true) return null;
  const tender = await must(database.from('psi_public_tenders')
    .select('ref')
    .eq('id', tenderId)
    .eq('converted_opportunity_id', opportunityId)
    .maybeSingle());
  return selectAgt002ManizalesManifestSource({
    integralContractV3: true,
    opportunityId,
    process: tender?.ref || null,
  });
}

function getTenderSourceUrlFromOpportunity(opportunity) {
  const notes = String(opportunity?.observaciones || '');
  const match = notes.match(/Link fuente:\s*(https?:\/\/\S+)/i);
  return match ? match[1].trim() : '';
}
function noticeUidFromSecopUrl(url) {
  const match = String(url || '').match(/[?&]noticeUID=([^&\s]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
}
function secopOfficialUrl(url) {
  const noticeUID = noticeUidFromSecopUrl(url);
  return noticeUID ? `https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=${noticeUID}` : String(url || '');
}
async function fetchDatosGovJson(url, label) {
  const response = await safeOfficialFetch(url, DATOS_GOV_FETCH_POLICY, { maxBytes: 10 * 1024 * 1024, headers: { 'User-Agent': 'SN-CRM-SECOP-Documents/1.0 (+https://siio.sn.premiumsecurity.ai)', 'Accept': 'application/json' } });
  if (!response.ok) throw new Error(`${label} respondió ${response.status}`);
  return await response.json();
}
async function resolveSecopProcessByExactUrl(sourceUrl) {
  const exactUrl = secopOfficialUrl(sourceUrl);
  if (!noticeUidFromSecopUrl(exactUrl)) throw new Error('La oportunidad no tiene enlace SECOP II con noticeUID para importar documentos automáticamente.');
  const params = new URLSearchParams({ '$limit': '1', '$where': `urlproceso='${exactUrl.replace(/'/g, "''")}'` });
  const rows = await fetchDatosGovJson(`${SECOP_PROCESSES_RESOURCE}?${params.toString()}`, 'SECOP II procesos');
  if (!rows?.length) throw new Error(`No se encontró proceso SECOP por urlproceso exacto (${noticeUidFromSecopUrl(exactUrl)}).`);
  return rows[0];
}
async function listSecopDocumentsByPortfolio(portfolioId) {
  if (!portfolioId) throw new Error('El proceso SECOP no trae id_del_portafolio para buscar documentos.');
  const params = new URLSearchParams({ '$limit': '500', proceso: portfolioId });
  const docs = await fetchDatosGovJson(`${SECOP_DOCUMENTS_RESOURCE}?${params.toString()}`, 'SECOP II documentos');
  return (docs || []).filter(d => d?.url_descarga_documento?.url && d?.nombre_archivo);
}
// Todas las descargas de SECOP de este proceso pasan por la misma fila: una a la vez, con pausa, y ante un 403/429
// del firewall de SECOP se detienen varias horas para este origen de red (secop-descargas-control.js).
let secopDownloadGateInstance = null;
function secopDownloadGate() {
  if (!secopDownloadGateInstance) {
    secopDownloadGateInstance = createSecopDownloadGate({
      store: createSupabaseSecopGateStore(db),
      log: entry => console.warn(JSON.stringify(entry)),
    });
  }
  return secopDownloadGateInstance;
}
async function downloadSecopDocument(doc, referer) {
  const response = await secopDownloadGate().run(() => safeOfficialFetch(doc.url_descarga_documento.url, SECOP_DOCUMENT_FETCH_POLICY, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36', 'Accept': 'application/pdf,application/octet-stream,*/*', 'Referer': referer } }));
  if (!response.ok) throw new Error(`Documento ${doc.nombre_archivo} respondió ${response.status}`);
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
// ESU publica la descarga como /procesos/descargar/<id> o, desde octubre de 2026, con el nombre del archivo al final
// (/procesos/descargar/23640/.PLIEGO%20DE%20CONDICIONES....pdf). Con la regla vieja (sólo el id) se descartaban todos los
// documentos y la conversión de ESU 2026-5 quedó sin documentos (2026-10-20). Un solo segmento extra, nunca subrutas.
export const ESU_DOCUMENT_DOWNLOAD_PATH = /^\/procesos\/descargar\/\d+(?:\/[^/]+)?\/?$/i;
async function listEsuDocumentsFromProcessUrl(sourceUrl) {
  const processUrl = String(sourceUrl || '');
  if (!/^https:\/\/esucontratacion\.com\/procesos\/view\/\d+/i.test(processUrl)) throw new Error('La oportunidad no tiene enlace ESU /procesos/view/<id> para importar documentos automáticamente.');
  validateOfficialHttpsUrl(processUrl, { ...ESU_FETCH_POLICY, allowedPath: /^\/procesos\/view\/\d+\/?$/i });
  const html = await fetchEsuHtml(processUrl);
  const detail = parseEsuProcessDetail(html, processUrl);
  return (detail.documents || []).filter(d => {
    if (!d.url || !/\/procesos\/descargar\//i.test(d.url)) return false;
    try { validateOfficialHttpsUrl(d.url, { ...ESU_FETCH_POLICY, allowedPath: ESU_DOCUMENT_DOWNLOAD_PATH }); return true; }
    catch { return false; }
  });
}
async function downloadEsuDocument(doc, referer) {
  const response = await safeOfficialFetch(doc.url, { ...ESU_FETCH_POLICY, allowedPath: ESU_DOCUMENT_DOWNLOAD_PATH }, { headers: { 'User-Agent': 'SN-CRM-ESU-Documents/1.0', 'Accept': 'application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip,application/octet-stream,*/*', 'Referer': referer } });
  if (!response.ok) throw new Error(`Documento ${doc.name} respondió ${response.status}`);
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
function esuDocumentId(doc) {
  const match = String(doc?.url || '').match(/\/procesos\/descargar\/(\d+)/i);
  return match ? `esu-${match[1]}` : deterministicDocumentFallbackId({ name: doc?.name, url: doc?.url }).slice(0, 16);
}
// Fuente e identidad de los documentos que una persona carga a mano en el expediente (no vienen de SECOP ni de ESU).
const TENDER_MANUAL_UPLOAD_SOURCE = 'carga manual';
const tenderManualUploadDocumentId = buffer => `manual-${createHash('sha256').update(buffer).digest('hex').slice(0, 32)}`;
async function getCurrentTenderDocumentVersion(database, opportunityId, source, sourceDocumentId) {
  const normalizedSource = String(source || '').trim().toLowerCase();
  const normalizedSourceDocumentId = normalizeTenderSourceDocumentId(sourceDocumentId);
  const { data, error } = await database.from('psi_tender_document_versions')
    .select('id,content_hash,storage_path')
    .eq('opportunity_id', opportunityId)
    .eq('source', normalizedSource)
    .eq('source_document_id', normalizedSourceDocumentId)
    .eq('current', true)
    .maybeSingle();
  if (error) throw error;
  if (!data) return data;
  const extractionRows = await loadTenderDocumentExtractionRows(database, [data.id]);
  return {
    ...data,
    needs_extraction: extractionRows.available && extractionRows.rows.length === 0,
  };
}
async function refreshTenderDocumentsFromOfficialSource(database, opportunityId, currentProfile, { analyze = true } = {}) {
  await requireTenderAnalysisFoundation(database);
  const opportunity = await ensureTenderOpportunity(database, opportunityId, currentProfile);
  return importOfficialTenderDocuments(database, opportunityId, opportunity, currentProfile, { analyze });
}
// Seguimiento automático de una fase nueva (o republicación) SECOP II de un proceso convertido
// (agt002-phase-change-followup.js): corre sólo desde el job del host, con la identidad técnica Vig-IA como actor
// documental y sin análisis (analyze: false).
function secopOfficialDocumentSelection(docs) {
  return selectTenderOfficialDocuments(docs, {
    nameGetter: doc => doc.nombre_archivo,
    idGetter: doc => String(doc.id_documento || deterministicDocumentFallbackId({ name: doc.nombre_archivo, url: doc.url_descarga_documento.url }).slice(0, 24)),
  });
}
const secopDocumentId = doc => String(doc.id_documento || deterministicDocumentFallbackId({ name: doc.nombre_archivo, url: doc.url_descarga_documento.url }).slice(0, 24));
const secopDocumentNameKey = name => cleanFileName(name).toLowerCase().replace(/\s+/g, ' ').trim();
// SECOP II comparte el portafolio entre fases: la fase de oferta lista los documentos del borrador más los nuevos
// (pliego definitivo, resolución de apertura, adendas), datos.gov.co repite cada documento del borrador por fase (mismo
// nombre, otro id) y a veces publica un archivo nuevo con el MISMO nombre que uno del borrador y otro contenido (Cali,
// "4. Matriz de Riesgos Vigilancia II.pdf"). La identidad documental es el nombre (migración 057), así que queda UNA
// entrada por nombre normalizado: la de carga más reciente (empate: la ya conocida, luego el id mayor). Así una versión
// vieja nunca reemplaza a una nueva. "Nuevo" = ni su id ni su nombre+tamaño estaban en `knownVersions` (las versiones
// SECOP II de la oportunidad ANTERIORES a la marca "detectado"); los nuevos van primero para que el tope de selección
// nunca los deje fuera.
export function orderSecopPhaseChangeDocuments(docs, knownVersions = []) {
  const knownIds = new Set(knownVersions.map(version => String(version.source_document_id || '')));
  const knownNameSizes = new Set(knownVersions.map(version => `${secopDocumentNameKey(version.name)}\u0000${Number(version.size_bytes || 0)}`));
  const groups = new Map();
  for (const doc of docs || []) {
    const key = secopDocumentNameKey(doc.nombre_archivo);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(doc);
  }
  const entries = [...groups.entries()].map(([key, list]) => {
    const chosen = [...list].sort((left, right) => String(right.fecha_carga || '').localeCompare(String(left.fecha_carga || ''))
      || Number(knownIds.has(secopDocumentId(right))) - Number(knownIds.has(secopDocumentId(left)))
      || secopDocumentId(right).localeCompare(secopDocumentId(left), undefined, { numeric: true }))[0];
    const isNew = !knownIds.has(secopDocumentId(chosen)) && !knownNameSizes.has(`${key}\u0000${Number(chosen.tamanno_archivo || 0)}`);
    return { doc: chosen, isNew, loadedAt: String(chosen.fecha_carga || '') };
  });
  entries.sort((left, right) => {
    if (left.isNew !== right.isNew) return left.isNew ? -1 : 1;
    return right.loadedAt.localeCompare(left.loadedAt);
  });
  const newDocuments = entries.filter(entry => entry.isNew).map(entry => entry.doc);
  return {
    documents: entries.map(entry => entry.doc),
    newCount: newDocuments.length,
    newIds: newDocuments.map(secopDocumentId),
    // Huella del conjunto NUEVO (frente a la línea base): cada conjunto nuevo estable se importa y reanaliza una vez.
    // Por nombre y tamaño, no por id: SECOP repite el mismo archivo con otro id al crear una fase.
    newSetHash: phaseChangeDocumentSetHash(newDocuments.map(doc => `${secopDocumentNameKey(doc.nombre_archivo)}:${Number(doc.tamanno_archivo || 0)}`)),
  };
}
// Línea base: versiones SECOP II que la oportunidad tenía ANTES de la marca "detectado". Lo que se bajó después (una
// importación que falló a medias, o "Actualizar documentos" a mano) sigue contando como nuevo hasta que el seguimiento
// complete su importación: nunca queda trabado "esperando documentos nuevos".
async function readSecopBaselineVersions(database, opportunityId, baselineAt) {
  const rows = (await must(database.from('psi_tender_document_versions').select('source_document_id,name,size_bytes,current,created_at').eq('opportunity_id', opportunityId).eq('source', 'secop ii'))) || [];
  const cutoff = Date.parse(baselineAt || '');
  const baseline = Number.isFinite(cutoff) ? rows.filter(row => Date.parse(row.created_at) < cutoff) : rows;
  return { baseline, currentCount: rows.filter(row => row.current !== false).length };
}
async function loadPhaseChangeTenderOpportunity(database, opportunityId, noticeUid) {
  await requireTenderAnalysisFoundation(database);
  const opportunity = await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('id', opportunityId).single());
  if (opportunity.service_type_code !== 'licitacion_publica') throw new Error('La oportunidad no es una licitación pública.');
  if (noticeUidFromSecopUrl(secopOfficialUrl(getTenderSourceUrlFromOpportunity(opportunity))) !== noticeUid) throw new Error('La fuente oficial de la oportunidad aún no apunta al aviso nuevo.');
  return opportunity;
}
async function readPhaseChangeOfficialDocuments(database, opportunityId, noticeUid, baselineAt) {
  const opportunity = await loadPhaseChangeTenderOpportunity(database, opportunityId, noticeUid);
  const officialUrl = secopOfficialUrl(getTenderSourceUrlFromOpportunity(opportunity));
  const process = await resolveSecopProcessByExactUrl(officialUrl);
  const docs = await listSecopDocumentsByPortfolio(process.id_del_portafolio);
  if (!docs.length) throw new Error('SECOP aún no lista documentos para el portafolio del aviso nuevo.');
  const { baseline, currentCount } = await readSecopBaselineVersions(database, opportunityId, baselineAt);
  return { opportunity, docs, ordered: orderSecopPhaseChangeDocuments(docs, baseline), currentCount };
}
// Sólo lectura: lo que datos.gov.co publica hoy para el aviso nuevo frente a la línea base de la oportunidad.
export async function probePhaseChangeTenderDocumentSet(database, opportunityId, { noticeUid, baselineAt } = {}) {
  const { ordered, currentCount } = await readPhaseChangeOfficialDocuments(database, opportunityId, noticeUid, baselineAt);
  return {
    new_set_hash: ordered.newSetHash,
    document_count: ordered.documents.length,
    new_document_count: ordered.newCount,
    current_official_count: currentCount,
  };
}
// Importa los documentos NUEVOS del aviso (frente a la línea base) sólo si siguen siendo el conjunto observado
// (`expectedNewSetHash`). Antes de descargar retira como historial —nunca borra— lo que SECOP ya no publica (migración
// 116; sin ella falla rápido, sin descargar nada, y se retoma cuando se aplique). Sólo una descarga fallida de un
// documento nuevo deja la importación pendiente; la marca de importación va después de publicar el snapshot.
export async function importPhaseChangeTenderDocuments(database, opportunityId, { noticeUid, actorProfileId, expectedNewSetHash, baselineAt } = {}) {
  if (!noticeUid || !actorProfileId || !expectedNewSetHash) throw new Error('El aviso nuevo, el actor y el conjunto documental observado son obligatorios.');
  const official = await readPhaseChangeOfficialDocuments(database, opportunityId, noticeUid, baselineAt);
  if (official.ordered.newSetHash !== expectedNewSetHash) {
    throw Object.assign(new Error('El conjunto de documentos nuevos cambió desde la observación; se espera a que se estabilice.'), { code: 'AGT002_PHASE_CHANGE_DOCUMENT_SET_CHANGED' });
  }
  return importOfficialTenderDocuments(database, opportunityId, official.opportunity, { id: actorProfileId }, {
    analyze: false,
    phaseChange: { noticeUid, newSetHash: expectedNewSetHash, startedAt: new Date().toISOString(), ordered: official.ordered, docs: official.docs },
  });
}
// Comprobación sin efectos de que la migración 116 está aplicada: con un conjunto vacío la función rechaza (22023)
// antes de tocar nada; si no existe, PostgREST responde que no encuentra la función.
async function requireTenderDocumentRetirement(database) {
  const probe = await database.rpc('psi_retire_tender_document_versions', { p_opportunity_id: null, p_tender_id: null, p_source: '', p_keep_names: [], p_actor_id: null });
  const message = String(probe.error?.message || '');
  if (probe.error && (probe.error.code === '22023' || /obligatori|vac[ií]o/i.test(message))) return;
  throw Object.assign(new Error(`retiro de documentos anteriores no disponible (¿migración 116 aplicada?): ${message || 'respuesta inesperada'}`), { code: 'AGT002_PHASE_CHANGE_RETIRE_UNAVAILABLE' });
}
// Los del mismo nombre quedan versionados por identidad lógica (migración 057); lo que SECOP ya no publica para el aviso
// vigente se retira como historial (migración 116).
async function retireSupersededOfficialTenderDocuments(database, { opportunityId, tenderId, sourceLabel, keepNames, actorId }) {
  const retired = await database.rpc('psi_retire_tender_document_versions', {
    p_opportunity_id: opportunityId, p_tender_id: tenderId, p_source: sourceLabel,
    p_keep_names: keepNames, p_actor_id: actorId,
  });
  if (retired.error) throw Object.assign(new Error(`retiro de documentos anteriores: ${retired.error.message || 'falló'} (¿migración 116 aplicada?)`), { code: 'AGT002_PHASE_CHANGE_RETIRE_FAILED' });
  return Number(retired.data || 0);
}
// F9 (auditoría Fiscalía): los definitivos de Fiscalía entraron por carga manual y el planificador de obsolescencia sólo
// corría con las fases de SECOP, así que el proyecto siguió vigente junto al definitivo. Ahora una carga también pasa a
// historial lo que reemplaza (nunca borra). Si el reemplazado es el único vigente de su fuente, no se retira: queda como
// duda, porque la función de retiro no deja una fuente vacía.
async function archiveVersionsReplacedByUpload(database, { opportunityId, tenderId, incomingNames, actorId }) {
  if (!incomingNames.length) return { archived: [], doubts: [] };
  const rows = await must(database.from('psi_tender_document_versions').select('name,source').eq('opportunity_id', opportunityId).eq('current', true));
  const incomingKeys = new Set(incomingNames.map(secopDocumentNameKey));
  const others = (rows || []).filter(row => !incomingKeys.has(secopDocumentNameKey(row.name)));
  const plan = planObsoleteTenderDocuments({ currentNames: [...new Set(others.map(row => row.name))], incomingNames });
  if (!plan.archive.length) return { archived: [], doubts: plan.doubts };
  await requireTenderDocumentRetirement(database);
  const archivedKeys = new Set(plan.archive.map(item => secopDocumentNameKey(item.name)));
  const bySource = new Map();
  for (const row of rows || []) bySource.set(row.source, [...(bySource.get(row.source) || []), row.name]);
  const archived = [];
  const doubts = [...plan.doubts];
  for (const [source, names] of bySource) {
    const leaving = names.filter(name => archivedKeys.has(secopDocumentNameKey(name)));
    if (!leaving.length) continue;
    const keep = names.filter(name => !archivedKeys.has(secopDocumentNameKey(name)));
    const items = plan.archive.filter(item => leaving.some(name => secopDocumentNameKey(name) === secopDocumentNameKey(item.name)));
    if (!keep.length) { doubts.push(...items.map(item => ({ name: item.name, candidate: item.replacedBy, reason: 'unico_vigente_de_su_fuente' }))); continue; }
    await retireSupersededOfficialTenderDocuments(database, { opportunityId, tenderId, sourceLabel: source, keepNames: keep, actorId });
    archived.push(...items);
  }
  return { archived, doubts };
}

// Pereira (2026-11-24) y DEAJ (2026-11-25): «INCLUYE ADENDA …» y «… Ajustado 23112026» quedaron vigentes junto a sus
// versiones anteriores y Vig-IA leyó las dos. Antes de cada reanálisis se repasan los vigentes en el orden en que se
// subieron, por tandas de carga, con la misma regla que la carga (planObsoleteTenderDocuments); lo reemplazado
// pasa a historial (nunca se borra). Si el reemplazado es el único vigente de su fuente, queda como duda.
async function archiveVersionsSupersededByLaterVersions(database, { opportunityId, actorId }) {
  const rows = await must(database.from('psi_tender_document_versions').select('name,source,created_at').eq('opportunity_id', opportunityId).eq('current', true));
  const ordered = [...(rows || [])].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const archivedKeys = new Set();
  const planned = [];
  const doubts = [];
  // Tandas de carga: lo subido con menos de 2 minutos de diferencia llegó junto y no se reemplaza entre sí (igual que la carga).
  const batches = [];
  for (const row of ordered) {
    const last = batches.at(-1);
    const gap = last ? Date.parse(row.created_at) - Date.parse(last.at(-1).created_at) : Infinity;
    if (last && gap >= 0 && gap < 2 * 60 * 1000) last.push(row); else batches.push([row]);
  }
  batches.forEach((batch, index) => {
    const incomingNames = [...new Set(batch.map(row => row.name).filter(name => !archivedKeys.has(secopDocumentNameKey(name))))];
    const incomingKeys = new Set(incomingNames.map(secopDocumentNameKey));
    const earlier = [...new Set(batches.slice(0, index).flat().map(row => row.name)
      .filter(name => !incomingKeys.has(secopDocumentNameKey(name)) && !archivedKeys.has(secopDocumentNameKey(name))))];
    if (!earlier.length || !incomingNames.length) return;
    const plan = planObsoleteTenderDocuments({ currentNames: earlier, incomingNames });
    for (const item of plan.archive) { archivedKeys.add(secopDocumentNameKey(item.name)); planned.push(item); }
    doubts.push(...plan.doubts);
  });
  if (!planned.length) return { archived: [], doubts };
  await requireTenderDocumentRetirement(database);
  const tenderId = await getTenderIdForOpportunity(database, opportunityId);
  const bySource = new Map();
  for (const row of rows || []) bySource.set(row.source, [...(bySource.get(row.source) || []), row.name]);
  const archived = [];
  for (const [source, names] of bySource) {
    const leaving = names.filter(name => archivedKeys.has(secopDocumentNameKey(name)));
    if (!leaving.length) continue;
    const keep = [...new Set(names.filter(name => !archivedKeys.has(secopDocumentNameKey(name))))];
    const items = planned.filter(item => leaving.some(name => secopDocumentNameKey(name) === secopDocumentNameKey(item.name)));
    if (!keep.length) { doubts.push(...items.map(item => ({ name: item.name, candidate: item.replacedBy, reason: 'unico_vigente_de_su_fuente' }))); continue; }
    await retireSupersededOfficialTenderDocuments(database, { opportunityId, tenderId, sourceLabel: source, keepNames: keep, actorId });
    archived.push(...items);
  }
  return { archived, doubts };
}

async function importOfficialTenderDocuments(database, opportunityId, opportunity, currentProfile, { analyze = true, phaseChange = null } = {}) {
  const sourceUrl = getTenderSourceUrlFromOpportunity(opportunity);
  const officialUrl = secopOfficialUrl(sourceUrl);
  let sourceLabel = '';
  let sourceContext = {};
  let toDownload = [];
  // Cobertura documental oficial del proceso: todo lo publicado entra (no hay
  // catálogo de nombres) y lo que el tope deje fuera queda enumerado con
  // identidad y motivo, nunca con la URL firmada de descarga.
  let officialCoverage = null;
  // Proyecto y definitivo en el mismo portafolio (sin aviso nuevo): qué versiones viejas pasan a historial.
  let samePortfolioPlan = null;
  if (/community\.secop\.gov\.co/i.test(officialUrl)) {
    const process = await resolveSecopProcessByExactUrl(officialUrl);
    const docs = phaseChange ? phaseChange.docs : await listSecopDocumentsByPortfolio(process.id_del_portafolio);
    if (!docs.length) throw new Error('SECOP no retornó documentos para este portafolio.');
    sourceLabel = 'SECOP II';
    sourceContext = { source: 'SECOP II', process_id: process.id_del_proceso, portfolio_id: process.id_del_portafolio, notice_uid: noticeUidFromSecopUrl(officialUrl) };
    const officialDocs = phaseChange ? phaseChange.ordered.documents : docs;
    if (!phaseChange) samePortfolioPlan = planSamePortfolioObsoleteTenderDocuments(docs.map(doc => ({ name: cleanFileName(doc.nombre_archivo), loadedAt: doc.fecha_carga })));
    const secopSelection = secopOfficialDocumentSelection(officialDocs);
    officialCoverage = secopSelection.coverage;
    // Fase nueva: sólo se bajan los documentos nuevos; los demás ya están vigentes en la oportunidad.
    const newIds = phaseChange ? new Set(phaseChange.ordered.newIds) : null;
    toDownload = secopSelection.selected.filter(doc => !newIds || newIds.has(secopDocumentId(doc))).map(doc => ({
      name: doc.nombre_archivo,
      mime_type: doc.extensi_n === 'pdf' ? 'application/pdf' : 'application/octet-stream',
      document_type: normalizeDocumentType('', doc.nombre_archivo),
      source_url: doc.url_descarga_documento.url,
      source_document_id: String(doc.id_documento || deterministicDocumentFallbackId({ name: doc.nombre_archivo, url: doc.url_descarga_documento.url }).slice(0, 24)),
      download: () => downloadSecopDocument(doc, officialUrl),
      errorPrefix: 'SECOP'
    }));
  } else if (/^https:\/\/esucontratacion\.com\/procesos\/view\/\d+/i.test(sourceUrl)) {
    const docs = await listEsuDocumentsFromProcessUrl(sourceUrl);
    if (!docs.length) throw new Error('ESU no retornó documentos descargables para este proceso.');
    sourceLabel = 'ESU Contratación';
    sourceContext = { source: 'ESU Contratación', process_url: sourceUrl, process_id: parseEsuProcessId(sourceUrl) };
    const esuSelection = selectTenderOfficialDocuments(docs, {
      nameGetter: doc => doc.name,
      idGetter: doc => esuDocumentId(doc),
    });
    officialCoverage = esuSelection.coverage;
    toDownload = esuSelection.selected.map(doc => ({
      name: doc.name,
      mime_type: doc.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream',
      document_type: normalizeDocumentType(doc.type, doc.name),
      source_url: doc.url,
      source_document_id: esuDocumentId(doc),
      download: () => downloadEsuDocument(doc, sourceUrl),
      errorPrefix: 'ESU'
    }));
  } else {
    throw new Error('La importación automática solo está disponible para enlaces oficiales SECOP II o ESU Contratación. Use carga manual para otras fuentes.');
  }
  const tenderId = await getTenderIdForOpportunity(database, opportunityId);
  // Sin la migración 116 no se descarga nada: falla rápido y se retoma cuando se aplique.
  if (phaseChange) {
    await requireTenderDocumentRetirement(database);
    // Qué documentos vigentes deja obsoletos la tanda nueva (tender-document-obsolescence.js): pasan a historial
    // después de la descarga; si hay duda no se archivan y se dice en el aviso.
    const currentSecop = await must(database.from('psi_tender_document_versions').select('name').eq('opportunity_id', opportunityId).eq('source', 'secop ii').eq('current', true));
    const newIds = new Set(phaseChange.ordered.newIds);
    phaseChange.incomingNames = phaseChange.ordered.documents.filter(doc => newIds.has(secopDocumentId(doc))).map(doc => cleanFileName(doc.nombre_archivo));
    phaseChange.obsolete = planObsoleteTenderDocuments({ currentNames: [...new Set((currentSecop || []).map(row => row.name))], incomingNames: phaseChange.incomingNames });
  }
  const refreshResults = await refreshTenderDocumentBatch(toDownload, async doc => {
    const sourceDocumentId = normalizeTenderSourceDocumentId(doc.source_document_id);
    const currentVersion = await getCurrentTenderDocumentVersion(database, opportunityId, sourceLabel, sourceDocumentId);
    return refreshOfficialTenderDocument({
      opportunityId,
      source: sourceLabel,
      document: { ...doc, source_document_id: sourceDocumentId },
      currentVersion,
      download: item => item.download(),
      cleanName: cleanFileName,
      extractText: extractTypedTextFromTenderFile,
      ensureStorage: () => ensureTenderBucket(database),
      upload: async (storagePath, buffer, mimeType) => {
        const { error } = await database.storage.from(tenderDocumentBucket).upload(storagePath, buffer, { contentType: mimeType, upsert: true });
        if (error) throw error;
      },
      recordVersion: async version => {
        const response = await database.rpc('psi_record_tender_document_version', {
          p_opportunity_id: opportunityId, p_tender_id: tenderId, p_source: sourceLabel, p_source_document_id: version.source_document_id,
          p_name: version.name, p_content_hash: version.content_hash, p_storage_path: version.storage_path,
          p_mime_type: version.mime_type || 'application/octet-stream', p_size_bytes: version.size_bytes,
          p_document_type: normalizeDocumentType(version.document_type, version.name), p_extracted_text: version.extracted_text,
          p_source_url: version.source_url || null, p_actor_id: currentProfile.id,
          // Importación oficial (SECOP II / ESU): el origen no se declara, se sabe de dónde se bajó.
          p_origin: 'entidad',
        });
        if (response.error) throw response.error;
        return response.data;
      },
      recordExtraction: ({ extraction, version }) => recordTenderDocumentExtraction(database, extraction, {
        opportunityId, tenderId, documentVersionId: version.id, actorId: currentProfile.id,
      }),
    });
  });
  if (phaseChange) {
    const failedNew = refreshResults.filter(result => result?.status === 'failed').length;
    if (failedNew > 0) throw Object.assign(new Error(`Fase nueva: ${failedNew} documento(s) nuevo(s) aún no se pudieron descargar; se reintenta en la siguiente corrida.`), { code: 'AGT002_PHASE_CHANGE_DOWNLOAD_FAILED' });
  }
  // Lo que SECOP ya no publica pasa a historial SÓLO después de que el conjunto nuevo se bajó completo: una descarga
  // fallida (republicación con portafolio nuevo) nunca deja el expediente sin sus documentos vigentes.
  const archivedNames = new Set((phaseChange?.obsolete?.archive || []).map(item => secopDocumentNameKey(item.name)));
  const retiredCount = phaseChange ? await retireSupersededOfficialTenderDocuments(database, { opportunityId, tenderId, sourceLabel, keepNames: phaseChange.ordered.documents.map(doc => cleanFileName(doc.nombre_archivo)).filter(name => !archivedNames.has(secopDocumentNameKey(name))), actorId: currentProfile.id }) : 0;
  // Mismo portafolio: un documento viejo pasa a historial sólo si su reemplazo ya está vigente en el expediente. Una
  // descarga fallida de otro documento no lo impide (Cali, 2026-10-20: un tiempo de espera al re-bajar el análisis del
  // sector, que ya estaba desde el 19-oct, bloqueaba todo); nunca se retira algo cuyo reemplazo falte.
  let samePortfolioRetired = 0;
  let samePortfolioReady = [];
  if (samePortfolioPlan?.archive.length) {
    await requireTenderDocumentRetirement(database);
    const currentSecop = await must(database.from('psi_tender_document_versions').select('name').eq('opportunity_id', opportunityId).eq('source', 'secop ii').eq('current', true));
    const currentKeys = new Set((currentSecop || []).map(row => secopDocumentNameKey(row.name)));
    samePortfolioReady = samePortfolioPlan.archive.filter(item => currentKeys.has(secopDocumentNameKey(item.replacedBy)));
    const superseded = new Set(samePortfolioReady.map(item => secopDocumentNameKey(item.name)));
    if (superseded.size) samePortfolioRetired = await retireSupersededOfficialTenderDocuments(database, { opportunityId, tenderId, sourceLabel, keepNames: [...new Set((currentSecop || []).map(row => row.name))].filter(name => !superseded.has(secopDocumentNameKey(name))), actorId: currentProfile.id });
  }
  const samePortfolioOutcome = samePortfolioPlan?.archive.length || samePortfolioPlan?.doubts.length
    ? { retired_count: samePortfolioRetired, archived: samePortfolioReady, archive_waiting: samePortfolioPlan.archive.filter(item => !samePortfolioReady.includes(item)), archive_doubts: samePortfolioPlan.doubts }
    : {};
  const refreshSummary = summarizeTenderDocumentRefresh(refreshResults);
  const officialCoverageGaps = tenderOfficialCoverageGaps(officialCoverage);
  await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: currentProfile.id, occurred_at: new Date().toISOString(), notes: JSON.stringify({ kind: 'tender_document_refresh', auto_import: true, ...sourceContext, opportunity: opportunity.company_name, ...refreshSummary, ...samePortfolioOutcome, official_document_coverage: officialCoverage, official_document_gaps: officialCoverageGaps, results: refreshResults }) }).select('id').single());
  const beginRefresh = await database.rpc('psi_begin_tender_document_refresh', { p_opportunity_id: opportunityId, p_tender_id: tenderId });
  if (beginRefresh.error) throw beginRefresh.error;
  const refreshToken = String(beginRefresh.data || '').trim();
  if (!refreshToken) throw new Error('No fue posible iniciar la actualización documental gobernada.');
  const refreshedRecords = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
  const currentDocs = refreshedRecords.documents.filter(document => document.current !== false);
  const companyProfile = await getTenderCompanyProfile(database);
  // Los DOS huecos reales del expediente refrescado, atados al hecho inmutable y no solo
  // narrados en la interacción: lo que el tope oficial dejó fuera, y los documentos
  // vigentes cuya extracción tipada quedó en gap (un ZIP con entradas ilegibles se importa
  // y se versiona, pero no aporta texto analizable).
  const snapshotDocumentGaps = [...officialCoverageGaps, ...deriveTenderDocumentExtractionGaps(currentDocs)];
  const registeredSnapshot = await registerTenderDocumentSnapshot(database, {
    opportunity_id: opportunityId, tender_id: tenderId, actor_id: currentProfile.id, refresh_token: refreshToken,
    documents: currentDocs, company_profile: companyProfile, document_gaps: snapshotDocumentGaps,
  });
  const analysisGenerated = await runOptionalTenderAnalysis({
    analyze,
    loadCurrentDocuments: async () => currentDocs,
    generate: async documents => {
      const analysis = buildTenderDocumentAnalysis(opportunity, documents, companyProfile);
      const registered = await registerSiioRulesAnalysis(database, {
        opportunity_id: opportunityId, tender_id: tenderId, actor_id: currentProfile.id,
        documents, company_profile: companyProfile, result: analysis,
        document_gaps: snapshotDocumentGaps, snapshot_record: registeredSnapshot,
      });
      await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: currentProfile.id, occurred_at: new Date().toISOString(), notes: JSON.stringify({ ...analysis, analysis_run_id: registered.run_id, report_title: 'Preanálisis por reglas SIIO', auto_import: true, source: sourceLabel }) }).select('id').single());
    },
  });
  // La marca de "documentos del aviso nuevo importados" va sólo después del snapshot publicado.
  if (phaseChange) await recordAgt002PhaseChangeDocumentsImported(database, opportunityId, { actorId: currentProfile.id, noticeUid: phaseChange.noticeUid, newSetHash: phaseChange.newSetHash, snapshotId: registeredSnapshot.id, startedAt: phaseChange.startedAt, documentCount: phaseChange.ordered.documents.length, newDocumentCount: phaseChange.ordered.newCount, changedCount: refreshSummary.new_count + refreshSummary.updated_count, retiredCount, incomingNames: phaseChange.incomingNames, archived: phaseChange.obsolete.archive, doubts: phaseChange.obsolete.doubts });
  const records = await getTenderDocumentRecords(database, opportunityId);
  return {
    ...records,
    ...refreshSummary,
    imported_count: refreshSummary.new_count + refreshSummary.updated_count + refreshSummary.unchanged_count,
    official_document_coverage: officialCoverage,
    ...(phaseChange ? { changed_count: refreshSummary.new_count + refreshSummary.updated_count, retired_count: retiredCount, incoming_names: phaseChange.incomingNames, archived: phaseChange.obsolete.archive, archive_doubts: phaseChange.obsolete.doubts } : samePortfolioOutcome),
    analysis_generated: analysisGenerated && Boolean(records.analysis)
  };
}
async function convertTenderToOpportunity(database, tender, currentProfile) {
  if (!tender?.source || !tender?.entity || !tender?.title) throw new Error('Licitación inválida para convertir.');
  if (!(await tenderTableAvailable(database))) throw new Error('La tabla psi_public_tenders aún no existe. Aplica la migración para convertir licitaciones.');
  const stableKey = String(tender.stable_key || tender.id || stableTenderKey(tender)).trim();
  const tenderRecord = await getPersistedTenderByStableKey(database, stableKey);
  if (!isTenderTrackableStatus(tenderRecord)) throw trackingError('No se puede convertir una licitación cancelada, revocada o declarada desierta.', 409);
  const officialState = await revalidateTenderOfficialStatus(tenderRecord);
  if (!isTenderTrackableStatus(officialState)) throw trackingError('No se puede convertir una licitación cancelada, revocada o declarada desierta.', 409);
  const revalidatedTenderRow = { ...tenderRecord, status: officialState.status, raw: { ...tenderRecord?.raw, ...officialState?.raw } };
  requireTenderCompetibleForConversion(revalidatedTenderRow);
  const canonicalTender = dbTenderToPublic(revalidatedTenderRow);
  const owner = await findTenderOwner(database, currentProfile);
  const payload = buildTenderOpportunityPayload(canonicalTender, currentProfile.role === 'comercial' ? currentProfile : owner);
  const conversion = await callTenderOpportunityConversion(database, tenderRecord.id, payload, tenderRecord.tracking_updated_at, currentProfile);
  const opportunityId = conversion.opportunity_id;
  if (isTenderDurablePipelineEnabled(process.env)) {
    const jobCreatedAt = Date.now();
    const job = await callCreateTenderProcessingJob(database, {
      tenderId: tenderRecord.id,
      opportunityId,
      pipelineVersion: TENDER_PIPELINE_VERSION,
      requestedBy: currentProfile.id,
    });
    agt002AnalysisObservability.record('job_created', {
      job_id: job.job_id, tender_id: tenderRecord.id, opportunity_id: opportunityId, status: job.status,
    });
    const dispatch = await dispatchTenderProcessingAfterConversion({
      enabled: agt002AnalysisConfig.TENDER_IMMEDIATE_DISPATCH,
      job,
      runOnce: () => createTenderProcessingWorker(buildTenderProcessingWorkerDeps(database)).runOnce({ timeBudgetMs: 45_000 }),
      onError: event => console.warn('tender_immediate_dispatch_failed', {
        event: event.event,
        job_id: event.job_id,
        error_code: event.error_code,
      }),
    });
    agt002AnalysisObservability.record('conversion_dispatched', {
      job_id: job.job_id, tender_id: tenderRecord.id, opportunity_id: opportunityId,
      dispatch_status: dispatch.status, worker_status: dispatch.worker_status || null, error_code: dispatch.error_code || null,
      duration_ms: Date.now() - jobCreatedAt,
    });
    if (job.outcome === 'created' && dispatch.status === 'dispatched') {
      // Only measurable on the immediate-dispatch path: creation and this claim happen
      // within the same request. Jobs picked up later by the scheduler have no JS-visible
      // creation timestamp to diff against (would require a schema change, out of scope here).
      agt002AnalysisObservability.record('first_claim_latency', {
        job_id: job.job_id, tender_id: tenderRecord.id, latency_ms: Date.now() - jobCreatedAt,
      });
    }
    return {
      id: opportunityId,
      tender_id: tenderRecord.id,
      duplicate: !!conversion.duplicate,
      processing: {
        job_id: job.job_id,
        status: job.status,
        current_step: job.current_step,
        automatic_analysis: isTenderAutoAnalysisEnabled(process.env),
        dispatch_status: dispatch.status,
      },
    };
  }
  let document_import_status = 'no_aplica';
  let document_import_error = null;
  if ((canonicalTender.source === 'SECOP II' || canonicalTender.source === 'ESU Contratación') && canonicalTender.url) {
    try {
      const importResult = await refreshTenderDocumentsFromOfficialSource(database, opportunityId, currentProfile, { analyze: true });
      document_import_status = importResult.analysis_generated ? 'analisis_generado' : 'fallo_importacion';
      if (!importResult.analysis_generated) {
        document_import_error = `No se pudo generar análisis: ${importResult.imported_count} documentos vigentes, ${importResult.failed_count} fallidos.`;
        await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: currentProfile.id, occurred_at: new Date().toISOString(), notes: JSON.stringify({ kind: 'tender_document_import_error', auto_import: true, source: canonicalTender.source, error: document_import_error }) }).select('id').single());
      }
    } catch (error) {
      document_import_status = 'fallo_importacion';
      document_import_error = error?.message || String(error);
      await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: currentProfile.id, occurred_at: new Date().toISOString(), notes: JSON.stringify({ kind: 'tender_document_import_error', auto_import: true, source: canonicalTender.source, error: document_import_error }) }).select('id').single());
    }
  }
  return { id: opportunityId, duplicate: !!conversion.duplicate, document_import_status, document_import_error };
}
/**
 * Crear a mano un proceso que no está en SECOP (Juan, 2026-10-29). Mismo destino que una conversión del Radar —la
 * pareja licitación + oportunidad de la que cuelga todo el seguimiento— con los datos que declara una persona.
 *
 * Qué NO hace, porque no hay fuente oficial de la cual importar: no crea trabajo de procesamiento ni importa
 * documentos. Los documentos entran por la carga manual y el primer análisis lo pide el botón "Volver a analizar",
 * que desde el 2026-10-29 también lanza el primero cuando no hay ninguno.
 */
async function createManualTenderProcess(database, body, currentProfile) {
  if (!(await tenderTableAvailable(database))) throw new Error('La tabla psi_public_tenders aún no existe. Aplica la migración para crear procesos a mano.');
  // Mismo responsable por omisión que la conversión: la encargada de Licitaciones, salvo que quien registra sea
  // comercial, en cuyo caso el proceso queda a su nombre.
  const owner = currentProfile.role === 'comercial' ? currentProfile : await findTenderOwner(database, currentProfile);
  try {
    const created = await callManualTenderOpportunityCreation(database, { ...(body || {}), owner_id: owner.id }, currentProfile);
    return { id: created.opportunity_id, opportunity_id: created.opportunity_id, tender_id: created.tender_id, stable_key: created.stable_key };
  } catch (error) {
    throw manualTenderProcessFailure(error);
  }
}
/**
 * El error que ve quien registra. La función de la 165 puede no estar todavía —el código tolera que la migración no
 * haya corrido— y ese caso no es un 400 de datos: es una capacidad que falta.
 */
function manualTenderProcessFailure(error) {
  if (error?.status) return error;
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  if (code === 'PGRST202' || code === '42883' || message.includes('psi_create_manual_tender_opportunity')) {
    const unavailable = new Error('Crear procesos a mano todavía no está habilitado en la base de datos (falta aplicar la migración 165).');
    unavailable.status = 503;
    return unavailable;
  }
  const mapped = new Error(message || 'No fue posible crear el proceso.');
  mapped.status = code === '23505' ? 409 : code === '42501' ? 403 : 400;
  return mapped;
}
async function markTenderOpportunityDiscarded(database, opportunityId, currentProfile, reason) {
  await ensureTenderOpportunity(database, opportunityId, currentProfile);
  const notes = String(reason || 'Descartada después de revisión documental / comercial.').trim();
  const { data: tender, error } = await database.from('psi_public_tenders')
    .select('id,tracking_updated_at')
    .eq('converted_opportunity_id', opportunityId)
    .maybeSingle();
  if (error) throw error;
  return await callTenderOpportunityDiscard(database, opportunityId, {
    note: notes,
    expected_tracking_updated_at: tender?.tracking_updated_at ?? null,
  }, currentProfile);
}

async function exitTenderOpportunity(database, opportunityId, currentProfile, input) {
  await ensureTenderOpportunity(database, opportunityId, currentProfile);
  const { data: tender, error } = await database.from('psi_public_tenders')
    .select('id,internal_status,tracking_updated_at')
    .eq('converted_opportunity_id', opportunityId)
    .maybeSingle();
  if (error) throw error;
  if (!tender) { const missing = new Error('La licitación vinculada no existe.'); missing.status = 404; throw missing; }
  return await callTenderOpportunityExit(database, opportunityId, {
    destination: input?.destination,
    note: input?.reason,
    expected_tracking_updated_at: tender.tracking_updated_at,
  }, currentProfile);
}

async function resolveTenderPipelineSourceContext(database, opportunityId) {
  const opportunity = await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('id', opportunityId).single());
  const sourceUrl = getTenderSourceUrlFromOpportunity(opportunity);
  const officialUrl = secopOfficialUrl(sourceUrl);
  if (/community\.secop\.gov\.co/i.test(officialUrl)) {
    return { opportunity, sourceLabel: 'SECOP II', referer: officialUrl, sourceUrl };
  }
  if (/^https:\/\/esucontratacion\.com\/procesos\/view\/\d+/i.test(sourceUrl)) {
    return { opportunity, sourceLabel: 'ESU Contratación', referer: sourceUrl, sourceUrl };
  }
  throw new Error('La importación automática solo está disponible para enlaces oficiales SECOP II o ESU Contratación.');
}

/** Wires the durable worker (tender-processing-worker.js) to real DB RPCs and
 * to the same SECOP/ESU/AGT-002 helpers already used by the synchronous
 * compat path, so the internal endpoint never re-implements that logic. */
function buildTenderProcessingWorkerDeps(database) {
  return {
    analysisConfig: agt002AnalysisConfig,
    observability: agt002AnalysisObservability,
    now: () => Date.now(),
    claimJob: () => claimTenderProcessingJob(database, { leaseSeconds: 90 }),
    updateJob: (jobId, leaseId, patch) => updateTenderProcessingJob(database, jobId, leaseId, patch, {
      releaseLease: agt002AnalysisConfig.TENDER_CONTINUOUS_DRAIN,
    }),
    recordImportItem: item => recordTenderImportItem(database, item),
    appendEvent: event => appendTenderProcessingEvent(database, event),

    // Misma regla de oportunidad activa que el resto de AGT-002 (tender-opportunity-stage.js).
    readOpportunityInactiveReason: ({ opportunityId, tenderId }) => agt002PhaseChangeOpportunityBlocker(database, opportunityId, tenderId),

    revalidateOfficialStatus: async ({ tenderId }) => {
      const tenderRow = await must(database.from('psi_public_tenders').select('*').eq('id', tenderId).single());
      const officialState = await revalidateTenderOfficialStatus(tenderRow);
      return { terminal: !isTenderTrackableStatus(officialState) };
    },

    discoverDocuments: async ({ jobId, opportunityId }) => {
      const { sourceLabel, referer, sourceUrl } = await resolveTenderPipelineSourceContext(database, opportunityId);
      let docs;
      if (sourceLabel === 'SECOP II') {
        const process = await resolveSecopProcessByExactUrl(referer);
        docs = await listSecopDocumentsByPortfolio(process.id_del_portafolio);
      } else {
        docs = await listEsuDocumentsFromProcessUrl(sourceUrl);
      }
      const nameGetter = d => (sourceLabel === 'SECOP II' ? d.nombre_archivo : d.name);
      // La identidad con la que se enumera un omitido es la MISMA con la que se
      // habría registrado el import item, de modo que el hueco durable nombra al
      // documento que falta y no a una identidad paralela.
      const { selected, coverage } = selectTenderOfficialDocuments(docs, {
        nameGetter,
        idGetter: d => normalizeTenderSourceDocumentId(sourceLabel === 'SECOP II'
          ? String(d.id_documento || deterministicDocumentFallbackId({ name: d.nombre_archivo, url: d.url_descarga_documento.url }).slice(0, 24))
          : esuDocumentId(d)),
      });
      const items = selected.map(doc => {
        const name = nameGetter(doc);
        const url = sourceLabel === 'SECOP II' ? doc.url_descarga_documento.url : doc.url;
        const sourceDocumentId = normalizeTenderSourceDocumentId(sourceLabel === 'SECOP II'
          ? String(doc.id_documento || deterministicDocumentFallbackId({ name: doc.nombre_archivo, url }).slice(0, 24))
          : esuDocumentId(doc));
        return { source: sourceLabel, sourceDocumentId, sourceUrl: url, name, critical: isCriticalTenderDocument(name) };
      });
      // Bounded concurrency: up to 40 items (the official selection cap) each
      // need their own recordTenderImportItem RPC round-trip. Sequential
      // awaits ran past the caller's request timeout before updateJob could
      // run; unlimited Promise.all would still risk saturating the DB pool.
      await runInConcurrentChunks(items, TENDER_DISCOVERY_RECORD_CONCURRENCY, item =>
        recordTenderImportItem(database, { jobId, ...item, status: 'pending' }));
      // Estructurado a propósito: el worker cuenta los importables y hace durable
      // cada omitido. Devolver solo la lista plana volvería a perder, en silencio,
      // la diferencia entre "estaban los 7" y "eran 43 y están 40".
      return { items, coverage };
    },

    importOneDocument: async ({ jobId, opportunityId, tenderId, document }) => {
      const { referer } = await resolveTenderPipelineSourceContext(database, opportunityId);
      const actor = await getTenderProcessingJobActor(database, jobId);
      const sourceDocumentId = normalizeTenderSourceDocumentId(document.sourceDocumentId);
      const currentVersion = await getCurrentTenderDocumentVersion(database, opportunityId, document.source, sourceDocumentId);
      const result = await refreshOfficialTenderDocument({
        opportunityId,
        source: document.source,
        document: {
          name: document.name,
          mime_type: document.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream',
          document_type: normalizeDocumentType('', document.name),
          source_url: document.sourceUrl,
          source_document_id: sourceDocumentId,
        },
        currentVersion,
        download: doc => (document.source === 'SECOP II'
          ? downloadSecopDocument({ url_descarga_documento: { url: doc.source_url }, nombre_archivo: doc.name }, referer)
          : downloadEsuDocument({ url: doc.source_url, name: doc.name }, referer)),
        cleanName: cleanFileName,
        extractText: extractTypedTextFromTenderFile,
        ensureStorage: () => ensureTenderBucket(database),
        upload: async (storagePath, buffer, mimeType) => {
          const { error } = await database.storage.from(tenderDocumentBucket).upload(storagePath, buffer, { contentType: mimeType, upsert: true });
          if (error) throw error;
        },
        recordVersion: async version => {
          const response = await database.rpc('psi_record_tender_document_version', {
            p_opportunity_id: opportunityId, p_tender_id: tenderId, p_source: document.source, p_source_document_id: version.source_document_id,
            p_name: version.name, p_content_hash: version.content_hash, p_storage_path: version.storage_path,
            p_mime_type: version.mime_type || 'application/octet-stream', p_size_bytes: version.size_bytes,
            p_document_type: normalizeDocumentType(version.document_type, version.name), p_extracted_text: version.extracted_text,
            p_source_url: version.source_url || null, p_actor_id: actor.requested_by,
            // Importación oficial por el trabajador de procesamiento: mismo caso que arriba.
            p_origin: 'entidad',
          });
          if (response.error) throw response.error;
          return response.data;
        },
        recordExtraction: ({ extraction, version }) => recordTenderDocumentExtraction(database, extraction, {
          opportunityId, tenderId, documentVersionId: version.id, actorId: actor.requested_by,
        }),
      });
      return {
        status: result.status === 'unchanged' ? 'unchanged' : 'imported',
        // Texto utilizable derivado del estado tipado de extracción, nunca fijo: un ZIP
        // cuya extracción es 'gap' se importó y se versionó, pero no aporta nada
        // analizable y no puede empujar el job a ready_for_snapshot. Una versión
        // 'unchanged' no reextrae (no trae extraction_status) y su texto ya está
        // verificado, así que sigue contando como utilizable.
        hasText: result.extraction_status !== 'gap',
        documentVersionId: result.version?.id || currentVersion?.id || null,
      };
    },

    // Runs once the snapshot exists (§3 above), so every persisted chunk/gap can be tied
    // to a real snapshot_id. Covers every current document version for the opportunity —
    // no 12-document/3,000-character ceiling (that ceiling belongs only to
    // agt002-preview-input.js's historical evidence-preparation path, unrelated here) —
    // plus any import item that never became a document version (failed_terminal), which
    // the pure chunker (agt002-document-chunks.js) can never see. Persistence is via the
    // narrow service_role RPC (psi_record_tender_document_chunk, migration 052), which
    // itself dedupes by chunk_id so a retried phase never duplicates rows.
    chunkDocuments: async ({ jobId, tenderId, opportunityId, snapshotId }) => {
      const actor = await getTenderProcessingJobActor(database, jobId);
      const versionsResponse = await database.from('psi_tender_document_versions')
        .select('id,source_document_id,name,document_type,version,content_hash,extracted_text,current,created_at')
        .eq('opportunity_id', opportunityId)
        .eq('current', true);
      if (versionsResponse.error) throw versionsResponse.error;
      const versionRows = versionsResponse.data || [];
      const extractionRows = await loadTenderDocumentExtractionRows(database, versionRows.map(version => version.id));
      const canonicalExtractions = selectCanonicalExtractionsByDocumentVersion(extractionRows.rows);
      const currentVersions = canonicalizeTenderDocuments(versionRows).map(version =>
        mergeCanonicalExtractionIntoDocument(version, canonicalExtractions.get(version.id), version.extracted_text));

      const failedItemsResponse = await database.from('psi_tender_document_import_items')
        .select('source_document_id')
        .eq('job_id', jobId)
        .eq('status', 'failed_terminal');
      if (failedItemsResponse.error) throw failedItemsResponse.error;
      const failedTerminalItems = failedItemsResponse.data || [];

      const documents = currentVersions.map(version => ({
        document_id: version.source_document_id,
        document_version_id: version.id,
        opportunity_id: opportunityId,
        snapshot_id: snapshotId,
        document_type: version.document_type,
        name: version.name,
        version: version.version,
        content_hash: version.content_hash,
        current: version.current,
        extracted_text: version.extracted_text,
      }));

      const { chunks, gaps } = buildAgt002DocumentChunks(documents);

      await runInConcurrentChunks(chunks, TENDER_CHUNK_RECORD_CONCURRENCY, chunk => recordTenderDocumentChunk(database, {
        opportunityId, tenderId, documentVersionId: chunk.document_version_id, snapshotId,
        chunkId: chunk.chunk_id, evidenceRef: chunk.evidence_ref, documentType: chunk.document_type,
        name: chunk.name, version: chunk.version, contentHash: chunk.content_hash,
        page: chunk.page, section: chunk.section, chunkIndex: chunk.chunk_index,
        text: chunk.text, chunkHash: chunk.chunk_hash, current: chunk.current,
        precedence: chunk.precedence, supersededByAddendum: chunk.superseded_by_addendum,
        actorId: actor.requested_by,
      }));

      const gapDetails = [
        ...gaps.map(gap => ({ document_id: gap.document_id, reason: gap.reason })),
        ...failedTerminalItems.map(item => ({ document_id: item.source_document_id, reason: 'failed_terminal' })),
      ];

      return {
        documents: documents.length + failedTerminalItems.length,
        chunks: chunks.length,
        gaps: gapDetails.length,
        gapDetails,
      };
    },

    publishSnapshot: async ({ jobId, tenderId, opportunityId }) => {
      const actor = await getTenderProcessingJobActor(database, jobId);
      const beginRefresh = await database.rpc('psi_begin_tender_document_refresh', { p_opportunity_id: opportunityId, p_tender_id: tenderId });
      if (beginRefresh.error) throw beginRefresh.error;
      const refreshToken = String(beginRefresh.data || '').trim();
      if (!refreshToken) throw new Error('No fue posible iniciar la publicación gobernada del snapshot.');
      const records = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
      const currentDocs = records.documents.filter(document => document.current !== false);
      const companyProfile = await getTenderCompanyProfile(database);
      // El hueco se ata al manifiesto inmutable ANTES de que exista el snapshot, no
      // después: requestAgt002 resuelve sus huecos leyendo este manifiesto
      // (loadAgt002TenderRequirementDocumentGaps), así que un gap de extracción publicado
      // más tarde como evento ya nunca llegaría a Vig-IA.
      const documentGaps = deriveTenderDocumentExtractionGaps(currentDocs);
      const registered = await registerTenderDocumentSnapshot(database, {
        opportunity_id: opportunityId, tender_id: tenderId, actor_id: actor.requested_by,
        refresh_token: refreshToken, documents: currentDocs, company_profile: companyProfile,
        document_gaps: documentGaps,
      });
      return { id: registered.id };
    },

    requestAgt002: async ({ jobId, tenderId, opportunityId, snapshotId }) => {
      const actor = await getTenderProcessingJobActor(database, jobId);
      const canonicalOnly = agt002AnalysisConfig.AGT002_CANONICAL_ONLY === true;
      const attemptContext = { snapshot_id: snapshotId, opportunity_id: opportunityId, tender_id: tenderId };
      const appendAttempt = (attemptKey, state, extra = {}) => appendAgt002AnalysisAttempt(database, {
        ...attemptContext, attempt_key: attemptKey, state, ...extra,
      });
      const unavailable = async reason => {
        if (!canonicalOnly) return { status: 'rules_fallback' };
        const attemptKey = computeAgt002PreviewIdempotencyKey({ snapshotId, policyVersion: `unavailable:${reason}`, model: 'unavailable' });
        try {
          await appendAttempt(attemptKey, 'queued');
          await appendAttempt(attemptKey, 'unavailable', { error_code: `AGT002_${reason.toUpperCase()}`, error_message: 'Vig-IA no está disponible; el análisis queda pendiente.' });
        } catch (error) {
          return { status: 'error', error };
        }
        return { status: 'unavailable', reason };
      };

      if (!actor.analysis_authorized_by) return unavailable('not_authorized');
      if (!isTenderAutoAnalysisEnabled(process.env)) return unavailable('auto_disabled');
      if (!isAgt002PreviewConfigured(process.env)) return unavailable('not_configured');

      const opportunity = await must(database.from('v_psi_sales_opportunity_enriched').select(AGT002_OPPORTUNITY_CONTEXT_SELECT).eq('id', opportunityId).single());
      const contextV2Sections = await loadAgt002OpportunityContextV2(database, { opportunityId, tenderId, opportunity });
      const companyDossierV2 = await loadAgt002CompanyDossier(database);
      const records = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
      const currentDocs = records.documents.filter(document => document.current !== false);
      const companyProfile = await getTenderCompanyProfile(database);
      const deepAnalysis = buildTenderDocumentAnalysis(opportunity, currentDocs, companyProfile);

      let claimId = null;
      let idempotencyKey = null;
      let attemptStarted = false;
      try {
        const config = getAgt002PreviewRuntimeConfig(process.env);
        // F3: same ordering as the enqueue path — governance (and its evidence identity) is
        // loaded once, before the context version and before the idempotency reservation.
        const integralV3Governance = await loadAgt002IntegralV3GovernanceIfEnabled(database, opportunityId);
        const legalCorpusContext = await loadAgt002LegalCorpusContextIfEnabled(database);
        const contextVersion = canonicalOnly ? await registerAgt002ContextVersion(database, {
          opportunity_id: opportunityId, tender_id: tenderId, snapshot_id: snapshotId, actor_id: actor.requested_by,
          company_evidence_identity: integralV3Governance?.evidenceIdentity ?? null,
          context: { snapshot_id: snapshotId, ...contextV2Sections, company_dossier: companyDossierV2, human_evidence: [] },
        }) : null;
        const documentRetrieval = agt002AnalysisConfig.AGT002_DOCUMENT_RETRIEVAL === true;
        const analysisDocuments = documentRetrieval
          ? adaptAgt002RetrievalDocuments(currentDocs, { opportunityId, snapshotId })
          : currentDocs;
        const documentGaps = await loadAgt002TenderRequirementDocumentGaps(database, { snapshotId, jobId });
        // Same fail-closed gate as the enqueue path: the inventory only exists when
        // AGT002_DOCUMENT_RETRIEVAL builds the evidence packet that carries it.
        const inventoryIdentity = documentRetrieval
          ? tenderRequirementInventoryIdentity(buildAgt002TenderRequirementInventory({
            snapshotId,
            documents: analysisDocuments,
            documentGaps,
          }))
          : {};
        const policyVersion = agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3
          ? AGT002_INTEGRAL_V3_POLICY_VERSION
          : config.policyVersion;
        idempotencyKey = computeAgt002PreviewIdempotencyKey({
          snapshotId,
          policyVersion,
          model: config.model,
          contextVersionId: contextVersion?.id,
          legalCorpusVersionId: legalCorpusContext?.legal_corpus_version_id,
          contractVersion: agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3 ? AGT002_INTEGRAL_V3_CONTRACT_VERSION : null,
          ...agt002EvidenceIdentityKeyParams(integralV3Governance?.evidenceIdentity),
          ...inventoryIdentity,
        });
        const claim = await claimAgt002PreviewRun(database, { idempotencyKey, dailyMaxRuns: config.dailyMaxRuns, maxConcurrent: config.maxConcurrent, leaseSeconds: config.leaseSeconds });
        if (claim.status === 'existing') {
          const existingRun = await findAgt002PreviewRun(database, idempotencyKey, { canonicalOnly });
          if (!existingRun) return { status: 'error', error: new Error('La ejecución Vig-IA reservada no está disponible.') };
          return { status: 'completed', analysisRunId: existingRun.run_id };
        }
        if (claim.status === 'in_progress') return { status: 'busy' };
        if (claim.status === 'quota' || claim.status === 'saturated') {
          if (canonicalOnly) {
            await appendAttempt(idempotencyKey, 'queued');
            await appendAttempt(idempotencyKey, 'retry_wait', { error_code: `AGT002_${claim.status.toUpperCase()}`, error_message: 'Vig-IA está esperando capacidad.' });
          }
          return { status: claim.status };
        }
        claimId = claim.claim_id;
        if (canonicalOnly) {
          await appendAttempt(idempotencyKey, 'queued');
          attemptStarted = true;
          await appendAttempt(idempotencyKey, 'running');
        }
        // integralV3Governance was already loaded above, before the context version — never
        // reread here.
        const engine = createAgt002PreviewRuntime({
          environment: process.env,
          countDailyRuns: () => countAgt002PreviewRunsToday(database),
          manizalesManifestSource: await selectAgt002ManizalesManifestForTender(database, { opportunityId, tenderId }),
          database,
          previewClaim: { idempotencyKey, claimId, leaseSeconds: config.leaseSeconds },
          legalCorpusContext,
          ...(integralV3Governance ? {
            companyEvidenceRegistryEntries: integralV3Governance.companyEvidenceRegistryEntries,
            companyEvidenceInventorySnapshot: integralV3Governance.companyEvidenceInventorySnapshot,
            companyEvidenceAsOf: integralV3Governance.evidenceAsOf,
            categoryOverrides: integralV3Governance.categoryOverrides,
            evidenceClassLinkByRequirementId: integralV3Governance.evidenceClassLinkByRequirementId,
            governanceProvenance: integralV3Governance.governanceProvenance,
            contextVersionId: contextVersion?.id ?? null,
          } : {}),
        });
        const envelope = await engine.analyze({ opportunity, documents: analysisDocuments, documentGaps, companyProfile, deepAnalysis, snapshotId, canonicalOnly, contextV2Sections: { ...contextV2Sections, company_dossier: companyDossierV2 } }, { idempotencyKey });
        let stakeholderBriefPreview;
        try {
          stakeholderBriefPreview = buildAgt002StakeholderBriefPreview({
            enabled: agt002AnalysisConfig.AGT002_STAKEHOLDER_BRIEF_PREVIEW,
            opportunityId,
            envelope,
            governedInput: null,
          });
        } catch {
          stakeholderBriefPreview = { status: 'unavailable', stakeholder_brief: null, missing_inputs: [] };
        }
        await renewAgt002PreviewClaim(database, { idempotencyKey, claimId, leaseSeconds: config.leaseSeconds });
        const registeredRun = await registerAgt002PreviewAnalysis(database, { opportunity_id: opportunityId, tender_id: tenderId, snapshot_id: snapshotId, envelope, canonicalOnly, context_version_id: contextVersion?.id, expectedManifestScope: engine.manifestScope ?? null, expectedIdempotencyKey: idempotencyKey, requireTenderRequirementInventory: documentRetrieval, semanticSourceDocuments: analysisDocuments, evidenceIdentity: integralV3Governance?.evidenceIdentity ?? null });
        if (canonicalOnly) await appendAttempt(idempotencyKey, 'completed', { analysis_run_id: registeredRun.run_id });
        return { status: 'completed', analysisRunId: registeredRun.run_id, stakeholderBriefPreview };
      } catch (error) {
        if (canonicalOnly && attemptStarted && idempotencyKey) {
          try { await appendAttempt(idempotencyKey, 'unavailable', { error_code: error?.code || 'AGT002_UNAVAILABLE', error_message: 'Vig-IA no completó el análisis; se reintentará.' }); }
          catch { console.warn('agt002_attempt_state_failed', { event: 'agt002_attempt_state_failed' }); }
        }
        return { status: 'error', error };
      } finally {
        if (claimId && idempotencyKey) {
          try { await releaseAgt002PreviewClaim(database, { idempotencyKey, claimId }); }
          catch { console.warn('agt002_preview_claim_release_failed', { event: 'agt002_preview_claim_release_failed' }); }
        }
      }
    },
  };
}

// Una licitación sin documentos no siempre es un expediente que alguien deba completar: casi siempre
// la entidad todavía no los publicó y el pipeline ya tiene cita para volver a mirar
// (tender-empty-discovery.js). Hasta el 2026-10-29 esa razón quedaba escrita en el trabajo y la bandeja
// igual mostraba "Completar o importar documentos", pidiéndole a una persona algo que no tenía cómo
// resolver. Esto la trae para que la tarjeta pueda decir lo que de verdad está pasando. Nunca lanza:
// si la lectura falla, la tarjeta se comporta como antes.
async function readTenderDocumentsPendingSource(database, opportunityId) {
  if (!opportunityId) return null;
  try {
    const { data } = await database.from('psi_tender_processing_jobs')
      .select('status,last_error_code,last_error_message,next_attempt_at,attempt_count')
      .eq('opportunity_id', opportunityId)
      .in('last_error_code', [TENDER_DOCUMENTS_NOT_PUBLISHED_CODE, TENDER_EMPTY_DISCOVERY_EXHAUSTED_CODE])
      .order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (!data?.last_error_code) return null;
    return {
      reason_code: data.last_error_code,
      reason: data.last_error_message || null,
      next_check_at: data.next_attempt_at || null,
      attempt: Number(data.attempt_count || 0),
      parked: data.status === 'needs_attention',
    };
  } catch (_error) { return null; }
}

export async function buildTenderOpportunitySummary(database, tender, { opportunity = null, latestDecision = null } = {}) {
  const fallback = {
    ...dbTenderToPublic(tender), opportunity_id: tender.converted_opportunity_id,
    document_count: 0, missing_document_count: 0, document_import_status: 'error', document_import_error: null,
    documents_pending_source: null,
    go_no_go: 'Pendiente', recommendation: 'Pendiente', decision: latestDecision?.decision || null,
    decided_by_name: latestDecision?.psi_sales_profiles?.full_name || null, decided_at: latestDecision?.decided_at || null,
    tender_offer_status: opportunity?.tender_offer_status || 'pendiente_decision', risk: 'Pendiente', checklist_progress: null,
    preparation_status: 'pendiente', human_pending_count: 0, sharepoint_status: 'pendiente', sharepoint_url: null,
    dossier_error: 'No se pudo cargar el expediente.',
    owner_name: opportunity?.owner_name || null,
    offer_value: opportunity?.offer_value ?? tender.value ?? null,
    expected_close_date: opportunity?.expected_close_date || tender.deadline_at || null,
    last_updated_at: opportunity?.updated_at || tender.tracking_updated_at || tender.last_seen_at || null,
    tracking_blocker: tender.tracking_blocker || null,
    tracking_next_action: tender.tracking_next_action || null,
    tracking_due_at: tender.tracking_due_at || null,
    archived_at: opportunity?.archived_at || null,
    archived_by: opportunity?.archived_by || null,
    archive_note: opportunity?.archive_note || null,
    vigia_analysis: await readTenderOpportunityVigiaAnalysis(database, tender.converted_opportunity_id),
  };
  try {
    const records = await getTenderDocumentRecords(database, tender.converted_opportunity_id);
    const preparationRecords = await getTenderOfferPreparationRecords(database, tender.converted_opportunity_id);
    const currentDocuments = records.documents.filter(document => document.current !== false);
    const analysis = records.analysis?.status === 'completed' && records.analysis?.current === true ? records.analysis : null;
    const importFailureIsCurrent = records.import_error && (!analysis || !analysis.created_at || !records.import_error.created_at || Date.parse(records.import_error.created_at) >= Date.parse(analysis.created_at));
    const preparation = preparationRecords.preparation;
    const recommendation = importFailureIsCurrent ? 'Pendiente' : analysis?.go_no_go?.decision || analysis?.recommendation || 'Pendiente';
    // Sólo cuando no hay ni un documento vigente: con documentos cargados el expediente ya avanzó y
    // la espera de la fuente dejó de ser lo que explica la tarjeta.
    const documentsPendingSource = currentDocuments.length || importFailureIsCurrent
      ? null
      : await readTenderDocumentsPendingSource(database, tender.converted_opportunity_id);
    return {
      ...fallback, document_count: currentDocuments.length, documents_pending_source: documentsPendingSource,
      missing_document_count: (analysis?.checklist || []).filter(item => /pendiente|falta/i.test(String(item))).length,
      document_import_status: importFailureIsCurrent ? 'fallo_importacion' : analysis ? 'analisis_generado' : currentDocuments.length ? 'documentos_cargados' : 'pendiente_documentos',
      document_import_error: importFailureIsCurrent ? 'La importación automática de documentos falló. Reintente o cargue los documentos manualmente.' : null,
      go_no_go: recommendation, recommendation, risk: importFailureIsCurrent ? 'Pendiente' : analysis?.go_no_go?.risk || analysis?.risk || 'Pendiente',
      checklist_progress: preparation?.checklist_summary || null, preparation_status: preparation?.status || 'pendiente',
      human_pending_count: preparation?.human_required_items?.length || 0, sharepoint_status: preparation?.sharepoint_folder?.status || 'pendiente',
      sharepoint_url: preparation?.sharepoint_folder?.url || null, dossier_error: null
    };
  } catch (_error) { return fallback; }
}
export const buildTenderDossierSummary = buildTenderOpportunitySummary;
// Último análisis oficial de Vig-IA (AGT-002, corrida canónica) y si hay uno en cola o corriendo. La tarjeta de la
// bandeja lo muestra en vez del estado del preanálisis antiguo; si la lectura falla, la tarjeta sigue sin él.
const TENDER_VIGIA_ACTIVE_JOB_STATUSES = ['QUEUED', 'CLAIMED', 'RUNNING', 'NEEDS_ATTENTION'];
async function readTenderOpportunityVigiaAnalysis(database, opportunityId) {
  if (!opportunityId) return null;
  try {
    const [runs, jobs] = await Promise.all([
      must(database.from('psi_tender_analysis_runs').select('id,analysis_kind,completed_at,recommendation:result->recommendation')
        .eq('opportunity_id', opportunityId).eq('canonical', true).eq('status', 'completed').order('completed_at', { ascending: false }).limit(1)),
      must(database.from('psi_agt002_initial_analysis_jobs').select('status').eq('opportunity_id', opportunityId)
        .in('status', TENDER_VIGIA_ACTIVE_JOB_STATUSES).limit(1)),
    ]);
    const run = runs?.[0] || null;
    const recommendation = run?.recommendation && typeof run.recommendation === 'object' ? run.recommendation : null;
    return {
      run_id: run?.id || null,
      analysis_kind: run?.analysis_kind || null,
      completed_at: run?.completed_at || null,
      recommendation_kind: typeof recommendation?.kind === 'string' ? recommendation.kind : null,
      recommendation_label: typeof recommendation?.label === 'string' ? recommendation.label : null,
      confidence: typeof recommendation?.confidence === 'string' ? recommendation.confidence : null,
      in_progress: Boolean(jobs?.length),
    };
  } catch (_error) { return null; }
}

const tenderDossierDefaultLimit = 50;
const tenderDossierMaxLimit = 50;
const tenderDossierMaxOffset = 10000;
const tenderOpportunityFilters = new Set(['all', 'por_decidir', 'en_curso', 'cerradas', 'pending_decision', 'go_authorized', 'in_preparation', 'submitted', 'closed', 'archivadas']);

function parseTenderDossierPage(query = {}) {
  const parse = (value, fallback, maximum, label) => {
    if (value === undefined || value === '') return fallback;
    if (!/^\d+$/.test(String(value))) { const error = new Error(`${label} debe ser un entero positivo.`); error.status = 400; throw error; }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed > maximum) { const error = new Error(`${label} debe estar entre 0 y ${maximum}.`); error.status = 400; throw error; }
    return parsed;
  };
  const limit = parse(query.limit, tenderDossierDefaultLimit, tenderDossierMaxLimit, 'El límite');
  if (limit < 1) { const error = new Error(`El límite debe estar entre 1 y ${tenderDossierMaxLimit}.`); error.status = 400; throw error; }
  const filter = String(query.filter || 'all');
  if (!tenderOpportunityFilters.has(filter)) { const error = new Error('El filtro de oportunidades no es válido.'); error.status = 400; throw error; }
  return { limit, offset: parse(query.offset, 0, tenderDossierMaxOffset, 'El desplazamiento'), filter };
}

/** Lists one SQL-bounded page (at most 50 rows); only document enrichment is per-card. */
export async function listTenderOpportunities(database, query = {}) {
  const { limit, offset, filter } = parseTenderDossierPage(query);
  const page = await must(database.rpc('psi_list_tender_opportunity_page', {
    p_filter: filter,
    p_limit: limit,
    p_offset: offset,
  }));
  if ((page || []).length > tenderDossierMaxLimit) throw new Error('La consulta paginada devolvió más de 50 oportunidades.');
  const rows = [];
  for (const pageRow of page || []) {
    const tender = pageRow?.tender;
    if (!tender) continue;
    rows.push(await buildTenderOpportunitySummary(database, tender, {
      opportunity: pageRow.opportunity || null,
      latestDecision: pageRow.latest_decision || null,
    }));
  }
  return { rows, limit, offset, filter };
}

async function sendTenderOpportunities(req, res) {
  const { profile: currentProfile } = await getAuthContext(req);
  requireTenderTrackingAccess(currentProfile);
  const result = await listTenderOpportunities(requireDb(), req.query);
  res.set('X-Tender-Opportunity-Limit', String(result.limit));
  res.set('X-Tender-Opportunity-Offset', String(result.offset));
  res.set('X-Tender-Opportunity-Filter', result.filter);
  res.set('X-Dossier-Limit', String(result.limit));
  res.set('X-Dossier-Offset', String(result.offset));
  res.json(result.rows);
}
app.get('/api/tender-opportunities', async (req, res) => { try { await sendTenderOpportunities(req, res); } catch (error) { sendError(res, error, error?.status || 400); } });
app.get('/api/tender-dossiers', async (req, res) => { try { await sendTenderOpportunities(req, res); } catch (error) { sendError(res, error, error?.status || 400); } });

app.get('/api/tender-offer-preparation', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const formal = await getTenderGoNoGoDecision(database, opportunityId, currentProfile);
    if (formal.decision?.decision !== 'go') return res.json({ preparation: null, preparations: [], notes: [], decision: formal.decision, reason: 'no_go_or_pending' });
    res.json({ ...(await getTenderOfferPreparationRecords(database, opportunityId)), decision: formal.decision });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-go-no-go-decision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    res.json(await getTenderGoNoGoDecision(database, req.query.id, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-go-no-go-decision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const decided = await callTenderGoNoGoDecision(database, req.body || {}, currentProfile);
    // Un NO-GO deja la oferta en cerrada_no_go: ahí nace el acta.
    if (decided?.decision?.tender_offer_status === 'cerrada_no_go') {
      await draftClosureActaAfterClosure(database, req.body?.opportunity_id);
    }
    res.status(201).json(decided);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-agt002-sync', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    res.status(201).json(await syncTenderDossierFromAgt002(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-offer-status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    res.json(await getTenderOfferStatus(requireDb(), req.query.id, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-offer-status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const database = requireDb();
    const transition = await callTenderOfferStatusTransition(database, req.body || {}, currentProfile);
    // Sólo los estados finales cierran la licitación; los demás no abren acta.
    if (['adjudicada', 'no_adjudicada'].includes(String(req.body?.to_status || ''))) {
      await draftClosureActaAfterClosure(database, req.body?.opportunity_id);
    }
    res.status(201).json(transition);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Ofertas presentadas (encargo AGT-002 del 2026-11-07). La radicación se registra con evidencia aunque el expediente
// del CRM no esté completo: queda marcado y con la lista de lo que faltaba, sin aprobar nada.
app.get('/api/tender-offer-record', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    res.json(await loadTenderOfferRecord(database, opportunityId));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-offer-submission', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.status(201).json({ submission: await registerTenderOfferSubmission(database, { opportunityId, actorId: currentProfile?.id || '', body: req.body || {} }) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-offer-result', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const result = await registerTenderOfferResult(database, { opportunityId, actorId: currentProfile?.id || '', body: req.body || {} });
    // El resultado cierra la licitación: igual que la transición a un estado final, abre el borrador del acta.
    await draftClosureActaAfterClosure(database, opportunityId);
    res.status(201).json({ result });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Indicadores del año (por mes y acumulado) y el aviso de cierres con GO sin registro, en una sola lectura.
async function readTenderOfferIndicators(database, { year, now = new Date() }) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now);
  const opportunities = await must(database.from('psi_sales_opportunities')
    .select('id,company_name,sede,created_at,archived_at,tender_offer_status')
    .eq('service_type_code', 'licitacion_publica'));
  const ids = opportunities.map(row => row.id);
  const [tenders, decisions, rows] = await Promise.all([
    ids.length ? must(database.from('psi_public_tenders').select('id,ref,value,deadline_at,raw,converted_opportunity_id').in('converted_opportunity_id', ids)) : [],
    ids.length ? must(database.from('psi_tender_go_no_go_decisions').select('id,opportunity_id,decision,decided_at,supersedes_decision_id').in('opportunity_id', ids)) : [],
    loadTenderOfferRows(database),
  ]);
  const tenderByOpportunity = new Map(tenders.map(row => [row.converted_opportunity_id, row]));
  const goDecisions = currentGoDecisions(decisions);
  const indicators = buildTenderOfferIndicators({
    year, now, opportunities, goDecisions, submissions: rows.submissions, results: rows.results, goals: rows.goals,
    tenderValues: Object.fromEntries(tenders.map(row => [row.converted_opportunity_id, Number(row.value) || 0])),
  });
  const reminders = pendingSubmissionReminders({
    today,
    goOpportunityIds: new Set(goDecisions.map(row => row.opportunity_id)),
    submittedOpportunityIds: new Set(rows.submissions.map(row => row.opportunity_id)),
    processes: opportunities.map(row => {
      const tender = tenderByOpportunity.get(row.id);
      const close = tender ? resolveCanonicalTenderDeadline(tender) : null;
      return { opportunity_id: row.id, entity: row.company_name || null, ref: tender?.ref || row.sede || null, offer_status: row.tender_offer_status, archived: Boolean(row.archived_at), close_date: close ? String(close).slice(0, 10) : null };
    }),
  });
  return { today, ...indicators, reminders };
}

app.get('/api/tender-offer-indicators', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const now = new Date();
    const requested = Number(req.query.year);
    const year = Number.isInteger(requested) && requested >= 2024 && requested <= 2100 ? requested : Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric' }).format(now));
    res.set('Cache-Control', 'private, no-store');
    res.json(await readTenderOfferIndicators(requireDb(), { year, now }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-offer-archive', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const archived = await callTenderOpportunityArchive(database, req.body || {}, currentProfile);
    // El cierre ya está guardado: si el acta falla, se registra y la toma la revisión semanal.
    await draftClosureActaAfterClosure(database, req.body?.opportunity_id);
    res.status(201).json(archived);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-closure-acta', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.json(await getTenderClosureActa(database, opportunityId, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-closure-acta', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callUpsertTenderClosureActa(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-closure-acta/confirm', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    const confirmed = await callConfirmTenderClosureActa(database, req.body || {}, currentProfile);
    // Lecciones (encargo del 2026-11-06): con el acta confirmada, Vig-IA propone de 0 a 3 lecciones para que quien
    // tiene el permiso de lecciones las apruebe. Nunca rompe la confirmación: el acta ya quedó guardada.
    const lessons = await proposeLessonsFromConfirmedActa(database, String(req.body?.opportunity_id || ''));
    res.status(201).json(confirmed && typeof confirmed === 'object' && !Array.isArray(confirmed) ? { ...confirmed, lessons_from_acta: lessons } : confirmed);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-closure-acta/reopen', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callReopenTenderClosureActa(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/**
 * El puente ficha de empresa → expediente, por licitación (encargo del 2026-10-30). Proyección de SÓLO LECTURA: cruza
 * los documentos corporativos vigentes y el registro de evidencia con la fecha de cierre de ESTA licitación, para que
 * la encargada no tenga que buscarlos a mano ni decidir a ojo si llegan vigentes.
 *
 * No depende del expediente ni, por tanto, del GO: sirve para saber qué falta ANTES de decidir, que es justo cuando
 * más se necesita. Nada se inventa: sin archivo sale como faltante con su dueño y sin fecha de vencimiento declarada
 * sale como `vigencia_por_confirmar`.
 */
async function readTenderCompanyDocumentBridge(database, opportunityId, currentProfile) {
  const opportunity = await ensureTenderOpportunity(database, opportunityId, currentProfile);
  const { data: tender, error } = await database.from('psi_public_tenders')
    .select('id,ref,deadline_at,raw')
    .eq('converted_opportunity_id', opportunityId)
    .maybeSingle();
  if (error) throw error;
  // La fecha de cierre se declara con su fuente (regla de la casa: fuente por dato). La canónica de la licitación
  // manda —es la que el Radar y el fit muestran— y la de la oportunidad queda como respaldo.
  const tenderDeadline = tender ? resolveCanonicalTenderDeadline(tender) : null;
  const closeDate = tenderDeadline || opportunity.expected_close_date || null;
  const [companyBase, documents] = await Promise.all([
    loadCompanyBase(database),
    listCompanyProcurementDocuments(database),
  ]);
  return {
    opportunity_id: opportunityId,
    tender_id: tender?.id || null,
    tender_ref: tender?.ref || null,
    close_date_source: tenderDeadline ? 'licitacion' : opportunity.expected_close_date ? 'oportunidad' : null,
    ...buildTenderCompanyDocumentBridge({ registry: companyBase.registry, documents, closeDate }),
  };
}

app.get('/api/tender-dossier-company-documents', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    res.json(await readTenderCompanyDocumentBridge(database, opportunityId, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/**
 * La matriz de cumplimiento (punto 2 del encargo del 2026-10-30): una fila por requisito del pliego, con el soporte
 * corporativo relacionado, su estado el día del cierre y quién responde. Sólo lectura, y como el puente no depende
 * del expediente ni del GO.
 *
 * Los requisitos salen del MISMO modelo con el que se siembra el expediente (`buildRequirementRows` sobre el reporte
 * canónico), así que la matriz y el expediente no pueden discrepar. Sin análisis terminado devuelve
 * `available: false` en vez de una matriz vacía que se leería como "no hay requisitos".
 */
async function readTenderComplianceMatrix(database, opportunityId, currentProfile) {
  const bridge = await readTenderCompanyDocumentBridge(database, opportunityId, currentProfile);
  const report = await readAgt002InitialAnalysisReport(database, opportunityId);
  if (!report?.available || !report.report) {
    return { opportunity_id: opportunityId, available: false, reason: 'sin_analisis_terminado', close_date: bridge.close_date, headers: TENDER_COMPLIANCE_MATRIX_HEADERS, rows: [], table: [], summary: null };
  }
  const matrix = buildTenderComplianceMatrix({ requirementRows: buildRequirementRows(report.report), bridge });
  return {
    opportunity_id: opportunityId,
    available: true,
    tender_ref: bridge.tender_ref,
    close_date_source: bridge.close_date_source,
    headers: TENDER_COMPLIANCE_MATRIX_HEADERS,
    table: tenderComplianceMatrixTable(matrix),
    ...matrix,
  };
}

app.get('/api/tender-compliance-matrix', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    res.json(await readTenderComplianceMatrix(database, opportunityId, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/**
 * El tablero de procesos abiertos (mejora 4 del encargo del 2026-10-31): cruza los procesos con cierre de hoy en
 * adelante —antes y después del GO— para contestar qué trámite sirve para varias, qué vence antes de qué cierre y qué
 * se pide una vez por proceso. Sólo lectura. Cada proceso pasa por la misma verificación de acceso que su expediente;
 * el que no se puede ver no entra, y se cuenta.
 */
async function readTenderOpenBoard(database, currentProfile, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now);
  const opportunities = await must(database.from('psi_sales_opportunities')
    .select('id,sede,company_name,tender_offer_status,expected_close_date,archive_note')
    .eq('service_type_code', 'licitacion_publica')
    .is('archive_note', null));
  const ids = opportunities.map(row => row.id);
  const tenders = ids.length ? await must(database.from('psi_public_tenders')
    .select('id,ref,deadline_at,raw,converted_opportunity_id')
    .in('converted_opportunity_id', ids)) : [];
  const tenderByOpportunity = new Map(tenders.map(row => [row.converted_opportunity_id, row]));
  const open = opportunities.map(row => {
    const tender = tenderByOpportunity.get(row.id) || null;
    const closeDate = (tender ? resolveCanonicalTenderDeadline(tender) : null) || row.expected_close_date || null;
    return { row, tender, closeDate: closeDate ? String(closeDate).slice(0, 10) : null };
  }).filter(item => item.closeDate && item.closeDate >= today && !['cerrada_no_go', 'no_presentada', 'presentada', 'adjudicada', 'no_adjudicada'].includes(item.row.tender_offer_status));

  const [companyBase, documents] = await Promise.all([loadCompanyBase(database), listCompanyProcurementDocuments(database)]);
  let withoutAccess = 0;
  const processes = [];
  for (const { row, tender, closeDate } of open) {
    try { await ensureTenderOpportunity(database, row.id, currentProfile); }
    catch (error) { if (error?.status === 403 || error?.status === 404) { withoutAccess += 1; continue; } throw error; }
    const bridge = buildTenderCompanyDocumentBridge({ registry: companyBase.registry, documents, closeDate, now });
    const report = await readAgt002InitialAnalysisReport(database, row.id);
    const matrix = report?.available && report.report
      ? buildTenderComplianceMatrix({ requirementRows: buildRequirementRows(report.report), bridge })
      : null;
    // Mejora 1: lo vencido del expediente, por consecuencia, con la misma regla que Preparar.
    const { data: workspace } = await database.rpc('psi_get_tender_dossier_workspace', { p_opportunity_id: row.id });
    const vencidos = Array.isArray(workspace?.checklist) ? overdueSummary(workspace.checklist, today) : null;
    processes.push({
      opportunity_id: row.id, ref: tender?.ref || row.sede || null, entity: row.company_name || null,
      offer_status: row.tender_offer_status || null, close_date: closeDate, bridge, matrix, vencidos,
      // F17: el análisis listo no trae fecha de observaciones (cronograma sólo en el formulario de SECOP).
      cronograma_faltante: Boolean(report?.available && cronogramaFaltante(report.report)),
    });
  }
  return { today, without_access: withoutAccess, ...buildTenderOpenBoard({ processes }) };
}

// Mejora 5 (encargo desde Terminal): el Excel de la propuesta económica, revisado antes de radicar. El archivo viaja en
// base64, se lee y se descarta: no se guarda ni se registra como documento.
app.post('/api/tender-economic-offer-check', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    const name = String(req.body?.file_name || '');
    if (!/\.xlsx$/i.test(name)) throw clientInputError('Suba el Excel de la propuesta económica en formato .xlsx.');
    const bytes = Buffer.from(String(req.body?.file_base64 || ''), 'base64');
    if (!bytes.length || bytes.length > ECONOMIC_OFFER_MAX_BYTES) throw clientInputError('El archivo está vacío o pasa de 3 MB.');
    res.json({ file_name: name.slice(0, 200), ...checkEconomicOffer(bytes) });
  } catch (error) {
    if (error?.code === 'ECONOMIC_OFFER_INVALID') return sendError(res, Object.assign(error, { status: 400 }), 400);
    sendError(res, error, error?.status || 400);
  }
});

app.get('/api/tender-open-board', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.json(await readTenderOpenBoard(requireDb(), currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/**
 * La semana de licitaciones (Juan, 2026-11-10): los hitos del cronograma de hoy y los próximos días de todas las
 * licitaciones abiertas, «no importa el estado del proceso» (por decidir, en preparación o presentada). Fuera quedan
 * las descartadas, archivadas, cerradas con NO GO y las que ya tienen resultado. Sólo lectura; cada proceso pasa por la
 * misma verificación de acceso que su expediente.
 */
async function readTenderSemana(database, currentProfile, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now);
  const opportunities = await must(database.from('psi_sales_opportunities')
    .select('id,sede,company_name,tender_offer_status,stage_code,archive_note,archived_at,discarded_at,lost_at,deleted_at')
    .eq('service_type_code', 'licitacion_publica'));
  const open = opportunities.filter(row => !row.archive_note && !row.archived_at && !row.discarded_at && !row.lost_at && !row.deleted_at
    && row.stage_code !== 'descartado' && !['cerrada_no_go', 'no_presentada', 'adjudicada', 'no_adjudicada'].includes(row.tender_offer_status));
  const ids = open.map(row => row.id);
  const { data: results } = ids.length ? await database.from('psi_tender_offer_results').select('opportunity_id').in('opportunity_id', ids) : { data: [] };
  const withResult = new Set((results || []).map(row => row.opportunity_id));
  const tenders = ids.length ? await must(database.from('psi_public_tenders').select('ref,converted_opportunity_id').in('converted_opportunity_id', ids)) : [];
  const refByOpportunity = new Map(tenders.map(row => [row.converted_opportunity_id, row.ref]));
  let withoutAccess = 0;
  const processes = [];
  for (const row of open) {
    if (withResult.has(row.id)) continue;
    try { await ensureTenderOpportunity(database, row.id, currentProfile); }
    catch (error) { if (error?.status === 403 || error?.status === 404) { withoutAccess += 1; continue; } throw error; }
    const report = await readAgt002InitialAnalysisReport(database, row.id);
    if (!report?.available || !report.report) continue;
    processes.push({ opportunity_id: row.id, entity: row.company_name || null, ref: refByOpportunity.get(row.id) || row.sede || null,
      offer_status: row.tender_offer_status || null, deadlines: report.report.deadlines || [] });
  }
  return { without_access: withoutAccess, procesos: processes.length, ...buildTenderSemana({ processes, today }) };
}

app.get('/api/tender-semana', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.json(await readTenderSemana(requireDb(), currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/**
 * Mi día de licitaciones (Juan, 2026-11-15, maqueta aprobada): alertas, no listas. Junta, de cada licitación abierta que
 * la persona puede ver, el cronograma del último análisis (lo que hace ella y lo que publica la entidad), lo crítico del
 * expediente (lo que no se subsana, y lo que causa rechazo ya vencido), la recomendación «solo en unión temporal» y la
 * pestaña Requisitos; más lo marcado como «Hecho» (migración 224). Sin la tabla de «Hecho», todo funciona igual y el
 * botón no se ofrece. Sólo lectura, salvo «Hecho».
 */
async function readTenderMiDia(database, currentProfile, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(now);
  const opportunities = await must(database.from('psi_sales_opportunities')
    .select('id,sede,company_name,owner_id,tender_offer_status,stage_code,expected_close_date,archive_note,archived_at,discarded_at,lost_at,deleted_at')
    .eq('service_type_code', 'licitacion_publica'));
  const open = opportunities.filter(row => !row.archive_note && !row.archived_at && !row.discarded_at && !row.lost_at && !row.deleted_at
    && row.stage_code !== 'descartado' && !['cerrada_no_go', 'no_presentada', 'adjudicada', 'no_adjudicada'].includes(row.tender_offer_status));
  const ids = open.map(row => row.id);
  const { data: results } = ids.length ? await database.from('psi_tender_offer_results').select('opportunity_id').in('opportunity_id', ids) : { data: [] };
  const withResult = new Set((results || []).map(row => row.opportunity_id));
  const tenders = ids.length ? await must(database.from('psi_public_tenders').select('ref,converted_opportunity_id').in('converted_opportunity_id', ids)) : [];
  const refByOpportunity = new Map(tenders.map(row => [row.converted_opportunity_id, row.ref]));
  // Nuestras cartas de observaciones vigentes, para el aviso «sin carta» (1-dic-2026). Si no se pueden leer, no se avisa.
  let cartasPorProceso = null;
  if (ids.length) {
    const { data: cartas, error: cartasError } = await database.from('psi_tender_document_versions')
      .select('opportunity_id,name,origin,current').eq('origin', 'propio').eq('current', true).in('opportunity_id', ids);
    if (!cartasError) {
      cartasPorProceso = new Map();
      for (const version of (cartas || []).filter(isAgt002OurObservationLetter)) {
        cartasPorProceso.set(version.opportunity_id, [...(cartasPorProceso.get(version.opportunity_id) || []), version.name]);
      }
    }
  }
  const ownerIds = [...new Set(open.map(row => row.owner_id).filter(Boolean))];
  const owners = ownerIds.length ? await must(database.from('psi_sales_profiles').select('id,full_name').in('id', ownerIds)) : [];
  const ownerName = new Map(owners.map(row => [row.id, String(row.full_name || '').trim().split(/\s+/)[0] || null]));
  let withoutAccess = 0;
  const processes = [];
  for (const row of open) {
    if (withResult.has(row.id)) continue;
    try { await ensureTenderOpportunity(database, row.id, currentProfile); }
    catch (error) { if (error?.status === 403 || error?.status === 404) { withoutAccess += 1; continue; } throw error; }
    const report = await readAgt002InitialAnalysisReport(database, row.id);
    const { data: workspace } = await database.rpc('psi_get_tender_dossier_workspace', { p_opportunity_id: row.id });
    const checklist = Array.isArray(workspace?.checklist) ? workspace.checklist : [];
    // Crítico: lo que no se subsana, abierto; y lo que causa rechazo, abierto y ya vencido. El resto del expediente se
    // trabaja en el proceso.
    const criticos = checklist.filter(isOpenDossierItem).map(item => ({ item, consecuencia: dossierItemConsequence(item) }))
      .filter(({ item, consecuencia }) => consecuencia === 'no_subsanable'
        || (consecuencia === 'causa_rechazo' && item.target_date && String(item.target_date).slice(0, 10) < today))
      .map(({ item, consecuencia }) => ({ titulo: String(item.title || '').replace(/\s*[—-]\s*CAUSA RECHAZO\s*$/i, '').trim().slice(0, 160),
        consecuencia, target_date: item.target_date || null, responsable: item.assignee_name || null }));
    processes.push({
      opportunity_id: row.id, entity: row.company_name || null, ref: refByOpportunity.get(row.id) || row.sede || null,
      responsable: ownerName.get(row.owner_id) || null, offer_status: row.tender_offer_status || null, close_date: row.expected_close_date || null,
      deadlines: report?.available && report.report ? report.report.deadlines || [] : [],
      recomendacion: report?.available && report.report ? report.report.recommendation?.label || null : null,
      cronograma_faltante: Boolean(report?.available && cronogramaFaltante(report.report)),
      criticos,
      ...(cartasPorProceso ? { cartas: cartasPorProceso.get(row.id) || [] } : {}),
    });
  }
  let requisitos = [];
  try { requisitos = (await loadRequirementsBoard(database)).focus || []; } catch { requisitos = []; }
  const { data: hechos, error: hechosError } = await database.from('psi_tender_mi_dia_hechos').select('item_key,done_at,done_by');
  const hechosDisponible = !hechosError;
  const doneBy = [...new Set((hechos || []).map(row => row.done_by).filter(Boolean))];
  const doneNames = doneBy.length ? await must(database.from('psi_sales_profiles').select('id,full_name').in('id', doneBy)) : [];
  const doneName = new Map(doneNames.map(row => [row.id, String(row.full_name || '').trim().split(/\s+/)[0] || null]));
  return {
    without_access: withoutAccess, procesos: processes.length, hechos_disponible: hechosDisponible,
    // Todos los plazos, sin ventana, para la vista Semana de Mi día (2026-12-04).
    calendario: tenderCalendario({ processes, hechos: hechos || [] }),
    ...buildTenderMiDia({ processes, requisitos, today,
      hechos: (hechos || []).map(row => ({ item_key: row.item_key, done_at: row.done_at, done_by_name: doneName.get(row.done_by) || null })) }),
  };
}

app.get('/api/tender-mi-dia', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.set('Cache-Control', 'private, no-store');
    res.json(await readTenderMiDia(requireDb(), currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// «Hecho» deja constancia de quién y cuándo; desmarcar borra la constancia (se marcó por error).
app.post('/api/tender-mi-dia/hecho', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const itemKey = String(req.body?.item_key || '').slice(0, 400);
    const opportunityId = String(req.body?.opportunity_id || '');
    if (!itemKey || !opportunityId || !itemKey.startsWith(`${opportunityId}|`)) throw clientInputError('Falta la acción que se marcó.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const result = req.body?.hecho === false
      ? await database.from('psi_tender_mi_dia_hechos').delete().eq('item_key', itemKey)
      : await database.from('psi_tender_mi_dia_hechos').upsert({ item_key: itemKey, opportunity_id: opportunityId, done_by: currentProfile.id, done_at: new Date().toISOString() }, { onConflict: 'item_key' });
    if (result.error) {
      if (['42P01', 'PGRST205'].includes(String(result.error.code || ''))) throw Object.assign(new Error('«Hecho» aún no está habilitado (falta aplicar la migración 224).'), { status: 409 });
      throw result.error;
    }
    res.json({ ok: true });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/**
 * El paquete de la oferta (punto 3 del encargo del 2026-10-30): la lista de lo que va, en qué carpeta va, más el
 * índice y la matriz ya escritos. **No devuelve bytes ni URLs firmadas**: el navegador baja cada archivo por su
 * propia ruta —con su propia autorización— y arma el ZIP con `zip-store.js`. Dos razones: una función sin servidor
 * no puede devolver 30 MB, y la capacidad de bajar un documento no viaja en un cuerpo JSON (ver
 * `/api/tender-documents/:documentId/download`).
 */
async function readTenderOfferPackage(database, opportunityId, currentProfile) {
  const opportunity = await ensureTenderOpportunity(database, opportunityId, currentProfile);
  const bridge = await readTenderCompanyDocumentBridge(database, opportunityId, currentProfile);
  const matrix = await readTenderComplianceMatrix(database, opportunityId, currentProfile);
  const dossierDocuments = await must(database.from('psi_tender_document_versions')
    .select('id,name,document_type,origin')
    .eq('opportunity_id', opportunityId).eq('current', true)
    .order('name', { ascending: true }));
  const manifest = buildTenderOfferPackageManifest({
    opportunity: { id: opportunityId, company_name: opportunity.company_name },
    tenderRef: bridge.tender_ref,
    closeDate: bridge.close_date,
    bridge,
    dossierDocuments: dossierDocuments || [],
    matrix: matrix.available ? matrix : null,
  });
  return {
    manifest,
    index: tenderOfferPackageIndex(manifest),
    // La matriz entra al paquete como el mismo CSV que se descarga aparte: una sola matriz, no dos.
    matrix_csv: matrix.available ? tenderComplianceMatrixCsv(matrix.headers, matrix.table) : null,
    matrix_name: TENDER_OFFER_PACKAGE_MATRIX_NAME,
    // Cada archivo del expediente se baja por esta ruta, que vuelve a autorizar y firma por 15 minutos.
    dossier_download_path: `/api/tender-documents/:id/download?opportunity_id=${encodeURIComponent(opportunityId)}`,
  };
}

app.get('/api/tender-offer-package', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    res.set('Cache-Control', 'private, no-store');
    res.json(await readTenderOfferPackage(database, opportunityId, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-dossier-workspace', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.json(await getTenderDossierWorkspace(database, opportunityId, currentProfile, { workbenchEnabled: isAgt002WorkbenchApiEnabled(process.env) }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-item', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callCreateTenderDossierItem(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-item-action', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callAppendTenderDossierItemAction(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-artifact', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callCreateTenderDossierArtifact(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-artifact-version', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callAddTenderDossierArtifactVersion(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Mejora 5: copia de trabajo del borrador en SharePoint, pedida con un botón. Misma autorización que agregar una versión.
app.get('/api/tender-dossier-sharepoint-copies', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.query.id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.json(await listTenderDraftSharepointCopies(database, opportunityId, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.post('/api/tender-dossier-sharepoint-copies', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callRequestTenderDraftSharepointCopy(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-artifact-review', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callRecordTenderDossierArtifactReview(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-seed', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callSeedTenderDossier(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-dossier-requirements-seed', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await ensureTenderOpportunity(database, String(req.body?.opportunity_id || ''), currentProfile);
    res.status(201).json(await callSeedTenderDossierRequirements(database, req.body || {}, currentProfile));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-dossier-workbench', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    res.json(await getAgt002WorkbenchApi(database, String(req.query.id || ''), currentProfile, { enabled: isAgt002WorkbenchApiEnabled(process.env), dossierContext: true }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.all('/api/tender-dossier-workbench', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

app.post('/api/tender-dossier-workbench/messages', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const queued = await postAgt002MessageApi(database, req.body || {}, currentProfile, { enabled: isAgt002WorkbenchApiEnabled(process.env), dossierContext: true });
    // Canal directo (Juan, 2026-10-13): Vig-IA responde en el momento. El programador del host está
    // apagado, así que el mismo pedido drena un trabajo con los topes de siempre (diario, concurrencia,
    // interruptor). Si el drain no está habilitado o falla, el mensaje queda en cola como antes.
    await drainAgt002WorkbenchAfterMessage(database, queued?.job_id);
    res.status(201).json(queued);
  } catch (error) { sendError(res, error, error?.status || 400); }
});
// La Mesa guarda en el expediente el aviso de cambio de cronograma que la persona pegó (Juan, 2026-11-20, DEAJ): entra
// como documento de la entidad, por la misma carga gobernada de los documentos aportados, y pide el reanálisis a nombre
// de quien lo pegó. Así el cronograma completo llega a Mi día igual que con la impresión de SECOP.
function ingerirTextoDeLaMesa(database) {
  return async ({ opportunityId, autorId, nombre, texto }) => {
    const opportunity = await must(database.from('psi_sales_opportunities').select('id,company_name').eq('id', opportunityId).maybeSingle());
    return ingestTenderDossierDocuments(database, {
      opportunityId, opportunity: opportunity || { company_name: null }, actorProfileId: autorId, proposeCompanyFacts: false,
      files: [{ name: nombre, mime_type: 'text/plain', document_type: 'otro', origin: 'entidad', content_base64: Buffer.from(String(texto), 'utf8').toString('base64') }],
    });
  };
}

// F4 (auditoría Fiscalía): el drain reclama primero el pedido de este mensaje; uno viejo atascado en la cola ya no
// se lleva su turno. Los viejos los atiende el barrido periódico.
async function drainAgt002WorkbenchAfterMessage(database, jobId = null) {
  if (!isAgt002WorkbenchDrainEnabled(process.env)) return null;
  try {
    const drain = createAgt002WorkbenchDrain({
      database,
      environment: process.env,
      ingerirDocumento: ingerirTextoDeLaMesa(database),
      ...(agt002WorkbenchWorkerTestBridgeClient ? { bridgeClient: agt002WorkbenchWorkerTestBridgeClient } : {}),
    });
    return await drain.runOnce({ preferredJobId: typeof jobId === 'string' ? jobId : null });
  } catch {
    console.warn('agt002_workbench_inline_drain_failed', { event: 'agt002_workbench_inline_drain_failed' });
    return null;
  }
}
app.all('/api/tender-dossier-workbench/messages', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

app.post('/api/tender-dossier-workbench/jobs/retry', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    res.status(201).json(await postAgt002RetryApi(database, req.body || {}, currentProfile, { enabled: isAgt002WorkbenchApiEnabled(process.env) }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.all('/api/tender-dossier-workbench/jobs/retry', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

// F6 (auditoría Fiscalía): cancelar un pedido que espera turno, con motivo. Antes había que insertar el evento a mano.
app.post('/api/tender-dossier-workbench/jobs/cancel', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    res.status(201).json(await postAgt002CancelApi(database, req.body || {}, currentProfile, { enabled: isAgt002WorkbenchApiEnabled(process.env) }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.all('/api/tender-dossier-workbench/jobs/cancel', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

app.post('/api/tender-dossier-workbench/learning/review', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    res.status(201).json(await postAgt002LearningReviewApi(database, req.body || {}, currentProfile, { enabled: isAgt002WorkbenchApiEnabled(process.env) }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.all('/api/tender-dossier-workbench/learning/review', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

function isAgt002WorkbenchWorkerAuthorized(req) {
  const authorization = String(req.headers.authorization || '');
  const bearerSecret = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  return secretMatches(process.env.AGT002_WORKBENCH_WORKER_SECRET, req.headers['x-agt002-workbench-secret'])
    || secretMatches(process.env.CRON_SECRET, bearerSecret);
}

// Semilla de inyección de dependencias exclusiva de pruebas: nunca se usa en
// producción (nada la asigna fuera de tests/). Permite probar el endpoint real vía
// HTTP en loopback sin requerir un puente HTTPS real; el puente de producción real
// se sigue construyendo desde configuración cuando esto es null.
let agt002WorkbenchWorkerTestBridgeClient = null;
export function __setAgt002WorkbenchWorkerTestBridgeClient(client) { agt002WorkbenchWorkerTestBridgeClient = client; }

async function runAgt002WorkbenchDrainOnce(req, res) {
  try {
    if (!isAgt002WorkbenchDrainEnabled(process.env)) { const error = new Error('No disponible.'); error.status = 404; throw error; }
    if (!isAgt002WorkbenchWorkerAuthorized(req)) { const error = new Error('No autorizado.'); error.status = 403; throw error; }
  } catch (error) { return sendError(res, error, error.status || 400); }
  try {
    const database = requireDb();
    const drain = createAgt002WorkbenchDrain({
      database,
      environment: process.env,
      ingerirDocumento: ingerirTextoDeLaMesa(database),
      ...(agt002WorkbenchWorkerTestBridgeClient ? { bridgeClient: agt002WorkbenchWorkerTestBridgeClient } : {}),
    });
    const result = await drain.runOnce();
    res.json(result);
  } catch (error) {
    console.warn('agt002_workbench_worker_run_failed', { event: 'agt002_workbench_worker_run_failed' });
    res.status(503).json({ error: 'La Mesa Vig-IA no está disponible en este momento.', code: 'AGT002_WORKBENCH_WORKER_UNAVAILABLE' });
  }
}
app.post('/api/tender-dossier-workbench/worker/run', runAgt002WorkbenchDrainOnce);
app.all('/api/tender-dossier-workbench/worker/run', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

// Red de seguridad semanal del acta de cierre. El servidor no tiene -- ni debe tener --
// la configuración del modelo: sólo llama aquí con el mismo secreto de la Mesa, igual
// que el scheduler del workbench. Lo normal es que el acta ya se haya redactado en el
// momento del cierre; esto sólo recoge las que fallaron o se cerraron con la Mesa apagada.
async function runAgt002ClosureActaSweepOnce(req, res) {
  try {
    if (!isAgt002WorkbenchDrainEnabled(process.env)) { const error = new Error('No disponible.'); error.status = 404; throw error; }
    if (!isAgt002WorkbenchWorkerAuthorized(req)) { const error = new Error('No autorizado.'); error.status = 403; throw error; }
  } catch (error) { return sendError(res, error, error.status || 400); }
  try {
    res.json(await sweepTenderClosureActas(requireDb(), { environment: process.env }));
  } catch (error) {
    const cause = String(error?.code || '').slice(0, 40) || null;
    console.warn('agt002_closure_acta_sweep_failed', { event: 'agt002_closure_acta_sweep_failed', cause });
    res.status(503).json({ error: 'El acta de cierre no está disponible en este momento.', code: 'AGT002_CLOSURE_ACTA_UNAVAILABLE', cause });
  }
}
app.post('/api/tender-closure-acta/worker/run', runAgt002ClosureActaSweepOnce);
app.all('/api/tender-closure-acta/worker/run', (req, res) => { res.status(405).json({ error: 'Método no permitido.' }); });

app.post('/api/tender-offer-preparation-approve', async (req, res) => {
  try {
    await getAuthContext(req);
    res.status(410).json({ error: 'Use Registrar GO para iniciar la preparación de oferta.' });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-offer-preparation-note', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.body.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    await requireTenderGoForPreparation(database, opportunityId, currentProfile);
    const note = String(req.body.note || '').trim();
    if (!note) throw new Error('La nota para el asistente es obligatoria.');
    const payload = { kind: 'tender_offer_preparation_note', note, status: req.body.status || 'abierta', created_at: new Date().toISOString(), created_by: currentProfile.full_name || currentProfile.microsoft_email || currentProfile.id, purpose: 'Notas para el asistente / comercial: informar qué necesitamos del humano para seguir adelante.' };
    await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: currentProfile.id, occurred_at: new Date().toISOString(), notes: JSON.stringify(payload) }).select('id').single());
    res.status(201).json(await getTenderOfferPreparationRecords(database, opportunityId));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-question-responses', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    const analysisRunId = String(req.query.analysis_run_id || '');
    if (!opportunityId || !analysisRunId) throw new Error('Debe indicar la oportunidad y la corrida de análisis.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.json({ question_responses: await getTenderQuestionResponses(database, opportunityId, analysisRunId) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-question-response-attachment-upload-url', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireHumanTenderIdentity(currentProfile);
    const database = requireDb();
    const opportunityId = String(req.body.opportunity_id || '');
    if (!opportunityId) throw clientInputError('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const attachmentIndex = Number(req.body.attachment_index);
    if (!Number.isInteger(attachmentIndex) || attachmentIndex < 0 || attachmentIndex >= TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_COUNT) {
      throw clientInputError(`Cada respuesta admite máximo ${TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_COUNT} archivos de soporte.`);
    }
    const mimeType = String(req.body.mime_type || '');
    if (!TENDER_QUESTION_RESPONSE_ATTACHMENT_ALLOWED_MIME_TYPES.includes(mimeType)) throw clientInputError('El tipo de archivo del adjunto no está permitido.');
    const size = Number(req.body.size);
    if (!Number.isFinite(size) || size <= 0) throw clientInputError('Debe seleccionar un archivo de soporte válido.');
    if (size > TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_BYTES) throw clientInputError('El archivo de soporte supera 25 MiB.');
    const name = cleanFileName(req.body.name);
    if (!name.trim()) throw clientInputError('El nombre del archivo de soporte no es válido.');
    const requestedResponseId = req.body.response_id;
    let responseId;
    if (requestedResponseId === undefined || requestedResponseId === null || requestedResponseId === '') {
      responseId = randomUUID();
    } else {
      if (!isValidUuid(requestedResponseId)) throw clientInputError('El identificador de la respuesta no es válido.');
      responseId = String(requestedResponseId);
      requireTenderQuestionResponseTicket(req.body.response_ticket, { opportunityId, responseId, profileId: currentProfile.id });
    }
    const responseTicket = mintTenderQuestionResponseTicket({ opportunityId, responseId, profileId: currentProfile.id });
    const uniqueName = `${createHash('sha256').update(`question-response-attachment:${opportunityId}:${responseId}:${attachmentIndex}:${Date.now()}:${name}:${size}`).digest('hex').slice(0, 24)}-${name}`;
    await ensureTenderBucket(database);
    const path = tenderQuestionResponseAttachmentPhysicalPath(opportunityId, responseId, uniqueName);
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(path);
    if (error) throw error;
    res.json({ response_id: responseId, response_ticket: responseTicket, path, token: data.token, storage_path: tenderQuestionResponseAttachmentStoragePath(opportunityId, responseId, uniqueName) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-question-responses', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireHumanTenderIdentity(currentProfile);
    const database = requireDb();
    const opportunityId = String(req.body.opportunity_id || '');
    const analysisRunId = String(req.body.analysis_run_id || '');
    if (!opportunityId || !analysisRunId) throw new Error('Debe indicar la oportunidad y la corrida de análisis.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const rawAttachments = Array.isArray(req.body.attachments) ? req.body.attachments : [];
    if (rawAttachments.length > TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_COUNT) throw clientInputError(`Cada respuesta admite máximo ${TENDER_QUESTION_RESPONSE_ATTACHMENT_MAX_COUNT} archivos de soporte.`);
    let responseId;
    if (rawAttachments.length > 0) {
      if (!isValidUuid(req.body.response_id)) throw clientInputError('Debe indicar la respuesta asociada a los adjuntos.');
      responseId = String(req.body.response_id);
      requireTenderQuestionResponseTicket(req.body.response_ticket, { opportunityId, responseId, profileId: currentProfile.id });
    } else {
      responseId = randomUUID();
    }
    const attachments = rawAttachments.map(item => normalizeTenderQuestionResponseAttachment(item, opportunityId, responseId));
    let verifiedAttachments = [];
    if (attachments.length) {
      try {
        verifiedAttachments = await Promise.all(attachments.map(attachment => verifyTenderQuestionResponseAttachmentContent(database, attachment)));
      } catch (verificationError) {
        await cleanupTenderQuestionResponseAttachments(database, attachments);
        if (!verificationError?.status) verificationError.status = 400;
        throw verificationError;
      }
    }
    try {
      await must(database.rpc('psi_record_tender_question_response_with_attachments', {
        p_response_id: responseId,
        p_opportunity_id: opportunityId,
        p_analysis_run_id: analysisRunId,
        p_question_id: String(req.body.question_id || ''),
        p_question_text: String(req.body.question_text || ''),
        p_status: String(req.body.status || ''),
        p_response: String(req.body.response || ''),
        p_evidence_notes: null,
        p_responded_by: currentProfile.id,
        p_attachments: verifiedAttachments,
      }));
    } catch (rpcError) {
      const uniqueConflict = String(rpcError?.code || '') === '23505';
      if (!uniqueConflict) await cleanupTenderQuestionResponseAttachments(database, attachments);
      if (!rpcError?.status) rpcError.status = uniqueConflict ? 409 : 500;
      throw rpcError;
    }
    const reanalysis = await reanalyzeAgt002AfterHumanAnswer(database, { opportunityId, analysisRunId, currentProfile });
    const questionResponses = await getTenderQuestionResponses(database, opportunityId, analysisRunId);
    res.status(201).json({
      question_response: questionResponses.find(item => item.id === responseId) || null,
      question_responses: questionResponses,
      reanalysis,
    });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-documents', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const id = String(req.query.id || '');
    if (!id) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, id, currentProfile);
    res.json(await getTenderDocumentRecords(database, id));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Descarga documental: única vía por la que sale una capacidad de descarga del
// expediente. La emite aquí, para UN documento, tras autenticar al usuario y
// autorizar la oportunidad; vive 120 segundos, viaja solo en el Location de esta
// respuesta y no se persiste ni se refleja en el JSON del listado ni en ningún
// snapshot. `opportunity_id` va en query porque un documento legado se identifica
// únicamente dentro de su oportunidad.
app.get('/api/tender-documents/:documentId/download', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw clientInputError('Debe indicar la oportunidad.');
    // La autorización de la oportunidad va ANTES de mirar el documento y antes de
    // firmar nada: sin ella no se llega siquiera a saber si el documento existe.
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const documentId = String(req.params.documentId || '');
    if (!documentId) throw tenderDocumentDownloadNotFound();
    const document = await findTenderDocumentForDownload(database, opportunityId, documentId);
    const objectKey = document ? tenderDocumentObjectKeyForOpportunity(document.storage_path, opportunityId) : '';
    if (!objectKey) throw tenderDocumentDownloadNotFound();
    const downloadName = cleanFileName(document.name);
    const { data, error } = await database.storage.from(tenderDocumentBucket)
      .createSignedUrl(objectKey, TENDER_DOCUMENT_DOWNLOAD_TTL_SECONDS, { download: downloadName });
    if (error || !data?.signedUrl) throw new Error('No fue posible preparar la descarga del documento.');
    // La capacidad viaja solo en el Location de esta respuesta: sin cuerpo, sin
    // JSON y sin quedarse en ninguna caché, ni compartida ni la del navegador.
    res.set({ 'Cache-Control': 'private, no-store', Location: data.signedUrl });
    res.status(302).end();
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Mejora 5: el Word que Vig-IA armó para una versión de un documento del expediente. Misma forma que la descarga
// de documentos del pliego: la oportunidad se autoriza antes de mirar nada, la versión se busca SÓLO dentro de esa
// oportunidad, y sólo se firma una ruta de `borradores-vigia/` de esa misma oportunidad (nunca otra del bucket).
app.get('/api/tender-dossier-artifact-versions/:versionId/download', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw clientInputError('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const versionId = String(req.params.versionId || '');
    const version = /^[0-9a-f-]{36}$/i.test(versionId) ? await must(database.from('psi_tender_dossier_artifact_versions')
      .select('id,content_metadata,psi_tender_dossier_artifacts!inner(opportunity_id)')
      .eq('id', versionId)
      .eq('psi_tender_dossier_artifacts.opportunity_id', opportunityId)
      .maybeSingle()) : null;
    const archivo = version?.content_metadata?.archivo;
    if (!archivo || !isAgt002DraftStoragePath(archivo.storage_path, opportunityId)) throw tenderDocumentDownloadNotFound();
    const { data, error } = await database.storage.from(AGT002_DRAFT_BUCKET)
      .createSignedUrl(archivo.storage_path, TENDER_DOCUMENT_DOWNLOAD_TTL_SECONDS, { download: cleanFileName(archivo.nombre || 'Borrador.docx') });
    if (error || !data?.signedUrl) throw new Error('No fue posible preparar la descarga del documento.');
    res.set({ 'Cache-Control': 'private, no-store', Location: data.signedUrl });
    res.status(302).end();
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// URL firmada para la carga manual de un documento de licitación. Misma autorización que la carga
// (`ensureTenderOpportunity`) y el mismo techo de 50 MB, que por este camino sí se puede alcanzar porque los bytes
// nunca pasan por la API. Ver `tenderManualUploadStoragePath` para el 413 que lo motivó.
app.post('/api/tender-documents-upload-url', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const opportunityId = String(req.body.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const name = cleanFileName(req.body?.name || '');
    if (!name) throw clientInputError('Debe indicar el nombre del documento.');
    const size = Number(req.body?.size);
    if (!Number.isFinite(size) || size <= 0) throw clientInputError(`Archivo vacío: ${name}`);
    if (size > RUP_MAX_BYTES) throw clientInputError(`Archivo supera 50MB: ${name}`);
    await ensureTenderBucket(database);
    const storagePath = tenderManualUploadStoragePath({ opportunityId, profileId: currentProfile.id, name, size });
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(storagePath);
    if (error) throw error;
    res.json({ storage_path: storagePath, token: data.token });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Carga al expediente de documentos APORTADOS: los bytes ya están en la mano de quien llama. Es la secuencia
// gobernada completa —versionado por contenido, extracción tipada, nota en la línea de tiempo, snapshot y
// reanálisis incremental— y existe como función para que la use tanto la ruta web (con el perfil de la persona)
// como el runner del servidor de tareas (con la identidad técnica de Vig-IA). Antes vivía sólo dentro de la ruta,
// así que un documento que una persona ya tenía en la mano no podía entrar sin que alguien abriera el navegador:
// el 2026-10-25, en Supersalud `SNS-LP-2-2026`, la impresión de «Información del procedimiento» —la única copia
// del cronograma vigente— se quedó fuera del expediente por eso, mientras el análisis canónico seguía con las
// fechas de la fase anterior.
//
// `origin` NO se adivina: lo declara quien aporta el documento (migración 150). Sin declararlo viaja null y la
// cadena lo trata como `third_party`, que es lo prudente.
const TENDER_DOCUMENTS_PER_UPLOAD = 8;

export async function ingestTenderDossierDocuments(database, { opportunityId, opportunity, actorProfileId, files: incomingFiles, proposeCompanyFacts = true, analysisRequestedBy = actorProfileId } = {}) {
  // El guard viaja con el trabajo, no con la ruta: así ningún llamador —tampoco el runner del servidor de tareas—
  // puede tocar Storage ni el expediente antes de que la fundación de análisis documental esté disponible.
  await requireTenderAnalysisFoundation(database);
  const files = Array.isArray(incomingFiles) ? incomingFiles : [];
  if (!files.length) throw new Error('Debe adjuntar al menos un documento.');
  // F10 (auditoría Fiscalía): antes se tomaban los 8 primeros y el resto se perdía sin aviso. La pantalla manda tandas de
  // 8; si llegan más, se dice en vez de botarlos.
  if (files.length > TENDER_DOCUMENTS_PER_UPLOAD) throw clientInputError(`Se pueden cargar hasta ${TENDER_DOCUMENTS_PER_UPLOAD} archivos por envío; llegaron ${files.length}. Ninguno se cargó: vuelva a enviarlos en tandas.`);
  // Dos caminos para los bytes. `storage_path`: el navegador ya subió el archivo con una URL firmada, así que la
  // petición no lleva contenido y el límite de cuerpo de Vercel deja de importar. `content_base64`: el camino
  // viejo, que se conserva porque sigue sirviendo para lo pequeño y para cualquier otro llamador.
  const preparedFiles = await Promise.all(files.map(async file => {
    const name = cleanFileName(file.name);
    const storagePath = String(file.storage_path || '');
    let buffer;
    if (storagePath) {
      assertTenderManualUploadStoragePath(storagePath, opportunityId, name);
      const { data, error } = await database.storage.from(tenderDocumentBucket).download(storagePath);
      if (error) throw error;
      buffer = Buffer.from(await data.arrayBuffer());
    } else {
      buffer = Buffer.from(String(file.content_base64 || ''), 'base64');
    }
    if (!buffer.length) throw new Error(`Archivo vacío: ${name}`);
    if (buffer.length > RUP_MAX_BYTES) throw new Error(`Archivo supera 50MB: ${name}`);
    return { file, name, buffer };
  }));
  const tenderId = await getTenderIdForOpportunity(database, opportunityId);
  // Los complementarios cargados a mano entran al expediente versionado (psi_tender_document_versions), igual que los
  // oficiales: es de ahí que Vig-IA elige qué leer. Antes sólo quedaban en la nota de la interacción y ningún análisis
  // los veía (Juan, 2026-10-20, respuestas a observaciones de Cali). La identidad es el contenido: volver a cargar el
  // mismo archivo no crea otra versión.
  await ensureTenderBucket(database);
  const results = await refreshTenderDocumentBatch(preparedFiles.map(({ file, name, buffer }) => ({
    name,
    buffer,
    mime_type: file.mime_type || 'application/octet-stream',
    document_type: file.document_type,
    // Quién produjo el documento, declarado por quien lo carga. Ortogonal al tipo: una carta de un tercero
    // con la palabra "pliego" en el nombre es `tercero`, aunque el tipo quede `pliego`.
    origin: normalizeTenderDocumentOrigin(file.origin),
    source_document_id: tenderManualUploadDocumentId(buffer),
    errorPrefix: name,
  })), async doc => refreshOfficialTenderDocument({
    opportunityId,
    source: TENDER_MANUAL_UPLOAD_SOURCE,
    document: doc,
    currentVersion: await getCurrentTenderDocumentVersion(database, opportunityId, TENDER_MANUAL_UPLOAD_SOURCE, doc.source_document_id),
    download: item => item.buffer,
    cleanName: cleanFileName,
    extractText: extractTypedTextFromTenderFile,
    ensureStorage: () => ensureTenderBucket(database),
    upload: async (storagePath, buffer, mimeType) => {
      const { error } = await database.storage.from(tenderDocumentBucket).upload(storagePath, buffer, { contentType: mimeType, upsert: true });
      if (error) throw error;
    },
    recordVersion: async version => {
      const response = await database.rpc('psi_record_tender_document_version', {
        p_opportunity_id: opportunityId, p_tender_id: tenderId, p_source: TENDER_MANUAL_UPLOAD_SOURCE, p_source_document_id: version.source_document_id,
        p_name: version.name, p_content_hash: version.content_hash, p_storage_path: version.storage_path,
        p_mime_type: version.mime_type || 'application/octet-stream', p_size_bytes: version.size_bytes,
        p_document_type: normalizeDocumentType(version.document_type, version.name), p_extracted_text: version.extracted_text,
        p_source_url: null, p_actor_id: actorProfileId,
        // Carga manual: el origen lo declara la persona. Sin declarar va null, y la cadena lo trata como
        // `third_party` (tender-document-origin.js). Nunca se asume `entidad` por el nombre del archivo.
        p_origin: normalizeTenderDocumentOrigin(version.origin),
      });
      if (response.error) throw response.error;
      return response.data;
    },
    recordExtraction: ({ extraction, version }) => recordTenderDocumentExtraction(database, extraction, {
      opportunityId, tenderId, documentVersionId: version.id, actorId: actorProfileId,
    }),
  }));
  const failed = results.filter(result => result?.status === 'failed');
  if (failed.length === results.length) throw new Error(failed.map(result => result.error).join(' · '));
  // La nota se conserva (línea de tiempo, migración 027), sin el texto extraído y con el mismo id de origen que la
  // versión, para que la lista no muestre el documento dos veces (mergeTenderDocumentRecords).
  const uploaded = preparedFiles.map(({ file, name, buffer }, index) => ({
    name, size: buffer.length, mime_type: file.mime_type || null, document_type: normalizeDocumentType(file.document_type, name),
    current: true, uploaded_at: new Date().toISOString(), auto_import: false,
    source: TENDER_MANUAL_UPLOAD_SOURCE, source_document_id: tenderManualUploadDocumentId(buffer),
    status: results[index]?.status || 'failed', error: results[index]?.error || null,
  }));
  // F9: lo que esta carga reemplaza pasa a historial antes del corte del expediente, para que el análisis no lea lo viejo.
  let replaced = { archived: [], doubts: [] };
  try {
    replaced = await archiveVersionsReplacedByUpload(database, { opportunityId, tenderId, incomingNames: uploaded.filter(item => item.status === 'new' || item.status === 'updated').map(item => item.name), actorId: actorProfileId });
  } catch (archiveError) {
    console.warn('tender_upload_archive_failed', { event: 'tender_upload_archive_failed', opportunity_id: opportunityId, code: String(archiveError?.code || 'unknown').slice(0, 40) });
  }
  await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: actorProfileId, occurred_at: new Date().toISOString(), notes: JSON.stringify({ kind: 'tender_document_upload', opportunity: opportunity.company_name, documents: uploaded }) }).select('id').single());
  const beginRefresh = await database.rpc('psi_begin_tender_document_refresh', { p_opportunity_id: opportunityId, p_tender_id: tenderId });
  if (beginRefresh.error) throw beginRefresh.error;
  const refreshToken = String(beginRefresh.data || '').trim();
  if (!refreshToken) throw new Error('No fue posible abrir la actualización documental manual.');
  const records = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
  await registerTenderDocumentSnapshot(database, {
    opportunity_id: opportunityId,
    tender_id: tenderId,
    actor_id: actorProfileId,
    documents: records.documents.filter(document => document.current !== false),
    company_profile: await getTenderCompanyProfile(database),
    refresh_token: refreshToken,
  });
  // F14 (Juan, 2026-11-08): un documento propio nuevo puede traer un dato de la empresa que la ficha no tiene. Vig-IA lo
  // lee y lo propone en Empresa; nunca escribe la ficha y nunca hace fallar la carga.
  let companyFactProposals = null;
  const ownIds = preparedFiles.map(({ file, buffer }, index) => ({ origin: normalizeTenderDocumentOrigin(file.origin), id: tenderManualUploadDocumentId(buffer), status: results[index]?.status }))
    .filter(item => item.origin === 'propio' && (item.status === 'new' || item.status === 'updated')).map(item => item.id);
  // Nuestras cartas de observaciones que trae el trabajo de borradores desde SharePoint no pasan por aquí
  // (proposeCompanyFacts: false): son argumentos ante la entidad, no fuente de datos de la ficha.
  if (ownIds.length && proposeCompanyFacts) {
    try {
      const { data: ownDocuments } = await database.from('psi_tender_document_versions').select('id,name,extracted_text')
        .eq('opportunity_id', opportunityId).eq('source', TENDER_MANUAL_UPLOAD_SOURCE).eq('current', true).in('source_document_id', ownIds);
      companyFactProposals = await proposeCompanyFactsFromDocuments(database, {
        opportunityId, actorId: actorProfileId, documents: ownDocuments || [],
        sourceLabel: (await tenderLabelForOpportunity(database, opportunityId)) || String(opportunity?.company_name || '').slice(0, 300) || null,
      });
    } catch (proposalError) {
      companyFactProposals = { status: 'failed', code: String(proposalError?.code || 'unknown').slice(0, 40) };
    }
  }
  // Lo nuevo se analiza solo, sobre el análisis vigente (Juan, 2026-10-20): se pide un reanálisis INCREMENTAL a nombre
  // de quien cargó; el job del host lo lanza (o espera a que termine el análisis en curso). Nunca hace fallar la carga.
  let analysisRequest = null;
  if (uploaded.some(item => item.status === 'new' || item.status === 'updated')) {
    try {
      // F11 (auditoría Fiscalía): si todavía no hay análisis, la carga pide el inicial completo, no sólo el incremental.
      // Un análisis lo autoriza una persona: cuando carga un agente, quien lo llama dice a nombre de quién (analysisRequestedBy).
      const requested = await requestAgt002AnalysisAfterUpload(database, { opportunityId, requestedBy: analysisRequestedBy || actorProfileId });
      analysisRequest = { requested: requested.requested, already_open: requested.alreadyOpen, state: requested.status?.state || null };
    } catch (requestError) {
      analysisRequest = { requested: false, reason: requestError?.reason || null, message: String(requestError?.message || 'No fue posible pedir el análisis.').slice(0, 300) };
    }
  }
  return {
    ...(await getTenderDocumentRecords(database, opportunityId)),
    upload_results: uploaded.map(({ name, status, error }) => ({ name, status, error })),
    analysis_request: analysisRequest,
    company_fact_proposals: companyFactProposals,
    // F9: qué pasó a historial por esta carga y qué quedó en duda (no se archivó).
    archived: replaced.archived,
    archive_doubts: replaced.doubts,
  };
}

app.post('/api/tender-documents-upload', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const opportunityId = String(req.body.opportunity_id || '');
    const opportunity = await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.status(201).json(await ingestTenderDossierDocuments(database, {
      opportunityId, opportunity, actorProfileId: currentProfile.id, files: req.body.files,
    }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Declarar o corregir el ORIGEN de un documento ya cargado, sin volver a subirlo (migración 150). El origen es
// una declaración de la persona, no parte del contenido: corregir una mala clasificación no debe obligar a
// recargar un PDF de 3 MB. Es la ruta que deja arreglar lo que entró antes de que el campo existiera.
app.post('/api/tender-document-origin', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const opportunityId = String(req.body.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const documentVersionId = String(req.body.document_version_id || '');
    if (!documentVersionId) throw clientInputError('Debe indicar el documento.');
    const origin = normalizeTenderDocumentOrigin(req.body.origin);
    if (!origin) throw clientInputError(`El origen debe ser uno de: ${Object.keys(TENDER_DOCUMENT_ORIGINS).join(', ')}.`);
    // El documento tiene que ser de ESTA oportunidad: el id solo no autoriza nada.
    const owned = await must(database.from('psi_tender_document_versions')
      .select('id').eq('id', documentVersionId).eq('opportunity_id', opportunityId).maybeSingle(), 'documento');
    if (!owned) throw clientInputError('El documento no pertenece a esta oportunidad.');
    const response = await database.rpc('psi_set_tender_document_origin', {
      p_document_version_id: documentVersionId, p_origin: origin, p_actor_id: currentProfile.id,
    });
    if (response.error) throw response.error;
    res.json({ ...(await getTenderDocumentRecords(database, opportunityId)), origin_set: response.data || null });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-documents-analyze', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const opportunityId = String(req.body.opportunity_id || '');
    const opportunity = await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const tenderId = await getTenderIdForOpportunity(database, opportunityId);
    const beginRefresh = await database.rpc('psi_begin_tender_document_refresh', { p_opportunity_id: opportunityId, p_tender_id: tenderId });
    if (beginRefresh.error) throw beginRefresh.error;
    const refreshToken = String(beginRefresh.data || '').trim();
    if (!refreshToken) throw new Error('No fue posible abrir el análisis documental gobernado.');
    const records = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
    const currentDocs = records.documents.filter(d => d.current !== false);
    if (!currentDocs.length) throw new Error('Debe cargar documentos antes de analizar.');
    const companyProfile = await getTenderCompanyProfile(database);
    const analysis = buildTenderDocumentAnalysis(opportunity, currentDocs, companyProfile);
    const registered = await registerSiioRulesAnalysis(database, {
      opportunity_id: opportunityId, tender_id: tenderId, actor_id: currentProfile.id,
      documents: currentDocs, company_profile: companyProfile, result: analysis, refresh_token: refreshToken,
    });
    await must(database.from('psi_sales_interactions').insert({ opportunity_id: opportunityId, interaction_type: 'documento', created_by: currentProfile.id, occurred_at: new Date().toISOString(), notes: JSON.stringify({ ...analysis, analysis_run_id: registered.run_id, report_title: 'Preanálisis por reglas SIIO' }) }).select('id').single());
    res.json(await getTenderDocumentRecords(database, opportunityId));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-documents-analyze-agent-preview', rejectUngovernedAgt002Route);

// AGT-002 governed document worksets — first-run bootstrap of the AGT-002 context version.
// Invoked by freezeAgt002GovernedDocumentWorkset ONLY when no psi_agt002_context_versions row
// exists yet for the resolved (opportunity, tender, snapshot) scope — never on every freeze.
// Builds the SAME canonical context v2 shape requestAgt002/enqueueAgt002CanonicalReanalysis
// register (AGT002_OPPORTUNITY_CONTEXT_SELECT + loadAgt002OpportunityContextV2 +
// loadAgt002CompanyDossier + loadAgt002IntegralV3GovernanceIfEnabled's evidence identity,
// registered via the SAME registerAgt002ContextVersion RPC-backed call), then delegates entirely
// to that RPC for concurrency/idempotency — this function never mints its own id. It never
// invokes a model or the preview/reanalysis runtime, and never authorizes a GO/NO-GO decision:
// it only registers the read-only context a later analysis run would consult. Declared here,
// well away from GET /api/agt002-reanalysis-status below, which never touches any of this.
async function buildAgt002GovernedWorksetBootstrapContextVersion(database, {
  opportunityId, tenderId, snapshotId, actorProfileId,
}) {
  const opportunity = await must(database.from('v_psi_sales_opportunity_enriched').select(AGT002_OPPORTUNITY_CONTEXT_SELECT).eq('id', opportunityId).single());
  const contextV2Sections = await loadAgt002OpportunityContextV2(database, { opportunityId, tenderId, opportunity });
  const companyDossierV2 = await loadAgt002CompanyDossier(database);
  const integralV3Governance = await loadAgt002IntegralV3GovernanceIfEnabled(database, opportunityId);
  return registerAgt002ContextVersion(database, {
    opportunity_id: opportunityId,
    tender_id: tenderId,
    snapshot_id: snapshotId,
    actor_id: actorProfileId,
    company_evidence_identity: integralV3Governance?.evidenceIdentity ?? null,
    context: {
      snapshot_id: snapshotId,
      ...contextV2Sections,
      company_dossier: companyDossierV2,
      human_evidence: [],
    },
  });
}

// AGT-002 governed document worksets — the canonical frozen-engine-input SOURCE this route
// freezes into every newly queued governed job. Server-owned config/governance only, exactly
// like enqueueAgt002CanonicalReanalysis — the browser can never influence model, policy, effort
// or governance through this route: runtimeConfig comes from
// getAgt002PreviewRuntimeConfig(process.env), analysisConfig from the module-level
// agt002AnalysisConfig, and the optional legal/v3 governance values load through the SAME
// loaders the canonical enqueue flow uses. `documents` is derived ONLY from the already-frozen
// workset members handed back by freezeAgt002GovernedDocumentWorkset — never an
// all-current-documents listing.
async function buildAgt002GovernedWorksetFrozenEngineInputSource(database, {
  opportunityId, tenderId, snapshotId, contextVersionId, idempotencyKey, frozen,
}) {
  const config = getAgt002PreviewRuntimeConfig(process.env);
  const integralV3Governance = await loadAgt002IntegralV3GovernanceIfEnabled(database, opportunityId);
  const governedLegalCorpusContext = await loadAgt002LegalCorpusContextIfEnabled(database);
  const policyVersion = agt002AnalysisConfig.AGT002_INTEGRAL_CONTRACT_V3
    ? AGT002_INTEGRAL_V3_POLICY_VERSION
    : config.policyVersion;
  const analysisContext = {
    opportunity: { id: opportunityId },
    documents: frozen.members.map((member) => ({
      document_version_id: member.document_version_id,
      source_classification: member.source_classification,
      inclusion_reason: member.inclusion_reason,
    })),
    snapshotId,
    canonicalOnly: true,
  };
  return buildAgt002FrozenEngineInput({
    runtimeConfig: { ...config, policyVersion },
    analysisConfig: agt002AnalysisConfig,
    analysisContext,
    legalCorpusContext: governedLegalCorpusContext,
    integralV3Governance,
    idempotencyKey,
  });
}

app.get('/api/agt002-reanalysis-status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.AI_ANALYSIS_RUN);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const job = await findLatestAgt002ReanalysisStatusForOpportunity(database, opportunityId);
    return res.json(presentAgt002ReanalysisStatus(job));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/agt002-initial-analysis-status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.AI_ANALYSIS_RUN);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    return res.json(await readAgt002InitialAnalysisStatus(database, opportunityId));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/agt002-initial-analysis-report', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.AI_ANALYSIS_RUN);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    return res.json(await readAgt002InitialAnalysisReport(database, opportunityId));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// "Volver a analizar" (decisión del dueño, 2026-10-20): la petición sólo deja la solicitud; el job del host la admite
// (agt002-manual-reanalysis.js). GET informa el estado para el botón.
app.get('/api/agt002-manual-reanalysis', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.AI_ANALYSIS_RUN);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    return res.json(await readAgt002ManualReanalysisStatus(database, opportunityId));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/agt002-manual-reanalysis', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.AI_ANALYSIS_RUN);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    try {
      const replaced = await archiveVersionsSupersededByLaterVersions(database, { opportunityId, actorId: currentProfile?.id });
      if (replaced.archived.length) console.log(JSON.stringify({ event: 'tender_reanalysis_archived_superseded', opportunity_id: opportunityId, archived: replaced.archived.map(item => item.name).slice(0, 20) }));
    } catch (archiveError) {
      console.warn('tender_reanalysis_archive_failed', { event: 'tender_reanalysis_archive_failed', opportunity_id: opportunityId, code: String(archiveError?.code || 'unknown').slice(0, 40) });
    }
    res.set('Cache-Control', 'private, no-store');
    return res.json(await requestAgt002ManualReanalysis(database, { opportunityId, requestedBy: currentProfile?.id || '' }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Aclaraciones del encargado (Juan, 2026-10-21): quedan con autor y fecha y piden el reanálisis incremental.
app.get('/api/agt002-clarifications', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_WORKBENCH_USE);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    return res.json({ clarifications: await listAgt002Clarifications(database, opportunityId) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/agt002-clarifications', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_WORKBENCH_USE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    const recorded = await recordAgt002Clarification(database, { opportunityId, actorId: currentProfile?.id || '', body: req.body || {} });
    // Punto 4: si la aclaración es un dato de la empresa, Vig-IA lo propone para la ficha. Sólo propone.
    const suggestion = agt002CompanyClarificationSuggestion(
      { ...(recorded.clarification || {}), author_name: currentProfile?.full_name || null },
      { tenderLabel: await tenderLabelForOpportunity(database, opportunityId) },
    );
    return res.status(201).json({ ...recorded, company_profile_suggestion: suggestion });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Aliados para uniones temporales (encargo AGT-002 del 2026-11-09; Juan, 2026-11-09): botón «Aliados» al lado de
// «Empresa» y «Lecciones». La base es la plataforma; el listado de la Superintendencia viene empacado y se carga (o se
// actualiza) con un botón, sin tocar rol, contacto ni notas.
app.get('/api/tender-allies', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.set('Cache-Control', 'private, no-store');
    res.json({ ...(await listAllies(requireDb(), { participationsSeed: VIGILANCE_PARTICIPATIONS_SEED })), listing_source: VIGILANCE_LISTING_SOURCE });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-allies/load', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    res.json(await loadAlliesListing(requireDb(), { actorId: currentProfile.id, listing: VIGILANCE_LISTING, source: VIGILANCE_LISTING_SOURCE, participationsSeed: VIGILANCE_PARTICIPATIONS_SEED }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-allies/company', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const body = req.body || {};
    res.json(await updateAlly(requireDb(), { actorId: currentProfile.id, nit: body.nit, role: body.role, contact: body.contact, notes: body.notes }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-allies/participation', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    res.status(201).json(await addParticipation(requireDb(), { actorId: currentProfile.id, body: req.body || {} }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// La ficha del RUP de cada aliado (Juan, 2026-11-21; migración 233): se sube el PDF de la consulta de ruppro o el
// certificado de la Cámara, se lee y se guardan las cifras con su fecha de corte. El PDF sube directo al almacenamiento con
// una URL firmada (como los documentos de las licitaciones); a la API sólo le llega la ruta.
const allyRupPrefix = nit => `aliados/rup/${nit}/`;
app.post('/api/tender-allies/rup-upload-url', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const nit = String(req.body?.nit || '').replace(/\D/g, '');
    if (!/^[0-9]{6,12}$/.test(nit)) throw clientInputError('La empresa no es válida.');
    const name = cleanFileName(req.body?.name || 'rup.pdf');
    if (!/\.pdf$/i.test(name)) throw clientInputError('Suba el PDF de la consulta de ruppro o del certificado del RUP.');
    const size = Number(req.body?.size);
    if (!Number.isFinite(size) || size <= 0) throw clientInputError('Seleccione el PDF del RUP.');
    if (size > 25 * 1024 * 1024) throw clientInputError('El PDF supera 25MB.');
    const database = requireDb();
    await ensureTenderBucket(database);
    const path = `${allyRupPrefix(nit)}${Date.now()}-${name}`;
    const { data, error } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(path);
    if (error) throw error;
    res.json({ path, token: data.token });
  } catch (error) { sendAuthError(res, error); }
});

app.post('/api/tender-allies/rup', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const nit = String(req.body?.nit || '').replace(/\D/g, '');
    const storagePath = String(req.body?.storage_path || '');
    if (!/^[0-9]{6,12}$/.test(nit) || !storagePath.startsWith(allyRupPrefix(nit)) || storagePath.includes('..')) throw clientInputError('Ruta del RUP inválida.');
    const name = cleanFileName(req.body?.name || storagePath.split('/').at(-1));
    const database = requireDb();
    const { data: blob, error: downloadError } = await database.storage.from(tenderDocumentBucket).download(storagePath);
    if (downloadError) throw downloadError;
    const buffer = Buffer.from(await blob.arrayBuffer());
    if (!buffer.length) throw clientInputError('El PDF cargado está vacío.');
    let text = '';
    try { text = String(await extractTextFromTenderFile(buffer, name, 'application/pdf') || ''); } catch { text = ''; }
    if (text.trim().length < 200) throw clientInputError('No se pudo leer el texto del PDF. Descargue de nuevo la consulta de ruppro (no una foto ni un escaneo).');
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    res.status(201).json(await saveAllyRup(database, { actorId: currentProfile.id, nit, text, fileName: name, sha256, storagePath }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-allies/capabilities', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    res.json(await saveAllyCapabilities(requireDb(), { actorId: currentProfile.id, nit: req.body?.nit, body: req.body || {} }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// La página web del aliado (Juan, 2026-11-26; migración 240): se guarda la dirección y Vig-IA la lee de una vez; lo leído
// queda en la ficha sin aprobación. «read: false» sólo guarda la dirección. Si la lectura falla, la dirección queda y el
// error se ve en la ficha para volver a pedirlo.
app.post('/api/tender-allies/website', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const body = req.body || {};
    res.json(await saveAndReadAllyWebsite(requireDb(), { actorId: currentProfile.id, nit: body.nit, website: body.website, read: body.read !== false }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Candidatos para la recomendación «Solo en unión temporal»: lo que nos falta se calcula con la ficha (sedes con
// autorización vigente), no con el listado.
// Punto 7 del encargo de Aliados (Juan, 2026-11-11): quiénes se han movido en este proceso, en Decidir. Sólo lectura.
app.get('/api/tender-allies/process-participants', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    res.json(await buildProcessParticipantsBoard(database, { opportunityId }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Mejora 11 (Juan, 2026-11-11; migración 203): la carpeta de radicación del proceso en SharePoint. La crea el trabajo de
// borradores a SharePoint al registrar el GO (o cuando alguien la pide); aquí se lee su estado, el índice de
// 03_PARA_RADICAR y la comparación con 04_Radicado, y se pide crearla o actualizar el índice.
app.get('/api/tender-filing-folder', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    // `*`: sin la migración 225 no hay `etapa` y la carpeta es la completa, como antes.
    const { data, error } = await database.from('psi_tender_filing_folders').select('*').eq('opportunity_id', opportunityId).maybeSingle();
    if (error) {
      if (['PGRST205', '42P01'].includes(String(error.code))) return res.json({ installed: false, folder: null });
      throw error;
    }
    const folder = data ? { status: data.status, origin: data.origin, etapa: data.etapa || 'completa', web_url: data.web_url, error: data.error,
      refresh_requested_at: data.refresh_requested_at, snapshot: data.snapshot, snapshot_at: data.snapshot_at, created_at: data.created_at } : null;
    res.json({ installed: true, folder });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-filing-folder/request', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const action = String(req.body?.action || '');
    const nowIso = new Date().toISOString();
    const { data: current } = await database.from('psi_tender_filing_folders').select('*').eq('opportunity_id', opportunityId).maybeSingle();
    // Etapa de observaciones (migración 225): «crear» sube a la carpeta completa de la oferta.
    const onlyObservations = current?.etapa === 'observaciones';
    if (action === 'crear') {
      if (current?.status === 'creada' && !onlyObservations) throw Object.assign(new Error('La carpeta de radicación ya está creada.'), { status: 409 });
      const { error } = current
        ? await database.from('psi_tender_filing_folders').update({ status: 'pendiente', error: null, requested_by: currentProfile.id, updated_at: nowIso, ...(onlyObservations ? { etapa: 'completa' } : {}) }).eq('opportunity_id', opportunityId)
        : await database.from('psi_tender_filing_folders').insert({ opportunity_id: opportunityId, origin: 'boton', requested_by: currentProfile.id });
      if (error) throw error;
    } else if (action === 'actualizar') {
      if (current?.status !== 'creada' || onlyObservations) throw Object.assign(new Error('Primero hay que crear la carpeta de radicación.'), { status: 409 });
      const { error } = await database.from('psi_tender_filing_folders').update({ refresh_requested_at: nowIso, updated_at: nowIso }).eq('opportunity_id', opportunityId);
      if (error) throw error;
    } else throw Object.assign(new Error('Acción no válida.'), { status: 400 });
    res.json({ ok: true });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Mejora 9, tercera parte (Juan, 2026-11-11; migración 207): la experiencia para esta oferta. Vig-IA propone qué
// contratos van a la parte habilitante y a la ponderable; el servidor la revisa y una persona acepta o cambia.
const EXPERIENCE_PLAN_COLUMNS = 'id,rup_consecutive,contracting_party,contract_object,value_smmlv,contract_year,certificate_status,unspsc_codes';
const experiencePlanMissing = error => ['PGRST205', '42P01', '42703', 'PGRST204'].includes(String(error?.code || ''));
async function readExperiencePlanInputs(database, opportunityId) {
  const [{ data: plan, error: planError }, { data: experience, error: experienceError }] = await Promise.all([
    database.from('psi_tender_experience_plans').select('*').eq('opportunity_id', opportunityId).maybeSingle(),
    database.from('psi_company_experience').select(EXPERIENCE_PLAN_COLUMNS),
  ]);
  if (planError || experienceError) {
    if (experiencePlanMissing(planError || experienceError)) return { installed: false };
    throw planError || experienceError;
  }
  return { installed: true, plan, experience: experience || [] };
}

app.get('/api/tender-experience-plan', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    const inputs = await readExperiencePlanInputs(database, opportunityId);
    if (!inputs.installed) return res.json({ installed: false, plan: null });
    res.json({ installed: true, plan: presentExperiencePlan(inputs.plan, inputs.experience) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-experience-plan/propose', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const inputs = await readExperiencePlanInputs(database, opportunityId);
    if (!inputs.installed) throw Object.assign(new Error('La propuesta de experiencia aún no está habilitada (falta la migración 207).'), { status: 409 });
    const status = await readAgt002InitialAnalysisStatus(database, opportunityId);
    if (!status.runId) throw Object.assign(new Error('Este proceso todavía no tiene análisis de Vig-IA.'), { status: 409 });
    const { data: version } = await database.from('psi_agt002_pre_go_analysis_versions').select('envelope')
      .eq('analysis_run_id', status.runId).order('aggregate_version', { ascending: false }).limit(1).maybeSingle();
    const { documents } = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
    const result = await proposeExperiencePlan(database, { opportunityId, runId: status.runId, envelope: version?.envelope, documents, experience: inputs.experience, actorId: currentProfile.id });
    res.json(result);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-experience-plan/selection', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_GO_NO_GO_APPROVE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const list = value => (Array.isArray(value) ? value : []).map(item => String(item).trim()).filter(item => /^\d{1,4}$/.test(item)).slice(0, 30);
    const selection = { habilitante: list(req.body?.habilitante), ponderable: list(req.body?.ponderable) };
    const nowIso = new Date().toISOString();
    const { data, error } = await database.from('psi_tender_experience_plans').update({ selection, selection_by: currentProfile.id, selection_at: nowIso, updated_at: nowIso }).eq('opportunity_id', opportunityId).select('opportunity_id');
    if (error) throw error;
    if (!data?.length) throw Object.assign(new Error('Primero pida la propuesta a Vig-IA.'), { status: 409 });
    res.json({ ok: true });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// La ficha de una empresa, para abrirla en una ventana desde «Posibles socios» (Juan, 2026-11-10).
app.get('/api/tender-allies/company', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    res.set('Cache-Control', 'private, no-store');
    res.json({ company: await getAlly(requireDb(), req.query.nit) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-allies/candidates', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_VIEW);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    res.set('Cache-Control', 'private, no-store');
    const report = await readAgt002InitialAnalysisReport(database, opportunityId);
    const label = report?.available ? String(report.report?.recommendation?.label || '') : '';
    // Encargo del 2026-11-10 (aprobado por Juan): primero cómo deja el pliego cumplir a un proponente plural. La lista
    // se arma en tender-allies-board.js, igual para Decidir y para la Mesa.
    res.json(await buildAllyBoard(database, { opportunityId, label, getReading: async ({ knownCityKeys }) => {
      const status = await readAgt002InitialAnalysisStatus(database, opportunityId);
      const { data: version } = await database.from('psi_agt002_pre_go_analysis_versions').select('envelope')
        .eq('analysis_run_id', status.runId).order('aggregate_version', { ascending: false }).limit(1).maybeSingle();
      const { documents } = await getTenderDocumentRecords(database, opportunityId, { includeExtractedText: true });
      return pluralReadingFor(database, { opportunityId, runId: status.runId, envelope: version?.envelope, label, documents, knownCityKeys });
    } }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Lecciones de la empresa (encargo AGT-002 del 2026-11-06; Juan, 2026-11-07): botón «Lecciones» al lado de «Empresa»,
// sólo para quien tiene `licitaciones_lecciones`. Por aprobar y activas, con el nombre de quien propuso y de quien decidió.
app.get('/api/tender-lessons', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_LESSONS_MANAGE);
    const database = requireDb();
    const lessons = await listAgt002Lessons(database);
    const ids = [...new Set(lessons.flatMap(row => [row.proposed_by, row.actor_id]).filter(Boolean))];
    const names = new Map();
    if (ids.length) {
      const { data } = await database.from('psi_sales_profiles').select('id,full_name').in('id', ids);
      for (const row of data || []) names.set(row.id, row.full_name);
    }
    res.set('Cache-Control', 'private, no-store');
    return res.json({ lessons: lessons.map(row => ({
      ...row,
      proposed_by_name: names.get(row.proposed_by) || null,
      decided_by_name: row.version > 1 ? names.get(row.actor_id) || null : null,
    })) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-lessons/decision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_LESSONS_MANAGE);
    res.set('Cache-Control', 'private, no-store');
    const body = req.body || {};
    const lesson = await decideAgt002Lesson(requireDb(), {
      actorId: currentProfile?.id || '', code: body.code, expectedVersion: body.expected_version, status: body.status, reason: body.reason ?? null,
    });
    return res.json({ lesson });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

/** Referencia de la licitación convertida, para dejar la procedencia del dato en la ficha. Nunca falla el flujo. */
async function tenderLabelForOpportunity(database, opportunityId) {
  try {
    const { data } = await database.from('psi_public_tenders').select('ref,entity').eq('converted_opportunity_id', opportunityId).limit(1).maybeSingle();
    return [data?.ref, data?.entity].filter(Boolean).join(' · ').slice(0, 200);
  } catch { return ''; }
}

/**
 * Guarda en la ficha de la empresa el dato de una aclaración, con la línea que la persona aprobó (puede haberla
 * editado). Vig-IA propone y la persona autoriza: esta ruta exige el permiso de la ficha. Sólo agrega a
 * `useful_company_info`, nunca reescribe el resto del perfil, y no duplica una línea que ya esté.
 */
app.post('/api/agt002-clarification-to-company-profile', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_COMPANY_PROFILE_UPDATE);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    const clarificationId = String(req.body?.clarification_id || '');
    if (!opportunityId || !clarificationId) throw clientInputError('Debe indicar la oportunidad y la aclaración.');
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const clarification = (await listAgt002Clarifications(database, opportunityId)).find(row => row.id === clarificationId);
    if (!clarification) throw clientInputError('La aclaración no pertenece a esta licitación.');
    const suggestion = agt002CompanyClarificationSuggestion(clarification, { tenderLabel: await tenderLabelForOpportunity(database, opportunityId) });
    const line = String(req.body?.line ?? suggestion.line ?? '').replace(/\s+/g, ' ').trim();
    if (!line) throw clientInputError('No hay texto para guardar en la ficha.');
    if (line.length > AGT002_COMPANY_CLARIFICATION_LINE_MAX) throw clientInputError('El texto para la ficha es demasiado largo.');
    const current = await getTenderCompanyProfile(database);
    const existing = String(current?.useful_company_info || '');
    if (existing.split('\n').map(row => row.trim()).includes(line)) {
      res.set('Cache-Control', 'private, no-store');
      return res.json({ appended: false, profile: current });
    }
    const payload = cleanTenderCompanyProfile({ ...current, useful_company_info: [existing, line].filter(Boolean).join('\n') }, currentProfile);
    if (can(currentProfile, ACTIONS.LICITACIONES_CONFIGURE)) await saveTenderCompanyProfile(database, payload);
    else await saveTenderCompanyProfileDirect(database, payload);
    res.set('Cache-Control', 'private, no-store');
    return res.json({ appended: true, profile: await getTenderCompanyProfile(database) });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// AGT-002 governed document worksets — Phase 3 of
// .hermes/plans/2026-09-17-agt002-governed-document-worksets.md. Body is closed to exactly
// {opportunity_id, documents[]}; the browser has no reliable tender_id before the first AGT-002
// run, so tender_id is never accepted from the client — it is always resolved server-side via
// getTenderIdForOpportunity. Every document identity/hash is server-resolved through migration
// 084's RPCs, never trusted from the client. Before any freeze/enqueue RPC, the server-owned
// operational batch-capacity preflight (agt002-governed-workset-capacity.js) evaluates the
// server-resolved package size and fails closed (422 NO_APTO, 503 unavailable) before anything is
// queued. The response is the sanitized seven-field summary only — never the frozen engine input,
// extracted text or a raw DB error.
app.post('/api/tender-agt002-governed-document-worksets', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.AI_ANALYSIS_RUN);
    const database = requireDb();
    const { opportunityId, requestedMembers } = validateAgt002GovernedWorksetFreezeRequest(req.body);
    await ensureTenderOpportunity(database, opportunityId, currentProfile);
    const tenderId = await getTenderIdForOpportunity(database, opportunityId);
    const result = await freezeAgt002GovernedDocumentWorkset(database, {
      opportunityId, tenderId, actorProfileId: currentProfile.id, requestedMembers,
      buildFrozenEngineInputSource: (identity) => buildAgt002GovernedWorksetFrozenEngineInputSource(database, {
        opportunityId, tenderId, ...identity,
      }),
      buildBootstrapContextVersion: (identity) => buildAgt002GovernedWorksetBootstrapContextVersion(database, {
        opportunityId, tenderId, ...identity,
      }),
    });
    res.set('Cache-Control', 'private, no-store');
    res.status(result.status === 'created' ? 202 : 200).json(projectAgt002GovernedWorksetFreezeResult(result));
  } catch (error) {
    // Operational batch-capacity preflight errors carry their own safe report (code, criterion,
    // predicted/max batch counts, source char count) and must surface it as-is — scoped to this
    // route only, never folded into the shared sendError() other routes rely on.
    if (error?.code === AGT002_GOVERNED_WORKSET_CAPACITY_REJECTED_CODE || error?.code === AGT002_GOVERNED_WORKSET_CAPACITY_UNAVAILABLE_CODE) {
      return res.status(error.status).json({ error: error.message, code: error.code, report: error.report });
    }
    sendError(res, error, error?.status || 400);
  }
});

app.post('/api/tender-documents-import', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    await requireTenderAnalysisFoundation(database);
    const opportunityId = String(req.body.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    res.json(await refreshTenderDocumentsFromOfficialSource(database, opportunityId, currentProfile, { analyze: false }));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.get('/api/tender-processing-status', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireTenderTrackingAccess(currentProfile);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    const { data, error } = await database
      .from('psi_tender_processing_jobs')
      .select('id,idempotency_key,status,current_step,documents_discovered,documents_processed,documents_imported,documents_unchanged,documents_failed,snapshot_id,analysis_run_id,last_error_code,last_error_message,updated_at')
      .eq('opportunity_id', opportunityId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return res.json({
        job_id: null, superseded: false, idempotency_key: null, status: 'no_job', current_step: null,
        counts: { discovered: 0, processed: 0, imported: 0, unchanged: 0, failed: 0 },
        failed_items: [],
        snapshot_id: null, analysis_run_id: null, last_error_code: null, last_error_message: null, updated_at: null,
      });
    }
    const { data: latestSnapshot, error: latestSnapshotError } = await database
      .from('psi_tender_document_snapshots')
      .select('id')
      .eq('opportunity_id', opportunityId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestSnapshotError) throw latestSnapshotError;
    const superseded = isTenderProcessingJobSuperseded(data.snapshot_id, latestSnapshot?.id);
    const { data: failedItems, error: failedItemsError } = await database
      .from('psi_tender_document_import_items')
      .select('id,name,status,last_error_code,last_error_message')
      .eq('job_id', data.id)
      .in('status', ['failed_retryable', 'failed_terminal'])
      .order('updated_at', { ascending: false });
    if (failedItemsError) throw failedItemsError;
    res.json({
      job_id: data.id,
      superseded,
      idempotency_key: data.idempotency_key,
      status: data.status,
      current_step: data.current_step,
      counts: {
        discovered: data.documents_discovered,
        processed: data.documents_processed,
        imported: data.documents_imported,
        unchanged: data.documents_unchanged,
        failed: data.documents_failed,
      },
      failed_items: failedItems || [],
      snapshot_id: data.snapshot_id,
      analysis_run_id: data.analysis_run_id,
      last_error_code: data.last_error_code,
      last_error_message: data.last_error_message,
      updated_at: data.updated_at,
    });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-processing-retry', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireAction(currentProfile, ACTIONS.LICITACIONES_CONVERT);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    const idempotencyKey = String(req.body?.idempotency_key || '').trim();
    if (!idempotencyKey) throw new Error('Debe indicar la clave de idempotencia del proceso.');
    const { data: job, error } = await database
      .from('psi_tender_processing_jobs')
      .select('id,tender_id,status,current_step,lease_id,documents_discovered')
      .eq('opportunity_id', opportunityId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();
    if (error) throw error;
    if (!job) throw new Error('No existe un proceso de importación para esa oportunidad y clave.');
    if (job.status === 'cancelled' || job.status === 'completed') {
      const terminalError = new Error('No se puede reintentar un proceso cancelado o finalizado.');
      terminalError.status = 409;
      throw terminalError;
    }
    if (job.status !== 'needs_attention' && job.status !== 'retry_wait') {
      const stateError = new Error('El proceso no está en un estado que admita reintento.');
      stateError.status = 409;
      throw stateError;
    }
    // Si no se encontró ningún documento, reintentar la importación no sirve: se vuelve a buscar (ESU 2026-5, 2026-10-20:
    // 0 documentos por una regla de enlaces ya corregida).
    const nextStatus = job.current_step === 'analysis' ? 'waiting_agent_capacity'
      : Number(job.documents_discovered || 0) === 0 ? 'queued' : 'importing_documents';
    const updateResult = await database.rpc('psi_update_tender_processing_job', {
      p_job_id: job.id,
      p_lease_id: job.lease_id,
      p_patch: { status: nextStatus, next_attempt_at: new Date().toISOString(), last_error_code: null, last_error_message: null },
    });
    if (updateResult.error) throw updateResult.error;
    const eventResult = await database.rpc('psi_append_tender_tracking_event', {
      p_tender_id: job.tender_id,
      p_event_type: 'pipeline_queued',
      p_actor_kind: 'human',
      p_created_by: currentProfile.id,
      p_source_ref_type: 'job',
      p_source_ref_id: job.id,
      p_metadata: { retry: true },
      p_note: null,
      p_singular: false,
    });
    if (eventResult.error) throw eventResult.error;
    res.json({ job_id: job.id, status: nextStatus });
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-analysis-authorize', rejectUngovernedAgt002Route);

function secretMatches(expectedValue, providedValue) {
  const expected = Buffer.from(String(expectedValue || ''), 'utf8');
  const provided = Buffer.from(String(providedValue || ''), 'utf8');
  return expected.length > 0 && provided.length === expected.length && timingSafeEqual(provided, expected);
}

function isTenderWorkerSchedulerAuthorized(req) {
  const authorization = String(req.headers.authorization || '');
  const bearerSecret = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  return secretMatches(process.env.TENDER_WORKER_SCHEDULER_SECRET, req.headers['x-tender-worker-secret'])
    || secretMatches(process.env.CRON_SECRET, bearerSecret);
}

async function runAgt002FixedSnapshotOperator(req, res) {
  try {
    let database = null;
    const getDatabase = () => {
      if (!database) database = requireDb();
      return database;
    };
    const result = await runAgt002FixedSnapshotReanalysis({
      authorize: () => isTenderWorkerSchedulerAuthorized(req),
      body: req.body,
      analysisConfig: agt002AnalysisConfig,
      autoAnalysisEnabled: isTenderAutoAnalysisEnabled(process.env),
      loadPriorRun: async analysisRunId => {
        const response = await getDatabase().from('psi_tender_analysis_runs')
          .select('id,opportunity_id,snapshot_id,tender_id,producer,method,status,canonical')
          .eq('id', analysisRunId)
          .maybeSingle();
        if (response.error) throw response.error;
        return response.data;
      },
      loadSnapshot: async snapshotId => {
        const response = await getDatabase().from('psi_tender_document_snapshots')
          .select('id,opportunity_id,tender_id,actor_id,document_manifest')
          .eq('id', snapshotId)
          .maybeSingle();
        if (response.error) throw response.error;
        return response.data;
      },
      loadCurrentDocuments: async opportunityId => {
        const records = await getTenderDocumentRecords(getDatabase(), opportunityId, { includeExtractedText: true });
        return records.documents.filter(document => document.current !== false);
      },
      loadActorProfile: async actorId => {
        const response = await getDatabase().from('psi_sales_profiles')
          .select('id,identity_type,active')
          .eq('id', actorId)
          .maybeSingle();
        if (response.error) throw response.error;
        return response.data;
      },
      reanalyze: input => reanalyzeAgt002AfterHumanAnswer(getDatabase(), input),
    });
    res.json(result);
  } catch (error) {
    const safeError = sanitizeAgt002FixedSnapshotError(error);
    sendError(res, safeError, safeError.status);
  }
}

async function runTenderProcessingWorker(req, res) {
  try {
    if (!isTenderDurablePipelineEnabled(process.env)) { const error = new Error('No disponible.'); error.status = 404; throw error; }
    if (!isTenderWorkerSchedulerAuthorized(req)) { const error = new Error('No autorizado.'); error.status = 403; throw error; }
    const database = requireDb();
    const worker = createTenderProcessingWorker(buildTenderProcessingWorkerDeps(database));
    const drain = createTenderProcessingDrain({ worker, analysisConfig: agt002AnalysisConfig, timeBudgetMs: 45_000 });
    const result = await drain.run();
    res.json({ processed: result.processed, iterations: result.iterations, status: result.last_status, stop_reason: result.stop_reason });
  } catch (error) { sendError(res, error, error?.status || 400); }
}

app.post('/api/tender-processing-worker-run', runTenderProcessingWorker);
app.get('/api/tender-processing-worker-run', runTenderProcessingWorker);
app.post('/api/agt002-reanalyze-fixed-snapshot', rejectUngovernedAgt002Route);

app.post('/api/tender-opportunity-discard', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.body.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    res.json(await markTenderOpportunityDiscarded(database, opportunityId, currentProfile, req.body.reason));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/tender-opportunity-exit', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.body?.opportunity_id || '');
    if (!opportunityId) throw new Error('Debe indicar la oportunidad.');
    res.json(await exitTenderOpportunity(database, opportunityId, currentProfile, req.body || {}));
  } catch (error) {
    sendError(res, error, /desactualizado/i.test(error?.message || '') ? 409 : error?.status || 400);
  }
});

function cleanOpportunity(body, existingRegional = null) {
  const payload = {
    company_name: String(body.company_name || '').trim(),
    owner_id: body.owner_id || null,
    economic_sector: body.economic_sector || null,
    decision_maker_name: body.decision_maker_name || null,
    decision_maker_email: body.decision_maker_email || null,
    decision_maker_phone: body.decision_maker_phone || null,
    quote_city: body.quote_city || null,
    quote_date: body.quote_date || null,
    offer_value: Number(body.offer_value || 0),
    service_type_code: body.service_type_code || null,
    stage_code: body.stage_code || 'prospecto',
    loss_reason_code: body.stage_code === 'perdido' ? body.loss_reason_code : null,
    competitor_id: body.stage_code === 'perdido' ? (body.competitor_id || null) : null,
    loss_notes: body.loss_notes || null,
    next_action_at: body.next_action_at || null,
    expected_close_date: body.expected_close_date || null,
    commission_rate: Number(body.commission_rate || 0),
    regional_nombre: regionalForOpportunityWrite(body.regional_nombre, existingRegional),
    sede: body.sede || null,
    tipo_producto_original: body.tipo_producto_original || null,
    observaciones: body.observaciones || null,
    customer_segment: validateCustomerSegment(body.customer_segment, true),
    external_source: body.external_source || 'web_mvp'
  };
  if (!payload.company_name) throw new Error('El cliente / empresa es obligatorio.');
  if (!payload.owner_id) throw new Error('El comercial responsable es obligatorio.');
  if (!payload.stage_code) throw new Error('La etapa es obligatoria.');
  if (!payload.service_type_code) throw new Error('El tipo de servicio es obligatorio.');
  if (Number.isNaN(payload.offer_value) || payload.offer_value < 0) throw new Error('El valor debe ser numérico y positivo.');
  if (payload.stage_code === 'perdido' && !payload.loss_reason_code) throw new Error('Si la oportunidad está perdida, debe registrar motivo de pérdida.');
  return payload;
}

app.post('/api/opportunities', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const payload = cleanOpportunity(req.body);
    if (hasClientProfileFields(req.body)) normalizeClientProfile(req.body);
    if (payload.service_type_code !== 'licitacion_publica') normalizeClientDeal(req.body);
    if (currentProfile.role === 'comercial') payload.owner_id = currentProfile.id;
    await requireOpportunityAction(database, currentProfile, payload.owner_id, ACTIONS.CRM_OPPORTUNITY_CREATE);
    const isPublicTender = payload.service_type_code === 'licitacion_publica';
    rejectWinOnCreate(payload, isPublicTender);
    if (currentProfile.role === 'comercial' && !isPublicTender) await requireNoPendingDecisions(database, currentProfile.id);
    if (!isPublicTender) await adoptLinkedAvancysClient(database, req.body);
  const requestedClientId = isPublicTender ? null : (req.body.client_id || null);
    const authorizedSiblingIds = isPublicTender ? null : await prepareClientForNewOpportunity(database, currentProfile, payload, requestedClientId);
    const data = await persistSalesOpportunity(database, {
      mode: 'create',
      opportunityId: null,
      actorProfileId: currentProfile.id,
      requestedClientId,
      opportunity: payload,
      client: isPublicTender ? null : pickClientMasterFields(payload),
      authorizedSiblingIds,
    });
    if (!isPublicTender) await saveClientProfile(database, data.id, req.body);
    if (!isPublicTender) await linkAvancysClient(database, currentProfile, data?.client_id, req.body);
    res.status(201).json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.put('/api/opportunities/:id', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const existing = await ensureOpportunityAccess(database, req.params.id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    const payload = cleanOpportunity(req.body, existing.regional_nombre);
    if (hasClientProfileFields(req.body)) normalizeClientProfile(req.body);
    if (payload.service_type_code !== 'licitacion_publica') normalizeClientDeal(req.body);
    await keepHiddenOpportunityFields(database, existing.id, req.body, payload, existing);
    if (currentProfile.role === 'comercial') payload.owner_id = currentProfile.id;
    if (payload.owner_id !== existing.owner_id) await requireOpportunityAction(database, currentProfile, payload.owner_id, ACTIONS.CRM_OPPORTUNITY_REASSIGN);
    const isPublicTender = (payload.service_type_code || existing.service_type_code) === 'licitacion_publica';
    if (!isPublicTender && payload.stage_code === 'aprobado' && existing.stage_code !== 'aprobado') await requireClosureFormForWin(database, existing.id);
    if (!isPublicTender) await adoptLinkedAvancysClient(database, req.body);
  const clientPlan = isPublicTender
      ? { kind: 'noop', clientId: null }
      : await prepareClientForOpportunityUpdate(database, existing, payload, req.body.client_id || null, req.body);
    if ((payload.customer_segment || null) !== (existing.customer_segment || null) && !canEditCustomerSegment(currentProfile, existing)) { const error = new Error('No tiene permiso para cambiar Cliente Nuevo / Cliente Actual en oportunidades ya creadas.'); error.status = 403; throw error; }
    if (!isPublicTender && (payload.stage_code || null) !== (existing.stage_code || null)) {
      requireNextAction({ stageCode: payload.stage_code, currentNextActionAt: existing.next_action_at, proposedNextActionAt: payload.next_action_at || null });
    }
    const { requestedClientId, client, authorizedSiblingIds } = isPublicTender
      ? { requestedClientId: null, client: null, authorizedSiblingIds: null }
      : await resolveClientArgsForOpportunityUpdate(database, currentProfile, clientPlan, payload, req.params.id);
    const data = await persistSalesOpportunity(database, {
      mode: 'update',
      opportunityId: req.params.id,
      actorProfileId: currentProfile.id,
      requestedClientId,
      opportunity: payload,
      client,
      authorizedSiblingIds,
    });
    await logCustomerSegmentChange(database, req.params.id, currentProfile.id, existing.customer_segment, payload.customer_segment);
    await logStageChange(database, req.params.id, currentProfile.id, existing.stage_code, payload.stage_code);
    if (!isPublicTender) await saveClientProfile(database, req.params.id, req.body);
    if (!isPublicTender) await linkAvancysClient(database, currentProfile, data?.client_id, req.body);
    res.json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

function normalizePeriodMonth(value) {
  const raw = String(value || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(raw)) throw new Error('Debe seleccionar año y mes válidos.');
  return `${raw}-01`;
}

function cleanGoal(body) {
  const payload = {
    user_id: body.user_id || null,
    period_month: normalizePeriodMonth(body.period_month),
    service_type_code: body.service_type_code || null,
    regional_nombre: body.regional_nombre || null,
    operational_unit_target: Number(body.operational_unit_target || 0),
    sales_budget: Number(body.sales_budget || 0),
    prospect_target: Number(body.prospect_target || 0),
    quote_target: Number(body.quote_target || 0),
  };
  if (!payload.user_id) throw new Error('Debe seleccionar un asesor comercial.');
  if (!payload.service_type_code) throw new Error('Debe seleccionar el producto / servicio de la meta.');
  for (const [key, value] of Object.entries(payload)) {
    if (['sales_budget','prospect_target','quote_target','operational_unit_target'].includes(key) && (Number.isNaN(value) || Number(value) < 0)) {
      throw new Error('Las metas deben ser numéricas y positivas.');
    }
  }
  payload.regional_nombre = payload.regional_nombre || 'todas';
  return payload;
}

app.get('/api/goals', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'goals');
    const database = requireDb();
    let query = database.from('psi_sales_goals').select('*').order('period_month', { ascending: false }).limit(500);
    if (currentProfile.role === 'comercial') query = query.or(`user_id.eq.${currentProfile.id},user_id.is.null`);
    const data = await must(query);
    if (currentProfile.role !== 'director') return res.json(data);
    const assignmentRows = await must(database.from('psi_profile_area_assignments').select('profile_id,area_code,subarea_code'));
    const ownerAssignments = assignmentsByProfile(assignmentRows);
    res.json(data.filter(goal => goal.user_id && canReadCrmRow(currentProfile, { owner_id: goal.user_id }, ownerAssignments)));
  } catch (error) { sendAuthError(res, error); }
});

app.put('/api/goals', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'goals');
    if (!globalCrmScopeRoles.has(currentProfile?.role)) { const error = new Error('Solo gerencia/admin puede modificar metas.'); error.status = 403; throw error; }
    const database = requireDb();
    const payload = cleanGoal(req.body);
    const data = await must(database.from('psi_sales_goals').upsert(payload, { onConflict: 'user_id,period_month,service_type_code,regional_nombre' }).select('*').single());
    res.json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/opportunities/:id/interactions', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const target = await ensureOpportunityAccess(database, req.params.id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    if (req.body.created_by && req.body.created_by !== currentProfile.id) { const error = new Error('No puede registrar seguimientos a nombre de otro usuario.'); error.status = 403; throw error; }
    const notes = preparePublicInteractionNotes(req.body.notes);
    const occurred_at = req.body.occurred_at || new Date().toISOString();
    const interaction_type = req.body.interaction_type || 'nota';
    const created_by = currentProfile.id;
    const next_action_at = req.body.next_action_at || null;
    const row = { opportunity_id: req.params.id, notes, occurred_at, interaction_type, created_by };
    const data = await must(database.from('psi_sales_interactions').insert(row).select('id').single());
    const update = {};
    const advanced = advancedLastInteraction(target?.last_interaction_at, occurred_at);
    if (advanced) update.last_interaction_at = advanced;
    if (next_action_at) update.next_action_at = next_action_at;
    if (Object.keys(update).length) await must(database.from('psi_sales_opportunities').update(update).eq('id', req.params.id).select('id').single());
    res.status(201).json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});


// Decisión obligatoria por oportunidad (2026-10-07): un comercial con oportunidades sin decisión vigente puede consultar
// el CRM pero no crear oportunidades nuevas. Misma regla que src/vigia/opportunity-decision-rules.js.
async function countPendingDecisions(database, ownerId) {
  const rows = await must(database.from('psi_sales_opportunities')
    .select('id,service_type_code,stage_code,next_action_at,frozen_until,delete_requested_at')
    .eq('owner_id', ownerId)
    .is('deleted_at', null)
    .not('stage_code', 'in', '(aprobado,descartado,perdido)'));
  return pendingDecisions(rows || [], new Date()).length;
}

// Análisis profundos que el usuario ganó hoy (aviso en Mi día). Tolera que la migración 114 aún no esté.
async function listLeadAnalysesToday(database, actorId) {
  const { data, error } = await database.from('psi_agt003_lead_analyses').select('opportunity_id')
    .eq('actor_id', actorId).eq('status', 'completed').gte('created_at', bogotaDayStartIso(new Date()));
  if (error) { if (error.code === '42P01') return []; throw error; }
  return [...new Set((data || []).map(row => row.opportunity_id))];
}

// Oportunidades distintas que el comercial decidió hoy (Bogotá), según el registro de auditoría de decisiones.
async function countDecisionsToday(database, ownerId) {
  const rows = await must(database.from('psi_sales_opportunity_audit_logs')
    .select('opportunity_id')
    .eq('changed_by', ownerId)
    .eq('field_name', 'decision')
    .gte('created_at', bogotaDayStartIso(new Date())));
  return new Set((rows || []).map(row => row.opportunity_id)).size;
}

async function requireNoPendingDecisions(database, ownerId) {
  const pending = await countPendingDecisions(database, ownerId);
  if (!pending) return;
  const decidedToday = await countDecisionsToday(database, ownerId);
  const quota = decisionQuota(pending, decidedToday);
  if (quota.blocked) {
    const error = new Error(`Tiene ${pending} ${pending === 1 ? 'oportunidad' : 'oportunidades'} sin decisión. Hoy lleva ${quota.done} de ${quota.required}: decida ${quota.remaining} más en Mi día para poder crear nuevas.`);
    error.status = 409;
    error.code = 'CRM_PENDING_DECISIONS';
    throw error;
  }
}

function decisionDatabaseError(error) {
  if (error?.code === '22023' || error?.code === 'P0002') {
    const mapped = new Error(error.message || 'Decisión inválida.');
    mapped.status = error.code === 'P0002' ? 404 : 400;
    return mapped;
  }
  return error;
}

// F5 (Juan, 2026-10-22): contra quién se perdió el negocio. El catálogo se alimenta al registrar la pérdida: si el
// comercial escribe un nombre que no está, se crea una vez y se reutiliza. La comparación es por nombre en minúsculas
// y sin espacios de sobra, igual que el índice único de la migración 147, para no terminar con "Atlas" y "atlas ".
async function resolveCompetitorId(database, profileId, body) {
  if (body?.competitor_id) return String(body.competitor_id);
  const name = typeof body?.competitor_name === 'string' ? body.competitor_name.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
  if (name.length < 2) return null;
  const key = name.toLowerCase();
  const match = async () => {
    const { data } = await database.from('psi_sales_competitors').select('id,name');
    return (data || []).find(row => String(row.name || '').trim().toLowerCase() === key)?.id || null;
  };
  const existing = await match();
  if (existing) return existing;
  const { data: created, error } = await database.from('psi_sales_competitors').insert({ name, created_by: profileId }).select('id').single();
  if (!error) return created.id;
  // Dos registros del mismo competidor a la vez: manda el índice único y se reutiliza el que quedó.
  const afterRace = await match();
  if (afterRace) return afterRace;
  throw error;
}

// Una sola puerta para las decisiones de una oportunidad: la usan el botón "Decidir" de la ficha y el chat de Mi día
// (acción `mover_etapa`). Las reglas no viven aquí: las valida `normalizeDecisionRequest` y, de forma atómica,
// `psi_record_opportunity_decision`. Si el chat trajera su propia copia de esas reglas, el día que cambie una la
// pantalla y el chat dirían cosas distintas.
async function recordOpportunityDecision(database, currentProfile, id, body) {
  await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
  const params = normalizeDecisionRequest(body);
  if (params.p_decision === 'advance' && params.p_stage_code === 'aprobado') await requireClosureFormForWin(database, id);
  const { data, error } = await database.rpc('psi_record_opportunity_decision', { p_opportunity_id: id, p_actor_profile_id: currentProfile.id, ...params });
  if (error) throw decisionDatabaseError(error);
  // El competidor se guarda después de la decisión y nunca la tumba: es un dato opcional y la pérdida ya quedó
  // registrada. Si falla, queda el aviso en el log y el competidor se puede poner desde la ficha.
  if (params.p_decision === 'lose' && (body?.competitor_id || body?.competitor_name)) {
    try {
      const competitorId = await resolveCompetitorId(database, currentProfile.id, body);
      if (competitorId) await must(database.from('psi_sales_opportunities').update({ competitor_id: competitorId }).eq('id', id).select('id').single());
    } catch (competitorError) {
      console.warn('psi_sales_competitors no se pudo registrar', { code: competitorError?.code || null });
    }
  }
  return data;
}

app.post('/api/opportunity-decision', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '');
    if (!id) { const error = new Error('Falta la oportunidad.'); error.status = 400; throw error; }
    res.status(201).json(await recordOpportunityDecision(database, currentProfile, id, req.body));
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/opportunity-delete-resolution', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!currentProfile?.active || !hasPermission(currentProfile, DELETE_PERMISSION)) { const error = new Error('Solo el director comercial puede confirmar eliminaciones.'); error.status = 403; throw error; }
    const database = requireDb();
    const id = String(req.query.id || '');
    if (!id || typeof req.body?.approve !== 'boolean') { const error = new Error('Solicitud inválida.'); error.status = 400; throw error; }
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 2000) : '';
    const { data, error } = await database.rpc('psi_resolve_opportunity_delete_request', { p_opportunity_id: id, p_actor_profile_id: currentProfile.id, p_approve: req.body.approve, p_notes: notes || null });
    if (error) throw decisionDatabaseError(error);
    res.json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

// Vercel-safe single-segment aliases. The catch-all function reliably serves /api/bootstrap,
// but nested URLs like /api/opportunities/:id can resolve to Vercel 404 in production.
app.get('/api/opportunity-detail', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '');
    if (!id) throw new Error('Debe indicar la oportunidad.');
    await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW);
    const opportunity = await attachCommercialMetadata(database, await must(database.from('v_psi_sales_opportunity_enriched').select(opportunitySelect).eq('id', id).single()));
    const tenderSource = opportunity.service_type_code === 'licitacion_publica'
      ? await must(database.from('psi_public_tenders').select('url').eq('converted_opportunity_id', id).maybeSingle())
      : null;
    opportunity.source_url = tenderSource?.url || getTenderSourceUrlFromOpportunity(opportunity) || null;
    const interactions = await must(database.from('psi_sales_interactions').select('*, psi_sales_profiles(full_name)').eq('opportunity_id', id).order('occurred_at', { ascending: false }));
    res.json({ opportunity, interactions });
  } catch (error) { sendAuthError(res, error); }
});

app.put('/api/opportunity', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '');
    if (!id) throw new Error('Debe indicar la oportunidad.');
    const existing = await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    const payload = cleanOpportunity(req.body, existing.regional_nombre);
    if (hasClientProfileFields(req.body)) normalizeClientProfile(req.body);
    if (payload.service_type_code !== 'licitacion_publica') normalizeClientDeal(req.body);
    await keepHiddenOpportunityFields(database, existing.id, req.body, payload, existing);
    if (currentProfile.role === 'comercial') payload.owner_id = currentProfile.id;
    if (payload.owner_id !== existing.owner_id) await requireOpportunityAction(database, currentProfile, payload.owner_id, ACTIONS.CRM_OPPORTUNITY_REASSIGN);
    const isPublicTender = (payload.service_type_code || existing.service_type_code) === 'licitacion_publica';
    if (!isPublicTender && payload.stage_code === 'aprobado' && existing.stage_code !== 'aprobado') await requireClosureFormForWin(database, existing.id);
    if (!isPublicTender) await adoptLinkedAvancysClient(database, req.body);
  const clientPlan = isPublicTender
      ? { kind: 'noop', clientId: null }
      : await prepareClientForOpportunityUpdate(database, existing, payload, req.body.client_id || null, req.body);
    if ((payload.customer_segment || null) !== (existing.customer_segment || null) && !canEditCustomerSegment(currentProfile, existing)) { const error = new Error('No tiene permiso para cambiar Cliente Nuevo / Cliente Actual en oportunidades ya creadas.'); error.status = 403; throw error; }
    if (!isPublicTender && (payload.stage_code || null) !== (existing.stage_code || null)) {
      requireNextAction({ stageCode: payload.stage_code, currentNextActionAt: existing.next_action_at, proposedNextActionAt: payload.next_action_at || null });
    }
    const { requestedClientId, client, authorizedSiblingIds } = isPublicTender
      ? { requestedClientId: null, client: null, authorizedSiblingIds: null }
      : await resolveClientArgsForOpportunityUpdate(database, currentProfile, clientPlan, payload, id);
    const data = await persistSalesOpportunity(database, {
      mode: 'update',
      opportunityId: id,
      actorProfileId: currentProfile.id,
      requestedClientId,
      opportunity: payload,
      client,
      authorizedSiblingIds,
    });
    await logCustomerSegmentChange(database, id, currentProfile.id, existing.customer_segment, payload.customer_segment);
    await logStageChange(database, id, currentProfile.id, existing.stage_code, payload.stage_code);
    if (!isPublicTender) await saveClientProfile(database, id, req.body);
    if (!isPublicTender) await linkAvancysClient(database, currentProfile, data?.client_id, req.body);
    res.json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});

app.post('/api/opportunity-interactions', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const id = String(req.query.id || '');
    if (!id) throw new Error('Debe indicar la oportunidad.');
    const existingOpportunity = await ensureOpportunityAccess(database, id, currentProfile, ACTIONS.CRM_OPPORTUNITY_EDIT);
    if (req.body.created_by && req.body.created_by !== currentProfile.id) { const error = new Error('No puede registrar seguimientos a nombre de otro usuario.'); error.status = 403; throw error; }
    requireNextAction({ stageCode: existingOpportunity.stage_code, currentNextActionAt: existingOpportunity.next_action_at, proposedNextActionAt: req.body.next_action_at || null });
    const notes = preparePublicInteractionNotes(req.body.notes);
    const occurred_at = req.body.occurred_at || new Date().toISOString();
    const interaction_type = req.body.interaction_type || 'nota';
    const created_by = currentProfile.id;
    const next_action_at = req.body.next_action_at || null;
    const row = { opportunity_id: id, notes, occurred_at, interaction_type, created_by };
    const data = await must(database.from('psi_sales_interactions').insert(row).select('id').single());
    const update = {};
    const advanced = advancedLastInteraction(existingOpportunity?.last_interaction_at, occurred_at);
    if (advanced) update.last_interaction_at = advanced;
    if (next_action_at) update.next_action_at = next_action_at;
    if (Object.keys(update).length) await must(database.from('psi_sales_opportunities').update(update).eq('id', id).select('id').single());
    res.status(201).json(data);
  } catch (error) { sendError(res, error, error?.status || 400); }
});



async function findAuthUserByEmail(database, email) {
  const { data: usersData, error } = await database.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  return usersData?.users?.find(u => u.email?.toLowerCase() === email.toLowerCase()) || null;
}

async function confirmAuthUserIfNeeded(database, user) {
  if (!user || user.email_confirmed_at || user.confirmed_at) return user;
  const { data, error } = await database.auth.admin.updateUserById(user.id, { email_confirm: true });
  if (error) throw error;
  return data?.user || user;
}

export async function ensureProfileAuthAfterCommit(database, { targetProfileId, email, password, userMetadata, active, sendInvite, req }) {
  // Con el inicio de sesión común, la cuenta y el acceso los da SecurityOps (Administración › Accesos al SIIO): el SIIO
  // ya no crea cuentas ni pone marcas. Solo guarda el perfil y avisa a quién pedirle el acceso.
  if (loginDirectorioActivo(process.env)) {
    return { invited: false, accessLink: null, authWarning: active ? 'Perfil guardado. Para entrar, el superadministrador de SecurityOps debe darle acceso al SIIO (Administración › Accesos al SIIO).' : null };
  }
  const result = { invited: false, accessLink: null, authWarning: null };
  if (!active || (!sendInvite && !password)) return result;
  try {
    let authUser = await findAuthUserByEmail(database, email);
    const existed = Boolean(authUser);
    if (!authUser) {
      const attributes = { email, email_confirm: false, user_metadata: userMetadata };
      if (password) attributes.password = password;
      const { data, error } = await database.auth.admin.createUser(attributes);
      if (error && !/already|registered|exists/i.test(error.message)) throw error;
      authUser = data?.user || await findAuthUserByEmail(database, email);
    }
    if (!authUser?.id) throw new Error('No se pudo identificar el sujeto Auth aprovisionado.');
    const { data: bound, error: bindError } = await database.rpc('psi_admin_bind_profile_auth', {
      p_profile_id: targetProfileId,
      p_expected_email: email,
      p_auth_user_id: authUser.id,
    });
    if (bindError) throw bindError;
    if (bound !== true) {
      result.authWarning = 'El perfil cambió después de guardarse; la provisión de acceso quedó obsoleta y no se envió ningún enlace.';
      return result;
    }
    await confirmAuthUserIfNeeded(database, authUser);
    // Existing identities are never overwritten. Password changes use a user-controlled recovery link.
    if (sendInvite || (password && existed)) {
      const emailResult = await sendAccessEmail(database, email, req);
      if (emailResult.error) console.error('Supabase access email failed', emailResult.error);
      result.invited = emailResult.sent;
    }
    // Cada enlace de recuperación nuevo anula el anterior. Generar el enlace para la pantalla DESPUÉS de mandar el correo
    // dejaba muerto el del correo ("Email link is invalid or has expired", 19 y 20-nov-2026, perfil de Angie Soto). El
    // enlace para compartir a mano sólo se genera cuando el correo no salió.
    if (sendInvite && !result.invited) result.accessLink = await generateAccessLink(database, email, req, userMetadata);
  } catch (error) {
    console.error('Post-commit Auth provisioning failed', error);
    result.authWarning = 'El perfil quedó guardado, pero el acceso no pudo aprovisionarse. Reintente el envío desde Usuarios y permisos.';
  }
  return result;
}

async function generateAccessLink(database, email, req, userMetadata = {}) {
  const { data, error } = await database.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: getPublicAppUrl(req), data: userMetadata }
  });
  if (error) return null;
  return data?.properties?.action_link || data?.action_link || null;
}

async function sendAccessEmail(database, email, req) {
  const { error } = await database.auth.resetPasswordForEmail(email, { redirectTo: getPublicAppUrl(req) });
  return { sent: !error, error };
}

app.get('/api/access-catalog', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    res.json(await getActiveAccessCatalog(requireDb()));
  } catch (error) { sendAuthError(res, error); }
});

// Usuarios y permisos → "Acceso a Programación": ciudades y accesos actuales (migración 129). Si la función no existe
// o la base no responde → 503 neutro y la pantalla deshabilita el campo sin perder lo guardado.
app.get('/api/programacion-access', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    res.set('Cache-Control', 'no-store');
    const { data, error } = await requireDb().rpc('psi_admin_programacion_access_list');
    if (error || !data || !Array.isArray(data.ciudades) || !Array.isArray(data.accesos)) {
      if (error) console.warn('programacion_access_list_unavailable', { code: error.code || null });
      return res.status(503).json({ error: 'El acceso a Programación no está disponible.' });
    }
    res.json({ ciudades: data.ciudades, accesos: data.accesos });
  } catch (error) { sendAuthError(res, error); }
});
// Usuarios y permisos → rol y ciudad en Programación (Juan, 2026-11-21: la pestaña Usuarios de Programación sobraba).
// Lo asigna quien administra usuarios del SIIO; el servidor llama programacion.dar_acceso con la llave de servicio.
app.put('/api/programacion-access', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    const correo = typeof req.body?.correo === 'string' ? req.body.correo.trim().toLowerCase() : '';
    const rol = typeof req.body?.rol === 'string' ? req.body.rol : '';
    const ciudad = rol === 'admin' ? null : (typeof req.body?.ciudad_id === 'string' && req.body.ciudad_id.trim() ? req.body.ciudad_id.trim() : null);
    const activo = req.body?.activo !== false;
    // PROGRAMACION_ROLES está declarada más abajo (const de módulo): se usa en tiempo de petición.
    if (!correo || !PROGRAMACION_ROLES.has(rol)) return res.status(400).json({ error: 'Indique el correo y un rol válido de Programación.' });
    if (rol !== 'admin' && !ciudad) return res.status(400).json({ error: 'Escoja la ciudad en Programación.' });
    const { data, error } = await requireDb().schema('programacion').rpc('dar_acceso', { p_correo: correo, p_rol: rol, p_ciudad: ciudad, p_activo: activo });
    if (error) return res.status(400).json({ error: error.message || 'No se pudo guardar el acceso a Programación.' });
    res.json({ ok: true, mensaje: typeof data === 'string' ? data : null });
  } catch (error) { sendAuthError(res, error); }
});
app.all('/api/programacion-access', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.get('/api/users', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    const database = requireDb();
    let profiles;
    try {
      // "Perfil de uso de IA" (migración 119). Si la columna aún no existe, se lee sin ella y el valor queda en null.
      const userColumns = 'id,full_name,microsoft_email,whatsapp_phone,role,active,commercial_area,can_edit_customer_segment,can_own_opportunities,created_at,identity_type';
      const withAiProfile = await database.from('psi_sales_profiles').select(`${userColumns},ai_usage_profile`).order('full_name');
      profiles = withAiProfile.error && withAiProfile.error.code === '42703'
        ? (await must(database.from('psi_sales_profiles').select(userColumns).order('full_name'))).map(profile => ({ ...profile, ai_usage_profile: null }))
        : await must(withAiProfile);
      if (!Array.isArray(profiles)) throw new Error('Perfiles inválidos.');
      // Las identidades técnicas (agentes) no se administran como usuarios.
      profiles = profiles.filter(profile => !isAgentIdentity(profile)).map(({ identity_type: _identityType, ...profile }) => profile);
    } catch (error) { throw profileAccessReadFailure(error); }
    const ids = profiles.map(profile => profile?.id);
    if (ids.some(id => !isExactNonblankString(id)) || new Set(ids).size !== ids.length) throw profileAccessReadFailure(new Error('Perfiles inválidos.'));
    if (!ids.length) return res.json([]);
    let assignmentRows; let permissionRows;
    try {
      [assignmentRows, permissionRows] = await Promise.all([
        must(database.from('psi_profile_area_assignments').select('profile_id,area_code,subarea_code').in('profile_id', ids)),
        must(database.from('psi_profile_permissions').select('profile_id,permission_code').in('profile_id', ids)),
      ]);
      // "Último ingreso" (psi_profile_last_seen, migración 111). Si no se puede leer, la lista sale igual sin la fecha.
      const { data: seenRows } = await database.from('psi_profile_last_seen').select('profile_id,last_seen_at').in('profile_id', ids);
      const seenById = new Map((Array.isArray(seenRows) ? seenRows : []).map(row => [row.profile_id, row.last_seen_at]));
      res.json(enrichProfilesWithAccess(profiles, assignmentRows, permissionRows).map(profile => ({ ...profile, last_seen_at: seenById.get(profile.id) ?? null })));
    } catch (error) { throw profileAccessReadFailure(error); }
  } catch (error) { sendAuthError(res, error); }
});

// IT → Agentes: registro de la Plataforma de Agentes (otra base de datos). Sólo lectura y falla cerrada con 503.
app.get('/api/platform/agents', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    res.set('Cache-Control', 'no-store');
    res.json(await listPlatformAgents());
  } catch (error) {
    if (isPlatformAgentsUnavailable(error)) return res.status(503).json({ error: PLATFORM_AGENTS_UNAVAILABLE_MESSAGE });
    sendAuthError(res, error);
  }
});
app.all('/api/platform/agents', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// IT → Agentes → Uso de IA: libro de uso de modelos de la plataforma. Misma protección que /api/platform/agents,
// sólo lectura (PLATFORM_DATABASE_URL) y falla cerrada con 503.
app.get('/api/platform/model-usage', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    res.set('Cache-Control', 'no-store');
    // "Tope actual": el de la configuración vigente (o los valores del código si no hay versión aprobada).
    res.json(await listPlatformModelUsage({ limits: limitsFromEffectiveConfiguration(await getEffectiveAgentConfiguration(AGT003_AGENT_ID)) }));
  } catch (error) {
    if (isPlatformAgentsUnavailable(error)) return res.status(503).json({ error: PLATFORM_AGENTS_UNAVAILABLE_MESSAGE });
    sendAuthError(res, error);
  }
});
app.all('/api/platform/model-usage', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// IT → Agentes → funciones, modelos y cupos (puerta única de modelos, Paso 2). Misma protección que
// /api/platform/agents. Lectura con PLATFORM_DATABASE_URL; escritura SÓLO por funciones platform.* con
// PLATFORM_ADMIN_DATABASE_URL. Quien firma (propone, aprueba, rechaza, reactiva, crea o archiva) es siempre el
// nombre completo del perfil autenticado, nunca un dato del cuerpo de la petición. Errores → mensajes neutros.
async function requirePlatformConfigurationAdmin(req) {
  const { profile: currentProfile } = await getAuthContext(req);
  requireModuleAction(currentProfile, 'users');
  requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
  return currentProfile;
}
async function readSiioPeopleForAgentConfiguration() {
  try {
    const rows = await must(requireDb().from('psi_sales_profiles').select('id,full_name,active,identity_type').eq('active', true).order('full_name'));
    if (!Array.isArray(rows)) throw new Error('Perfiles inválidos.');
    return rows.filter(row => row.active === true && !isAgentIdentity(row)).map(row => ({ id: String(row.id), full_name: String(row.full_name || 'Sin nombre') }));
  } catch (error) {
    console.warn('platform_agent_configuration_people_unavailable', { code: error?.code || null });
    const failure = new Error('No se pudo leer la lista de personas del SIIO.');
    failure.status = 503;
    failure.code = 'PLATFORM_CONFIGURATION_INVALID';
    throw failure;
  }
}
async function loadPlatformAgentConfiguration() {
  const environment = gatewayEnvironment();
  const [rows, people] = await Promise.all([readAgentConfigurationRows({ environment }), readSiioPeopleForAgentConfiguration()]);
  return presentAgentConfiguration({ ...rows, people, environment, limits: knownModelLimits(), adminConnected: hasPlatformAdminConnection() });
}
function sendPlatformConfigurationError(res, error) {
  if (isPlatformAgentsUnavailable(error)) return res.status(503).json({ error: PLATFORM_AGENTS_UNAVAILABLE_MESSAGE });
  if (isPlatformConfigurationPublicError(error)) return res.status(error.status || 400).json({ error: error.message, code: error.code, ...(error.problems ? { problems: error.problems } : {}) });
  if (error?.status === 401 || error?.status === 403) return sendAuthError(res, error);
  console.warn('platform_agent_configuration_failed', { code: error?.code || null });
  return res.status(500).json({ error: 'No se pudo completar la operación.' });
}
async function platformConfigurationVersionFor(versionId) {
  const configuration = await loadPlatformAgentConfiguration();
  return { configuration, version: configuration.versions.find(item => item.id === versionId) || null };
}

app.get('/api/platform/agent-configuration', async (req, res) => {
  try {
    await requirePlatformConfigurationAdmin(req);
    res.set('Cache-Control', 'no-store');
    res.json(await loadPlatformAgentConfiguration());
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
app.all('/api/platform/agent-configuration', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.post('/api/platform/agent-configuration/proposals', async (req, res) => {
  try {
    const currentProfile = await requirePlatformConfigurationAdmin(req);
    const agentId = req.body?.agent_id;
    if (!isValidAgentId(agentId) || !agentAiFunctions(agentId).length) throw configurationInvalidError('Ese agente no tiene funciones con IA configurables.');
    const reason = normalizeReason(req.body?.reason);
    const current = await loadPlatformAgentConfiguration();
    const configuration = normalizeProposedConfiguration(req.body?.configuration, {
      agentId,
      profileIds: new Set(current.profiles.filter(profile => !profile.archived_at).map(profile => profile.profile_id)),
      personIds: new Set(current.people.map(person => person.id)),
      today: current.today,
    });
    const versionId = await proposeConfiguration({ agentId, environment: current.environment, configuration, actor: actorNameFromProfile(currentProfile), reason });
    res.status(201).json({ ok: true, version_id: versionId == null ? null : String(versionId) });
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
app.all('/api/platform/agent-configuration/proposals', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.post('/api/platform/agent-configuration/versions/:id/:action', async (req, res) => {
  try {
    const currentProfile = await requirePlatformConfigurationAdmin(req);
    const action = req.params.action;
    if (!['approve', 'reject', 'reactivate'].includes(action)) return res.status(404).json({ error: 'Acción no encontrada.' });
    const versionId = parseVersionId(req.params.id);
    if (!versionId) throw configurationInvalidError('La versión no es válida.');
    const reason = action === 'reject' ? normalizeReason(req.body?.reason) : null;
    const { version } = await platformConfigurationVersionFor(versionId);
    assertVersionAction(version, action);
    const actor = actorNameFromProfile(currentProfile);
    if (action === 'approve') await approveConfiguration({ versionId, actor });
    else if (action === 'reject') await rejectConfiguration({ versionId, actor, reason });
    else await reactivateConfiguration({ versionId, actor });
    res.json({ ok: true, version_id: versionId });
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
app.all('/api/platform/agent-configuration/versions/:id/:action', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.post('/api/platform/ai-usage-profiles', async (req, res) => {
  try {
    const currentProfile = await requirePlatformConfigurationAdmin(req);
    const profile = normalizeProfileInput(req.body);
    const profileId = await createAiUsageProfile({ profile, actor: actorNameFromProfile(currentProfile) });
    res.status(201).json({ ok: true, profile_id: profileId == null ? profile.profile_id : String(profileId) });
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
// Usuarios y permisos → "Perfil de uso de IA": perfiles NO archivados de la plataforma (sólo lectura). Si la plataforma
// no responde → 503 neutro y la pantalla deshabilita el campo sin perder el valor guardado.
app.get('/api/platform/ai-usage-profiles', async (req, res) => {
  try {
    await requirePlatformConfigurationAdmin(req);
    res.set('Cache-Control', 'no-store');
    res.json({ profiles: await readActiveAiUsageProfiles() });
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
app.all('/api/platform/ai-usage-profiles', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

app.post('/api/platform/ai-usage-profiles/:id/archive', async (req, res) => {
  try {
    const currentProfile = await requirePlatformConfigurationAdmin(req);
    const profileId = req.params.id;
    if (!isValidProfileId(profileId)) throw configurationInvalidError('El perfil no es válido.');
    await archiveAiUsageProfile({ profileId, actor: actorNameFromProfile(currentProfile) });
    res.json({ ok: true, profile_id: profileId });
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
app.all('/api/platform/ai-usage-profiles/:id/archive', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// Reactivar un perfil archivado: vuelve a estar disponible para nuevas configuraciones. Exige administración
// conectada y que el perfil exista y esté archivado; firma la persona con sesión iniciada.
app.post('/api/platform/ai-usage-profiles/:id/reactivate', async (req, res) => {
  try {
    const currentProfile = await requirePlatformConfigurationAdmin(req);
    const profileId = req.params.id;
    if (!isValidProfileId(profileId)) throw configurationInvalidError('El perfil no es válido.');
    if (!hasPlatformAdminConnection()) throw platformAdminUnavailableError();
    assertProfileReactivation(await readAiUsageProfile(profileId));
    await reactivateAiUsageProfile({ profileId, actor: actorNameFromProfile(currentProfile) });
    res.json({ ok: true, profile_id: profileId });
  } catch (error) { sendPlatformConfigurationError(res, error); }
});
app.all('/api/platform/ai-usage-profiles/:id/reactivate', (_req, res) => res.status(405).json({ error: 'Método no permitido.' }));

// "Perfil de uso de IA" de cada persona (migración 119). Sólo se toca si el cuerpo trae `ai_usage_profile` (la pantalla
// no lo envía cuando la plataforma no responde: así no se pierde el valor guardado). Un valor nuevo debe existir en la
// plataforma y no estar archivado; si es el mismo ya guardado no se vuelve a validar.
const AI_USAGE_PROFILE_SLUG = /^[a-z][a-z0-9_]{1,40}$/;
function aiUsageProfileFromBody(body) {
  if (!body || !Object.hasOwn(body, 'ai_usage_profile')) return { present: false, value: null };
  const raw = body.ai_usage_profile;
  if (raw === null || raw === '') return { present: true, value: null };
  if (typeof raw !== 'string' || !AI_USAGE_PROFILE_SLUG.test(raw)) {
    const error = new Error('El perfil de uso de IA no es válido.'); error.status = 400; error.code = 'AI_USAGE_PROFILE_INVALID'; throw error;
  }
  return { present: true, value: raw };
}
async function assertAiUsageProfileSelectable(value, currentValue) {
  if (value === null || value === currentValue) return;
  let profiles;
  try { profiles = await readActiveAiUsageProfiles(); } catch {
    const error = new Error('No se pudo validar el perfil de uso de IA: la plataforma de agentes no responde. Guarde sin cambiar ese campo o intente más tarde.');
    error.status = 503; error.code = 'AI_USAGE_PROFILE_UNVERIFIED'; throw error;
  }
  if (!profiles.some(profile => profile.profile_id === value)) {
    const error = new Error('Ese perfil de uso de IA no existe o está archivado.'); error.status = 400; error.code = 'AI_USAGE_PROFILE_INVALID'; throw error;
  }
}
async function readStoredAiUsageProfile(database, profileId) {
  if (!profileId) return null;
  const { data, error } = await database.from('psi_sales_profiles').select('ai_usage_profile').eq('id', profileId).maybeSingle();
  if (error) return null;
  return typeof data?.ai_usage_profile === 'string' ? data.ai_usage_profile : null;
}
// Devuelve un aviso (texto) si no se pudo guardar; nunca deshace el resto del guardado del usuario.
async function persistAiUsageProfile(database, { profileId, value, currentValue, actorProfileId }) {
  if (value === currentValue) return null;
  const { error } = await database.rpc('psi_admin_set_profile_ai_usage_profile', { p_profile_id: profileId, p_ai_usage_profile: value, p_actor_profile_id: actorProfileId });
  if (!error) return null;
  console.warn('profile_ai_usage_profile_not_saved', { code: error.code || null });
  return error.code === 'PGRST202' || error.code === '42883'
    ? 'El perfil de uso de IA todavía no se puede guardar (falta habilitarlo en la base de datos).'
    : 'No se pudo guardar el perfil de uso de IA; el resto del usuario sí quedó guardado.';
}

// "Acceso a Programación" de cada persona (migración 129; AGT-006): rol y ciudad en la aplicación de Programación
// (esquema `programacion`). Sólo se toca si el cuerpo trae `programacion_access` ({ rol, ciudad_id } o null = sin
// acceso); la pantalla no lo envía si la lista no cargó, y así no se pierde lo guardado.
const PROGRAMACION_ROLES = new Set(['admin', 'coordinador', 'nomina', 'consulta']);
function programacionAccessFromBody(body) {
  if (!body || !Object.hasOwn(body, 'programacion_access')) return { present: false, value: null };
  const raw = body.programacion_access;
  if (raw === null) return { present: true, value: null };
  const rol = typeof raw?.rol === 'string' ? raw.rol : '';
  const ciudad = raw?.ciudad_id == null || raw.ciudad_id === '' ? null : raw.ciudad_id;
  if (!PROGRAMACION_ROLES.has(rol) || (ciudad !== null && (typeof ciudad !== 'string' || !/^[a-z][a-z0-9_-]{0,40}$/.test(ciudad)))) {
    const error = new Error('El acceso a Programación no es válido.'); error.status = 400; error.code = 'PROGRAMACION_ACCESS_INVALID'; throw error;
  }
  return { present: true, value: { rol, ciudad_id: ciudad } };
}
// Devuelve un aviso (texto) si no se pudo guardar; nunca deshace el resto del guardado del usuario.
async function persistProgramacionAccess(database, { profileId, value, actorProfileId }) {
  const { error } = await database.rpc('psi_admin_set_programacion_access', { p_profile_id: profileId, p_rol: value?.rol ?? null, p_ciudad_id: value?.ciudad_id ?? null, p_actor_profile_id: actorProfileId });
  if (!error) return null;
  console.warn('profile_programacion_access_not_saved', { code: error.code || null });
  if (error.code === 'PGRST202' || error.code === '42883') return 'El acceso a Programación todavía no se puede guardar (falta habilitarlo en la base de datos).';
  if (error.code === '42501' && /último administrador/.test(error.message || '')) return 'No se cambió el acceso a Programación: es el último administrador de Programación.';
  return 'No se pudo guardar el acceso a Programación; el resto del usuario sí quedó guardado.';
}

app.post('/api/users', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    const database = requireDb();
    const full_name = String(req.body.full_name || '').trim();
    const microsoft_email = String(req.body.microsoft_email || '').trim().toLowerCase();
    const whatsapp_phone = normalizeWhatsappPhone(req.body.whatsapp_phone);
    const role = normalizeUserRole(req.body.role);
    const password = String(req.body.password || '');
    const active = req.body.active !== false;
    const send_invite = req.body.send_invite !== false;
    const can_edit_customer_segment = req.body.can_edit_customer_segment === true;
    const can_own_opportunities = normalizeCanOwnOpportunities(req.body, role);
    if (!full_name) throw new Error('El nombre completo es obligatorio.');
    if (!microsoft_email || !microsoft_email.includes('@')) throw new Error('Debe registrar un email válido.');
    if (!PROFILE_ROLES.has(role)) throw new Error('Rol no válido.');
    if (password && password.length < 8) throw new Error('La clave temporal debe tener mínimo 8 caracteres.');
    const access = normalizeProfileAccessRequest(req.body, await getActiveAccessCatalog(database), role);
    const aiUsageProfile = aiUsageProfileFromBody(req.body);
    const programacionAccess = programacionAccessFromBody(req.body);
    const commercial_area = legacyCommercialAreaFromAssignments(access.areas);
    const userMetadata = { full_name, role };
    let beforeProfile;
    try {
      beforeProfile = await must(database.from('psi_sales_profiles').select(profileAdminSelect).eq('microsoft_email', microsoft_email).maybeSingle());
    } catch (error) { throw profileAdministrationFailure(error); }
    if (beforeProfile?.id) assertEditableHumanProfile(await must(database.from('psi_sales_profiles').select('id,identity_type').eq('id', beforeProfile.id).single()));
    assertNoAdminSelfLockout(currentProfile, { profileId: beforeProfile?.id, microsoftEmail: microsoft_email, role, active, permissions: access.permissions });
    const beforeAccess = beforeProfile ? await readProfileAccess(database, beforeProfile.id) : { areas: [], permissions: [], areaRows: [], permissionRows: [] };
    const storedAiUsageProfile = aiUsageProfile.present ? await readStoredAiUsageProfile(database, beforeProfile?.id) : null;
    if (aiUsageProfile.present) await assertAiUsageProfileSelectable(aiUsageProfile.value, storedAiUsageProfile);
    const operationId = await acquireProfileAdministrationLock(database, currentProfile.id);
    let row;
    try {
      row = await persistProfileAccessChange(database, { mode: 'post', targetId: beforeProfile?.id || null, beforeProfile, profileValues: { full_name, microsoft_email, whatsapp_phone, role, active, commercial_area, can_edit_customer_segment, ...can_own_opportunities }, beforeAccess, afterAccess: access, actorProfileId: currentProfile.id, operationId });
    } finally {
      await releaseProfileAdministrationLock(database, operationId, currentProfile.id);
    }
    const aiUsageProfileWarning = aiUsageProfile.present ? await persistAiUsageProfile(database, { profileId: row.id, value: aiUsageProfile.value, currentValue: storedAiUsageProfile, actorProfileId: currentProfile.id }) : null;
    const programacionAccessWarning = programacionAccess.present ? await persistProgramacionAccess(database, { profileId: row.id, value: programacionAccess.value, actorProfileId: currentProfile.id }) : null;
    const authResult = await ensureProfileAuthAfterCommit(database, { targetProfileId: row.id, email: microsoft_email, password, userMetadata, active, sendInvite: send_invite, req });
    res.status(201).json({ ...row, ...access, invited: authResult.invited, access_link: authResult.accessLink, auth_warning: authResult.authWarning, ai_usage_profile_warning: aiUsageProfileWarning, programacion_access_warning: programacionAccessWarning });
  } catch (error) { sendAuthError(res, error); }
});

// Juan, 2026-11-25: cada persona carga y corrige su propio WhatsApp desde el menú del perfil (sale en la propuesta
// que se descarga en Cotizar). Sólo ese dato: nombre, correo, rol y áreas siguen siendo de Usuarios (administración),
// porque de ellos dependen los accesos. Acepta el número como lo escribe un comercial ("300 123 4567"): diez dígitos
// que empiezan por 3 son un celular de Colombia (+57); lo demás tiene que venir con su indicativo.
export function selfWhatsappPhone(value) {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const digits = raw.replace(/[\s().-]/g, '');
  const candidate = /^3\d{9}$/.test(digits) ? `+57${digits}` : /^57\d{10}$/.test(digits) ? `+${digits}` : digits;
  try { return normalizeWhatsappPhone(candidate); } catch { throw accessValidationError('Escriba el celular con sus 10 dígitos (300 123 4567) o, si es de otro país, con su indicativo (+1 305 555 0100).'); }
}
app.put('/api/me/whatsapp', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    if (!currentProfile?.id || currentProfile.identity_type === 'agent') { const error = new Error('Este perfil no tiene WhatsApp.'); error.status = 403; throw error; }
    const whatsapp_phone = selfWhatsappPhone(req.body?.whatsapp_phone);
    const database = requireDb();
    const row = await must(database.from('psi_sales_profiles').update({ whatsapp_phone, updated_at: new Date().toISOString() }).eq('id', currentProfile.id).select('id,whatsapp_phone').single());
    res.json({ whatsapp_phone: row.whatsapp_phone ?? null });
  } catch (error) { sendError(res, error, error?.status || 400); }
});
app.patch('/api/users', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'users');
    requireAction(currentProfile, ACTIONS.USERS_MANAGE, {});
    const database = requireDb();
    const id = String(req.query.id || '').trim();
    const existingRow = await must(database.from('psi_sales_profiles').select('id,full_name,microsoft_email,whatsapp_phone,role,active,commercial_area,can_edit_customer_segment,identity_type').eq('id', id).single());
    if (!existingRow) { const error = new Error('Usuario no encontrado.'); error.status = 404; throw error; }
    assertEditableHumanProfile(existingRow);
    const { identity_type: _existingIdentityType, ...existingProfile } = existingRow;
    const full_name = String(req.body.full_name || '').trim();
    const microsoft_email = String(req.body.microsoft_email || '').trim().toLowerCase();
    // Si la pantalla no envía el campo (versión anterior en caché), se conserva el número guardado.
    const whatsapp_phone = req.body.whatsapp_phone === undefined ? (existingProfile.whatsapp_phone ?? null) : normalizeWhatsappPhone(req.body.whatsapp_phone);
    const role = normalizeUserRole(req.body.role);
    const password = String(req.body.password || '');
    const active = req.body.active !== false;
    const send_invite = req.body.send_invite === true;
    const can_edit_customer_segment = req.body.can_edit_customer_segment === true;
    const can_own_opportunities = normalizeCanOwnOpportunities(req.body, role);
    if (!full_name) throw new Error('El nombre completo es obligatorio.');
    if (!microsoft_email || !microsoft_email.includes('@')) throw new Error('Debe registrar un email válido.');
    if (microsoft_email !== String(existingProfile.microsoft_email || '').trim().toLowerCase()) {
      const error = new Error('El correo del perfil es inmutable. Cree un usuario nuevo para otra identidad.');
      error.status = 409;
      error.code = 'PROFILE_EMAIL_IMMUTABLE';
      throw error;
    }
    if (!PROFILE_ROLES.has(role)) throw new Error('Rol no válido.');
    if (password && password.length < 8) throw new Error('La clave temporal debe tener mínimo 8 caracteres.');
    const access = normalizeProfileAccessRequest(req.body, await getActiveAccessCatalog(database), role);
    assertNoAdminSelfLockout(currentProfile, { profileId: id, microsoftEmail: microsoft_email, role, active, permissions: access.permissions });
    const aiUsageProfile = aiUsageProfileFromBody(req.body);
    const programacionAccess = programacionAccessFromBody(req.body);
    const storedAiUsageProfile = aiUsageProfile.present ? await readStoredAiUsageProfile(database, id) : null;
    if (aiUsageProfile.present) await assertAiUsageProfileSelectable(aiUsageProfile.value, storedAiUsageProfile);
    const beforeAccess = await readProfileAccess(database, id);
    const commercial_area = legacyCommercialAreaFromAssignments(access.areas);
    const userMetadata = { full_name, role };
    const operationId = await acquireProfileAdministrationLock(database, currentProfile.id);
    let row;
    try {
      row = await persistProfileAccessChange(database, { mode: 'patch', targetId: id, beforeProfile: existingProfile, profileValues: { full_name, microsoft_email, whatsapp_phone, role, active, commercial_area, can_edit_customer_segment, ...can_own_opportunities }, beforeAccess, afterAccess: access, actorProfileId: currentProfile.id, operationId });
    } finally {
      await releaseProfileAdministrationLock(database, operationId, currentProfile.id);
    }
    const aiUsageProfileWarning = aiUsageProfile.present ? await persistAiUsageProfile(database, { profileId: row.id, value: aiUsageProfile.value, currentValue: storedAiUsageProfile, actorProfileId: currentProfile.id }) : null;
    const programacionAccessWarning = programacionAccess.present ? await persistProgramacionAccess(database, { profileId: row.id, value: programacionAccess.value, actorProfileId: currentProfile.id }) : null;
    const authResult = await ensureProfileAuthAfterCommit(database, { targetProfileId: row.id, email: microsoft_email, password, userMetadata, active, sendInvite: send_invite, req });
    res.json({ ...row, ...access, invited: authResult.invited, access_link: authResult.accessLink, auth_warning: authResult.authWarning, ai_usage_profile_warning: aiUsageProfileWarning, programacion_access_warning: programacionAccessWarning });
  } catch (error) { sendAuthError(res, error); }
});

// AGT-002 revisión accionable — GREEN 3A1: list/comment/outcome/reopen (design
// §§7.1, 12.1-12.2, 17-18). Auth-before-lookup: getAuthContext runs first, an
// agent/technical identity is rejected outright, then the item -> opportunity
// chain is resolved server-side before §7 is evaluated; a foreign item and a
// nonexistent one answer the identical 404. No route here ever ensures a new
// review item, refreshes documents or touches GO/NO-GO/Mesa/reanalysis.
app.get('/api/tender-actionable-reviews', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    const database = requireDb();
    const opportunityId = String(req.query.opportunity_id || '');
    const analysisRunId = String(req.query.analysis_run_id || '');
    if (!isValidUuid(opportunityId) || !isValidUuid(analysisRunId)) {
      throw invalidActionableReviewInputError('Debe indicar la oportunidad y la corrida de análisis.');
    }
    const opportunity = await must(database.from('psi_sales_opportunities').select('id,owner_id').eq('id', opportunityId).single());
    const resource = actionableReviewResource(opportunity.owner_id);
    const canContribute = can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_CONTRIBUTE, resource);
    const canResolve = can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_RESOLVE, resource);
    const canRead = canContribute
      || canResolve
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PROPOSE, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_REVIEW, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PUBLISH, resource)
      || (can(profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW, crmResource(opportunity.owner_id)) && can(profile, ACTIONS.LICITACIONES_WORKBENCH_USE, {}));
    if (!canRead) throw actionableReviewItemNotFoundError();
    const items = await must(database.from('psi_tender_actionable_review_items')
      .select('id,requirement_id,created_at')
      .eq('opportunity_id', opportunityId)
      .eq('analysis_run_id', analysisRunId));
    const itemIds = items.map(item => item.id);
    const [events, attachments] = await Promise.all([
      itemIds.length
        ? must(database.from('psi_tender_actionable_review_events')
          .select('id,review_item_id,sequence,event_type,outcome,note,reusable_requested,attachment_id,actor_id,created_at')
          .in('review_item_id', itemIds))
        : [],
      itemIds.length
        ? must(database.from('psi_tender_actionable_review_attachments')
          .select('id,review_item_id,logical_attachment_id,version,name,declared_mime_type,size_bytes,uploaded_at')
          .in('review_item_id', itemIds))
        : [],
    ]);
    const eventsByItemId = new Map();
    for (const event of events) {
      if (!eventsByItemId.has(event.review_item_id)) eventsByItemId.set(event.review_item_id, []);
      eventsByItemId.get(event.review_item_id).push(event);
    }
    const attachmentsByItemId = new Map();
    for (const attachment of attachments) {
      if (!attachmentsByItemId.has(attachment.review_item_id)) attachmentsByItemId.set(attachment.review_item_id, []);
      attachmentsByItemId.get(attachment.review_item_id).push(attachment);
    }
    const resolutionEventIds = new Set();
    for (const item of items) {
      const eventsAscending = (eventsByItemId.get(item.id) || []).slice().sort((a, b) => a.sequence - b.sequence);
      const { resolutionEventId } = deriveActionableReviewItemLifecycle(eventsAscending);
      if (resolutionEventId != null) resolutionEventIds.add(resolutionEventId);
    }
    const supportRows = resolutionEventIds.size
      ? await must(database.from('psi_tender_actionable_review_resolution_supports').select('resolution_event_id').in('resolution_event_id', [...resolutionEventIds]))
      : [];
    const supportsCountByResolutionEventId = new Map();
    for (const row of supportRows) {
      supportsCountByResolutionEventId.set(row.resolution_event_id, (supportsCountByResolutionEventId.get(row.resolution_event_id) || 0) + 1);
    }
    const actorIds = [...new Set(events.map(event => event.actor_id))];
    const profiles = actorIds.length
      ? await must(database.from('psi_sales_profiles').select('id,full_name').in('id', actorIds))
      : [];
    const profileNameById = new Map(profiles.map(row => [row.id, row.full_name]));
    const projected = projectActionableReviewList({
      items, eventsByItemId, attachmentsByItemId, supportsCountByResolutionEventId, profileNameById, canContribute, canResolve,
    });
    res.set('Cache-Control', 'private, no-store');
    res.json({ analysis_run_id: analysisRunId, items: projected.items, summary: projected.summary, history_available: false });
  } catch (error) { sendActionableReviewError(res, error); }
});

// AGT-002 revisión accionable — GREEN 5C1: puente de "primera acción" (design
// §§6.1-6.4, 11, 12.1). Es el ÚNICO camino que materializa la identidad
// estable de un pendiente, y sólo para unidades integrales V3. Autentica
// primero, rechaza identidad no humana, valida el cuerpo cerrado y recién
// entonces carga server-side la oportunidad y la corrida canónica exacta: de
// ahí salen el `tender_id` y el `result` inmutable. La unidad se vuelve a
// localizar por su `unit_id` estructural dentro de ese resultado y su
// proyección/hash §6.4 se calculan con el módulo canónico; el navegador no
// aporta tender_id, source_hash ni payload alguno. Una corrida ajena a la
// oportunidad, un source_id forjado y una oportunidad no visible responden el
// mismo 404. No reanaliza, no refresca documentos y no escribe decisiones.
app.post('/api/tender-actionable-reviews/ensure', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const { opportunityId, analysisRunId, sourceKind, sourceId } = validateEnsureActionableReviewItemInput(req.body);
    const database = requireDb();
    const opportunities = await must(database.from('psi_sales_opportunities').select('id,owner_id').eq('id', opportunityId));
    const opportunity = opportunities[0];
    if (!opportunity) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_CONTRIBUTE, resource)
      && !can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_RESOLVE, resource)) throw actionableReviewItemNotFoundError();
    const runs = await must(database.from('psi_tender_analysis_runs').select('id,opportunity_id,tender_id,result').eq('id', analysisRunId));
    const run = runs[0];
    if (!run || run.opportunity_id !== opportunity.id || !isValidUuid(run.tender_id)) throw actionableReviewItemNotFoundError();
    const source = resolveActionableReviewIntegralUnitSource(run.result, sourceId);
    const existing = await must(database.from('psi_tender_actionable_review_items').select('id')
      .eq('analysis_run_id', run.id).eq('source_kind', sourceKind).eq('source_id', source.sourceId));
    const { data, error } = await database.rpc('psi_ensure_tender_actionable_review_item', {
      p_opportunity_id: opportunity.id,
      p_tender_id: run.tender_id,
      p_analysis_run_id: run.id,
      p_source_kind: source.sourceKind,
      p_source_id: source.sourceId,
      p_requirement_id: source.requirementId,
      p_source_hash: source.sourceHash,
      p_actor_id: profile.id,
    });
    if (error || !data?.id) throw mapEnsureActionableReviewItemRpcError(error || {});
    res.set('Cache-Control', 'private, no-store');
    res.status(existing.length ? 200 : 201).json(projectEnsuredActionableReviewItem(data));
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-actionable-reviews/:itemId/comments', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadActionableReviewItemContext(database, req.params.itemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_CONTRIBUTE, resource)) throw actionableReviewItemNotFoundError();
    const { comment, idempotencyKey, requestHash } = validateActionableReviewCommentInput(req.body);
    const { data, error } = await database.rpc('psi_record_tender_actionable_review_comment', {
      p_review_item_id: context.item.id,
      p_actor_id: profile.id,
      p_comment: comment,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapActionableReviewRpcError(error);
    res.status(201).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-actionable-reviews/:itemId/outcomes', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadActionableReviewItemContext(database, req.params.itemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_RESOLVE, resource)) throw actionableReviewItemNotFoundError();
    const { outcome, note, reusableRequested, idempotencyKey, requestHash } = validateActionableReviewOutcomeInput(req.body);
    const { data, error } = await database.rpc('psi_record_tender_actionable_review_outcome', {
      p_review_item_id: context.item.id,
      p_actor_id: profile.id,
      p_outcome: outcome,
      p_note: note,
      p_reusable_requested: reusableRequested,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapActionableReviewRpcError(error);
    res.status(200).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-actionable-reviews/:itemId/reopen', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadActionableReviewItemContext(database, req.params.itemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_RESOLVE, resource)) throw actionableReviewItemNotFoundError();
    const { note, idempotencyKey, requestHash } = validateActionableReviewReopenInput(req.body);
    const { data, error } = await database.rpc('psi_reopen_tender_actionable_review', {
      p_review_item_id: context.item.id,
      p_actor_id: profile.id,
      p_note: note,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapActionableReviewRpcError(error);
    res.status(200).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

// AGT-002 revisión accionable — GREEN 3A2: upload-url/complete/download de
// adjuntos de soporte (design §§9.3-9.5, 12-13). Mismo patrón auth-before-
// lookup que 3A1; upload-url valida allowlist/tamaño/traversal/hash ANTES de
// firmar nada y calcula bajo consulta la próxima versión del adjunto lógico;
// complete nunca confía en metadata declarada por el navegador para invocar
// la RPC — relee el ticket server-owned recién emitido y pasa esos valores
// como "detectados", de forma que sólo un ticket_id+nonce genuinos (no
// forjados, no expirados, no ya consumidos) puede completar; cualquier
// discrepancia de ticket es el mismo 409 genérico `attachment_ticket_invalid`
// (nunca distingue causa). download exige la misma autorización de lectura
// que el listado y jamás sirve los bytes: sólo un 302 con URL firmada de 120s
// en Location, sin cuerpo y `private, no-store`. Ningún camino aquí toca el
// prefijo de documentos oficiales ni el de question-responses (§13.3).
app.post('/api/tender-actionable-reviews/:itemId/attachments/upload-url', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadActionableReviewItemContext(database, req.params.itemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_CONTRIBUTE, resource)) throw actionableReviewItemNotFoundError();
    const { name, extension, mimeType, sizeBytes, sha256, logicalAttachmentId } = validateActionableReviewAttachmentUploadInput(req.body);
    const existingVersions = await must(database.from('psi_tender_actionable_review_attachments')
      .select('version').eq('logical_attachment_id', logicalAttachmentId).order('version', { ascending: false }).limit(1));
    const version = (existingVersions[0]?.version || 0) + 1;
    const requestHash = buildActionableReviewAttachmentUploadRequestHash({ logicalAttachmentId, version, name, extension, mimeType, sizeBytes, sha256 });
    const nonce = generateActionableReviewUploadTicketNonce();
    const nonceHash = hashActionableReviewUploadTicketNonce(nonce);
    const payloadHash = buildActionableReviewAttachmentTicketPayloadHash({
      reviewItemId: context.item.id, opportunityId: context.opportunity.id, actorId: profile.id,
      logicalAttachmentId, version, name, extension, mimeType, sizeBytes, sha256,
    });
    const { data: ticket, error } = await database.rpc('psi_issue_tender_actionable_review_upload_ticket', {
      p_review_item_id: context.item.id,
      p_opportunity_id: context.opportunity.id,
      p_actor_id: profile.id,
      p_logical_attachment_id: logicalAttachmentId,
      p_version: version,
      p_name: name,
      p_extension: extension,
      p_declared_mime_type: mimeType,
      p_declared_size_bytes: sizeBytes,
      p_declared_content_hash: sha256,
      p_payload_hash: payloadHash,
      p_idempotency_key: randomUUID(),
      p_request_hash: requestHash,
      p_nonce_hash: nonceHash,
    });
    if (error) throw mapActionableReviewAttachmentRpcError(error);
    const { data: signedUpload, error: signError } = await database.storage.from(tenderDocumentBucket).createSignedUploadUrl(ticket.storage_path);
    if (signError || !signedUpload?.token) throw new Error('No fue posible preparar la carga del adjunto.');
    res.set('Cache-Control', 'private, no-store');
    res.status(200).json({
      ticket_id: ticket.id,
      nonce,
      storage_path: ticket.storage_path,
      upload_token: signedUpload.token,
      expires_at: ticket.expires_at,
    });
  } catch (error) { sendActionableReviewError(res, error); }
});

// §13.2 pasos 4-5: descarga el objeto EXACTO del ticket desde el bucket privado
// y valida sus bytes con el módulo puro compartido. El tipo que anuncien el Blob
// o el almacenamiento se ignora por completo: sólo cuentan los bytes. Ante
// cualquier fallo intenta borrar ese mismo objeto en best-effort — un borrado
// fallido nunca puede convertirse en un alta válida — y devuelve siempre el
// mismo resultado cerrado, con el motivo sólo en observabilidad.
async function validateActionableReviewAttachmentObject(database, ticket) {
  let result;
  try {
    const { data, error } = await database.storage.from(tenderDocumentBucket).download(ticket.storage_path);
    result = error || !data
      ? { ok: false, reason: 'unreadable_object' }
      : validateActionableReviewAttachmentBytes(ticket, Buffer.from(await data.arrayBuffer()));
  } catch {
    result = { ok: false, reason: 'unreadable_object' };
  }
  if (!result.ok) {
    console.warn('agt002_actionable_review_attachment_rejected', { event: 'agt002_actionable_review_attachment_rejected', reason: result.reason });
    try {
      const { error: removeError } = await database.storage.from(tenderDocumentBucket).remove([ticket.storage_path]);
      if (removeError) throw removeError;
    } catch (cleanupError) {
      console.warn('agt002_actionable_review_attachment_cleanup_failed', { event: 'agt002_actionable_review_attachment_cleanup_failed', message: cleanupError?.message });
    }
  }
  return result;
}

// GREEN 3A3 (§§13.1-13.2, 19.4): `complete` no vuelve a publicar como
// "detectado" lo que el navegador declaró al pedir el ticket — valida los BYTES
// REALES antes de crear ningún hecho de negocio. Tras auth/ownership y la
// relectura del ticket server-owned se exige que su `storage_path` esté
// exactamente en el espacio de nombres aprobado de esta oportunidad/ítem (nunca
// el expediente oficial ni `question-responses`, §13.3); un path fuera de él no
// habilita descarga NI borrado, porque borrar una ruta arbitraria sería la
// vulnerabilidad misma. Recién entonces se descargan los bytes y se recalculan
// tamaño, SHA-256, MIME por magic bytes y estructura OOXML: a la RPC viajan los
// valores DETECTADOS. Si algo falla se responde un único código genérico que no
// distingue causa ni existencia del ticket, no se llama la RPC (el ticket no se
// consume), y no se inserta ningún evento.
app.post('/api/tender-actionable-reviews/:itemId/attachments/complete', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadActionableReviewItemContext(database, req.params.itemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_CONTRIBUTE, resource)) throw actionableReviewItemNotFoundError();
    const { ticketId, nonce } = validateActionableReviewAttachmentCompleteInput(req.body);
    const tickets = await must(database.from('psi_tender_actionable_review_upload_tickets')
      .select('id,review_item_id,storage_path,name,extension,version,declared_mime_type,declared_size_bytes,declared_content_hash')
      .eq('id', ticketId));
    const ticket = tickets[0];
    if (!ticket || ticket.review_item_id !== context.item.id) throw attachmentTicketInvalidError();
    const storagePathIsApproved = isActionableReviewAttachmentStoragePath(ticket.storage_path, {
      opportunityId: context.opportunity.id,
      reviewItemId: context.item.id,
      version: ticket.version,
      declaredContentHash: ticket.declared_content_hash,
    });
    if (!storagePathIsApproved) throw attachmentContentInvalidError();
    const validated = await validateActionableReviewAttachmentObject(database, ticket);
    if (!validated.ok) throw attachmentContentInvalidError();
    const requestHash = buildActionableReviewAttachmentCompleteRequestHash({ ticketId, nonce });
    const nonceHash = hashActionableReviewUploadTicketNonce(nonce);
    const { data, error } = await database.rpc('psi_complete_tender_actionable_review_attachment', {
      p_ticket_id: ticketId,
      p_nonce_hash: nonceHash,
      p_actor_id: profile.id,
      p_detected_mime_type: validated.detectedMimeType,
      p_size_bytes: validated.sizeBytes,
      p_content_hash: validated.contentHash,
      p_storage_path: ticket.storage_path,
      p_idempotency_key: randomUUID(),
      p_request_hash: requestHash,
    });
    if (error) throw mapActionableReviewAttachmentRpcError(error);
    res.set('Cache-Control', 'private, no-store');
    res.status(201).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.get('/api/tender-actionable-review-attachments/:attachmentId/download', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    const database = requireDb();
    const attachmentId = String(req.params.attachmentId || '');
    if (!isValidUuid(attachmentId)) throw actionableReviewItemNotFoundError();
    const attachments = await must(database.from('psi_tender_actionable_review_attachments').select('id,review_item_id,storage_path,name').eq('id', attachmentId));
    const attachment = attachments[0];
    if (!attachment) throw actionableReviewItemNotFoundError();
    const context = await loadActionableReviewItemContext(database, attachment.review_item_id);
    if (!context) throw actionableReviewItemNotFoundError();
    const requestedOpportunityId = String(req.query.opportunity_id || '');
    if (requestedOpportunityId && requestedOpportunityId !== context.opportunity.id) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    const canDownload = can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_CONTRIBUTE, resource)
      || can(profile, ACTIONS.LICITACIONES_ACTIONABLE_REVIEW_RESOLVE, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PROPOSE, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_REVIEW, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PUBLISH, resource)
      || (can(profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW, crmResource(context.opportunity.owner_id)) && can(profile, ACTIONS.LICITACIONES_WORKBENCH_USE, {}));
    if (!canDownload) throw actionableReviewItemNotFoundError();
    const { data, error } = await database.storage.from(tenderDocumentBucket)
      .createSignedUrl(attachment.storage_path, ACTIONABLE_REVIEW_ATTACHMENT_DOWNLOAD_TTL_SECONDS, { download: attachment.name });
    if (error || !data?.signedUrl) throw new Error('No fue posible preparar la descarga del adjunto.');
    res.set({ 'Cache-Control': 'private, no-store', Location: data.signedUrl });
    res.status(302).end();
  } catch (error) { sendActionableReviewError(res, error); }
});

// AGT-002 conocimiento — GREEN 4C1: las siete rutas de conocimiento reutilizable
// (design §§7.1, 9.6-9.10, 12.1-12.2, 14-16, 18). Mismo patrón auth-before-lookup
// que la revisión accionable: getAuthContext primero, identidad no humana
// rechazada, luego la cadena item/versión -> ítem de conocimiento -> pendiente ->
// oportunidad se resuelve enteramente server-side antes de evaluar §7; un recurso
// ajeno y uno inexistente responden el mismo 404. `propose` (crear ficha/versión,
// generar candidato) reutiliza el 404 uniforme de la revisión accionable porque
// oculta existencia a quien no tiene alcance sobre la oportunidad; `review`/
// `publish` devuelven 403 explícito porque quien intenta aprobar/publicar su
// propia propuesta ya conoce el recurso (lo creó) y sólo le falta el rol de
// gobierno. Ninguna ruta aquí reanaliza, refresca documentos oficiales ni toca
// GO/NO-GO o Mesa Vig-IA.
app.post('/api/tender-actionable-reviews/:itemId/knowledge-candidates/generate', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadActionableReviewItemContext(database, req.params.itemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PROPOSE, resource)) throw actionableReviewItemNotFoundError();
    const { scopeType, scopeValue, idempotencyKey } = validateTenderKnowledgeCandidateGenerateInput(req.body);
    const responder = resolveTenderKnowledgeCandidateResponder();
    if (!responder) throw knowledgeGeneratorUnavailableError();
    const resolutionEventId = await loadVigenteActionableReviewResolutionEventId(database, context.item.id);
    if (!resolutionEventId) throw knowledgeStateConflictError('No hay una resolución cerrada vigente para generar una ficha de conocimiento.');
    const resolutionEvents = await must(database.from('psi_tender_actionable_review_events').select('id,outcome,note').eq('id', resolutionEventId));
    const resolutionEvent = resolutionEvents[0];
    if (!resolutionEvent) throw actionableReviewItemNotFoundError();
    const supportRows = await must(database.from('psi_tender_actionable_review_resolution_supports').select('attachment_id').eq('resolution_event_id', resolutionEventId));
    if (!supportRows.length) throw invalidActionableReviewInputError('Debe seleccionar al menos un soporte aprobado antes de generar una ficha de conocimiento.');
    const attachments = await must(database.from('psi_tender_actionable_review_attachments')
      .select('id,storage_path,name,detected_mime_type')
      .in('id', supportRows.map(row => row.attachment_id))
      .eq('review_item_id', context.item.id));
    const supports = [];
    for (const attachment of attachments) {
      const { data: fileData, error: downloadError } = await database.storage.from(tenderDocumentBucket).download(attachment.storage_path);
      if (downloadError || !fileData) throw new Error('No fue posible leer un soporte aprobado para generar la ficha.');
      const buffer = Buffer.from(await fileData.arrayBuffer());
      const text = await extractTextFromTenderFile(buffer, attachment.name, attachment.detected_mime_type);
      supports.push({ attachment_id: attachment.id, fragment_index: 0, text });
    }
    const referenceDate = new Date().toISOString().slice(0, 10);
    let candidate;
    try {
      candidate = await generateTenderKnowledgeCandidate({
        resolution: { outcome: resolutionEvent.outcome, note: resolutionEvent.note },
        supports, scopeType, scopeValue, referenceDate, responder,
      });
    } catch (error) {
      const message = error?.message || '';
      if (message.startsWith('knowledge_sanitization_failed')) throw knowledgeSanitizationFailedError(message);
      throw invalidActionableReviewInputError(message);
    }
    res.set('Cache-Control', 'private, no-store');
    if (candidate.abstained) {
      return res.status(200).json({ abstained: true, abstention_reason: candidate.abstention_reason });
    }
    const findings = candidate.sanitization_findings.length
      ? `Hallazgos de saneamiento del generador: ${candidate.sanitization_findings.join('; ')}`.slice(0, 2000)
      : 'El generador no reportó hallazgos de saneamiento; la persona debe validar el resumen antes de someterlo.';
    const requestHash = hashActionableReviewJson({ kind: 'tender_knowledge_candidate', ...candidate });
    const { data, error } = await database.rpc('psi_create_tender_knowledge_candidate', {
      p_review_item_id: context.item.id,
      p_resolution_event_id: resolutionEventId,
      p_actor_id: profile.id,
      p_scope_type: candidate.scope_type,
      p_scope_value: candidate.scope_value,
      p_reusable_summary: candidate.reusable_summary,
      p_valid_from: candidate.valid_from,
      p_valid_until: candidate.valid_until,
      p_review_on: candidate.review_on,
      p_tags: candidate.tags,
      p_confidentiality: candidate.confidentiality,
      p_agent_reuse_allowed: false,
      p_responsible_profile_id: candidate.responsible_profile_id,
      p_sanitization_attestation: findings,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapTenderKnowledgeRpcError(error);
    res.status(201).json({ ...data, abstained: false });
  } catch (error) { sendActionableReviewError(res, error); }
});

app.get('/api/tender-knowledge-items/:knowledgeItemId', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    const database = requireDb();
    const context = await loadTenderKnowledgeItemContext(database, req.params.knowledgeItemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    const canRead = can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PROPOSE, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_REVIEW, resource)
      || can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PUBLISH, resource)
      || (can(profile, ACTIONS.CRM_OPPORTUNITY_DETAIL_VIEW, crmResource(context.opportunity.owner_id)) && can(profile, ACTIONS.LICITACIONES_WORKBENCH_USE, {}));
    if (!canRead) throw actionableReviewItemNotFoundError();
    const versions = await must(database.from('psi_tender_knowledge_versions')
      .select('id,version,reusable_summary,valid_from,valid_until,review_on,tags,confidentiality,agent_reuse_allowed,responsible_profile_id,created_at')
      .eq('knowledge_item_id', context.knowledgeItem.id)
      .order('version', { ascending: true }));
    const versionIds = versions.map(version => version.id);
    const events = versionIds.length
      ? await must(database.from('psi_tender_knowledge_events').select('knowledge_version_id,event_type,sequence').in('knowledge_version_id', versionIds))
      : [];
    const latestEventByVersion = new Map();
    for (const event of events) {
      const current = latestEventByVersion.get(event.knowledge_version_id);
      if (!current || event.sequence > current.sequence) latestEventByVersion.set(event.knowledge_version_id, event);
    }
    const projectedVersions = versions.map(version => ({
      ...version,
      status: TENDER_KNOWLEDGE_STATUS_BY_EVENT_TYPE[latestEventByVersion.get(version.id)?.event_type] || null,
    }));
    res.set('Cache-Control', 'private, no-store');
    res.status(200).json({
      id: context.knowledgeItem.id,
      scope_type: context.knowledgeItem.scope_type,
      scope_value: context.knowledgeItem.scope_value,
      source_review_item_id: context.knowledgeItem.source_review_item_id,
      created_at: context.knowledgeItem.created_at,
      versions: projectedVersions,
    });
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-knowledge-items/:knowledgeItemId/versions', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadTenderKnowledgeItemContext(database, req.params.knowledgeItemId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PROPOSE, resource)) throw actionableReviewItemNotFoundError();
    const resolutionEventId = await loadVigenteActionableReviewResolutionEventId(database, context.item.id);
    if (!resolutionEventId) throw knowledgeStateConflictError('La resolución de origen ya no está vigente; no se puede crear una nueva versión.');
    const { reusableSummary, validFrom, validUntil, reviewOn, tags, confidentiality, agentReuseAllowed, responsibleProfileId, sanitizationAttestation, idempotencyKey, requestHash } = validateTenderKnowledgeVersionInput(req.body);
    const { data, error } = await database.rpc('psi_add_tender_knowledge_version', {
      p_knowledge_item_id: context.knowledgeItem.id,
      p_resolution_event_id: resolutionEventId,
      p_actor_id: profile.id,
      p_reusable_summary: reusableSummary,
      p_valid_from: validFrom,
      p_valid_until: validUntil,
      p_review_on: reviewOn,
      p_tags: tags,
      p_confidentiality: confidentiality,
      p_agent_reuse_allowed: agentReuseAllowed,
      p_responsible_profile_id: responsibleProfileId,
      p_sanitization_attestation: sanitizationAttestation,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapTenderKnowledgeRpcError(error);
    res.set('Cache-Control', 'private, no-store');
    res.status(201).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-knowledge-versions/:knowledgeVersionId/submit', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadTenderKnowledgeVersionContext(database, req.params.knowledgeVersionId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PROPOSE, resource)) throw actionableReviewItemNotFoundError();
    const { idempotencyKey, requestHash } = validateTenderKnowledgeSubmitInput(req.body);
    const { data, error } = await database.rpc('psi_submit_tender_knowledge_version', {
      p_knowledge_version_id: context.version.id,
      p_actor_id: profile.id,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapTenderKnowledgeRpcError(error);
    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-knowledge-versions/:knowledgeVersionId/approve', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadTenderKnowledgeVersionContext(database, req.params.knowledgeVersionId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_REVIEW, resource)) throw actionableReviewForbiddenError();
    const { idempotencyKey, requestHash } = validateTenderKnowledgeApproveInput(req.body);
    const { data, error } = await database.rpc('psi_approve_tender_knowledge_version', {
      p_knowledge_version_id: context.version.id,
      p_actor_id: profile.id,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapTenderKnowledgeRpcError(error);
    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-knowledge-versions/:knowledgeVersionId/reject', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadTenderKnowledgeVersionContext(database, req.params.knowledgeVersionId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_REVIEW, resource)) throw actionableReviewForbiddenError();
    const { note, idempotencyKey, requestHash } = validateTenderKnowledgeRejectInput(req.body);
    const { data, error } = await database.rpc('psi_reject_tender_knowledge_version', {
      p_knowledge_version_id: context.version.id,
      p_actor_id: profile.id,
      p_note: note,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapTenderKnowledgeRpcError(error);
    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(data);
  } catch (error) { sendActionableReviewError(res, error); }
});

app.post('/api/tender-knowledge-versions/:knowledgeVersionId/publish', async (req, res) => {
  try {
    const { profile } = await getAuthContext(req);
    requireHumanActionableReviewIdentity(profile);
    const database = requireDb();
    const context = await loadTenderKnowledgeVersionContext(database, req.params.knowledgeVersionId);
    if (!context) throw actionableReviewItemNotFoundError();
    const resource = actionableReviewResource(context.opportunity.owner_id);
    if (!can(profile, ACTIONS.LICITACIONES_KNOWLEDGE_PUBLISH, resource)) throw actionableReviewForbiddenError();
    const { idempotencyKey, requestHash } = validateTenderKnowledgePublishInput(req.body);

    const versionRows = await must(database.from('psi_tender_knowledge_versions').select('content_hash').eq('id', context.version.id));
    const contentHash = versionRows[0]?.content_hash;
    if (!contentHash) throw actionableReviewItemNotFoundError();
    const versionEvents = await must(database.from('psi_tender_knowledge_events')
      .select('event_type,sequence').eq('knowledge_version_id', context.version.id).order('sequence', { ascending: false }));
    const status = TENDER_KNOWLEDGE_STATUS_BY_EVENT_TYPE[versionEvents[0]?.event_type] || null;
    const hasApprovedEvent = versionEvents.some(event => event.event_type === 'approved');
    if (status !== 'pendiente_aprobacion' || !hasApprovedEvent) {
      throw knowledgeStateConflictError(`knowledge_state_conflict: sólo una versión aprobada puede publicarse (estado actual: ${status || 'desconocido'}).`);
    }

    const responsibleRows = await must(database.from('psi_sales_profiles').select('full_name').eq('id', context.version.responsible_profile_id));
    const responsibleProfileName = responsibleRows[0]?.full_name || 'Responsable no disponible';
    const priorPublications = await must(database.from('psi_tender_knowledge_publications').select('e_tag,knowledge_version_id').eq('knowledge_item_id', context.knowledgeItem.id));
    const priorPublication = priorPublications.find(publication => publication.knowledge_version_id !== context.version.id);

    const adapter = resolveTenderKnowledgeSharePointAdapter();
    if (!adapter) throw sharepointPublicationUnavailableError();

    const title = String(context.version.reusable_summary || '').split('\n')[0].slice(0, 120) || 'Ficha de conocimiento reutilizable';
    let publicationRecord;
    try {
      publicationRecord = await publishTenderKnowledgeVersion({
        adapter,
        knowledgeItemId: context.knowledgeItem.id,
        knowledgeVersionId: context.version.id,
        title,
        reusableSummary: context.version.reusable_summary,
        validFrom: context.version.valid_from,
        validUntil: context.version.valid_until,
        reviewOn: context.version.review_on,
        tags: context.version.tags,
        confidentiality: context.version.confidentiality,
        responsibleProfileName,
        contentHash,
        actorId: profile.id,
        scopeType: context.knowledgeItem.scope_type,
        scopeValue: context.knowledgeItem.scope_value,
        previousETag: priorPublication?.e_tag,
      });
    } catch (error) {
      const message = error?.message || '';
      if (message.startsWith('sharepoint_publication_unavailable')) throw sharepointPublicationUnavailableError();
      if (message.startsWith('sharepoint_publication_conflict')) throw sharepointPublicationConflictError();
      if (message.startsWith('invalid_review_input')) throw invalidActionableReviewInputError(message);
      throw error;
    }

    const { data, error } = await database.rpc('psi_record_tender_knowledge_publication', {
      p_knowledge_version_id: context.version.id,
      p_library_root: publicationRecord.library_root,
      p_relative_path: publicationRecord.relative_path,
      p_site_id: adapter.siteId,
      p_drive_id: adapter.driveId,
      p_drive_item_id: publicationRecord.drive_item_id,
      p_web_url: publicationRecord.web_url,
      p_e_tag: publicationRecord.e_tag,
      p_sharepoint_version: publicationRecord.sharepoint_version,
      p_content_hash: publicationRecord.content_hash,
      p_published_by: profile.id,
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) throw mapTenderKnowledgeRpcError(error);
    res.set('Cache-Control', 'private, no-store');
    res.status(200).json({ ...data, status: 'publicado' });
  } catch (error) { sendActionableReviewError(res, error); }
});

const CLIENT_MASTER_FIELD_KEYS = ['company_name', 'customer_segment', 'regional_nombre', 'sede', 'quote_city', 'economic_sector', 'decision_maker_name', 'decision_maker_email', 'decision_maker_phone'];
const CLIENT_MASTER_SELECT = ['id', ...CLIENT_MASTER_FIELD_KEYS].join(',');

function clientDuplicateNameError(companyName) {
  const error = new Error(`Ya existe un cliente registrado con un nombre equivalente a "${companyName}". Debe elegir el cliente existente en la lista de sugerencias en lugar de crear uno nuevo.`);
  error.status = 409;
  error.code = 'CLIENT_NAME_DUPLICATE';
  return error;
}
function mapClientWriteError(error, companyName) {
  if (error?.code === '23505') return clientDuplicateNameError(companyName || 'existente');
  if (error?.code === '23503') { const e = new Error('El cliente referenciado no es válido.'); e.status = 400; e.code = 'CLIENT_REFERENCE_INVALID'; return e; }
  return error;
}
function pickClientMasterFields(source) {
  const fields = {};
  for (const key of CLIENT_MASTER_FIELD_KEYS) fields[key] = source[key] ?? null;
  return fields;
}
function applyClientMasterFields(payload, client) { Object.assign(payload, pickClientMasterFields(client)); }
async function fetchClientMasterById(database, clientId) {
  const { data, error } = await database.from('psi_sales_clients').select(CLIENT_MASTER_SELECT).eq('id', clientId).maybeSingle();
  if (error) throw error;
  if (!data) { const notFound = new Error('El cliente seleccionado no existe.'); notFound.status = 404; throw notFound; }
  return data;
}
async function findClientMasterByName(database, companyName) {
  const normalized = normalizeClientName(companyName);
  if (!normalized) return null;
  const clients = await must(database.from('psi_sales_clients').select(CLIENT_MASTER_SELECT));
  return clients.find(client => normalizeClientName(client.company_name) === normalized) || null;
}
async function preflightNewClientName(database, companyName) {
  const existing = await findClientMasterByName(database, companyName);
  if (existing) throw clientDuplicateNameError(companyName);
}
// Cliente único (Juan, 2026-11-12): "el cliente sea el de avancys en cualquier parte que este". Cuando el comercial
// escoge un cliente de la lista de Avancys, el formulario manda `avancys_nit`. Si ya hay un cliente del CRM vinculado a
// ese NIT, la oportunidad se pega a ése (no nace otro); si no, el que se crea queda vinculado al guardar. Escogerlo de la
// lista de Avancys es la confirmación de una persona.
function avancysNitOf(body) {
  const nit = String(body?.avancys_nit || '').replace(/[^0-9]/g, '');
  return nit.length >= 5 ? nit : null;
}
async function adoptLinkedAvancysClient(database, body) {
  const nit = avancysNitOf(body);
  if (!nit || body.client_id) return;
  const { data } = await database.from('psi_cliente_avancys').select('client_id').eq('avancys_ref_num', nit).maybeSingle();
  if (data?.client_id) body.client_id = data.client_id;
}
async function linkAvancysClient(database, profile, clientId, body) {
  const nit = avancysNitOf(body);
  if (!nit || !clientId) return;
  const { data: existente } = await database.from('psi_cliente_avancys').select('avancys_ref_num').eq('client_id', clientId).maybeSingle();
  if (existente) return;
  const { error } = await database.from('psi_cliente_avancys').insert({
    client_id: clientId, avancys_ref_num: nit, avancys_nombre: String(body.company_name || '').trim() || null, confirmado_por: profile.id,
  });
  // 23505: ese NIT ya está en otro cliente del CRM. La oportunidad queda guardada; el duplicado aparece en "Clientes".
  if (error && error.code !== '23505') console.warn('crm_avancys_link_failed', { event: 'crm_avancys_link_failed', code: error.code || 'desconocido' });
}

async function prepareClientForNewOpportunity(database, profile, payload, requestedClientId) {
  if (requestedClientId) {
    const client = await fetchClientMasterById(database, requestedClientId);
    applyClientMasterFields(payload, client);
    return requireSiblingOpportunityAuthorization(database, profile, requestedClientId, null, ACTIONS.CRM_OPPORTUNITY_EDIT);
  }
  await preflightNewClientName(database, payload.company_name);
  return [];
}
// Authorizes the actor against every owner currently sharing clientId (excluding
// opportunityIdToSkip) and returns the exact server-fetched sibling id set, so callers can pass it
// on, unmodified, as the RPC's p_authorized_sibling_ids for it to re-verify under lock.
async function requireSiblingOpportunityAuthorization(database, profile, clientId, opportunityIdToSkip, action) {
  let siblingQuery = database.from('psi_sales_opportunities').select('id,owner_id').eq('client_id', clientId);
  if (opportunityIdToSkip) siblingQuery = siblingQuery.neq('id', opportunityIdToSkip);
  const siblings = await must(siblingQuery);
  for (const sibling of siblings) {
    await requireExistingOpportunityAction(database, profile, sibling.owner_id, action);
  }
  return siblings.map(sibling => sibling.id);
}
// Side-effect-free: determines what the eventual client_id/master write will be and, for a
// relink, applies the target client's master fields onto `payload` so the caller can run the
// customer_segment permission check against the value that will actually be written, before any
// client-master or sibling opportunity mutation happens.
async function prepareClientForOpportunityUpdate(database, existing, payload, requestedClientId, body) {
  const effectiveServiceTypeCode = payload.service_type_code || existing.service_type_code || null;
  if (effectiveServiceTypeCode === 'licitacion_publica') return { kind: 'noop', clientId: null };
  const hasOwn = (key) => Object.prototype.hasOwnProperty.call(body, key);
  const touchesMasterField = CLIENT_MASTER_FIELD_KEYS.some(hasOwn);
  if (!hasOwn('client_id') && !touchesMasterField) return { kind: 'noop', clientId: existing.client_id || null };

  if (requestedClientId && requestedClientId !== existing.client_id) {
    const client = await fetchClientMasterById(database, requestedClientId);
    applyClientMasterFields(payload, client);
    return { kind: 'relink', clientId: client.id };
  }
  if (!existing.client_id) {
    if (!hasOwn('client_id')) return { kind: 'noop', clientId: null };
    return { kind: 'createNew' };
  }
  if (!touchesMasterField) return { kind: 'noop', clientId: existing.client_id };
  const changed = CLIENT_MASTER_FIELD_KEYS.some(field => hasOwn(field) && (payload[field] ?? null) !== (existing[field] ?? null));
  return { kind: changed ? 'syncMaster' : 'noop', clientId: existing.client_id };
}
async function resolveClientArgsForOpportunityUpdate(database, profile, plan, payload, opportunityId) {
  switch (plan.kind) {
    case 'createNew':
      await preflightNewClientName(database, payload.company_name);
      return { requestedClientId: null, client: pickClientMasterFields(payload), authorizedSiblingIds: [] };
    case 'syncMaster': {
      const authorizedSiblingIds = await requireSiblingOpportunityAuthorization(database, profile, plan.clientId, opportunityId, ACTIONS.CRM_OPPORTUNITY_EDIT);
      return { requestedClientId: plan.clientId, client: pickClientMasterFields(payload), authorizedSiblingIds };
    }
    case 'relink': {
      const authorizedSiblingIds = await requireSiblingOpportunityAuthorization(database, profile, plan.clientId, opportunityId, ACTIONS.CRM_OPPORTUNITY_EDIT);
      return { requestedClientId: plan.clientId, client: null, authorizedSiblingIds };
    }
    default:
      return { requestedClientId: null, client: null, authorizedSiblingIds: null };
  }
}
async function persistSalesOpportunity(database, { mode, opportunityId, actorProfileId, requestedClientId, opportunity, client, authorizedSiblingIds }) {
  let data;
  try {
    data = await must(database.rpc('psi_persist_sales_opportunity', {
      p_mode: mode,
      p_opportunity_id: opportunityId,
      p_actor_profile_id: actorProfileId,
      p_requested_client_id: requestedClientId,
      p_opportunity: opportunity,
      p_client: client,
      p_authorized_sibling_ids: authorizedSiblingIds ?? null,
    }));
  } catch (error) { throw mapClientWriteError(error, opportunity.company_name); }
  return { id: data?.id ?? data?.opportunity_id, client_id: data?.client_id ?? null };
}

app.get('/api/client-typeahead', async (req, res) => {
  try {
    const { profile: currentProfile } = await getAuthContext(req);
    requireModuleAction(currentProfile, 'opportunities');
    const database = requireDb();
    const consulta = String(req.query.q || '');
    const [clients, vinculos] = await Promise.all([
      must(database.from('psi_sales_clients').select(CLIENT_MASTER_SELECT).order('company_name', { ascending: true })),
      database.from('psi_cliente_avancys').select('client_id,avancys_ref_num'),
    ]);
    // Si los vínculos no se pueden leer, el buscador sigue: sólo deja de mostrar el NIT.
    const enlaces = vinculos?.error ? [] : vinculos?.data || [];
    // Cliente único: el cliente del CRM vinculado lleva su NIT, y el mismo cliente de Avancys no se ofrece dos veces.
    const nitDe = new Map((enlaces || []).map(fila => [fila.client_id, fila.avancys_ref_num]));
    const delCrm = typeaheadMatches(clients, consulta).slice(0, 20)
      .map(cliente => ({ ...cliente, origen: 'crm', company_nit: nitDe.get(cliente.id) || null, atendido_por: null }));

    // Y los clientes que la empresa ya tiene, que no están en el CRM. Es lo que evita que un
    // comercial cree por segunda vez un cliente de hace años, y trae su NIT sin escribirlo.
    //
    // Busca en toda la compañía y no sólo en la cartera de quien escribe: para no duplicar hay que
    // ver también lo que atiende otro. Por eso cada sugerencia dice quién lo atiende.
    //
    // Si Avancys no responde, el selector sigue funcionando con lo del CRM. Un ERP caído no puede
    // impedir crear una oportunidad.
    let deAvancys = [];
    try {
      const lector = crearLectorAvancys();
      if (lector) {
        const yaEstan = new Set(delCrm.map(cliente => normalizeClientName(cliente.company_name)));
        // Si el cliente del CRM que ya salió está vinculado a este NIT, es el mismo: no se ofrece otra vez. Si está
        // vinculado a un cliente del CRM que no salió por nombre, se ofrece; al guardar se pega a ese cliente.
        const nitsMostrados = new Set(delCrm.map(cliente => cliente.company_nit).filter(Boolean).map(String));
        const { clientes } = await lector.buscarClientes({ texto: consulta, limite: 10 });
        deAvancys = clientes
          .filter(cliente => cliente.nombre && !yaEstan.has(normalizeClientName(cliente.nombre)) && !nitsMostrados.has(String(cliente.identificacion?.numero || '')))
          .map(cliente => ({
            // No es un cliente del CRM y no tiene su id: el formulario no debe mandarlo como tal.
            id: `avancys:${cliente.identificacion?.numero || cliente.nombre}`,
            company_name: cliente.nombre,
            company_nit: cliente.identificacion?.numero || null,
            atendido_por: cliente.atendido_por,
            origen: 'avancys',
            customer_segment: null, regional_nombre: null, sede: null,
            quote_city: null, economic_sector: null,
            decision_maker_name: null, decision_maker_email: null, decision_maker_phone: null,
          }));
      }
    } catch (error) {
      console.warn('client_typeahead_avancys_unavailable', {
        event: 'client_typeahead_avancys_unavailable',
        code: error?.codigo || 'desconocido',
      });
    }
    res.json([...delCrm, ...deAvancys].slice(0, 25));
  } catch (error) { sendAuthError(res, error); }
});

app.get('/api/agt002/control-plane', (req, res) => {
  res.json(getAgt002VercelControlPlaneIdentity({ env: process.env }));
});

const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.use((_req, res) => res.sendFile(path.join(distPath, 'index.html')));

// CRM_SKIP_LISTEN: host jobs (the daily Radar import) import this module for its functions, never to serve HTTP.
if (!process.env.VERCEL && process.env.CRM_SKIP_LISTEN !== '1') {
  const port = process.env.PORT || 4173;
  app.listen(port, () => console.log(`CRM Comercial SN escuchando en http://localhost:${port}`));
}

export default app;
