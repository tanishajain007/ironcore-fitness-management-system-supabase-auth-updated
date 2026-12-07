import DashboardApp from "@/components/dashboard-app";

export const metadata = { title: "Trainer dashboard · IRONCORE FITNESS" };

export default function TrainerPage() {
  return <DashboardApp expectedRole="trainer" />;
}
