import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

/** Where a role's question bank lives: the admin dashboard tab, the school admin tab, or the teacher bank. */
export function bankHome(user) {
  if (user?.role === 'admin') return '/admin/dashboard?tab=bank';
  if (user?.role === 'school_admin') return '/school-admin?tab=bank';
  return '/teacher/bank';
}

/**
 * "Back" on every question bank page. It retraces the user's own path (browser history), so it returns to
 * wherever they came from. A page opened directly (new tab, pasted link) has no in-app history: then it goes
 * to `fallback`, the page's natural parent.
 */
export function BankBackLink({ fallback, className = 'mb-3' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => (location.key && location.key !== 'default' ? navigate(-1) : navigate(fallback));
  return (
    <button type="button" onClick={goBack} data-testid="bank-back"
            className={`flex items-center gap-1 text-sm text-blue-700 hover:underline ${className}`}>
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back
    </button>
  );
}

export default BankBackLink;
