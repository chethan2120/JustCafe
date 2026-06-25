import React from "react";
import { Link } from "react-router-dom";
import MarketingLayout from "../components/layout/MarketingLayout.jsx";

export default function AboutPage() {
  return (
    <MarketingLayout>
      <article className="max-w-3xl mx-auto px-4 py-16 md:py-24">
        <p className="text-primary-light text-sm font-semibold uppercase tracking-[0.25em] mb-4">Our story</p>
        <h1 className="font-display text-4xl md:text-5xl font-bold text-stone-50 mb-8">About JustCafe&apos;s </h1>

        <div className="space-y-8 text-stone-400 leading-relaxed text-lg">
          <p>
            JustCafe&apos;s   began with a simple belief: great food should feel effortless. We wanted a place where
            families, friends, and solo diners could slow down, share a table, and enjoy honest cooking without the
            wait for a server to take your order.
          </p>
          <p>
            <strong className="text-stone-200">Our mission</strong> is to blend warm hospitality with modern
            convenience — QR codes at every table connect you straight to our kitchen, so your order is accurate,
            fast, and tracked from tap to table.
          </p>
          <p>
            <strong className="text-stone-200">The experience</strong> is designed around you: South Indian
            classics, Indo-Chinese favourites, comfort bowls, and sweet endings — prepared fresh, plated with care,
            and served in a space that feels both premium and welcoming.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-12">
          <div className="aspect-[4/3] rounded-2xl bg-gradient-to-br from-stone-800 to-stone-900 border border-stone-800 flex items-center justify-center text-6xl">
            ☕
          </div>
          <div className="aspect-[4/3] rounded-2xl bg-gradient-to-br from-stone-800 to-stone-900 border border-stone-800 flex items-center justify-center text-6xl">
            🍽️
          </div>
        </div>
        <p className="text-xs text-stone-600 text-center mt-4">Placeholders — add your venue photos anytime.</p>

        <div className="mt-16 text-center">
          <Link
            to="/menu"
            className="inline-flex rounded-2xl bg-primary px-8 py-3.5 font-semibold text-white hover:bg-primary-dark transition-colors"
          >
            Explore the menu
          </Link>
        </div>
      </article>
    </MarketingLayout>
  );
}
