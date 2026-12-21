import { EntraConnectorPanel } from '@/components/EntraConnectorPanel';
import { SchoolManagementPanel } from '@/components/SchoolManagementPanel';
import { SchoolReportSettingsPanel } from '@/components/SchoolReportSettingsPanel';
import { SchoolAdminHeader } from '@/components/SchoolAdminHeader';
import { SchoolBankPanel } from '@/components/bank/SchoolBankPanel';
import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

/**
 * School admin console (#269 Phase A, extended with teacher/class
 * visibility in #307, and the school's question bank in QB-04).
 *
 * The landing surface for the school_admin role — a school/MAT's named IT
 * contact. Deliberately not the teacher Navbar: school admins have no
 * teacher surface (assessments, classes, analytics all 403 for them).
 * EntraConnectorPanel connects the tenant and provisions new teachers/
 * classes from the directory; SchoolManagementPanel is the other half —
 * viewing (and lightly managing) the teachers/classes/students that
 * already exist in BlueAI once provisioned. SchoolBankPanel is the school's
 * private question bank. The backend scopes every call on this page to
 * their own organisation.
 */
export const SchoolAdminPage = ({ user }) => {
  // The open tab lives in the URL (?tab=bank) so Back from a question bank page returns to it.
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'bank' ? 'bank' : 'school';
  const setTab = (value) => setSearchParams(value === 'bank' ? { tab: 'bank' } : {}, { replace: true });
  return (
  <div className="min-h-screen bg-gray-50">
    <SchoolAdminHeader user={user} />

    <main className="max-w-7xl mx-auto px-6 py-8">
      <h1 className="text-2xl font-bold text-gray-900" data-testid="school-admin-title">
        Your school on BlueAI
      </h1>
      <p className="mt-1 mb-6 text-sm text-gray-500 max-w-2xl">
        Connect your Microsoft tenant, then add your teachers and their classes from your directory.
      </p>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="school">Teachers and classes</TabsTrigger>
          <TabsTrigger value="bank" data-testid="school-bank-tab">Question bank</TabsTrigger>
        </TabsList>
        <TabsContent value="school">
          <EntraConnectorPanel />
          <SchoolManagementPanel />
          <SchoolReportSettingsPanel />
        </TabsContent>
        <TabsContent value="bank">
          <SchoolBankPanel user={user} />
        </TabsContent>
      </Tabs>
    </main>
  </div>
  );
};

export default SchoolAdminPage;
