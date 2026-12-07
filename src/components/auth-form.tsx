"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Dumbbell, Eye, EyeOff, ShieldCheck } from "lucide-react";

type Mode = "login" | "register" | "bootstrap";
type LoginRole = "admin" | "member" | "trainer";
const roles = { admin: "/admin", member: "/member", trainer: "/trainer" };

export default function AuthForm({ mode, loginRole }: { mode: Mode; loginRole?: LoginRole }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [done, setDone] = useState(false);
  const [notice, setNotice] = useState("");
  const isRegister = mode === "register";
  const isBootstrap = mode === "bootstrap";
  const roleLabels: Record<LoginRole, string> = { admin: "ADMIN", member: "MEMBER", trainer: "TRAINER" };
  const title = isBootstrap ? "Create the first admin." : isRegister ? "Your next chapter\nstarts here." : "Good to see\nyou again.";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    try {
      const response = await fetch(`/api/auth/${isBootstrap ? "bootstrap" : isRegister ? "register" : "login"}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(isBootstrap ? { "x-bootstrap-token": String(body.bootstrapToken ?? "") } : {}) },
        body: JSON.stringify({ ...body, ...(loginRole ? { role: loginRole } : {}) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "We could not complete your request.");
      if (data.confirmationRequired) { setNotice(data.message ?? "Check your email to confirm your account, then sign in."); setPending(false); return; }
      if (isBootstrap) setDone(true);
      const role = data.user?.role ?? "member";
      window.location.assign(roles[role as keyof typeof roles] ?? "/member");
    } catch (reason) {
      setPending(false);
      setError(reason instanceof Error ? reason.message : "Please try again.");
    }
  }

  return (
    <main className="auth-layout">
      <div className="auth-visual" style={{ backgroundImage: "linear-gradient(180deg, rgba(8,9,10,.12), rgba(8,9,10,.86)), url(/images/personal-coaching.webp)" }}>
        <Link className="brand-lockup auth-brand" href="/"><span className="brand-mark"><Dumbbell size={21} /></span><span className="brand-name">IRONCORE<span>FITNESS</span></span></Link>
        <div className="auth-visual-copy"><span className="section-kicker"><span>BUILT FOR THE WORK</span></span><h2>SHOW UP.<br /><em>GET STRONGER.</em></h2><p>Every journey has a first rep. This is yours.</p></div>
        <div className="auth-visual-bottom"><span>TRAIN WITH PURPOSE.</span><span>IRONCORE FITNESS · INDIA</span></div>
      </div>
      <div className="auth-panel">
        <Link href="/" className="auth-back"><ArrowLeft size={15} /> Back to the club</Link>
        <div className="auth-form-wrap">
          <div className="auth-badge">{isBootstrap ? <ShieldCheck size={16} /> : <Dumbbell size={16} />}{isBootstrap ? "SECURE ADMIN SETUP" : isRegister ? "NEW MEMBER" : loginRole ? `${roleLabels[loginRole]} ACCESS` : "SECURE ACCOUNT ACCESS"}</div>
          <h1>{title.split("\n").map((line, index) => <span key={line}>{line}{index === 0 && <br />}</span>)}</h1>
          <p className="auth-description">{isBootstrap ? "One-time setup. The bootstrap token is checked only on the server and closes permanently after the first admin is created." : isRegister ? "A stronger routine is closer than you think. Create your account to get started." : loginRole ? `Sign in to your ${loginRole} workspace with your registered email and password.` : "Pick up where your last session left off."}</p>
          {done && <div className="form-success"><CheckCircle2 size={17} /> Admin account created. Redirecting…</div>}
          {notice && <div className="form-success" role="status"><CheckCircle2 size={17} /> {notice}</div>}
          <form className="auth-form" onSubmit={submit}>
            {isBootstrap && <label>Server bootstrap token<input name="bootstrapToken" autoComplete="off" required type="password" placeholder="Enter ADMIN_BOOTSTRAP_TOKEN" /></label>}
            {(isRegister || isBootstrap) && <label>Full name<input name="fullName" autoComplete="name" required minLength={2} maxLength={120} placeholder="Your name" /></label>}
            <label>Email address<input name="email" autoComplete="email" type="email" required maxLength={255} placeholder="you@example.com" /></label>
            {isRegister && <label>Phone <span>(optional)</span><input name="phone" autoComplete="tel" type="tel" maxLength={32} placeholder="+91 00000 00000" /></label>}
            <label>{isBootstrap ? "Admin password" : "Password"}<span className="password-input"><input name="password" autoComplete={isRegister || isBootstrap ? "new-password" : "current-password"} type={showPassword ? "text" : "password"} required minLength={isBootstrap ? 12 : 8} maxLength={128} placeholder={isBootstrap ? "At least 12 characters" : "At least 8 characters"} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button-orange auth-submit" disabled={pending}>{pending ? "Please wait…" : isBootstrap ? "Create admin account" : isRegister ? "Create my account" : "Sign in"}<ArrowRight size={16} /></button>
          </form>
          <div className="auth-switch">{isRegister ? <>Already a member? <Link href="/login">Sign in <ArrowRight size={14} /></Link></> : isBootstrap ? <>Need the setup instructions? <Link href="/README.md">Read the guide <ArrowRight size={14} /></Link></> : <>{loginRole === "member" || !loginRole ? <>New to IRONCORE? <Link href="/register">Create an account <ArrowRight size={14} /></Link></> : <Link href="/login">Choose another login <ArrowRight size={14} /></Link>}</>}</div>
          {!isBootstrap && <div className="auth-security"><ShieldCheck size={15} /><span>Protected by Supabase Auth sessions. Public sign-up can only create member accounts.</span></div>}
          {mode === "login" && <div className="auth-contact-note">Forgot your password? Contact the club team to verify your identity and request a secure reset.</div>}
        </div>
        <div className="auth-footer">© {new Date().getFullYear()} IRONCORE FITNESS <span>·</span> STRONGER, TOGETHER</div>
      </div>
    </main>
  );
}
