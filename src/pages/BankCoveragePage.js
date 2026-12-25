import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BankPageHeader } from '@/components/bank/BankPageHeader';
import { BankBackLink, bankHome } from '@/components/bank/BankBackLink';
import { LoadingSpinner } from '@/components/common/LoadingSpinner';
import { CoverageHeader, CoverageReport } from '@/components/bank/CoverageReport';
import { adminApi, bankAdminApi } from '@/services/api';
import { handleApiError } from '@/lib/handle-error';

/**
 * Bank coverage (QB-10, issue #402). One bank per report: platform admins choose the shared BlueAI bank
 * or a school's; a school administrator always sees their own school's. The server builds the report;
 * this page shows it and offers the JSON and Markdown files.
 */

const SHARED = 'shared';

function save(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export function BankCoveragePage({ user }) {
  const isAdmin = user?.role === 'admin';
  const [params, setParams] = useSearchParams();
  const orgId = isAdmin ? params.get('organisation_id') : null;
  const scope = isAdmin ? (orgId ? 'school' : SHARED) : 'school';
  const query = scope === SHARED ? { scope } : { scope, ...(orgId ? { organisation_id: orgId } : {}) };
  const queryKey = JSON.stringify(query);
  const [orgs, setOrgs] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    adminApi.getOrganisations().then((r) => setOrgs(r.data.organisations || [])).catch(() => {});
  }, [isAdmin]);

  const load = useCallback(async (q) => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await bankAdminApi.getCoverage(q);
      setReport(res.data);
    } catch (error) {
      setReport(null);
      setFailed(true);
      handleApiError(error, 'The coverage report could not be loaded');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(JSON.parse(queryKey)); }, [load, queryKey]);

  const chooseBank = (value) => setParams(value === SHARED ? {} : { organisation_id: value });

  const fileBase = report ? `bank-coverage-${report.header.scope_key.replace(':', '-')}` : 'bank-coverage';
  const downloadMarkdown = async () => {
    try {
      const res = await bankAdminApi.getCoverageMarkdown(query);
      save(new Blob([res.data], { type: 'text/markdown' }), `${fileBase}.md`);
    } catch (error) {
      handleApiError(error, 'The Markdown file could not be downloaded');
    }
  };
  const downloadJson = () => save(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), `${fileBase}.json`);

  return (
    <div className="min-h-screen bg-gray-50">
      <BankPageHeader user={user} />
      <div className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        <BankBackLink fallback={bankHome(user)} className="" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="mb-1 text-3xl font-bold text-gray-900">Bank coverage</h2>
            <p className="max-w-3xl text-sm text-gray-600">What the bank covers and where it falls short.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <label className="text-sm text-gray-700">
                Bank{' '}
                <select aria-label="Bank" value={orgId || SHARED} onChange={(e) => chooseBank(e.target.value)}
                        className="ml-1 rounded border border-gray-300 bg-white px-2 py-1 text-sm">
                  <option value={SHARED}>Shared BlueAI bank</option>
                  {orgs.map((o) => <option key={o.id} value={o.id}>{o.name || o.id}</option>)}
                </select>
              </label>
            )}
            <Button variant="outline" size="sm" onClick={downloadMarkdown} disabled={!report}>
              <Download className="mr-1 h-4 w-4" aria-hidden="true" /> Markdown
            </Button>
            <Button variant="outline" size="sm" onClick={downloadJson} disabled={!report}>
              <Download className="mr-1 h-4 w-4" aria-hidden="true" /> JSON
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center"><LoadingSpinner /></div>
        ) : failed || !report ? (
          <p className="rounded-lg border border-gray-200 bg-white p-6 text-gray-700" data-testid="coverage-failed">
            The coverage report could not be loaded for this bank.
          </p>
        ) : report.totals.questions === 0 ? (
          <div className="space-y-4">
            <CoverageHeader report={report} />
            <p className="rounded-lg border border-gray-200 bg-white p-6 text-gray-700" data-testid="coverage-empty">
              This bank has no questions to count yet.
            </p>
          </div>
        ) : (
          <>
            <CoverageHeader report={report} />
            <CoverageReport report={report} stickyClass={user?.role === 'school_admin' ? 'sticky top-3' : 'sticky top-20'} />
          </>
        )}
      </div>
    </div>
  );
}

export default BankCoveragePage;
