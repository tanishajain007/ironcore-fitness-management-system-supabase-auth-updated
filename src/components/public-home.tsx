"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Camera, Check, Dumbbell, Menu, MoveUpRight, ShieldCheck, Sparkles, X } from "lucide-react";

type Plan = { id: string; name: string; description: string; priceInr: string; durationDays: number; features: string[]; popular: boolean; trainerSessions: number };
type Trainer = { id: string; name: string; specialization: string; experienceYears: number; photoUrl: string | null; bio: string | null };
type Announcement = { id: string; title: string; body: string; createdAt: string };

const heroImage = "/images/gym-hero.webp";
const gallery = [
  { image: "/images/strength-training.webp", label: "Strength floor", number: "01" },
  { image: "/images/functional-training.webp", label: "Functional training", number: "02" },
  { image: "/images/personal-coaching.webp", label: "Personal coaching", number: "03" },
];
const services = [
  { icon: "01", title: "Strength & conditioning", body: "Purpose-built strength zones, serious kit, and coaching that keeps your form first." },
  { icon: "02", title: "Personal training", body: "One-to-one sessions built around your starting point, your goals, and your life." },
  { icon: "03", title: "Performance cardio", body: "Build your engine with considered cardio, interval and endurance programming." },
  { icon: "04", title: "Functional fitness", body: "Train the way you move: mobility, power, balance, and real-world strength." },
  { icon: "05", title: "Yoga & recovery", body: "Make room for recovery with mobility, breathwork, and mindful movement." },
  { icon: "06", title: "Nutrition guidance", body: "Practical nutrition plans that support consistent progress without the noise." },
];
const faqs = [
  { q: "Do I need experience before joining?", a: "Not at all. Our coaches meet you where you are and help you build a safe, sustainable routine from day one." },
  { q: "Can I try the gym before choosing a plan?", a: "Absolutely. Send us a message through the contact form and our team will arrange a no-pressure walk-through." },
  { q: "How does membership payment work?", a: "Choose an available plan and submit a UPI or cash request. Memberships become active only after a team member verifies the payment." },
  { q: "Can I work with a personal trainer?", a: "Yes. Browse our trainer team and request a session from your member dashboard. Your coach will confirm a suitable time." },
];
const money = (value: string | number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value) || 0);

