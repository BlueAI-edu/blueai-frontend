import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { QuestionBankImportPanel } from '@/components/QuestionBankImportPanel';
import { BankBadges } from '@/components/bank/BankBadges';
import { Promotions } from '@/components/bank/BankOriginalityPanel';
import { CorpusPanel } from '@/components/bank/CorpusPanel';
import { StatementNote } from '@/components/bank/Originality';
import { bankAdminApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

/**
 * The school admin's question bank (QB-01..QB-04): import into the school's
 * private bank, the school's questions with a link to each one's originality
 * page, the school's reviewers, promotion requests, and similarity-reference
 * material. The server scopes every call to the admin's own school.
 */

function Section({ title, children, testId }) {
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6" data-testid={testId}>
      {title && <h3 className="mb-3 text-lg font-semibold text-gray-900">{title}</h3>}
      {children}
    </section>
  );
}

function SchoolQuestions() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [text, setText] = useState('');
  const load = useCallback((q) => {
    bankAdminApi.listQuestions({ limit: 200, ...(q ? { q } : {}) })
      .then((r) => setRows(r.data.questions || []))
      .catch((e) => { setRows([]); handleApiError(e, 'Your questions could not be loaded'); });
  }, []);
  useEffect(() => { load(); }, [load]);
  return (
    <div data-testid="school-questions">
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); load(text.trim()); }}>
        <input aria-label="Search your questions" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by title"
               className="flex-1 rounded border border-gray-300 px-2 py-1 text-sm" />
        <Button size="sm" variant="outline" type="submit">Search</Button>
      </form>
      {rows === null ? <p className="text-sm text-gray-600">Loading…</p> : rows.length === 0 ? (
        <p className="text-sm text-gray-600">Your school’s bank has no questions yet. Import a pack above.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {rows.map((q) => (
            <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5" data-testid={`school-question-${q.question_id}`}>
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{q.question_id}</span>
                <span className="text-gray-700">{q.head?.title}</span>
                <span className="text-xs text-gray-500">v{q.head_version_seq}</span>
                <BankBadges badges={q.lifecycle?.badges || []} workflow={q.lifecycle?.workflow} />
              </span>
              <Button size="sm" variant="outline" onClick={() => navigate(`/admin/bank/originality/${q.head_version_id}`)}>
                Originality
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SchoolReviewers() {
  const [rows, setRows] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [userId, setUserId] = useState('');
  const load = useCallback(() => {
    bankAdminApi.getReviewers().then((r) => setRows(r.data.reviewers || [])).catch((e) => handleApiError(e, 'Reviewers could not be loaded'));
  }, []);
  useEffect(() => {
    load();
    bankAdminApi.getSchoolTeachers().then((r) => setTeachers(r.data.teachers || [])).catch(() => setTeachers([]));
  }, [load]);
  const grant = async () => {
    try {
      await bankAdminApi.grantReviewer({ user_id: userId, scope: 'school', organisation_id: null });
      showSuccess('Reviewer added.');
      setUserId('');
      load();
    } catch (e) {
      handleApiError(e, 'The reviewer could not be added');
    }
  };
  const revoke = async (r) => {
    try {
      await bankAdminApi.revokeReviewer({ user_id: r.user_id, scope: 'school' });
      showSuccess('Reviewer removed.');
      load();
    } catch (e) {
      handleApiError(e, 'The reviewer could not be removed');
    }
  };
  const taken = new Set(rows.map((r) => r.user_id));
  return (
    <div data-testid="school-reviewers">
      <p className="mb-2 text-sm text-gray-600">
        Reviewers check your school’s questions and decide on possible similarity matches. Nobody can review a question they imported or wrote.
      </p>
      {rows.length === 0 ? <p className="mb-2 text-sm text-gray-600">No reviewers yet.</p> : (
        <ul className="mb-3 space-y-1 text-sm">
          {rows.map((r) => (
            <li key={r.user_id} className="flex items-center justify-between gap-2">
              <span>{r.user_name}</span>
              <button className="text-xs text-red-700 hover:underline" onClick={() => revoke(r)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Reviewer" value={userId} onChange={(e) => setUserId(e.target.value)} className="rounded border px-2 py-1 text-sm">
          <option value="">Choose a teacher…</option>
          {teachers.filter((t) => !taken.has(t.user_id)).map((t) => <option key={t.user_id} value={t.user_id}>{t.name} ({t.email})</option>)}
        </select>
        <Button size="sm" onClick={grant} disabled={!userId}>Add reviewer</Button>
      </div>
    </div>
  );
}

function CoverageLink() {
  const navigate = useNavigate();
  return <Button variant="outline" size="sm" onClick={() => navigate('/admin/bank/coverage')}>Coverage report</Button>;
}

export function SchoolBankPanel({ user }) {
  return (
    <div className="space-y-6" data-testid="school-bank-panel">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">Your school’s question bank</h2>
          <CoverageLink />
        </div>
        <p className="mt-1 max-w-3xl text-sm text-gray-500">
          Questions here are private to your school. Licensed material you upload stays here and never enters the shared BlueAI bank.
        </p>
        <StatementNote className="mt-1" />
      </div>
      <QuestionBankImportPanel allowShared={false} />
      <Section title="Your questions"><SchoolQuestions /></Section>
      <Section title="Reviewers"><SchoolReviewers /></Section>
      <Section><Promotions canDecide={false} schoolView /></Section>
      <Section><CorpusPanel user={user} /></Section>
    </div>
  );
}

export default SchoolBankPanel;
