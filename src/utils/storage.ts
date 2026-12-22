import type { Mission, SafetyCheckItem, SafetyConditions } from '../types/survey';

const KEYS = {
  missions: 'dsp_missions_v1',
  activeMissionId: 'dsp_active_mission_v1',
  mapplsKey: 'dsp_mappls_publishable_key_v1',
  mapplsBaseUrl: 'dsp_mappls_base_url_v1',
  safetyItems: 'dsp_safety_items_v1',
  safetyConditions: 'dsp_safety_conditions_v1',
  lowEndMode: 'dsp_low_end_3d_v1',
};

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadMissions(fallback: Mission[]): Mission[] {
  return loadJson<Mission[]>(KEYS.missions, fallback);
}

export function saveMissions(missions: Mission[]): void {
  saveJson(KEYS.missions, missions);
}

export function loadActiveMissionId(fallback: string): string {
  try {
    return window.localStorage.getItem(KEYS.activeMissionId) || fallback;
  } catch {
    return fallback;
  }
}

export function saveActiveMissionId(id: string): void {
  try {
    window.localStorage.setItem(KEYS.activeMissionId, id);
  } catch {
    // ignore
  }
}

export function loadSafetyItems(fallback: SafetyCheckItem[]): SafetyCheckItem[] {
  return loadJson<SafetyCheckItem[]>(KEYS.safetyItems, fallback);
}

export function saveSafetyItems(items: SafetyCheckItem[]): void {
  saveJson(KEYS.safetyItems, items);
}

export function loadSafetyConditions(fallback: SafetyConditions): SafetyConditions {
  return loadJson<SafetyConditions>(KEYS.safetyConditions, fallback);
}

export function saveSafetyConditions(cond: SafetyConditions): void {
  saveJson(KEYS.safetyConditions, cond);
}

export function loadLowEndMode(): boolean {
  try {
    return window.localStorage.getItem(KEYS.lowEndMode) === 'true';
  } catch {
    return false;
  }
}

export function saveLowEndMode(enabled: boolean): void {
  try {
    window.localStorage.setItem(KEYS.lowEndMode, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function getEnvMapplsKey(): string {
  const envVal = (import.meta.env?.VITE_MAPPLS_API_KEY as string | undefined)?.trim() ?? '';
  if (!envVal || envVal === 'mpk_your_publishable_key_here') return '';
  return envVal;
}

export function loadStoredMapplsKey(): string {
  try {
    return (window.localStorage.getItem(KEYS.mapplsKey) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveStoredMapplsKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(KEYS.mapplsKey);
    } else {
      window.localStorage.setItem(KEYS.mapplsKey, trimmed);
    }
  } catch {
    // ignore
  }
}

export function getEffectiveMapplsKey(): string {
  return loadStoredMapplsKey() || getEnvMapplsKey();
}

export function isValidMapplsPublishableKey(key: string): boolean {
  const trimmed = key.trim();
  return /^mpk_[A-Za-z0-9_-]{8,}$/.test(trimmed);
}

export function getMapplsBaseUrl(): string {
  const stored = (() => {
    try {
      return window.localStorage.getItem(KEYS.mapplsBaseUrl)?.trim() ?? '';
    } catch {
      return '';
    }
  })();
  const envBase = (import.meta.env?.VITE_MAPPLS_BASE_URL as string | undefined)?.trim() ?? '';
  return stored || envBase || 'https://api.mappls.world';
}

export function saveMapplsBaseUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      window.localStorage.removeItem(KEYS.mapplsBaseUrl);
    } else {
      window.localStorage.setItem(KEYS.mapplsBaseUrl, trimmed);
    }
  } catch {
    // ignore
  }
}
