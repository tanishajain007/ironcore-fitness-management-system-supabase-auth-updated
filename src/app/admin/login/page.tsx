import AuthForm from "@/components/auth-form";

export const metadata = { title: "Admin login · IRONCORE FITNESS" };

export default function AdminLoginPage() {
  return <AuthForm mode="login" loginRole="admin" />;
}
