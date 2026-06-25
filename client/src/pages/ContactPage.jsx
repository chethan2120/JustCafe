import React from "react";
import MarketingLayout from "../components/layout/MarketingLayout.jsx";

/** Pinned location — open in Google Maps for exact address, directions & place details */
export const GOOGLE_MAPS_LOCATION_URL = "https://maps.app.goo.gl/yT9eMEpnRZWhNoiW6";

/**
 * Same pin as the link above — lat/lng from that place page (short links often don’t render in embed iframes).
 * If you move, update this to match your new Google pin.
 */
const MAPS_PLACE_LAT = 13.1331883;
const MAPS_PLACE_LNG = 77.5792282;

/** Shown next to the map so the venue name is visible on the page */
export const LOCATION_DISPLAY_NAME = "JustCafe";

/** Update phone / WhatsApp for your venue */
const PHONE_DISPLAY = "+91 98765 43210";
const PHONE_TEL = "+919876543210";
const WHATSAPP = "919876543210";

/** Classic embed — pins this exact spot (matches your goo.gl pin) */
const MAPS_EMBED_SRC = `https://www.google.com/maps?q=${MAPS_PLACE_LAT},${MAPS_PLACE_LNG}&z=17&output=embed`;

export default function ContactPage() {
  return (
    <MarketingLayout>
      <div className="max-w-6xl mx-auto px-4 py-16 md:py-24">
        <div className="text-center mb-12">
          <p className="text-primary-light text-sm font-semibold uppercase tracking-[0.25em] mb-4">Visit us</p>
          <h1 className="font-display text-4xl md:text-5xl font-bold text-stone-50 mb-4">Contact</h1>
          <p className="text-stone-500 max-w-lg mx-auto">
            We&apos;d love to host you. Call, message, or follow the map to our door.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16">
          <div className="space-y-8">
            <div className="rounded-2xl border border-stone-800 bg-stone-900/50 p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">Location</h2>
              <p className="text-lg font-semibold text-stone-100 mb-2">{LOCATION_DISPLAY_NAME}</p>
              <p className="text-sm text-stone-400 mb-1">
                {MAPS_PLACE_LAT.toFixed(6)}, {MAPS_PLACE_LNG.toFixed(6)}
              </p>
              <p className="text-stone-200 leading-relaxed mb-4">
                Pinned below on the map. Open Google Maps for the full address, turn-by-turn directions, hours, and area
                photos.
              </p>
              <a
                href={GOOGLE_MAPS_LOCATION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 font-semibold text-white hover:bg-primary-dark transition-colors shadow-lg shadow-primary/25"
              >
                <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Open in Google Maps
              </a>
              <p className="text-xs text-stone-600 mt-4 break-all">
                Link:{" "}
                <a
                  href={GOOGLE_MAPS_LOCATION_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary-light hover:underline"
                >
                  {GOOGLE_MAPS_LOCATION_URL}
                </a>
              </p>
            </div>
            <div className="rounded-2xl border border-stone-800 bg-stone-900/50 p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">Phone</h2>
              <a href={`tel:${PHONE_TEL}`} className="text-xl font-semibold text-primary-light hover:text-primary transition-colors">
                {PHONE_DISPLAY}
              </a>
            </div>
            <div className="flex flex-wrap gap-4">
              <a
                href={`https://wa.me/${WHATSAPP}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-6 py-3.5 font-semibold text-white hover:opacity-95 transition-opacity shadow-lg"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.883 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                </svg>
                WhatsApp
              </a>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-sm font-medium text-stone-300 lg:hidden">
              <span className="text-stone-500">Map · </span>
              {LOCATION_DISPLAY_NAME}
            </p>
            <div className="rounded-2xl overflow-hidden border border-stone-800 bg-stone-900 min-h-[280px] lg:min-h-[360px] shadow-xl">
              <iframe
                title={`${LOCATION_DISPLAY_NAME} on Google Maps`}
                src={MAPS_EMBED_SRC}
                className="w-full h-full min-h-[280px] lg:min-h-[360px] border-0 grayscale-[15%] contrast-[1.05]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>
            <a
              href={GOOGLE_MAPS_LOCATION_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-center text-sm font-medium text-primary-light hover:text-primary transition-colors"
            >
              Map looks off? Open the same location in Google Maps →
            </a>
          </div>
        </div>

        <p className="text-center text-xs text-stone-600 mt-10 max-w-xl mx-auto">
          Update phone and WhatsApp in <code className="text-stone-500">ContactPage.jsx</code>. The embed uses lat/lng
          that match your Maps pin; Open in Maps still uses your share link.
        </p>
      </div>
    </MarketingLayout>
  );
}
