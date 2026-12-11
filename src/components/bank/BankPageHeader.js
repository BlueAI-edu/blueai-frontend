import { Navbar } from '@/components/Navbar';
import { SchoolAdminHeader } from '@/components/SchoolAdminHeader';

/** Bank pages are shared by teachers, reviewers and admins; school admins get their own header. */
export function BankPageHeader({ user }) {
  return user?.role === 'school_admin' ? <SchoolAdminHeader user={user} /> : <Navbar user={user} />;
}

export default BankPageHeader;
