import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, CalendarClock, Check, CheckCircle2, CloudDownload, FileText, PenLine, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import MainLogo from "@/components/custom/MainLogo";
import ThemePicker from "@/components/simple/ThemePicker";
import LanguagePicker from "@/components/simple/LanguagePicker";
import StudentDesk from "@/components/illustrations/StudentDesk";
import useReveal from "@/hooks/useReveal";

const WHY = [
  { key: "c1", Icon: CloudDownload },
  { key: "c2", Icon: PenLine },
  { key: "c3", Icon: RefreshCw },
];

// Bloc qui apparaît en glissant quand il arrive à l'écran
function Reveal({ as: Tag = "div", delay = 0, className = "", children, ...props }) {
  const [ref, visible] = useReveal();
  return (
    <Tag ref={ref} className={`reveal ${visible ? "is-visible" : ""} ${className}`} style={{ "--d": `${delay}ms` }} {...props}>
      {children}
    </Tag>
  );
}

// Bouton « Se connecter » avec la flèche qui avance au survol
function CtaButton({ className = "", children }) {
  return (
    <Button size="lg" className={`group rounded-full font-semibold gap-2 ${className}`} asChild>
      <Link to="/login">
        {children}
        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </Button>
  );
}

// Bloc deux colonnes : visuel d'un côté, texte + liste cochée + bouton de l'autre
function Feature({ section, visual, reverse = false }) {
  const { t } = useTranslation();
  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 sm:pt-24">
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <Reveal className={reverse ? "md:order-2" : ""}>{visual}</Reveal>
        <Reveal delay={120}>
          <span className="inline-flex rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground ring-1 ring-primary/15">
            {t(`home.${section}.badge`)}
          </span>
          <h2 className="mt-4 text-2xl sm:text-3xl font-black tracking-tight text-balance">{t(`home.${section}.title`)}</h2>
          <p className="mt-4 text-muted-foreground leading-relaxed">{t(`home.${section}.desc`)}</p>
          <ul className="mt-6 space-y-3">
            {["f1", "f2", "f3"].map((f, i) => (
              <li key={f} className="stagger flex items-center gap-3 text-sm" style={{ "--d": `${300 + i * 110}ms` }}>
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {t(`home.${section}.${f}`)}
              </li>
            ))}
          </ul>
          <CtaButton className="mt-8 h-11 px-6">{t("home.ctaStart")}</CtaButton>
        </Reveal>
      </div>
    </section>
  );
}

// Cadre des petits visuels : fond pointillé, carte légèrement penchée qui se redresse au survol
function MockFrame({ tilt = "-rotate-2", children }) {
  return (
    <div className="group relative overflow-hidden rounded-3xl bg-accent/70 p-6 sm:p-10">
      <div className="dot-grid absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="absolute -right-10 -bottom-10 h-40 w-40 rounded-full bg-primary/20 blur-2xl" aria-hidden="true" />
      <div className={`relative rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xl transition-transform duration-500 ease-out ${tilt} group-hover:rotate-0 group-hover:-translate-y-1`}>
        {children}
      </div>
    </div>
  );
}

function AssignmentMock({ t }) {
  return (
    <MockFrame tilt="-rotate-2">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-bold leading-snug">{t("home.mock.assignment")}</p>
          <p className="text-xs text-muted-foreground">{t("home.mock.course")}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
        <span className="stagger inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-800 dark:text-amber-300" style={{ "--d": "250ms" }}>
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.mock.due")}
        </span>
        <span className="stagger inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-800 dark:text-emerald-300" style={{ "--d": "450ms" }}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.mock.draft")}
        </span>
      </div>
      <div className="mt-5 space-y-2" aria-hidden="true">
        <span className="block h-2.5 w-full rounded-full bg-muted" />
        <span className="block h-2.5 w-11/12 rounded-full bg-muted" />
        <span className="block h-2.5 w-4/5 rounded-full bg-muted" />
        <span className="flex items-center gap-1">
          <span className="block h-2.5 w-2/5 rounded-full bg-muted" />
          <span className="anim-caret block h-4 w-0.5 rounded-full bg-primary" />
        </span>
      </div>
      <div className="mt-6">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{t("home.mock.progress")}</span>
          <span>60 %</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden">
          <div className="fill-bar h-full rounded-full bg-primary" style={{ "--fill": "60%" }} />
        </div>
      </div>
    </MockFrame>
  );
}

