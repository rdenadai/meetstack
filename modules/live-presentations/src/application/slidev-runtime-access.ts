import { createHmac, timingSafeEqual } from "node:crypto";
import type { SlideContent } from "@meetstack/contracts";

/**
 * Capability URLs for the public Slidev runtime route.
 *
 * The runtime bundle contains every slide, so it must never be reachable with
 * the deck id alone (the audience sees deck ids in slide image URLs). When a
 * deck is created, its own runtime URL becomes
 * `/api/presentations/decks/:id/runtime/<capability>/...`. The capability is a
 * path segment so relative asset loads from the SPA (`--base ./` plus the
 * injected `<base href>`) carry it automatically.
 *
 * The HMAC key is the deck's stored host token hash: a 256-bit secret that
 * never leaves the backend. No new env var, restart- and multi-instance-safe.
 * The capability is persisted in the slide URL (the studio copies decks into
 * new decks when starting a session, so possession is the proof of access)
 * and only removed from audience-facing responses.
 */
const capabilityPattern = /^[A-Za-z0-9_-]{43}$/;

const sign = (hostTokenHash: string, deckId: string) =>
  createHmac("sha256", Buffer.from(hostTokenHash, "hex"))
    .update(`slidev-runtime:v1:${deckId}`)
    .digest("base64url");

export function verifySlidevRuntimeCapability(
  hostTokenHash: string,
  deckId: string,
  capability: string,
) {
  if (!capabilityPattern.test(capability)) return false;
  const expected = Buffer.from(sign(hostTokenHash, deckId));
  const received = Buffer.from(capability);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}

/** Adds the capability to tokenless runtime URLs of the deck being created. */
export function withSlidevRuntimeCapability(
  slides: SlideContent[],
  deckId: string,
  hostTokenHash: string,
): SlideContent[] {
  const base = `/api/presentations/decks/${deckId}/runtime/`;
  const capability = sign(hostTokenHash, deckId);
  return slides.map((slide) => {
    const rest = slide.externalEmbedUrl?.startsWith(base)
      ? slide.externalEmbedUrl.slice(base.length)
      : undefined;
    return rest === undefined || rest.startsWith(`${capability}/`)
      ? slide
      : { ...slide, externalEmbedUrl: `${base}${capability}/${rest}` };
  });
}
