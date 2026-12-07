import DashboardApp from "@/components/dashboard-app";

export const metadata = { title: "Member dashboard · IRONCORE FITNESS" };

export default function MemberPage() {
  return <DashboardApp expectedRole="member" />;
}
