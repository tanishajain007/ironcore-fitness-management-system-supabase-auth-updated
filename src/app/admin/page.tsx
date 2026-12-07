import DashboardApp from "@/components/dashboard-app";

export const metadata = { title: "Admin dashboard · IRONCORE FITNESS" };

export default function AdminPage() {
  return <DashboardApp expectedRole="admin" />;
}
