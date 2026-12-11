import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Play,
  GraduationCap,
  Clock,
  Keyboard,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Zap,
  Layers,
  Star,
  CheckCircle2,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import {
  EXAM_BENEFITS,
  SUBJECT_CATEGORIES,
  HOW_IT_WORKS_STEPS,
  WHY_CHOOSE_FEATURES,
  WHY_STUDENTS_CHOOSE_CARDS,
} from '../data/homeData';
import { FeatureItem, StudentBenefitCard } from '../types';

const IconMap: Record<
  FeatureItem['iconName'],
  React.ComponentType<{ className?: string }>
> = {
  Clock,
  Keyboard,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Zap,
};

const BenefitIconMap: Record<
  StudentBenefitCard['iconName'],
  React.ComponentType<{ className?: string }>
> = {
  BookOpen,
  Clock,
  BarChart3,
};

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 selection:bg-brand-green selection:text-white">
      {/* 1. Responsive Navigation Bar */}
      <Navbar />

      <main className="flex-1">
        {/* 2. Hero Section */}
        <section className="py-10 md:py-16 bg-gradient-to-b from-white to-brand-bg/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Framed Visual Showcase with Floating Cards */}
            <div className="lg:col-span-6 relative">
              <div className="relative rounded-3xl bg-gradient-to-br from-brand-navy via-slate-800 to-brand-navyDark min-h-[440px] sm:min-h-[500px] p-6 sm:p-8 flex flex-col justify-between overflow-hidden shadow-xl">
                <div className="absolute -bottom-16 -right-16 w-72 h-72 rounded-full bg-brand-green/20 blur-2xl pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between">
                  <div className="w-14 h-14 rounded-full bg-brand-green text-white flex items-center justify-center shadow-lg">
                    <GraduationCap className="w-7 h-7" />
                  </div>
                  <span className="px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md text-white text-xs font-bold border border-white/15">
                    JSS 1 – SS 3 & UTME Edition
                  </span>
                </div>

                <div className="relative z-10 my-auto py-8 text-white max-w-xs">
                  <p className="text-xs font-bold uppercase tracking-widest text-brand-green mb-2">
                    Interactive Exam Hall
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold leading-snug">
                    Practise with real CBT timing & keyboard controls.
                  </h2>
                </div>

                <div className="sm:absolute sm:right-6 sm:top-1/2 sm:-translate-y-1/2 z-20 bg-white rounded-2xl p-4 shadow-xl border border-slate-100 flex items-center gap-3.5 max-w-[230px] mb-4 sm:mb-0">
                  <div className="w-11 h-11 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-lg font-extrabold text-brand-navy leading-none">
                      4 Subjects
                    </p>
                    <p className="text-xs font-semibold text-slate-500 mt-1">
                      Full UTME Combo
                    </p>
                  </div>
                </div>

                <div className="relative z-20 bg-white rounded-2xl p-4 shadow-xl border border-slate-100 w-56">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-extrabold text-brand-navy">
                      Topic Mastery Pace
                    </span>
                    <span className="text-[10px] font-bold text-brand-green">
                      +18% Accuracy
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-2 h-14 px-1">
                    {[45, 70, 55, 85, 65, 95, 80].map((height, i) => (
                      <div
                        key={i}
                        className="w-2.5 rounded-full bg-brand-green transition-all duration-300"
                        style={{
                          height: `${height}%`,
                          opacity: i === 5 ? 1 : 0.65,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Editorial Headline, CTAs & Highlight Box */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400/20 text-amber-800 text-xs font-extrabold">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  CBT Ready
                </span>
                <span className="text-xs font-bold text-slate-600">
                  Prepare Smarter. Practise Better. Pass with Confidence.
                </span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold text-brand-navy tracking-tight leading-[1.1]">
                Your Exam <br />
                Success <br />
                <span className="text-brand-green">Starts Here.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 max-w-xl leading-relaxed">
                Master your Junior Secondary, Senior Secondary, and JAMB UTME
                subjects with realistic computer-based test simulations,
                topic-by-topic syllabus drills, and instant step-by-step
                corrections.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2.5 px-7 py-4 text-sm sm:text-base font-bold text-white bg-brand-green hover:bg-brand-greenDark rounded-xl shadow-md hover:shadow-lg transition-all duration-200"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Practising
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 px-7 py-4 text-sm sm:text-base font-bold text-brand-green bg-white hover:bg-brand-green/5 border-2 border-brand-green/40 rounded-xl transition-all duration-200"
                >
                  Explore Features
                </a>
              </div>

              <div className="mt-6 p-5 sm:p-6 rounded-2xl bg-[#E8F6F0] border border-brand-green/20 flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-brand-navy text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs">
                  CBT
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-700 leading-relaxed">
                    "Experience a calm, distraction-free examination environment
                    designed to build your speed and accuracy before exam day."
                  </p>
                  <p className="text-xs font-extrabold text-brand-navy pt-1">
                    NaijaPass Study Mode •{' '}
                    <span className="font-medium text-slate-500">
                      JSS 1 – SS 3 & UTME Simulator
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Examination Benefits */}
        <section
          id="features"
          className="py-16 md:py-24 bg-white border-y border-slate-200/70"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="text-xs font-extrabold uppercase tracking-widest text-brand-green">
                Examination Benefits
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-brand-navy mt-2">
                Practise Like It Is Already Exam Day
              </h2>
              <p className="text-base text-slate-600 mt-3">
                Familiarity removes fear. Our interface trains both your subject
                mastery and your computer-based test speed.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {EXAM_BENEFITS.map((benefit) => {
                const Icon = IconMap[benefit.iconName];
                return (
                  <div
                    key={benefit.id}
                    className="p-7 rounded-3xl bg-brand-bg border border-slate-200/80 hover:border-brand-green/60 transition-all duration-200 group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center mb-5 group-hover:bg-brand-green transition-colors">
                      <Icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-extrabold text-brand-navy mb-2.5">
                      {benefit.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {benefit.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Subject Categories */}
        <section id="subjects" className="py-16 md:py-24 bg-brand-bg">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-widest text-brand-green">
                  Curriculum Coverage
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-brand-navy mt-2">
                  Explore Subject Categories
                </h2>
              </div>
              <p className="text-sm text-slate-600 max-w-md">
                Organised by academic pathways so Junior Secondary, Science,
                Art, and Commercial candidates can practise their exact
                subjects.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              {SUBJECT_CATEGORIES.map((category) => (
                <div
                  key={category.id}
                  className="bg-white rounded-3xl p-7 border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-brand-navy/10 text-brand-navy">
                        {category.department}
                      </span>
                      <Layers className="w-5 h-5 text-brand-green" />
                    </div>
                    <h3 className="text-xl font-extrabold text-brand-navy mb-3">
                      {category.title}
                    </h3>
                    <div className="flex flex-wrap gap-2 mb-6">
                      {category.subjects.map((sub) => (
                        <span
                          key={sub}
                          className="px-3 py-1.5 rounded-xl bg-brand-bg text-xs font-semibold text-slate-700 border border-slate-200"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>{category.questionFormat}</span>
                    <Link
                      to="/dashboard"
                      className="text-brand-green hover:underline font-bold inline-flex items-center gap-1"
                    >
                      Select in Dashboard <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. How It Works */}
        <section
          id="how-it-works"
          className="py-16 md:py-24 bg-brand-navy text-white"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <span className="text-xs font-extrabold uppercase tracking-widest text-brand-green">
                Simple 3-Step Workflow
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold mt-2">
                How NaijaPass CBT Works
              </h2>
              <p className="text-sm text-slate-300 mt-3">
                Go from selecting your class and subjects to reviewing your
                topic mastery breakdown in minutes.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {HOW_IT_WORKS_STEPS.map((item) => (
                <div
                  key={item.stepNumber}
                  className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-3xl p-7 space-y-4"
                >
                  <span className="inline-block font-mono text-2xl font-extrabold text-brand-green">
                    {item.stepNumber}
                  </span>
                  <h3 className="text-xl font-bold text-white">{item.title}</h3>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Platform Architecture Highlights */}
        <section id="why-naijapass" className="py-16 md:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="text-xs font-extrabold uppercase tracking-widest text-brand-green">
                Built for Nigerian Scholars
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-brand-navy mt-2">
                Engineered for Focused Exam Preparation
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {WHY_CHOOSE_FEATURES.map((feat) => {
                const Icon = IconMap[feat.iconName];
                return (
                  <div
                    key={feat.id}
                    className="p-7 rounded-3xl border border-slate-200 bg-brand-bg/50 space-y-3"
                  >
                    <div className="w-11 h-11 rounded-xl bg-brand-green/15 text-brand-green flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-extrabold text-brand-navy">
                      {feat.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {feat.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. Why Students Choose NaijaPass (Production Marketing Section) */}
        <section className="py-16 md:py-24 bg-brand-bg border-t border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-14">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-brand-green/15 text-brand-green text-xs font-extrabold uppercase tracking-wider mb-3">
                <CheckCircle2 className="w-3.5 h-3.5" /> Proven Study Advantage
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-brand-navy">
                Why Students Choose NaijaPass
              </h2>
              <p className="text-sm sm:text-base text-slate-600 mt-3 leading-relaxed">
                Everything you need to master the Nigerian secondary school
                curriculum and excel in computer-based examinations—all in one
                structured workspace.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-7">
              {WHY_STUDENTS_CHOOSE_CARDS.map((card) => {
                const Icon = BenefitIconMap[card.iconName];
                return (
                  <div
                    key={card.id}
                    className="bg-white p-7 rounded-3xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-brand-green/50 transition-all flex flex-col justify-between space-y-6"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-12 h-12 rounded-2xl bg-brand-navy text-white flex items-center justify-center shrink-0">
                          <Icon className="w-6 h-6 text-brand-green" />
                        </div>
                        <span className="px-3 py-1 rounded-full bg-brand-bg border border-slate-200 text-[11px] font-extrabold text-brand-navy">
                          {card.badge}
                        </span>
                      </div>

                      <h3 className="text-xl font-extrabold text-brand-navy">
                        {card.title}
                      </h3>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        {card.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-brand-green">
                        {card.highlightMetric}
                      </span>
                      <Link
                        to="/dashboard/practice"
                        className="text-xs font-extrabold text-brand-navy hover:text-brand-green inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <span>Try Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 8. Professional Footer */}
      <Footer />
    </div>
  );
}