function GradebookMock({ t }) {
  const rows = [
    { name: "Amina T.", grade: "16,5", ok: true },
    { name: "Brice N.", grade: "14", ok: true },
    { name: "Léa N.", grade: "—", ok: false },
    { name: "Yannick M.", grade: "12", ok: true },
  ];
  return (
    <MockFrame tilt="rotate-2">
      <p className="font-bold">{t("home.mock.gradebook")}</p>
      <p className="text-xs text-muted-foreground">{t("home.mock.assignment")}</p>
      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="pb-2 font-medium">{t("home.mock.student")}</th>
            <th className="pb-2 font-medium" />
            <th className="pb-2 font-medium text-right">{t("home.mock.grade")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r, i) => (
            <tr key={r.name} className="stagger" style={{ "--d": `${250 + i * 120}ms` }}>
              <td className="py-2.5 font-medium">{r.name}</td>
              <td className="py-2.5">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.ok ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" : "bg-muted text-muted-foreground"}`}>
                  {r.ok ? t("home.mock.submitted") : t("home.mock.waiting")}
                </span>
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums">{r.grade}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </MockFrame>
  );
}

function Home() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Bandeau orange : texte d'un côté, illustration de l'autre */}
      <header className="orange-banner banner-glow rounded-b-2xl sm:rounded-b-[1.5rem]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="rounded-xl bg-card px-2 py-1.5 shadow-sm">
            <MainLogo size={24} />
          </div>
          <div className="flex items-center gap-1">
            <ThemePicker />
            <LanguagePicker />
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-6 sm:pt-10 pb-10 sm:pb-14 grid items-center gap-8 lg:gap-12 lg:grid-cols-2">
          <div>
            <h1 className="hero-in text-4xl sm:text-5xl lg:text-[3.5rem] font-black leading-[1.05] tracking-tight text-balance">
              {t("home.title")}
            </h1>
            <p className="hero-in mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-pretty" style={{ "--d": "120ms" }}>
              {t("home.subtitle")}
            </p>
            <div className="hero-in" style={{ "--d": "240ms" }}>
              <CtaButton className="mt-8 h-12 px-8 bg-card text-foreground shadow-md hover:bg-muted">{t("home.ctaStart")}</CtaButton>
            </div>
          </div>
          <div className="hero-in" style={{ "--d": "200ms" }}>
            <StudentDesk className="w-full max-w-xl mx-auto h-auto drop-shadow-[0_18px_30px_rgba(80,30,0,0.18)]" />
          </div>
        </div>
      </header>

      <main>
        {/* Pourquoi : trois cartes centrées, comme sur la première version de l'accueil */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 sm:pt-24">
          <Reveal className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{t("home.whyTitle")}</h2>
            <p className="mt-3 text-muted-foreground">{t("home.whySubtitle")}</p>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {WHY.map(({ key, Icon }, i) => (
              <Reveal
                key={key}
                delay={i * 120}
                className="group relative overflow-hidden rounded-2xl border border-border bg-card px-7 py-8 text-center shadow-sm transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg"
              >
                {/* liseré orange qui se dessine au survol */}
                <span className="absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-primary transition-transform duration-300 group-hover:scale-x-100" aria-hidden="true" />
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground ring-1 ring-primary/15 transition-colors duration-300 group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mt-5 font-bold">{t(`home.why.${key}Title`)}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`home.why.${key}Desc`)}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Étudiants puis enseignants : visuel et texte, en alternance */}
        <Feature section="students" visual={<AssignmentMock t={t} />} />
        <Feature section="teachers" visual={<GradebookMock t={t} />} reverse />

        {/* Dernier appel */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <Reveal className="orange-banner banner-glow rounded-3xl px-6 py-10 sm:px-12 sm:py-14 flex flex-col gap-6 md:flex-row md:items-center md:justify-between shadow-xl shadow-primary/20">
            <div className="max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">{t("home.ctaTitle")}</h2>
              <p className="mt-2 leading-relaxed">{t("home.ctaDesc")}</p>
            </div>
            <CtaButton className="h-12 px-8 bg-card text-foreground shadow-md hover:bg-muted shrink-0">{t("home.ctaStart")}</CtaButton>
          </Reveal>
        </section>
      </main>
    </div>
  );
}

export default Home;
