/**
 * Pure helpers for misconception associations (Phase 2). No React, no network.
 *
 * An association lives on a question (non-structured) or on a part (STRUCTURED_WITH_PARTS), never both.
 * The server owns association_id and version: new items have no association_id, items loaded from the server
 * keep theirs, and `version` is never sent. UI-only state is never stored on an association: cleanAssociation
 * is a whitelist, so anything else on the object is stripped before save.
 */

export const MAX_ASSOCIATIONS = 20;
export const STRUCTURED = 'STRUCTURED_WITH_PARTS';

export const FINDING_TYPES = [
  { value: 'conceptual_misconception', label: 'Misconception (wrong idea)' },
  { value: 'procedural_error', label: 'Procedural error (wrong method)' },
  { value: 'omission', label: 'Omission (missing element)' },
  { value: 'incomplete_answer', label: 'Incomplete answer' },
  { value: 'repeated_idea', label: 'Repeated idea' },
  { value: 'unclassified', label: 'Unclassified' },
];

const LOCAL_REF_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,19}$/;

export const isAssociation = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

export const associationsOf = (list) => (Array.isArray(list) ? list.filter(isAssociation) : []);

/** Entries that are not associations (pre-migration strings). Shown as a warning, never silently kept. */
export const legacyEntryCount = (list) => (Array.isArray(list) ? list.filter((x) => !isAssociation(x)).length : 0);

