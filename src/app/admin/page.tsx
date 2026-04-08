import { AdminDashboard } from "@/components/admin-dashboard";
import { AdminLogin } from "@/components/admin-login";
import { hasAdminSession } from "@/lib/admin-session";
import { getAdminDashboardView } from "@/lib/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPage() {
  const authenticated = await hasAdminSession();
  const view = await getAdminDashboardView(authenticated);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-14 sm:px-8 lg:py-18">
      {view.authenticated ? <AdminDashboard view={view} /> : <AdminLogin />}
    </div>
  );
}
