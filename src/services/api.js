/**
 * Centralised Axios API client.
 *
 * All components should import named endpoint functions from this module
 * rather than calling axios directly. This keeps the base URL, CSRF header,
 * and global error handling in one place.
 *
 * Usage:
 *   import { teacherApi, publicApi } from '@/services/api';
 *   const assessments = await teacherApi.getAssessments();
 */
import axios from 'axios';
import { API } from '@/config';

const client = axios.create({ baseURL: API, withCredentials: true });

// Attach CSRF header on every mutating request (matches server.py expectation)
client.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

// ─── Teacher endpoints ────────────────────────────────────────────────────────

export const teacherApi = {
  // Assessments
  getAssessments: () => client.get('/teacher/assessments'),
  getAssessment: (id) => client.get(`/teacher/assessments/${id}`),
  createAssessment: (data) => client.post('/teacher/assessments', data),
  deleteAssessment: (id) => client.delete(`/teacher/assessments/${id}`),
  startAssessment: (id) => client.post(`/teacher/assessments/${id}/start`),
  closeAssessment: (id) => client.post(`/teacher/assessments/${id}/close`),
  updateAssessment: (id, data) => client.put(`/teacher/assessments/${id}`, data),
  reopenAssessment: (id) => client.post(`/teacher/assessments/${id}/reopen`),
  publishAssessment: (id) => client.post(`/teacher/assessments/${id}/publish`),
  getDashboard: () => client.get('/teacher/dashboard'),
  getNeedsReview: () => client.get('/teacher/submissions/needs-review'),

  // Enhanced assessments
  createEnhancedAssessment: (data) => client.post('/teacher/assessments/enhanced', data),
  getEnhancedAssessment: (id) => client.get(`/teacher/assessments/${id}/enhanced`),
  updateAssessmentQuestions: (id, data) => client.put(`/teacher/assessments/${id}/questions`, data),
  confirmOcr: (id) => client.post(`/teacher/assessments/${id}/confirm-ocr`),
  unlockOcr: (id) => client.post(`/teacher/assessments/${id}/unlock-ocr`),
  // One upload for every assessment type (#360): Word or PDF in, questions for review out. Nothing is saved.
  importExtract: (formData) =>
    client.post('/teacher/imports/extract', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  extractPastPaper: (formData) =>
    client.post('/teacher/assessments/extract-past-paper', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  reprocessExtraction: (extractionId, payload) =>
    client.post(`/teacher/extractions/${extractionId}/reprocess`, payload),

  // Assignments — ALWAYS use this; never call axios directly
  getAssignments: () => client.get('/teacher/assignments'),
  createAssignment: (assessmentId, data) => client.post(`/teacher/assessments/${assessmentId}/assignments`, data),
  getAssessmentAssignments: (assessmentId) => client.get(`/teacher/assessments/${assessmentId}/assignments`),
  openAssignment: (id) => client.post(`/teacher/assignments/${id}/open`),
  closeAssignment: (id) => client.post(`/teacher/assignments/${id}/close`),
  deleteAssignment: (id) => client.delete(`/teacher/assignments/${id}`),
  getAssignmentSubmissions: (id) => client.get(`/teacher/assignments/${id}/submissions`),
  publishAssessment: (id) => client.post(`/teacher/assessments/${id}/publish`),
  // QB-09: homework and quizzes, progress, follow-up
  updateAssignment: (id, data) => client.patch(`/teacher/assignments/${id}`, data),
  refreshAssignmentSnapshot: (id) => client.post(`/teacher/assignments/${id}/refresh-snapshot`),
  getAssignmentProgress: (id) => client.get(`/teacher/assignments/${id}/progress`),
  getFollowUpSuggestions: (findingId) => client.get(`/teacher/findings/${findingId}/follow-up-suggestions`),
  createFollowUp: (data) => client.post('/teacher/follow-ups', data),
  getFollowUps: (assessmentId) => client.get('/teacher/follow-ups', { params: { assessment_id: assessmentId } }),
  getFollowUpEvidence: (id) => client.get(`/teacher/follow-ups/${id}`),

  // Questions
  getQuestions: () => client.get('/teacher/questions'),
  createQuestion: (data) => client.post('/teacher/questions', data),
  updateQuestion: (id, data) => client.put(`/teacher/questions/${id}`, data),
  deleteQuestion: (id) => client.delete(`/teacher/questions/${id}`),
  generateQuestion: (data) => client.post('/teacher/questions/ai-generate', data),
  updateAssessmentQuestions: (id, data) => client.put(`/teacher/assessments/${id}/questions`, data),
  convertBankQuestions: (questionIds) => client.post('/teacher/questions/to-enhanced', { question_ids: questionIds }),
  suggestMisconceptions: (data) => client.post('/teacher/assessments/enhanced/suggest-misconceptions', data),

  // Misconception library (P2)
  listMisconceptionLibrary: (params) => client.get('/misconceptions/library', { params }),
  createMisconceptionDefinition: (data) => client.post('/misconceptions/library', data),
  getMisconceptionDefinition: (id) => client.get(`/misconceptions/library/${id}`),
  updateMisconceptionDefinition: (id, data) => client.put(`/misconceptions/library/${id}`, data),
  retireMisconceptionDefinition: (id) => client.post(`/misconceptions/library/${id}/retire`),
  saveMisconceptionToLibrary: (data) => client.post('/misconceptions/library/save-from-question', data),
  addMisconceptionFromLibrary: (id, data) => client.post(`/misconceptions/library/${id}/add-to-question`, data),

  // Templates
  getTemplates: () => client.get('/teacher/templates'),
  createTemplate: (data) => client.post('/teacher/templates', data),
  deleteTemplate: (id) => client.delete(`/teacher/templates/${id}`),
  useTemplate: (id) => client.post(`/teacher/templates/${id}/create-assessment`),

  // Classes
  getClasses: () => client.get('/teacher/classes'),
  createClass: (data) => client.post('/teacher/classes', data),
  updateClass: (id, data) => client.put(`/teacher/classes/${id}`, data),
  deleteClass: (id) => client.delete(`/teacher/classes/${id}`),
  getClassDetail: (classId) => client.get(`/teacher/classes/${classId}`),
  getClassAssignments: (classId) => client.get(`/teacher/classes/${classId}/assignments`),
  getClassAnalytics: (classId) => client.get(`/teacher/classes/${classId}/analytics`),
  getClassHeatmap: (classId) => client.get(`/teacher/classes/${classId}/analytics/heatmap`),
  updateClassAssignments: (assessmentId, classIds) =>
  client.put(`/teacher/assessments/${assessmentId}/update-class-assignments`, { class_ids: classIds }),
  exportClassAnalyticsCSV: (classId) => 
    client.get(`/teacher/classes/${classId}/analytics/export-csv`, { responseType: 'blob' }),
  exportClassAnalyticsPDF: (classId) => 
    client.get(`/teacher/classes/${classId}/analytics/export-pdf`, { responseType: 'blob' }),

  // Students (routes are teacher-scoped, not class-scoped — class_id goes in the body on create)
  getAllStudents: (classId) => client.get('/teacher/students', classId ? { params: { class_id: classId } } : {}),
  getStudent: (id) => client.get(`/teacher/students/${id}`),
  addStudent: (classId, data) => client.post('/teacher/students', { class_id: classId, ...data }),
  updateStudent: (studentId, data) => client.put(`/teacher/students/${studentId}`, data),
  deleteStudent: (studentId) => client.delete(`/teacher/students/${studentId}`),
  downloadStudentCSVTemplate: () => client.get('/teacher/students/csv-template', { responseType: 'blob' }),
  previewStudentCSVImport: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return client.post('/teacher/students/csv-preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  importStudentCSV: (data) => client.post('/teacher/students/csv-import', data),

  // Submissions
  getAttempt: (id) => client.get(`/teacher/submissions/${id}`),
  getEnhancedAttempt: (id) => client.get(`/teacher/submissions/${id}/enhanced`),
  markEnhancedAttempt: (id, data) => client.post(`/teacher/submissions/${id}/mark-enhanced`, data),
  // "Show score on student report" (#407)
  getScoreVisibility: (assessmentId) => client.get(`/teacher/assessments/${assessmentId}/score-visibility`),
  setScoreVisibility: (assessmentId, scoreVisibility) =>
    client.put(`/teacher/assessments/${assessmentId}/score-visibility`, { scoreVisibility }),
  setNextStepResponse: (attemptId, done) =>
    client.post(`/teacher/submissions/${attemptId}/next-step-response`, { done }),
  releaseScore: (attemptId, released) =>
    client.post(`/teacher/submissions/${attemptId}/release-score`, { released }),
  autoMarkAttempt: (id) => client.post(`/teacher/submissions/${id}/auto-mark`),

  // Analytics
  getAssessmentAnalytics: (id) => client.get(`/teacher/analytics/assessment/${id}/full`),
  getMathAnalytics: (params) => client.get('/teacher/analytics/math-performance', { params }),

  // Misconception follow-up practice
  getFollowUpPractice: (assessmentId, studentId) => client.get(`/teacher/assessments/${assessmentId}/students/${studentId}/follow-up-practice`),
  generateFollowUpPractice: (assessmentId, studentId) => client.post(`/teacher/assessments/${assessmentId}/students/${studentId}/follow-up-practice`),
  regenerateFollowUpPractice: (assessmentId, studentId) => client.post(`/teacher/assessments/${assessmentId}/students/${studentId}/follow-up-practice/regenerate`),
  updateFollowUpPractice: (assessmentId, studentId, data) => client.put(`/teacher/assessments/${assessmentId}/students/${studentId}/follow-up-practice`, data),
  approveFollowUpPractice: (assessmentId, studentId) => client.post(`/teacher/assessments/${assessmentId}/students/${studentId}/follow-up-practice/approve`),

  // Misconception analysis (moved from raw axios in AssessmentAnalyticsPage; same URLs/payloads)
  getAssessmentMisconceptions: (assessmentId) => client.get(`/teacher/assessments/${assessmentId}/misconceptions`),
  analyzeAssessmentMisconceptions: (assessmentId) => client.post(`/teacher/assessments/${assessmentId}/misconceptions/analyze`),
  getMisconceptionRun: (assessmentId, runId) => client.get(`/teacher/assessments/${assessmentId}/misconceptions/runs/${runId}`),
  confirmMisconception: (id) => client.post(`/misconceptions/${id}/confirm`),
  dismissMisconception: (id) => client.post(`/misconceptions/${id}/dismiss`),
  correctMisconception: (id, data) => client.put(`/misconceptions/${id}`, data),

  // Diagnosis engine (P3): runs, status, retry, backfill
  getDiagnosisStatus: (assessmentId) => client.get(`/teacher/assessments/${assessmentId}/diagnosis/status`),
  startDiagnosisBackfill: (assessmentId) => client.post(`/teacher/assessments/${assessmentId}/diagnosis/backfill`),
  getDiagnosisRun: (runId) => client.get(`/teacher/diagnosis/runs/${runId}`),
  listDiagnosisRuns: (kind, submissionId) => client.get(`/teacher/diagnosis/submissions/${kind}/${submissionId}/runs`),
  retryDiagnosisRun: (runId) => client.post(`/teacher/diagnosis/runs/${runId}/retry`),

  // Confirmed-finding analytics (P5)
  getAssessmentDiagnosisSummary: (assessmentId) => client.get(`/teacher/assessments/${assessmentId}/diagnosis/summary`),
  getClassDiagnosisSummary: (classId) => client.get(`/teacher/classes/${classId}/diagnosis/summary`),

  // Finding review (P4)
  getAssessmentFindings: (assessmentId) => client.get(`/teacher/assessments/${assessmentId}/diagnosis/findings`),
  getSubmissionFindings: (kind, submissionId) => client.get(`/teacher/diagnosis/submissions/${kind}/${submissionId}/findings`),
  actOnFinding: (id, data) => client.post(`/teacher/diagnosis/findings/${id}/actions`, data),
  promoteSuggestion: (id, data) => client.post(`/teacher/diagnosis/suggestions/${id}/promote`, data),
  dismissSuggestion: (id, data) => client.post(`/teacher/diagnosis/suggestions/${id}/dismiss`, data),
  
  // Usage
  getUsage: () => client.get('/teacher/usage'),

  // Profile lives under authApi (backend routes are /auth/me and /auth/profile)
};

// ─── Public endpoints (student-facing) ───────────────────────────────────────

export const publicApi = {
  joinAssessment: (data) => client.post('/public/join', data),
  submitAnswer: (attemptId, data) => client.post(`/public/attempt/${attemptId}/submit`, data),
  submitEnhancedAnswer: (attemptId, data) => client.post(`/public/enhanced-attempt/${attemptId}/submit`, data),
  getAttempt: (attemptId) => client.get(`/public/attempt/${attemptId}`),
  getAssessmentClassRoster: (joinCode) => client.get(`/public/assessment/${joinCode}/class-roster`),
  // QB-05: a figure of a question-bank question in this attempt, as a blob shown from an object URL
  // (bank SVG is untrusted; <img> never runs its scripts).
  getAttemptFigure: (attemptId, questionNumber, figureId) =>
    client.get(`/public/enhanced-attempt/${attemptId}/figures/${questionNumber}/${encodeURIComponent(figureId)}`,
      { responseType: 'blob' }),
};

// ─── Admin endpoints ──────────────────────────────────────────────────────────

export const adminApi = {
  getTeachers: () => client.get('/admin/teachers'),
  // School report settings (#407), school_admin's own organisation
  getSchoolSettings: () => client.get('/admin/school/settings'),
  updateSchoolSettings: (data) => client.put('/admin/school/settings', data),
  updateTeacherRole: (teacherId, role) =>
    client.put(`/admin/teachers/${teacherId}/role`, null, { params: { role } }),
  getAllUsage: () => client.get('/admin/usage'),
  getUserUsage: (userId) => client.get(`/admin/usage/${userId}`),
  updateUserUsage: (userId, data) => client.put(`/admin/usage/${userId}`, data),
  resetUserUsage: (userId) => client.post(`/admin/usage/${userId}/reset`),
  getAllAssessments: () => client.get('/admin/assessments'),

  // Microsoft Entra connector (#269, org-scoped). organisationId is required
  // for platform admins; school_admins omit it (backend enforces their own org)
  getEntraConsentUrl: (organisationId) =>
    client.get('/admin/entra/consent-url', {
      params: organisationId ? { organisation_id: organisationId } : {},
    }),
  getEntraConnections: (organisationId) =>
    client.get('/admin/entra/connections', {
      params: organisationId ? { organisation_id: organisationId } : {},
    }),
  deleteEntraConnection: (tenantId, organisationId) =>
    client.delete(`/admin/entra/connections/${tenantId}`, {
      params: organisationId ? { organisation_id: organisationId } : {},
    }),
  getEntraUsers: (tenantId, search, organisationId) =>
    client.get('/admin/entra/users', {
      params: {
        tenant_id: tenantId,
        search: search || '',
        ...(organisationId ? { organisation_id: organisationId } : {}),
      },
    }),
  provisionEntraTeachers: (tenantId, users, { includeClasses = false, organisationId = null } = {}) =>
    client.post('/admin/entra/provision', {
      tenant_id: tenantId,
      users,
      include_classes: includeClasses,
      ...(organisationId ? { organisation_id: organisationId } : {}),
    }),

  // Organisations / school admins (#269 Phase A)
  getOrganisations: () => client.get('/admin/organisations'),
  createOrganisation: (data) => client.post('/admin/organisations', data),
  deleteOrganisation: (id) => client.delete(`/admin/organisations/${id}`),
  addSchoolAdmin: (organisationId, data) =>
    client.post(`/admin/organisations/${organisationId}/school-admins`, data),
  removeSchoolAdmin: (organisationId, userId) =>
    client.delete(`/admin/organisations/${organisationId}/school-admins/${userId}`),

  // Past Paper extraction corrections (#350)
  getExtractionCorrectionsSummary: (params) =>
    client.get('/admin/extraction-corrections/summary', { params }),
  exportExtractionCorrections: (params) =>
    client.get('/admin/extraction-corrections/export', { params, responseType: 'blob' }),
};

// ─── Question bank (QB-01) ────────────────────────────────────────────────────
// Imports are always a dry run first; commitImport writes exactly what the dry
// run previewed. The backend scopes every call: platform admins see all banks,
// school admins only their own school's.

export const bankAdminApi = {
  dryRunImport: (formData) =>
    client.post('/admin/bank/imports', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  commitImport: (runId) => client.post(`/admin/bank/imports/${runId}/commit`),
  getImport: (runId) => client.get(`/admin/bank/imports/${runId}`),
  listQuestions: (params) => client.get('/admin/bank/questions', { params }),
  countQuestions: (params) => client.get('/admin/bank/questions/counts', { params }),
  getQuestion: (id) => client.get(`/admin/bank/questions/${id}`),

  // QB-03: review lifecycle administration. None of these accepts a status:
  // trust is recorded as facts (reviews, evidence) and derived by the server.
  backfillReview: (versionId, data) => client.post(`/admin/bank/versions/${versionId}/backfill-review`, data),
  archiveQuestion: (questionRef, notes) => client.post(`/admin/bank/questions/${questionRef}/archive`, { notes }),
  unarchiveQuestion: (questionRef, notes) => client.post(`/admin/bank/questions/${questionRef}/unarchive`, { notes }),
  getPilots: () => client.get('/admin/bank/pilot-settings'),
  savePilot: (data) => client.post('/admin/bank/pilot-settings', data),
  getReviewers: () => client.get('/admin/bank/reviewers'),
  grantReviewer: (data) => client.post('/admin/bank/reviewers', data),
  revokeReviewer: (params) => client.delete('/admin/bank/reviewers', { params }),
  getAudit: (params) => client.get('/admin/bank/audit', { params }),
  // QB-04: originality declarations, the publication gate, similarity and promotion. Declarations and
  // similarity checks are evidence, not proof of originality; the server decides every rule.
  getOriginality: (versionId) => client.get(`/admin/bank/versions/${versionId}/originality`),
  getAsset: (versionId, figureId) => client.get(`/admin/bank/assets/${versionId}/${figureId}`, { responseType: 'blob' }),
  declare: (versionId, data) => client.post(`/admin/bank/versions/${versionId}/declarations`, data),
  withdrawDeclaration: (declarationId, notes) => client.post(`/admin/bank/declarations/${declarationId}/withdraw`, { notes }),
  runSimilarity: (versionId) => client.post(`/admin/bank/versions/${versionId}/similarity`),
  getPromotions: () => client.get('/admin/bank/promotions'),
  requestPromotion: (data) => client.post('/admin/bank/promotions', data),
  decidePromotion: (promotionId, data) => client.post(`/admin/bank/promotions/${promotionId}/decision`, data),
  // QB-07: variants. Open to whoever may import (teachers into their own school's bank).
  getVariantOptions: (versionId) => client.get(`/admin/bank/versions/${versionId}/variants`),
  previewVariant: (versionId, data) => client.post(`/admin/bank/versions/${versionId}/variants/preview`, data),
  createVariant: (versionId, data) => client.post(`/admin/bank/versions/${versionId}/variants`, data),
  // School teachers, for choosing a school's reviewers (the server scopes a school admin to their own school).
  getSchoolTeachers: () => client.get('/admin/school/teachers'),
  // Similarity-reference corpus, per school: the school's administrator approves the policy and supplies items.
  // Fingerprints only; no endpoint returns corpus content. Platform admins pass organisation_id.
  getCorpus: (params) => client.get('/admin/bank/corpus', { params }),
  approveCorpus: (data) => client.post('/admin/bank/corpus/approval', data),
  withdrawCorpus: (notes, params) => client.post('/admin/bank/corpus/withdraw', { notes }, { params }),
  ingestCorpus: (items) => client.post('/admin/bank/corpus/items', { items }),
  removeCorpusItems: (itemIds, notes, params) => client.post('/admin/bank/corpus/items/remove', { item_ids: itemIds, notes }, { params }),
  // QB-10: coverage of one bank ({scope: 'shared'} or {scope: 'school', organisation_id}). Read-only; the
  // report is never evidence that a question is reviewed or verified. A school admin always gets their own school.
  getCoverage: (params) => client.get('/admin/bank/coverage', { params }),
  getCoverageMarkdown: (params) => client.get('/admin/bank/coverage.md', { params, responseType: 'blob' }),
  // QB-11: trials, calibration reports and gates. Platform admins only (the server answers 403 to anyone else).
  // Nothing here sets trialled, calibrated or verified: closing a trial and generating reports write the evidence.
  getTrials: () => client.get('/admin/bank/trials'),
  createTrial: (data) => client.post('/admin/bank/trials', data),
  getTrial: (trialId) => client.get(`/admin/bank/trials/${trialId}`),
  approveTrial: (trialId, confirmation) => client.post(`/admin/bank/trials/${trialId}/approve`, { confirmation }),
  closeTrial: (trialId) => client.post(`/admin/bank/trials/${trialId}/close`),
  cancelTrial: (trialId, notes) => client.post(`/admin/bank/trials/${trialId}/cancel`, { notes }),
  collectTrial: (trialId) => client.post(`/admin/bank/trials/${trialId}/collect`),
  setTrialGrant: (trialId, data) => client.post(`/admin/bank/trials/${trialId}/grants`, data),
  generateTrialReports: (trialId) => client.post(`/admin/bank/trials/${trialId}/reports`),
  getCalibrationReport: (reportId) => client.get(`/admin/bank/calibration-reports/${reportId}`),
  getCalibrationGates: () => client.get('/admin/bank/calibration-gates'),
  approveCalibrationGates: (confirmation) => client.post('/admin/bank/calibration-gates/approve', { confirmation }),
  withdrawCalibrationGates: (notes) => client.post('/admin/bank/calibration-gates/withdraw', { notes }),
};

// ─── Question bank: teachers (QB-03) ──────────────────────────────────────────
// Everything listed or previewed has passed the server's visibility policy
// (verified, or reviewed inside an explicit supervised pilot).

export const bankApi = {
  listQuestions: (params) => client.get('/bank/questions', { params }),
  getPreview: (versionId) => client.get(`/bank/versions/${versionId}/preview`),
  // QB-08: "Why this question", and the copies the assessment builder holds (the server rebuilds them on save).
  getWhy: (versionId) => client.get(`/bank/versions/${versionId}/why`),
  getAssessmentCopies: (versionIds) => client.post('/bank/assessment-copies', { version_ids: versionIds }),
  // QB-05: the version exactly as the student attempt page receives it, plus blocked-field notes.
  getStudentView: (versionId) => client.get(`/bank/versions/${versionId}/student-view`),
  // Figures are fetched as blobs through the authenticated client and shown
  // from an object URL, so no raw request ever bypasses the session.
  getAsset: (versionId, figureId) =>
    client.get(`/bank/assets/${versionId}/${figureId}`, { responseType: 'blob' }),
  reportProblem: (versionId, data) => client.post(`/bank/versions/${versionId}/reports`, data),
  getMyReports: () => client.get('/bank/reports/mine'),
};

// ─── Question bank: trial marking (QB-11) ─────────────────────────────────────
// Teachers with a marker or adjudicator grant. Without one, queues are empty and grants is [].
// Marker items never include the AI mark; adjudication items include both marks.

export const bankTrialApi = {
  getMe: () => client.get('/bank/trials/me'),
  getMarkingQueue: (params) => client.get('/bank/trials/marking/queue', { params }),
  mark: (responseId, data) => client.post(`/bank/trials/responses/${responseId}/mark`, data),
  getAdjudicationQueue: (params) => client.get('/bank/trials/adjudication/queue', { params }),
  adjudicate: (responseId, data) => client.post(`/bank/trials/responses/${responseId}/adjudicate`, data),
};

// ─── Question bank: expert review (QB-03) ─────────────────────────────────────
// Needs a reviewer grant for the question's bank; other banks answer 404.

export const bankReviewApi = {
  getMe: () => client.get('/bank/review/me'),
  getQueue: (params) => client.get('/bank/review/queue', { params }),
  getVersion: (versionId) => client.get(`/bank/review/versions/${versionId}`),
  acknowledge: (versionId, data) => client.post(`/bank/review/versions/${versionId}/acks`, data),
  decide: (versionId, data) => client.post(`/bank/review/versions/${versionId}/decisions`, data),
  carryOver: (versionId, data) => client.post(`/bank/review/versions/${versionId}/carry-over`, data),
  withdraw: (eventId, notes) => client.post(`/bank/review/events/${eventId}/withdraw`, { notes }),
  getReports: (params) => client.get('/bank/review/reports', { params }),
  resolveReport: (reportId, data) => client.post(`/bank/review/reports/${reportId}/resolve`, data),
  // QB-04: similarity results and decisions for reviewers of the version's bank. Never shown to teachers.
  getOriginality: (versionId) => client.get(`/bank/review/versions/${versionId}/originality`),
  decideSimilarity: (resultId, data) => client.post(`/bank/review/similarity/${resultId}/decisions`, data),
};

// ─── Auth endpoints ───────────────────────────────────────────────────────────

export const authApi = {
  login: (data) => client.post('/auth/login', data),
  register: (data) => client.post('/auth/register', data),
  logout: () => client.post('/auth/logout'),
  getMe: () => client.get('/auth/me'),
  requestPasswordReset: (data) => client.post('/auth/forgot-password', data),
  confirmPasswordReset: (data) => client.post('/auth/reset-password', data),
  loginWithGoogle: (credential) =>
    client.post('/auth/google', {}, { headers: { Authorization: `Bearer ${credential}` } }),
  loginWithMicrosoft: (accessToken) =>
    client.post('/auth/microsoft', {}, { headers: { Authorization: `Bearer ${accessToken}` } }),
  updateProfile: (data) => client.put('/auth/profile', data),
  exportMyData: () => client.get('/auth/export', { responseType: 'blob' }),
  deleteMyAccount: () => client.delete('/auth/account'),
};

// Default export for direct use when only one-off calls are needed
export default client;