import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { CheckCircle2, ArrowRight, BookOpen, GraduationCap, Users, Clock } from "lucide-react";

export function HeroSection() {
  const { t } = useTranslation();
  const stats = [
    { value: "50+", label: t("home.stats.courses") },
    { value: "10k+", label: t("home.stats.students") },
    { value: "24/7", label: t("home.stats.access") },
  ];

  return (
    <section className="relative bg-background overflow-hidden min-h-[520px] flex items-center border-b border-border">
      <div className="absolute -top-16 -left-16 w-80 h-80 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -right-10 w-96 h-96 rounded-full bg-info/10 blur-3xl pointer-events-none" />
      <div className="absolute inset-0 pointer-events-none opacity-40 [background-image:radial-gradient(circle,color-mix(in_srgb,var(--border)_70%,transparent)_1px,transparent_1px)] [background-size:28px_28px]" />
      <div className="absolute left-0 top-1/4 w-1.5 h-32 bg-primary rounded-r-full" />

      <div className="relative max-w-5xl mx-auto px-8 py-24 w-full">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary border border-primary/20 text-xs font-semibold px-3 py-1.5 rounded-full mb-6">
              <GraduationCap className="w-3 h-3" />
              {t("home.badge")}
            </span>

            <h1 className="text-5xl md:text-6xl font-black text-foreground leading-[1.1] tracking-tight mb-2">
              {t("home.title1")}
            </h1>
            <h1 className="text-5xl md:text-6xl font-black leading-[1.1] tracking-tight mb-6">
              <span className="text-primary">{t("home.title2")}</span>
              <span className="text-foreground"> {t("home.title3")}</span>
            </h1>

            <p className="text-muted-foreground text-lg max-w-lg leading-relaxed mb-10">
              {t("home.subtitle")}
            </p>

            <div className="flex items-center gap-4 flex-wrap">
              <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-8 py-3 rounded-xl text-sm h-auto shadow-sm" asChild>
                <a href="/login" className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4" />
                  {t("home.ctaStart")}
                </a>
              </Button>
              <Button size="lg" variant="outline" className="border-border bg-card hover:bg-muted text-foreground font-semibold px-8 py-3 rounded-xl text-sm h-auto">
                {t("home.ctaCatalog")}
              </Button>
            </div>

            <div className="flex items-center gap-6 mt-9 flex-wrap">
              {stats.map((s) => (
                <div key={s.label} className="flex items-baseline gap-1.5">
                  <span className="text-base font-extrabold text-primary">{s.value}</span>
                  <span className="text-xs text-muted-foreground">{s.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="hidden md:flex flex-col gap-3 w-56">
            <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center mb-4">
                <BookOpen className="w-5 h-5 text-primary-foreground" />
              </div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">{t("home.activeModule")}</p>
              <p className="text-sm font-bold text-foreground leading-snug">{t("home.moduleName")}</p>
              <div className="mt-3 h-1.5 bg-muted rounded-full overflow-hidden">
                <div className="h-full w-[60%] bg-primary rounded-full" />
              </div>
              <p className="text-[10px] text-muted-foreground mt-1.5">60%</p>
            </div>

            <div className="bg-secondary rounded-2xl p-5 text-secondary-foreground border border-border shadow-sm">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">{t("home.nextSession")}</p>
              <p className="text-sm font-bold leading-snug text-foreground">{t("home.sessionName")}</p>
              <p className="text-primary text-xs mt-2 font-medium">{t("home.sessionWhen")}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function StatsSection() {
  const { t } = useTranslation();
  const items = [
    { value: "50+", label: t("home.cards.c1Title"), desc: t("home.cards.c1Desc"), Icon: BookOpen },
    { value: "10k+", label: t("home.cards.c2Title"), desc: t("home.cards.c2Desc"), Icon: Users },
    { value: "24/7", label: t("home.cards.c3Title"), desc: t("home.cards.c3Desc"), Icon: Clock },
  ];
  return (
    <section className="bg-muted/30 py-20 px-6 border-b border-border">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-foreground mb-3">{t("home.whyTitle")}</h2>
          <p className="text-muted-foreground text-base">{t("home.whySubtitle")}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((s) => (
            <Card key={s.label} className="bg-card border border-border rounded-2xl shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="pt-8 pb-8 px-7 flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5 bg-primary/10 text-primary border border-primary/15">
                  <s.Icon className="w-7 h-7" />
                </div>
                <h3 className="text-base font-bold text-foreground mb-2">{s.label}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeaturedCourseSection() {
  const { t } = useTranslation();
  const features = [t("home.features.f1"), t("home.features.f2"), t("home.features.f3")];
  return (
    <section className="bg-background py-20 px-6 border-b border-border">
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div className="bg-muted/40 rounded-2xl h-72 flex items-center justify-center border border-border">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4 border border-primary/15">
                <BookOpen className="w-8 h-8" />
              </div>
              <span className="text-sm font-medium text-muted-foreground">{t("home.featuredLabel")}</span>
            </div>
          </div>
          <div>
            <span className="inline-flex bg-primary/10 text-primary border border-primary/15 text-xs font-bold tracking-widest uppercase px-3 py-1 rounded-md mb-4">
              {t("home.featuredBadge")}
            </span>
            <h2 className="text-3xl font-extrabold text-foreground leading-snug mb-4">{t("home.featuredTitle")}</h2>
            <p className="text-muted-foreground text-sm leading-relaxed mb-6">{t("home.featuredDesc")}</p>
            <ul className="space-y-3 mb-8">
              {features.map((f) => (
                <li key={f} className="flex items-center gap-3 text-sm text-foreground/90">
                  <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-7 py-3 rounded-xl h-auto text-sm">
              {t("home.featuredCta")} <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function TestimonialsSection() {
  const { t } = useTranslation();
  const items = [
    { quote: t("home.testimonials.t1q"), name: t("home.testimonials.t1n"), role: t("home.testimonials.t1r") },
    { quote: t("home.testimonials.t2q"), name: t("home.testimonials.t2n"), role: t("home.testimonials.t2r") },
    { quote: t("home.testimonials.t3q"), name: t("home.testimonials.t3n"), role: t("home.testimonials.t3r") },
  ];
  return (
    <section className="bg-muted/30 py-20 px-6 border-b border-border">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-foreground mb-3">{t("home.testimonialsTitle")}</h2>
          <p className="text-muted-foreground text-base">{t("home.testimonialsSubtitle")}</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((item) => (
            <Card key={item.name} className="bg-card border border-border rounded-2xl shadow-sm hover:shadow-md transition-shadow">
              <CardContent className="pt-7 pb-7 px-6 flex flex-col h-full">
                <div className="flex gap-4 mb-6 flex-1">
                  <div className="w-1 bg-primary rounded-full flex-shrink-0" />
                  <p className="text-sm text-muted-foreground italic leading-relaxed">"{item.quote}"</p>
                </div>
                <Separator className="mb-5" />
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold text-sm border border-primary/15">
                    {item.name.split(" ").map((n) => n[0]).join("").slice(0,2)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.role}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function CtaSection() {
  const { t } = useTranslation();
  return (
    <section className="bg-background py-16 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="rounded-2xl border border-border bg-card p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
          <div>
            <h2 className="text-2xl font-bold text-foreground mb-2">{t("home.ctaTitle")}</h2>
            <p className="text-muted-foreground">{t("home.ctaDesc")}</p>
          </div>
          <Button size="lg" className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-8 rounded-xl" asChild>
            <a href="/login">{t("home.ctaStart")}</a>
          </Button>
        </div>
      </div>
    </section>
  );
}

function Home() {
  return (
    <div className="min-h-screen bg-background">
      <HeroSection />
      <StatsSection />
      <FeaturedCourseSection />
      <TestimonialsSection />
      <CtaSection />
    </div>
  );
}

export default Home;
