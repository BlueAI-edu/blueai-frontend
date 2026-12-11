import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '@/services/api';
import { BlueAILogo } from '@/components/ui/BlueAI-logo';

/**
 * The school admin's header (#269). School admins have no teacher surface, so
 * pages they reach (their console, bank pages) use this instead of the teacher Navbar.
 */
export function SchoolAdminHeader({ user }) {
  const navigate = useNavigate();
  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // best-effort — clear the client side regardless
    }
    navigate('/teacher/login');
  };
  return (
    <header className="bg-white border-b border-gray-200" data-testid="school-admin-header">
      <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
        <Link to="/school-admin" className="flex items-center gap-3">
          <BlueAILogo className="h-8 w-auto" />
          <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700">
            School Admin
          </span>
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-600">{user?.name || user?.email}</span>
          <button
            onClick={handleLogout}
            className="rounded-md border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}

export default SchoolAdminHeader;
