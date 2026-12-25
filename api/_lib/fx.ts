import { fetchWithTimeout } from '../../src/lib/fetchTimeout.js';

// JPY -> TWD rate from Huca (rates are per 1 USD), mirroring /api/fx. Falls back
// to a rough static rate so a dead source degrades the figure instead of failing.
const HUCA_FX = 'https://huca.tw/api/fx_rates.php';
const UA = 'Mozilla/5.0 (compatible; PTCGTracker/1.0)';
const FALLBACK_JPY_TO_TWD = 0.2;

export async function jpyToTwd(): Promise<number> {
  try {
    const r = await fetchWithTimeout(HUCA_FX, { headers: { 'User-Agent': UA } });
    if (r.ok) {
      const rates = (await r.json()) as Record<string, number>;
      if (Number.isFinite(rates.JPY) && Number.isFinite(rates.TWD) && rates.JPY > 0) {
        return rates.TWD / rates.JPY;
      }
    }
  } catch {
    // keep fallback
  }
  return FALLBACK_JPY_TO_TWD;
}
