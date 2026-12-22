import { MapplsClient } from '@mapplsworld/sdk';
import type { LatLng } from '../types/survey';
import {
  getEffectiveMapplsKey,
  getMapplsBaseUrl,
  isValidMapplsPublishableKey,
} from '../utils/storage';

export interface SearchLocationResult {
  id: string;
  name: string;
  subtitle: string;
  location: LatLng;
  source: 'mappls-live' | 'google-live' | 'preset';
  siteId?: string;
}

export interface MapplsConnectionInfo {
  hasKey: boolean;
  isValidFormat: boolean;
  keySource: 'local-settings' | 'env' | 'none';
  baseUrl: string;
  maskedKey: string;
}

export function getMapplsConnectionInfo(
  storedKey: string,
  envKey: string,
): MapplsConnectionInfo {
  const active = storedKey.trim() || envKey.trim();
  const keySource = storedKey.trim()
    ? 'local-settings'
    : envKey.trim()
      ? 'env'
      : 'none';
  const maskedKey =
    active.length > 10
      ? `${active.slice(0, 7)}••••${active.slice(-4)}`
      : active
        ? 'mpk_••••'
        : '';

  return {
    hasKey: Boolean(active),
    isValidFormat: isValidMapplsPublishableKey(active),
    keySource,
    baseUrl: getMapplsBaseUrl(),
    maskedKey,
  };
}

let cachedClient: { key: string; baseUrl: string; client: MapplsClient } | null = null;

/** Lazily instantiate the official @mapplsworld/sdk MapplsClient using the configured mpk_ key. */
export function getMapplsClient(overrideKey?: string): MapplsClient | null {
  const apiKey = (overrideKey ?? getEffectiveMapplsKey()).trim();
  if (!isValidMapplsPublishableKey(apiKey)) return null;
  const baseUrl = getMapplsBaseUrl();
  if (cachedClient && cachedClient.key === apiKey && cachedClient.baseUrl === baseUrl) {
    return cachedClient.client;
  }
  const client = new MapplsClient({ apiKey, baseUrl });
  cachedClient = { key: apiKey, baseUrl, client };
  return client;
}

/**
 * Search locations via official @mapplsworld/sdk `search.autosuggest` and `search.geocode`.
 * Returns an empty array with an honest message if the API key is missing or the request fails.
 */
export async function searchMapplsLocations(
  query: string,
  near?: LatLng,
  signal?: AbortSignal,
): Promise<{ results: SearchLocationResult[]; error?: string }> {
  const client = getMapplsClient();
  if (!client) {
    return {
      results: [],
      error: 'Mappls publishable key (mpk_...) is not configured. Showing built-in reference survey sites.',
    };
  }

  try {
    const geo = await client.search.geocode(
      { q: query, near, limit: 6 },
      { signal },
    );
    const items = geo.items ?? [];
    const results: SearchLocationResult[] = items
      .filter((item) => item.location && Number.isFinite(item.location.lat) && Number.isFinite(item.location.lng))
      .map((item) => ({
        id: item.id || `${item.location.lat}-${item.location.lng}`,
        name: item.name || query,
        subtitle:
          item.address?.where ||
          item.address?.formatted ||
          `${item.location.lat.toFixed(4)}, ${item.location.lng.toFixed(4)}`,
        location: { lat: item.location.lat, lng: item.location.lng },
        source: 'mappls-live',
      }));
    return { results };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Mappls World search API.';
    return {
      results: [],
      error: `Mappls API search failed (${message}). Check key origin restrictions or select a built-in survey site.`,
    };
  }
}

/** Query live elevation from @mapplsworld/sdk `maps.elevation` where supported by key. */
export async function fetchMapplsElevation(
  points: LatLng[],
): Promise<Array<number | null> | null> {
  const client = getMapplsClient();
  if (!client || points.length === 0) return null;
  try {
    const res = await client.maps.elevation(points);
    return res.elevationsM ?? null;
  } catch {
    return null;
  }
}
