import AuthForm from "@/components/auth-form";

export const metadata = { title: "Trainer login · IRONCORE FITNESS" };

export default function TrainerLoginPage() {
  return <AuthForm mode="login" loginRole="trainer" />;
}