export default function PublicHome() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [contactState, setContactState] = useState<"idle" | "sending" | "sent">("idle");
  const [contactError, setContactError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/plans", { signal: controller.signal }).then((r) => r.ok ? r.json() : { plans: [] }).catch(() => ({ plans: [] })),
      fetch("/api/trainers", { signal: controller.signal }).then((r) => r.ok ? r.json() : { trainers: [] }).catch(() => ({ trainers: [] })),
      fetch("/api/announcements", { signal: controller.signal }).then((r) => r.ok ? r.json() : { announcements: [] }).catch(() => ({ announcements: [] })),
    ]).then(([planData, trainerData, announcementData]) => {
      setPlans(planData.plans ?? []);
      setTrainers((trainerData.trainers ?? []).slice(0, 3));
      setAnnouncements((announcementData.announcements ?? []).slice(0, 1));
    });
    return () => controller.abort();
  }, []);

  async function submitContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setContactError("");
    setContactState("sending");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(form.entries())) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not send your message.");
      setContactState("sent");
      event.currentTarget.reset();
    } catch (error) {
      setContactState("idle");
      setContactError(error instanceof Error ? error.message : "Please try again.");
    }
  }

  return (
    <main className="site-shell">
      {announcements[0] && <a className="announcement-strip" href="#membership"><Sparkles size={14} /> {announcements[0].title} <span>{announcements[0].body.slice(0, 96)}{announcements[0].body.length > 96 ? "…" : ""}</span><ArrowRight size={14} /></a>}
      <header className="site-header">
        <Link className="brand-lockup" href="/" aria-label="Ironcore Fitness home">
          <span className="brand-mark"><Dumbbell size={22} strokeWidth={2.6} /></span>
          <span className="brand-name">IRONCORE<span>FITNESS</span></span>
        </Link>
        <button className="mobile-menu-toggle" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen}>{menuOpen ? <X size={22} /> : <Menu size={22} />}</button>
        <nav className={`site-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          <a onClick={() => setMenuOpen(false)} href="#story">Our story</a>
          <a onClick={() => setMenuOpen(false)} href="#services">Training</a>
          <a onClick={() => setMenuOpen(false)} href="#membership">Membership</a>
          <a onClick={() => setMenuOpen(false)} href="#coaches">Coaches</a>
          <a onClick={() => setMenuOpen(false)} href="#contact">Contact</a>
          <Link className="nav-login" href="/admin/login">Admin login <ArrowUpRight size={14} /></Link>
          <Link className="nav-login" href="/member/login">Member login <ArrowUpRight size={14} /></Link>
          <Link className="nav-login" href="/trainer/login">Trainer login <ArrowUpRight size={14} /></Link>
          <Link className="button button-orange nav-join" href="/register">Start your journey <ArrowRight size={15} /></Link>
        </nav>
      </header>

      <section className="hero-section" style={{ backgroundImage: `linear-gradient(90deg, rgba(7,8,9,.94) 0%, rgba(7,8,9,.74) 42%, rgba(7,8,9,.18) 100%), linear-gradient(0deg, #0b0c0d 0%, transparent 34%), url("${heroImage}")` }}>
        <div className="hero-grain" />
        <div className="hero-content page-wrap">
          <div className="eyebrow"><span className="eyebrow-line" /> TRAIN WITH PURPOSE</div>
          <h1>BUILD YOUR<br /><span>STRENGTH.</span><br />TRANSFORM YOUR LIFE.</h1>
          <p className="hero-copy">A stronger you is built one intentional session at a time. Find your pace, your people, and the coaching to go further.</p>
          <div className="hero-actions"><Link className="button button-orange button-large" href="/register">Join the club <ArrowRight size={17} /></Link><a className="button button-ghost button-large" href="#membership">Explore membership <ArrowDown size={16} /></a></div>
          <div className="hero-footnote"><span className="live-dot" /> YOUR FIRST SESSION STARTS WITH A CONVERSATION</div>
        </div>
        <div className="hero-index"><span>01</span> / TRAIN DIFFERENT</div>
        <a className="scroll-cue" href="#story" aria-label="Scroll to our story"><span /> SCROLL TO EXPLORE</a>
      </section>

      <section className="brand-statement" id="story">
        <div className="page-wrap statement-grid">
          <div className="section-kicker"><span>01</span> THE IRONCORE WAY</div>
          <div className="statement-copy"><h2>NOT JUST A PLACE<br />TO <em>WORK OUT.</em></h2><p>It is where discipline becomes a habit. Where good coaching meets great energy. And where showing up — exactly as you are — is already a win.</p><a className="text-link" href="#services">Discover our approach <ArrowRight size={16} /></a></div>
          <div className="statement-aside"><div className="aside-mark">IC<span>®</span></div><p>BUILT FOR THE<br />WORK YOU PUT IN.</p></div>
        </div>
      </section>

      <section className="services-section" id="services">
        <div className="page-wrap">
          <div className="section-heading-row"><div><div className="section-kicker"><span>02</span> MAKE EVERY REP COUNT</div><h2>TRAIN FOR<br /><em>WHAT'S NEXT.</em></h2></div><p>Every body is different. Every goal deserves a plan. Find the training that moves you forward — and the coaches who move with you.</p></div>
          <div className="services-grid">{services.map((service) => <article className="service-card" key={service.title}><span className="service-number">{service.icon}</span><div className="service-arrow"><MoveUpRight size={17} /></div><h3>{service.title}</h3><p>{service.body}</p><span className="service-rule" /></article>)}</div>
        </div>
      </section>

      <section className="space-section">
        <div className="space-image" style={{ backgroundImage: `url("${gallery[0].image}")` }} />
        <div className="space-overlay" />
        <div className="page-wrap space-content"><div className="section-kicker"><span>03</span> YOUR SPACE TO PUSH</div><h2>ROOM TO<br /><em>RISE.</em></h2><p>Purposeful zones. Premium equipment. No intimidation, no ego — just the space and support to do your best work.</p><a className="button button-outline" href="#gallery">Explore the floor <ArrowRight size={16} /></a></div>
        <div className="space-caption"><span>01 / 03</span><span>STRENGTH FLOOR · IRONCORE</span></div>
      </section>

      <section className="membership-section" id="membership">
        <div className="page-wrap">
          <div className="section-heading-row membership-heading"><div><div className="section-kicker"><span>04</span> MEMBERSHIP</div><h2>MAKE YOUR<br /><em>MOVE.</em></h2></div><p>Simple, transparent plans. Pick the one that fits your season — your next chapter starts with a single decision.</p></div>
          {plans.length ? <div className="plans-grid">{plans.map((plan, index) => <article className={`plan-card ${plan.popular ? "plan-featured" : ""}`} key={plan.id}>
            {plan.popular && <div className="plan-ribbon"><Sparkles size={13} /> MOST POPULAR</div>}
            <div className="plan-top"><span className="plan-index">0{index + 1} / MEMBERSHIP</span><ArrowUpRight size={18} /></div>
            <h3>{plan.name}</h3><p className="plan-description">{plan.description}</p>
            <div className="plan-price">{money(plan.priceInr)}<span> / {plan.durationDays >= 365 ? `${Math.round(plan.durationDays / 30)} months` : `${plan.durationDays} days`}</span></div>
            <div className="plan-separator" />
            <ul>{plan.features.slice(0, 5).map((feature, itemIndex) => <li key={`${plan.id}-${itemIndex}`}><Check size={15} /> {feature}</li>)}{plan.trainerSessions > 0 && <li><Check size={15} /> {plan.trainerSessions} personal training sessions</li>}</ul>
            <Link className={`button ${plan.popular ? "button-orange" : "button-card"}`} href="/register">Choose this plan <ArrowRight size={15} /></Link>
          </article>)}</div> : <div className="empty-plans"><div className="empty-symbol"><Dumbbell size={24} /></div><div><h3>Plans made for your next level.</h3><p>Membership options will appear here as soon as the club has published them.</p></div><Link className="button button-outline" href="/register">Join the club <ArrowRight size={15} /></Link></div>}
          <div className="payment-note"><ShieldCheck size={16} /><span>Every payment is verified by our team before a membership activates. No surprise charges, ever.</span></div>
        </div>
      </section>

      <section className="coaches-section" id="coaches">
        <div className="page-wrap">
          <div className="section-heading-row"><div><div className="section-kicker"><span>05</span> MEET YOUR COACHES</div><h2>GOOD PEOPLE.<br /><em>BETTER COACHES.</em></h2></div><p>Expertise matters. So does the person in your corner. Meet the team that will help you stay consistent, accountable, and moving forward.</p></div>
          {trainers.length ? <div className="coach-grid">{trainers.map((trainer, index) => <article className="coach-card" key={trainer.id}><div className="coach-photo" style={{ backgroundImage: trainer.photoUrl ? `url("${trainer.photoUrl}")` : `url("${gallery[(index + 1) % gallery.length].image}")` }}><span>0{index + 1}</span><div className="coach-photo-shade" /></div><div className="coach-info"><div><h3>{trainer.name}</h3><p>{trainer.specialization}</p></div><span className="coach-exp">{trainer.experienceYears}+ yrs</span></div><div className="coach-bio">{trainer.bio || "Thoughtful coaching. Real progress. Built around you."}</div></article>)}</div> : <div className="coach-empty"><Dumbbell size={18} /> Our coaching team is being introduced soon. Until then, <Link href="/register">start your journey</Link>.</div>}
        </div>
      </section>

      <section className="gallery-section" id="gallery">
        <div className="page-wrap"><div className="section-heading-row gallery-heading"><div><div className="section-kicker"><span>06</span> INSIDE IRONCORE</div><h2>BUILT FOR THE<br /><em>WORK.</em></h2></div><p>Explore a space designed to make training feel less like a chore — and more like the best part of your day.</p></div>
          <div className="gallery-grid">{gallery.map((item, index) => <article className={`gallery-item gallery-item-${index + 1}`} key={item.number}><div className="gallery-photo" style={{ backgroundImage: `url("${item.image}")` }} /><div className="gallery-shade" /><div className="gallery-label"><span>{item.number}</span><h3>{item.label}</h3><ArrowUpRight size={17} /></div></article>)}</div>
        </div>
      </section>

      <section className="quote-section"><div className="quote-mark">“</div><div className="page-wrap quote-inner"><div className="section-kicker"><span>07</span> MORE THAN A MEMBERSHIP</div><blockquote>“The goal isn't to be better than anyone else. It's to be better than you were yesterday.”</blockquote><div className="quote-attribution"><span className="quote-line" /> THE IRONCORE MINDSET</div></div><div className="quote-decoration">SHOW UP<br />FOR YOURSELF.</div></section>

      <section className="faq-section" id="faq"><div className="page-wrap faq-layout"><div><div className="section-kicker"><span>08</span> GOOD TO KNOW</div><h2>QUESTIONS?<br /><em>WE GOT YOU.</em></h2><p>Starting something new is a big step. Here are a few things you might be wondering.</p><a className="text-link" href="#contact">Still have questions? Talk to us <ArrowRight size={16} /></a></div><div className="faq-list">{faqs.map((faq, index) => <details className="faq-item" key={faq.q} open={index === 0}><summary><span>0{index + 1}</span>{faq.q}<span className="faq-plus">+</span></summary><p>{faq.a}</p></details>)}</div></div></section>

      <section className="contact-section" id="contact"><div className="page-wrap contact-layout"><div className="contact-copy"><div className="section-kicker"><span>09</span> LET'S TALK</div><h2>YOUR FIRST<br />REP IS A<br /><em>HELLO.</em></h2><p>Tell us what you're looking for. A real person from our team will be in touch to help you find your fit.</p><div className="contact-direct"><span>COME AS YOU ARE.</span><span>LEAVE A LITTLE STRONGER.</span></div></div><form className="contact-form" onSubmit={submitContact}><div className="form-topline"><span>GET IN TOUCH</span><ArrowUpRight size={18} /></div><label>Your name<input name="name" required minLength={2} maxLength={120} placeholder="What should we call you?" /></label><div className="form-two"><label>Email address<input name="email" required type="email" maxLength={255} placeholder="you@example.com" /></label><label>Phone <span>(optional)</span><input name="phone" type="tel" maxLength={32} placeholder="+91 00000 00000" /></label></div><label>What would you like to know?<textarea name="message" required minLength={10} maxLength={3000} rows={4} placeholder="Tell us a little about your goals..." /></label>{contactError && <div className="form-error" role="alert">{contactError}</div>}{contactState === "sent" ? <div className="form-success"><Check size={17} /> Message received. We'll be in touch soon.</div> : <button className="button button-orange form-submit" disabled={contactState === "sending"}>{contactState === "sending" ? "Sending..." : "Send your message"}<ArrowRight size={16} /></button>}<p className="form-privacy">By sending this form, you agree to be contacted about your enquiry.</p></form></div></section>

      <footer className="site-footer"><div className="page-wrap footer-top"><Link className="brand-lockup" href="/" aria-label="Ironcore Fitness home"><span className="brand-mark"><Dumbbell size={22} /></span><span className="brand-name">IRONCORE<span>FITNESS</span></span></Link><p>BUILT FOR THE WORK YOU PUT IN.</p><a className="footer-social" href="https://www.instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram"><Camera size={18} /></a></div><div className="page-wrap footer-bottom"><span>© {new Date().getFullYear()} IRONCORE FITNESS. ALL RIGHTS RESERVED.</span><div><a href="#story">OUR STORY</a><a href="#membership">MEMBERSHIP</a><a href="#contact">CONTACT</a></div><span>STRONGER, TOGETHER.</span></div></footer>
    </main>
  );
}
