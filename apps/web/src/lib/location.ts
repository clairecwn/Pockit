import type { Place } from "@pockit/shared";

export class LocationError extends Error {
  constructor(readonly kind: "unsupported" | "denied" | "unavailable", message: string) {
    super(message);
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000; // about 100 m

function position(geo: Geolocation, highAccuracy: boolean, timeout: number): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    geo.getCurrentPosition(resolve, reject, { enableHighAccuracy: highAccuracy, timeout, maximumAge: 300_000 }),
  );
}

/** iPhones indoors often fail the quick network fix; the GPS one takes longer but usually works. */
async function bestPosition(geo: Geolocation): Promise<GeolocationPosition> {
  try {
    return await position(geo, false, 8_000);
  } catch (e) {
    if ((e as GeolocationPositionError)?.code === 1) throw e; // denied: asking again will not help
    return position(geo, true, 20_000);
  }
}

export const BLOCKED_HELP =
  "Location is off for this app. On iPhone: Settings > Privacy & Security > Location Services > Safari Websites > While Using the App. Then try again.";

/** Area name like "Shinjuku, Tokyo" from BigDataCloud's free client-side reverse geocoder (meant for use after the user grants location). */
async function areaName(lat: number, lng: number, f: typeof fetch): Promise<string> {
  try {
    const res = await f(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
    if (!res.ok) throw new Error(String(res.status));
    const d = (await res.json()) as { locality?: string; city?: string; principalSubdivision?: string };
    const parts = [d.locality, d.city && d.city !== d.locality ? d.city : d.principalSubdivision].filter(Boolean);
    if (parts.length) return parts.join(", ");
  } catch {
    // fall through to coordinates
  }
  return `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}

/** Ask the browser for the current position. Only call this after the user turned location on. */
export async function locate(geo: Geolocation | undefined = globalThis.navigator?.geolocation, f: typeof fetch = fetch): Promise<Place> {
  if (!geo) throw new LocationError("unsupported", "This browser cannot share location.");
  let pos: GeolocationPosition;
  try {
    pos = await bestPosition(geo);
  } catch (e) {
    const denied = (e as GeolocationPositionError)?.code === 1;
    throw denied
      ? new LocationError("denied", BLOCKED_HELP)
      : new LocationError("unavailable", "Your phone couldn't find where you are. Check Location Services is on, then try again.");
  }
  const lat = round3(pos.coords.latitude);
  const lng = round3(pos.coords.longitude);
  return { area: await areaName(lat, lng, f), lat, lng };
}
