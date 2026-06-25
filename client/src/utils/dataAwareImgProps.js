/**
 * `loading="lazy"` often prevents data: URLs from painting in Chromium/WebKit.
 * Skip `referrerPolicy="no-referrer"` for data: URLs (can interfere in some browsers).
 */
export function dataAwareImgProps(src) {
  const data = typeof src === "string" && src.startsWith("data:");
  if (data) return { loading: "eager", decoding: "async" };
  return { loading: "lazy", decoding: "async", referrerPolicy: "no-referrer" };
}
