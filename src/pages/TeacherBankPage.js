import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankBadges } from '@/components/bank/BankBadges';
import { BankEmptyState } from '@/components/bank/BankEmptyState';
import { QuestionBankImportPanel } from '@/components/QuestionBankImportPanel';
import { bankApi, bankReviewApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';

/**
 * Minimal teacher view of the curated question bank (QB-03). The server applies
 * the visibility policy: verified questions, plus expert-reviewed ones inside a
 * supervised pilot (labelled). QB-08 builds the full browser on the same API.
 */
export function TeacherBankPage({ user }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [reviewer, setReviewer] = useState(false);

  useEffect(() => {
    bankApi.listQuestions()
      .then((res) => setData(res.data))
      .catch((error) => { handleApiError(error, 'The question bank could not be loaded'); setData({ items: [] }); });
    bankReviewApi.getMe().then((res) => setReviewer((res.data.scopes || []).length > 0)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar user={user} />
      <div className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold text-gray-900">Question bank</h2>
            <p className="text-sm text-gray-600">BlueAI's curated questions, and your school's own.</p>
          </div>
          {reviewer && (
            <button onClick={() => navigate('/bank/review')} className="text-sm font-medium text-blue-700 hover:underline" data-testid="open-review-queue">
              Open the review queue
            </button>
          )}
        </div>
        {user?.role === 'teacher' && user?.organisation_id && (
          <details className="mb-6 rounded-lg bg-white p-4 shadow" data-testid="teacher-import">
            <summary className="cursor-pointer text-sm font-semibold text-gray-900">Import questions into your school's bank</summary>
            <p className="mt-2 text-xs text-gray-600">
              Questions you import go into your school's private bank only. Your school administrator declares how they
              were written before they can be shared, and a reviewer must approve them before other teachers can use them.
            </p>
            <div className="mt-3"><QuestionBankImportPanel allowShared={false} /></div>
          </details>
        )}
        {!data ? (
          <div className="py-10 text-center"><LoadingSpinner /></div>
        ) : data.items.length === 0 ? (
          <BankEmptyState explain={data.explain} />
        ) : (
          <>
            {data.pilots?.length > 0 && (
              <p className="mb-3 rounded border border-dashed border-amber-400 bg-amber-50 p-3 text-sm text-amber-900" data-testid="pilot-banner">
                You are in a supervised pilot until {data.pilots[0].ends_at?.slice(0, 10)}. Questions marked
                "{data.pilots[0].label}" are expert reviewed but have not been trialled with students yet.
              </p>
            )}
            <ul className="space-y-2" data-testid="bank-list">
              {data.items.map((i) => (
                <li key={i.version_id}>
                  <button onClick={() => navigate(`/teacher/bank/${i.version_id}`)} data-testid={`bank-item-${i.question_id}`}
                          className="w-full rounded-lg bg-white p-4 text-left shadow hover:bg-gray-50">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-gray-900">{i.title}</div>
                        <div className="text-xs text-gray-500">
                          {i.question_id} · {i.total_marks} marks · {i.tier} · {(i.spec_tags || []).map((t) => t.ref).join(', ')}
                        </div>
                      </div>
                      <BankBadges badges={i.badges} pilotLabel={i.pilot_label} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

export default TeacherBankPage;
