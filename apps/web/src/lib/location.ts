import type { Place } from "@pockit/shared";

export class LocationError extends Error {
  constructor(readonly kind: "unsupported" | "denied" | "unavailable", message: string) {
    super(message);
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000; // about 100 m

function position(geo: Geolocation): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    geo.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 }),
  );
}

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
    pos = await position(geo);
  } catch (e) {
    const denied = (e as GeolocationPositionError)?.code === 1;
    throw denied
      ? new LocationError("denied", "Location is blocked. Allow it for this site in your phone's settings.")
      : new LocationError("unavailable", "Couldn't get your location. Try again outside or near a window.");
  }
  const lat = round3(pos.coords.latitude);
  const lng = round3(pos.coords.longitude);
  return { area: await areaName(lat, lng, f), lat, lng };
}
