import Link from "next/link";
import { ArrowRight, ShieldCheck, UserRound, Dumbbell } from "lucide-react";

export const metadata = { title: "Choose your login · IRONCORE FITNESS" };

const portals = [
  { href: "/admin/login", title: "Admin login", note: "Manage the gym, members, trainers and operations.", icon: ShieldCheck },
  { href: "/member/login", title: "Member login", note: "View your membership, payments and training progress.", icon: UserRound },
  { href: "/trainer/login", title: "Trainer login", note: "Manage assigned members, sessions and workout plans.", icon: Dumbbell },
];

export default function LoginPage() {
  return <main className="auth-layout"><section className="auth-panel" style={{ width: "100%", minHeight: "100vh" }}><Link href="/" className="auth-back">← Back to the club</Link><div className="auth-form-wrap"><div className="auth-badge"><ShieldCheck size={16} /> IRONCORE MEMBER & STAFF ACCESS</div><h1>Choose your<br/>login portal.</h1><p className="auth-description">Select your role to continue to the correct secure workspace.</p><div style={{ display: "grid", gap: 14, marginTop: 28 }}>{portals.map(({href,title,note,icon:Icon}) => <Link key={href} href={href} className="button button-outline" style={{ minHeight: 82, justifyContent: "space-between", padding: "16px 20px", whiteSpace: "normal", textAlign: "left" }}><span style={{display:"flex",alignItems:"center",gap:14}}><Icon size={24}/><span><strong style={{display:"block",fontSize:14}}>{title}</strong><small style={{display:"block",fontWeight:400,opacity:.72,marginTop:5}}>{note}</small></span></span><ArrowRight size={18}/></Link>)}</div><p className="auth-contact-note">New member? <Link href="/register">Create your account</Link></p></div></section></main>;
}
