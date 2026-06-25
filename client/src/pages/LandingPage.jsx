import React, { useState } from "react";
import { Link } from "react-router-dom";
import ChooseTableModal from "../components/ChooseTableModal.jsx";

/** Warm café interior — Unsplash, free to use. Blurred + layered for premium feel. */
const heroBg =
  "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1920&q=80";

export default function LandingPage() {
  const [tableModalOpen, setTableModalOpen] = useState(false);

  return (
    <div className="min-h-screen text-stone-100 flex flex-col overflow-x-hidden relative bg-stone-950">
      <ChooseTableModal isOpen={tableModalOpen} onClose={() => setTableModalOpen(false)} />

      {/* —— Layered background (not flat black) —— */}
      <div className="fixed inset-0 z-0">
        {/* Photo + soft zoom */}
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-105 animate-JustCafe-bg-drift"
          style={{ backgroundImage: `url(${heroBg})` }}
        />
        {/* Warm dark wash — keeps readable text */}
        <div className="absolute inset-0 bg-gradient-to-b from-stone-950/88 via-[#1c1410]/92 to-[#0a0705]" />
        {/* Orange / gold glow — brand warmth */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_100%_65%_at_50%_-15%,rgba(249,115,22,0.28),transparent_55%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_75%,rgba(180,83,9,0.18),transparent_45%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_10%_90%,rgba(251,146,60,0.08),transparent_50%)]" />
        {/* Vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_100%_100%_at_50%_50%,transparent_0%,rgba(0,0,0,0.5)_100%)]" />
        {/* Bottom depth */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        {/* Texture */}
        <div className="absolute inset-0 JustCafe-grain mix-blend-overlay" aria-hidden />
      </div>

      {/* Top bar */}
      <header className="relative z-20 border-b border-white/10 bg-stone-950/35 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="font-display text-xl md:text-2xl font-semibold tracking-tight text-stone-50 hover:text-amber-100/90 transition-colors drop-shadow-sm"
          >
            JustCafe
          </Link>
          <div className="flex items-center gap-2 sm:gap-3 text-sm flex-wrap justify-end">
            <Link
              to="/home"
              className="hidden sm:inline text-stone-300/90 hover:text-amber-200/90 transition-colors px-2"
            >
              Full site
            </Link>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-amber-100/95 text-xs sm:text-sm font-semibold hover:bg-amber-900/50 hover:border-amber-400/60 transition-all shadow-md shadow-black/20"
            >
              <svg className="w-4 h-4 opacity-90" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Admin
            </Link>
            <Link
              to="/menu"
              className="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-stone-100 hover:bg-white/15 hover:border-primary/50 transition-all shadow-lg shadow-black/20"
            >
              Menu
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="relative z-10 flex-1 flex flex-col justify-center px-4 py-16 md:py-24">
        <div className="max-w-4xl mx-auto text-center animate-JustCafe-fade-up">
          <p className="text-amber-400/95 text-sm sm:text-base md:text-lg font-semibold uppercase tracking-[0.35em] mb-6 md:mb-8 drop-shadow-sm">
            Welcome in
          </p>
          <h1 className="font-display text-5xl sm:text-6xl md:text-8xl lg:text-[5.5rem] font-bold text-transparent bg-clip-text bg-gradient-to-b from-white via-stone-100 to-stone-400 leading-[1.05] mb-6 md:mb-8 drop-shadow-sm">
            Taste the moment.
          </h1>
          <p className="text-lg sm:text-xl md:text-2xl max-w-2xl mx-auto font-medium leading-relaxed mb-10 md:mb-12 text-white/95 [text-shadow:0_2px_24px_rgba(0,0,0,0.85),0_1px_3px_rgba(0,0,0,0.9)] px-2">
            Scan your table QR, order from your phone, and we&apos;ll bring it fresh to you.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={() => setTableModalOpen(true)}
              className="w-full sm:w-auto min-w-[200px] inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-primary via-orange-500 to-amber-600 px-10 py-4 text-base font-semibold text-white shadow-xl shadow-orange-900/40 hover:shadow-orange-500/25 hover:brightness-110 transition-all duration-300 hover:scale-[1.02] hover:-translate-y-0.5"
            >
              Order now
            </button>
            <Link
              to="/menu"
              className="w-full sm:w-auto min-w-[200px] inline-flex items-center justify-center rounded-2xl border-2 border-white/20 bg-stone-900/50 backdrop-blur-sm px-10 py-4 text-base font-semibold text-stone-100 hover:bg-white/10 hover:border-primary/40 transition-all duration-300"
            >
              View menu
            </Link>
          </div>
        </div>

        <div className="max-w-3xl mx-auto w-full mt-20 md:mt-28 pt-10 border-t border-white/10">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 text-center sm:text-left">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-stone-600 mb-1">Hours</p>
              <p className="text-stone-300 text-sm">Daily · 8am – 11pm</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-stone-600 mb-1">Order type</p>
              <p className="text-stone-300 text-sm">Dine-in · QR ordering</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] uppercase tracking-widest text-stone-600 mb-1">More</p>
              <Link to="/home" className="text-primary-light text-sm font-medium hover:underline">
                Explore full website →
              </Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-white/5 backdrop-blur-md py-8 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-600">
          <p>© {new Date().getFullYear()} JustCafe</p>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <Link to="/about" className="hover:text-stone-400 transition-colors">
              About
            </Link>
            <Link to="/contact" className="hover:text-stone-400 transition-colors">
              Contact
            </Link>
            <Link to="/home" className="hover:text-stone-400 transition-colors">
              Full site
            </Link>
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-1.5 text-amber-200/90 hover:bg-amber-900/40 hover:border-amber-400/50 transition-colors"
            >
              Admin login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
