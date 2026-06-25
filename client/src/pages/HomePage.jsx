import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import MarketingLayout from "../components/layout/MarketingLayout.jsx";
import { getSupabaseBrowserClient } from "../lib/supabase/browserClient.js";

/** Same path QR codes use — guests land on menu with table in URL. */
const DEMO_TABLE_LINK = "/menu?table=1";

export default function HomePage() {
  const [featured, setFeatured] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        if (!supabase) throw new Error("Supabase not configured");
        const { data, error } = await supabase
          .from("menu_items")
          .select("id, name, price, image, category, item_type, is_available")
          .eq("is_available", true)
          .order("category", { ascending: true })
          .order("name", { ascending: true })
          .limit(6);
        if (error) throw error;
        if (!cancelled && Array.isArray(data)) {
          // Keep existing UI shape (_id/type/isAvailable) without rewriting the whole UI.
          setFeatured(
            data.map((row) => ({
              _id: row.id,
              name: row.name,
              price: Number(row.price),
              image: row.image || "",
              category: row.category,
              type: row.item_type,
              isAvailable: row.is_available
            }))
          );
        }
      } catch (_) {
        if (!cancelled) setFeatured([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const testimonials = [
    {
      quote: "The QR ordering is seamless — food arrived quickly and piping hot.",
      name: "Priya S.",
      role: "Regular guest"
    },
    {
      quote: "Love the ambience and the dosa. JustCafe's  feels premium without being stiff.",
      name: "Arjun M.",
      role: "Food blogger"
    },
    {
      quote: "Perfect for families. Kids loved the shakes, we loved the biryani.",
      name: "Meera & Rahul",
      role: "Weekend visitors"
    }
  ];

  const orderSteps = [
    {
      step: "01",
      title: "Scan your table QR",
      body: "Each table has a code. It opens our menu with your table number — no app download.",
      icon: (
        <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
        </svg>
      )
    },
    {
      step: "02",
      title: "Browse the live menu",
      body: "Dishes and prices come straight from our kitchen system — what you see is what we serve.",
      icon: (
        <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
      )
    },
    {
      step: "03",
      title: "Add to cart & place",
      body: "Build your order on your phone. It goes to our kitchen and admin dashboard in real time.",
      icon: (
        <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      )
    },
    {
      step: "04",
      title: "Relax — we bring it over",
      body: "Track status from your table. Pay at the counter when you’re done.",
      icon: (
        <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      )
    }
  ];

  return (
    <MarketingLayout>
      {/* Single full-width page: shared background + one continuous scroll (hero is the top of this canvas, not a separate section) */}
      <div className="relative w-full min-h-screen bg-stone-950 text-stone-100">
        {/* Full-site ambient layers — edge to edge */}
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
          <div className="absolute inset-0 bg-stone-950" />
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
            }}
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_100%_80%_at_50%_-25%,rgba(249,115,22,0.28),transparent_55%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_100%_15%,rgba(234,88,12,0.14),transparent_42%)]" />
          <div className="absolute inset-0 bg-gradient-to-b from-stone-950 via-transparent to-stone-950/90" />
        </div>

        <div className="relative z-10 w-full max-w-6xl mx-auto px-4">
          {/* Hero — same block as rest of page; no extra section wrapper */}
          <div className="min-h-[88vh] flex flex-col justify-center pt-8 pb-16 md:pt-12 md:pb-20">
            <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
              <div className="text-center lg:text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-primary-light mb-6">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                  </span>
                  Live menu · QR ordering
                </div>
                <h1 className="font-display text-5xl sm:text-6xl md:text-7xl lg:text-[5.25rem] font-bold text-stone-50 leading-[1.05] tracking-tight mb-6">
                  JustCafe
                </h1>
                <p className="text-2xl sm:text-3xl md:text-4xl font-display text-primary-light/95 font-medium mb-4">
                  Scan. Order. Served Fresh.
                </p>
                <p className="text-stone-400 text-lg max-w-xl mx-auto lg:mx-0 mb-10 leading-relaxed">
                  Order from your table in seconds. Our kitchen and team see every dish the moment you tap — fresh,
                  fast, and tracked from phone to plate.
                </p>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 justify-center lg:justify-start">
                  <Link
                    to="/menu"
                    className="inline-flex items-center justify-center rounded-2xl bg-primary px-8 py-4 text-base font-semibold text-white shadow-xl shadow-primary/35 hover:bg-primary-dark transition-all hover:scale-[1.02] hover:shadow-primary/50"
                  >
                    View full menu
                  </Link>
                  <Link
                    to={DEMO_TABLE_LINK}
                    className="inline-flex items-center justify-center rounded-2xl border-2 border-stone-600 bg-stone-900/60 px-8 py-4 text-base font-semibold text-stone-100 hover:border-primary/50 hover:bg-stone-800/90 transition-all"
                  >
                    Start ordering
                  </Link>
                </div>
              </div>

              <div className="relative mx-auto w-full max-w-md lg:max-w-none">
                <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-primary/20 via-transparent to-amber-900/20 blur-2xl opacity-80" />
                <div className="relative rounded-3xl border border-stone-700/80 bg-stone-900/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl shadow-black/40">
                  <div className="flex items-center justify-between mb-6 pb-4 border-b border-stone-700/80">
                    <div>
                      <p className="text-xs uppercase tracking-wider text-stone-500">Your session</p>
                      <p className="text-xl font-bold text-stone-100">
                        Table <span className="text-primary-light">#12</span>
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-400">
                      Connected
                    </div>
                  </div>
                  <ul className="space-y-3 mb-6">
                    {["Masala Dosa ×1", "Cold Coffee ×2"].map((line) => (
                      <li
                        key={line}
                        className="flex justify-between text-sm text-stone-300 py-2 border-b border-stone-800/80 last:border-0"
                      >
                        <span>{line.split(" ×")[0]}</span>
                        <span className="text-stone-500">×{line.split(" ×")[1]}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="rounded-xl bg-stone-950/80 border border-stone-800 p-4 mb-4">
                    <p className="text-xs text-stone-500 mb-1">How it works with our system</p>
                    <p className="text-sm text-stone-300 leading-snug">
                      Menu + orders come from{" "}
                      <code className="text-primary-light">Supabase</code> · Same flow as QR link{" "}
                      <code className="text-stone-500 text-xs break-all">/menu?table=…</code>
                    </p>
                  </div>
                  <div className="flex gap-3">
                    <Link
                      to="/menu"
                      className="flex-1 text-center rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-dark transition-colors"
                    >
                      Open menu
                    </Link>
                    <Link
                      to={DEMO_TABLE_LINK}
                      className="flex-1 text-center rounded-xl border border-stone-600 py-3 text-sm font-semibold text-stone-200 hover:bg-stone-800 transition-colors"
                    >
                      Order as demo
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Below: same page, same background — soft dividers only */}
          <div className="py-16 md:py-20 border-t border-stone-800/50">
            <div className="text-center mb-14">
              <h2 className="font-display text-3xl md:text-4xl font-semibold text-stone-50 mb-3">How QR ordering works</h2>
              <p className="text-stone-500 max-w-2xl mx-auto">
                Built into JustCafe: one link per table, live menu, cart, and orders flowing to the kitchen and
                admin — exactly what you use when you scan at the restaurant.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {orderSteps.map((s) => (
                <div
                  key={s.step}
                  className="relative rounded-2xl border border-stone-800 bg-stone-950/60 p-6 hover:border-primary/25 transition-colors group"
                >
                  <span className="absolute top-4 right-4 font-display text-3xl font-bold text-stone-800 group-hover:text-primary/20 transition-colors">
                    {s.step}
                  </span>
                  <div className="text-primary mb-4">{s.icon}</div>
                  <h3 className="font-semibold text-stone-100 mb-2">{s.title}</h3>
                  <p className="text-sm text-stone-500 leading-relaxed">{s.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/menu"
                className="inline-flex items-center justify-center rounded-2xl bg-primary px-8 py-3.5 font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-dark transition-all"
              >
                Browse menu (no table)
              </Link>
              <Link
                to={DEMO_TABLE_LINK}
                className="inline-flex items-center justify-center rounded-2xl border-2 border-stone-600 px-8 py-3.5 font-semibold text-stone-200 hover:border-primary/40 transition-all"
              >
                Open ordering — Table 1 demo
              </Link>
            </div>
          </div>

          <div className="py-16 md:py-20 border-t border-stone-800/50">
            <div className="text-center mb-12">
              <h2 className="font-display text-3xl md:text-4xl font-semibold text-stone-50 mb-2">Featured picks</h2>
              <p className="text-stone-500 max-w-lg mx-auto">
                Pulled live from our menu — same items you&apos;ll see when you order.
              </p>
            </div>
            {loading ? (
              <div className="flex justify-center py-16">
                <div className="flex items-center gap-3 text-stone-500">
                  <span className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                  Loading menu…
                </div>
              </div>
            ) : featured.length === 0 ? (
              <p className="text-center text-stone-500 py-12">Menu will appear here when the API is available.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {featured.map((item) => (
                  <article
                    key={item._id}
                    className="group rounded-2xl border border-stone-800 bg-stone-900/60 overflow-hidden hover:border-primary/35 hover:shadow-xl hover:shadow-primary/5 transition-all duration-300"
                  >
                    <div className="aspect-[4/3] bg-stone-800 overflow-hidden">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-5xl text-stone-600">☕</div>
                      )}
                    </div>
                    <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-lg text-stone-100 mb-1 line-clamp-2">{item.name}</h3>
                        <p className="text-primary font-bold text-lg">₹{Number(item.price).toFixed(0)}</p>
                      </div>
                      <Link
                        to={DEMO_TABLE_LINK}
                        className="shrink-0 inline-flex justify-center rounded-xl bg-stone-800 border border-stone-600 px-4 py-2 text-sm font-semibold text-stone-200 hover:bg-primary hover:border-primary hover:text-white transition-colors"
                      >
                        Order
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="text-center mt-10">
              <Link
                to="/menu"
                className="inline-flex items-center gap-2 text-primary-light font-semibold hover:gap-3 transition-all"
              >
                Full menu & cart <span aria-hidden>→</span>
              </Link>
            </div>
          </div>

          <div className="py-16 md:py-20 border-t border-stone-800/50">
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-center text-stone-50 mb-12">
              Why choose us
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                {
                  title: "Fast service",
                  body: "Orders hit the kitchen instantly — no paper tickets lost between the floor and the pass.",
                  icon: (
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  )
                },
                {
                  title: "QR ordering",
                  body: "Scan once, order as many rounds as you like. Your table ID stays with the session.",
                  icon: (
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                    </svg>
                  )
                },
                {
                  title: "Premium experience",
                  body: "Warm service, calm dining room, and food made to order — not sitting under a heat lamp.",
                  icon: (
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
                    </svg>
                  )
                }
              ].map((x) => (
                <div
                  key={x.title}
                  className="rounded-2xl border border-stone-800 bg-gradient-to-b from-stone-900/80 to-stone-950 p-8 hover:border-stone-700 transition-colors"
                >
                  <div className="text-primary mb-4">{x.icon}</div>
                  <h3 className="font-display text-xl font-semibold text-stone-100 mb-2">{x.title}</h3>
                  <p className="text-stone-500 text-sm leading-relaxed">{x.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="py-16 md:py-20 border-t border-stone-800/50">
            <h2 className="font-display text-3xl md:text-4xl font-semibold text-center text-stone-50 mb-12">
              Guest love
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.map((t) => (
                <blockquote
                  key={t.name}
                  className="rounded-2xl border border-stone-800 bg-stone-950/80 p-6 flex flex-col"
                >
                  <p className="text-stone-300 text-sm leading-relaxed flex-1 mb-4">&ldquo;{t.quote}&rdquo;</p>
                  <footer>
                    <cite className="not-italic font-semibold text-stone-100">{t.name}</cite>
                    <p className="text-xs text-stone-600 mt-1">{t.role}</p>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>

          <div className="py-20 md:py-28 pb-24 relative overflow-hidden rounded-2xl mb-4 border border-stone-800/60 bg-gradient-to-br from-primary/20 via-stone-950/80 to-stone-950">
            <div className="relative max-w-3xl mx-auto text-center px-2">
              <h2 className="font-display text-3xl md:text-5xl font-bold text-stone-50 mb-4">Hungry yet?</h2>
              <p className="text-stone-400 mb-8 text-lg">
                Jump into the menu, or open a table session the same way your QR code does.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link
                  to="/menu"
                  className="w-full sm:w-auto rounded-2xl bg-primary px-10 py-4 font-semibold text-white shadow-lg shadow-primary/30 hover:bg-primary-dark transition-all"
                >
                  Open menu
                </Link>
                <Link
                  to={DEMO_TABLE_LINK}
                  className="w-full sm:w-auto rounded-2xl border-2 border-stone-500 bg-stone-900/50 px-10 py-4 font-semibold text-stone-100 hover:border-primary/50 transition-all"
                >
                  Order with demo table
                </Link>
                <Link
                  to="/contact"
                  className="w-full sm:w-auto rounded-2xl border border-stone-600 px-10 py-4 font-semibold text-stone-300 hover:bg-stone-800/80 transition-all"
                >
                  Visit us
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MarketingLayout>
  );
}
