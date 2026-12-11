import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { BankBadges } from '@/components/bank/BankBadges';
import { BankQuestionView } from '@/components/bank/BankQuestionView';
import { BankStudentPreview } from '@/components/bank/BankStudentPreview';
import { MakeVariantPanel } from '@/components/bank/MakeVariantPanel';
import { ReportProblemDialog } from '@/components/bank/ReportProblemDialog';
import { bankApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';

/** Preview of one bank question version, with the "Report a problem" entry point (QB-03). */
export function TeacherBankPreviewPage({ user }) {
  const { versionId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const [view, setView] = useState('teacher'); // 'teacher' | 'student' (QB-05)

  useEffect(() => {
    bankApi.getPreview(versionId)
      .then((res) => setData(res.data))
      .catch((error) => {
        if (error?.response?.status === 404) setMissing(true);
        else handleApiError(error, 'The question could not be loaded');
      });
  }, [versionId]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar user={user} />
      <div className="mx-auto max-w-4xl px-6 py-6">
        <button onClick={() => navigate('/teacher/bank')} className="mb-3 flex items-center gap-1 text-sm text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the question bank
        </button>
        {missing ? (
          <p className="py-10 text-gray-700" data-testid="preview-not-found">This question is not available to you.</p>
        ) : !data ? (
          <div className="py-10 text-center"><LoadingSpinner /></div>
        ) : (
          <div className="space-y-4 rounded-lg bg-white p-5 shadow">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <BankBadges badges={data.badges} workflow={data.workflow} pilotLabel={data.pilot_label} />
              <ReportProblemDialog versionId={data.version.id} versionSeq={data.version.version_seq}
                                   questionId={data.version.question_id} parts={data.question?.parts || []} />
            </div>
            <div className="flex gap-1 rounded-lg bg-gray-100 p-1 w-fit" role="group" aria-label="Preview mode">
              {[['teacher', 'With mark scheme'], ['student', 'As students see it']].map(([key, label]) => (
                <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
                        className={`rounded px-3 py-1 text-sm font-medium ${view === key ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-700 hover:text-gray-900'}`}>
                  {label}
                </button>
              ))}
            </div>
            {view === 'student'
              ? <BankStudentPreview versionId={data.version.id} />
              : <BankQuestionView question={data.question} versionId={data.version.id} showScheme />}
            <MakeVariantPanel versionId={data.version.id} />
          </div>
        )}
      </div>
    </div>
  );
}

export default TeacherBankPreviewPage;
