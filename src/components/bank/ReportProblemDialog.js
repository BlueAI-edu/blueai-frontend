import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { bankApi } from '@/services/api';
import { handleApiError, showSuccess } from '@/lib/handle-error';

export const REPORT_CATEGORIES = [
  { id: 'science_error', label: 'Science error' },
  { id: 'mark_scheme', label: 'Mark scheme' },
  { id: 'figure', label: 'Figure or diagram' },
  { id: 'wording', label: 'Wording' },
  { id: 'curriculum', label: 'Curriculum mapping' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'other', label: 'Other' },
];

/**
 * "Report a problem" for one exact question version (and optionally one part).
 * The report goes to the reviewers of that question's bank (BlueAI for shared
 * questions, the school for its own). It never changes the question's status;
 * a reviewer decides what to do.
 */
export function ReportProblemDialog({ versionId, versionSeq, questionId, parts = [] }) {
  const [open, setOpen] = useState(false);
  const [part, setPart] = useState('');
  const [category, setCategory] = useState('mark_scheme');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async () => {
    setSending(true);
    try {
      await bankApi.reportProblem(versionId, { part_label: part || null, category, message: message.trim() });
      showSuccess('Thank you. The reviewers will look at your report.');
      setOpen(false);
      setMessage('');
      setPart('');
    } catch (error) {
      handleApiError(error, 'The report could not be sent');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} data-testid="report-problem-open">
        <Flag className="mr-1.5 h-4 w-4" aria-hidden="true" /> Report a problem
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report a problem</DialogTitle>
            <DialogDescription>
              About {questionId} version {versionSeq}. Your report goes to the question bank's reviewers; it does not change the question.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="report-part">Part</Label>
              <select id="report-part" value={part} onChange={(e) => setPart(e.target.value)}
                      className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm">
                <option value="">The whole question</option>
                {parts.map((p) => <option key={p.label} value={p.label}>Part ({p.label})</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="report-category">What kind of problem?</Label>
              <select id="report-category" value={category} onChange={(e) => setCategory(e.target.value)}
                      className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm">
                {REPORT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="report-message">Describe it</Label>
              <Textarea id="report-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={4}
                        placeholder="What is wrong, and what should it say instead?" maxLength={4000} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={sending || message.trim().length < 3} data-testid="report-problem-send">
              {sending ? 'Sending…' : 'Send report'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default ReportProblemDialog;