export function nextLocalRef(taken = []) {
  let max = 0;
  taken.forEach((r) => {
    const m = /^M(\d+)$/i.exec(String(r || '').trim());
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return `M${max + 1}`;
}

export function collectLocalRefs(questions = []) {
  const refs = [];
  questions.forEach((q) => {
    associationsOf(q.misconceptions).forEach((a) => a.local_ref && refs.push(a.local_ref));
    (q.parts || []).forEach((p) =>
      associationsOf(p.misconceptions).forEach((a) => a.local_ref && refs.push(a.local_ref)));
  });
  return refs;
}

export function newAssociation(takenRefs = []) {
  return {
    local_ref: nextLocalRef(takenRefs),
    description: '',
    finding_type: 'conceptual_misconception',
    detection_conditions: [],
    counterexamples: [],
    student_feedback: '',
    numeric_trigger: null,
    followup_resources: [],
    curriculum: '',
    source: 'manual',
  };
}

const cleanList = (items) =>
  (Array.isArray(items) ? items : []).map((s) => String(s ?? '').trim()).filter(Boolean);

function cleanTrigger(t) {
  if (!t) return null;
  const tolerance = t.tolerance === '' || t.tolerance == null ? 0 : Number(t.tolerance);
  const unit = String(t.unit ?? '').trim();
  return {
    expected: t.expected === '' || t.expected == null ? NaN : Number(t.expected),
    unit: unit || null,
    tolerance,
    mode: t.mode === 'absolute' ? 'absolute' : 'relative',
    rounding: t.rounding && t.rounding.kind ? { kind: t.rounding.kind, digits: Number(t.rounding.digits) } : null,
  };
}

/** Whitelist of the fields the API accepts. `version` is deliberately not sent. */
export function cleanAssociation(a) {
  const out = {
    description: String(a.description ?? '').trim(),
    finding_type: a.finding_type || 'unclassified',
    detection_conditions: cleanList(a.detection_conditions),
    counterexamples: cleanList(a.counterexamples),
    student_feedback: String(a.student_feedback ?? '').trim(),
    numeric_trigger: cleanTrigger(a.numeric_trigger),
    followup_resources: cleanList(a.followup_resources),
    curriculum: String(a.curriculum ?? '').trim() || null,
    source: a.source || 'manual',
  };
  if (a.association_id) out.association_id = a.association_id;
  const ref = String(a.local_ref ?? '').trim();
  if (ref) out.local_ref = ref;
  if (a.definition_id) {
    out.definition_id = a.definition_id;
    if (a.definition_version) out.definition_version = a.definition_version;
  }
  return out;
}

/** Questions as they should be sent to the server. Pre-migration strings are dropped here (and warned about in the editor). */
export function cleanQuestionsForSave(questions = []) {
  return questions.map((q) => {
    const structured = q.questionType === STRUCTURED;
    const next = { ...q, misconceptions: structured ? [] : associationsOf(q.misconceptions).map(cleanAssociation) };
    if (Array.isArray(q.parts)) {
      next.parts = q.parts.map((p) => ({
        ...p,
        misconceptions: structured ? associationsOf(p.misconceptions).map(cleanAssociation) : [],
      }));
    }
    return next;
  });
}

/** Returns a list of human-readable problems (empty = fine). Mirrors the server rules; the server stays authoritative. */
export function validateAssociations(questions = []) {
  const problems = [];
  const refs = new Map();
  const ids = new Map();

  const checkList = (list, where, label) => {
    const items = associationsOf(list);
    if (items.length > MAX_ASSOCIATIONS) problems.push(`${where}: at most ${MAX_ASSOCIATIONS} misconceptions per ${label}`);
    items.forEach((a) => {
      const name = a.local_ref ? `${where}, ${a.local_ref}` : where;
      if (!String(a.description ?? '').trim()) problems.push(`${name}: add a description or delete the entry`);
      if (String(a.description ?? '').length > 1000) problems.push(`${name}: description is over 1000 characters`);
      const ref = String(a.local_ref ?? '').trim();
      if (ref && !LOCAL_REF_RE.test(ref)) problems.push(`${name}: reference must be 1-20 letters, digits, spaces, _ . or -`);
      if (ref) refs.set(ref.toLowerCase(), (refs.get(ref.toLowerCase()) || 0) + 1);
      if (a.association_id) ids.set(a.association_id, (ids.get(a.association_id) || 0) + 1);
      const t = a.numeric_trigger;
      if (t) {
        if (t.expected === '' || t.expected == null || !Number.isFinite(Number(t.expected))) {
          problems.push(`${name}: the numeric trigger needs a valid expected value`);
        }
        if (t.tolerance !== '' && t.tolerance != null && !(Number(t.tolerance) >= 0)) {
          problems.push(`${name}: the numeric trigger tolerance must be 0 or more`);
        }
      }
    });
  };

  questions.forEach((q) => {
    const structured = q.questionType === STRUCTURED;
    const where = `Question ${q.questionNumber}`;
    const own = associationsOf(q.misconceptions);
    if (structured) {
      if (own.length) problems.push(`${where}: structured questions keep misconceptions on their parts, not on the question`);
    } else {
      checkList(q.misconceptions, where, 'question');
      if ((q.parts || []).some((p) => associationsOf(p.misconceptions).length)) {
        problems.push(`${where}: only structured questions can have part-level misconceptions`);
      }
    }
    if (structured) {
      (q.parts || []).forEach((p) => checkList(p.misconceptions, `${where} part (${p.partLabel})`, 'part'));
    }
  });

  refs.forEach((n, ref) => { if (n > 1) problems.push(`Reference ${ref.toUpperCase()} is used more than once in this assessment`); });
  ids.forEach((n) => { if (n > 1) problems.push('Two misconceptions share the same internal id; reload the assessment'); });
  return problems;
}

/** Fill in local_ref on associations that arrive without one (AI generation, question bank). */
export function assignMissingRefs(newQuestions = [], existingRefs = []) {
  const taken = [...existingRefs, ...collectLocalRefs(newQuestions)];
  const fill = (list) => associationsOf(list).map((a) => {
    if (a.local_ref) return a;
    const ref = nextLocalRef(taken);
    taken.push(ref);
    return { ...a, local_ref: ref };
  });
  return newQuestions.map((q) => ({
    ...q,
    misconceptions: fill(q.misconceptions),
    parts: (q.parts || []).map((p) => ({ ...p, misconceptions: fill(p.misconceptions) })),
  }));
}

/** A copy is a NEW association: no association_id (the server assigns one), no version, a fresh local_ref. */
export function copyAssociations(list, taken) {
  return associationsOf(list).map((a) => {
    const { association_id, version, ...rest } = a; // eslint-disable-line no-unused-vars
    const ref = nextLocalRef(taken);
    taken.push(ref);
    return { ...rest, local_ref: ref };
  });
}

const blankPart = (question) => ({
  partLabel: 'a', partPrompt: '', maxMarks: question.maxMarks || 1, answerType: 'TEXT', markScheme: '', misconceptions: [],
});

/**
 * Move question-level associations onto the parts: the first part receives the originals, every other part
 * receives copies (separate id and ref). Returns {parts, copiedTo} or {error}.
 */
export function pushAssociationsToParts(question, usedRefs = []) {
  const own = associationsOf(question.misconceptions);
  const parts = question.parts && question.parts.length ? question.parts : [blankPart(question)];
  if (!own.length) return { parts, copiedTo: 0 };
  const taken = [...usedRefs];
  const out = parts.map((p, i) => {
    const merged = [...associationsOf(p.misconceptions), ...(i === 0 ? own : copyAssociations(own, taken))];
    return merged.length > MAX_ASSOCIATIONS ? null : { ...p, misconceptions: merged };
  });
  if (out.includes(null)) {
    return { error: `Moving ${own.length} misconceptions onto the parts would put more than ${MAX_ASSOCIATIONS} on one part. Remove some first.` };
  }
  return { parts: out, copiedTo: parts.length > 1 ? parts.length : 0 };
}