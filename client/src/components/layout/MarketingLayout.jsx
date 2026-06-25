import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";

const navLinkClass = ({ isActive }) =>
  `text-sm font-medium transition-colors ${
    isActive ? "text-primary-light" : "text-stone-400 hover:text-amber-100"
  }`;

export default function MarketingLayout({ children }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100 flex flex-col">
      <header className="sticky top-0 z-50 border-b border-stone-800/80 bg-stone-950/90 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-primary to-amber-700 flex items-center justify-center text-white font-display text-xl font-bold shadow-lg shadow-primary/20 ring-1 ring-amber-500/30">
              M
            </div>
            <div>
              <span className="font-display text-xl font-semibold tracking-tight text-stone-50 group-hover:text-amber-100 transition-colors">
                JustCafe
              </span>
              <p className="text-[11px] text-stone-500 uppercase tracking-[0.2em]">Scan · Order · Served Fresh</p>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 lg:gap-8">
            <NavLink to="/" end className={navLinkClass}>
              Welcome
            </NavLink>
            <NavLink to="/home" className={navLinkClass}>
              Discover
            </NavLink>
            <NavLink to="/menu" className={navLinkClass}>
              Menu
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              About
            </NavLink>
            <NavLink to="/contact" className={navLinkClass}>
              Contact
            </NavLink>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-600/50 bg-amber-950/40 px-4 py-2.5 text-sm font-semibold text-amber-100 hover:bg-amber-900/55 hover:border-amber-500 transition-all"
            >
              <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              Admin
            </Link>
            <Link
              to="/menu"
              className="inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark transition-all hover:shadow-primary/40"
            >
              Order now
            </Link>
          </div>

          <button
            type="button"
            className="md:hidden w-10 h-10 rounded-xl border border-stone-700 flex items-center justify-center text-stone-200"
            aria-label="Open menu"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "✕" : "☰"}
          </button>
        </div>

        {open && (
          <div className="md:hidden border-t border-stone-800 px-4 py-4 flex flex-col gap-3 bg-stone-900/95">
            <NavLink to="/" end className={navLinkClass} onClick={() => setOpen(false)}>
              Welcome
            </NavLink>
            <NavLink to="/home" className={navLinkClass} onClick={() => setOpen(false)}>
              Discover
            </NavLink>
            <NavLink to="/menu" className={navLinkClass} onClick={() => setOpen(false)}>
              Menu
            </NavLink>
            <NavLink to="/about" className={navLinkClass} onClick={() => setOpen(false)}>
              About
            </NavLink>
            <NavLink to="/contact" className={navLinkClass} onClick={() => setOpen(false)}>
              Contact
            </NavLink>
            <Link
              to="/admin/login"
              className="mt-1 text-center rounded-xl border-2 border-amber-600/50 bg-amber-950/50 py-3 font-semibold text-amber-100"
              onClick={() => setOpen(false)}
            >
              Admin login
            </Link>
            <Link
              to="/menu"
              className="mt-2 text-center rounded-xl bg-primary py-3 font-semibold text-white"
              onClick={() => setOpen(false)}
            >
              Order now
            </Link>
          </div>
        )}
      </header>

      <main className="flex-1 w-full min-w-0">{children}</main>

      <footer className="border-t border-stone-800 bg-stone-950">
        <div className="max-w-6xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <p className="font-display text-lg font-semibold text-stone-100 mb-2">JustCafe</p>
            <p className="text-sm text-stone-500 leading-relaxed">
              Premium dining with QR table ordering. Made fresh, served fast.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">Explore</p>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/" className="text-stone-400 hover:text-primary-light transition-colors">
                  Welcome page
                </Link>
              </li>
              <li>
                <Link to="/home" className="text-stone-400 hover:text-primary-light transition-colors">
                  Full showcase
                </Link>
              </li>
              <li>
                <Link to="/menu" className="text-stone-400 hover:text-primary-light transition-colors">
                  Menu & order
                </Link>
              </li>
              <li>
                <Link to="/about" className="text-stone-400 hover:text-primary-light transition-colors">
                  Our story
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-stone-400 hover:text-primary-light transition-colors">
                  Visit us
                </Link>
              </li>
              <li>
                <Link
                  to="/admin/login"
                  className="text-amber-500/90 hover:text-amber-400 font-medium transition-colors"
                >
                  Staff / Admin login
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">Hours</p>
            <p className="text-sm text-stone-400">Daily 8:00 AM – 11:00 PM</p>
            <p className="text-xs text-stone-600 mt-2">Hours may vary on holidays.</p>
          </div>
        </div>
        <div className="border-t border-stone-800/80 py-6 text-center text-xs text-stone-600">
          © {new Date().getFullYear()} JustCafe. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
