import AuthForm from "@/components/auth-form";

export const metadata = { title: "Member login · IRONCORE FITNESS" };

export default function MemberLoginPage() {
  return <AuthForm mode="login" loginRole="member" />;
}
