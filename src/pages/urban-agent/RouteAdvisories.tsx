import { TriangleAlert } from 'lucide-react';
import type { TravelerRouteResult } from './travelerCapabilities';

const labels = {
  vi: { traffic: 'Ùn tắc ước tính', high: 'cao', moderate: 'vừa', low: 'thấp', roadRules: 'Biển báo cần lưu ý', signs: 'Đối chiếu biển báo thực tế.', more: 'Xem thêm' },
  en: { traffic: 'Estimated congestion', high: 'high', moderate: 'moderate', low: 'low', roadRules: 'Road signs to check', signs: 'Follow posted signs.', more: 'Show more' },
};

export function RouteAdvisories({ route, language = 'vi' }: { route?: TravelerRouteResult | null; language?: 'vi' | 'en' }) {
  const validation = route?.esValidation;
  if (!validation || route?.illustrative) return null;

  const copy = labels[language];
  const traffic = new Map<string, string>();
  const estimates = (validation.fuzzyInsights || []).filter(item => item.road?.trim() && (item.level || Number.isFinite(item.score)));
  for (const item of estimates.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))) {
    const road = item.road?.trim();
    const score = item.score ?? 0;
    const level = item.level ?? (score > 70 ? 'cao' : score > 30 ? 'vừa' : 'thấp');
    if (!road || level === 'thấp') continue;
    const key = road.replace(/^đường\s+/i, '').toLocaleLowerCase('vi');
    if (!traffic.has(key)) traffic.set(key, `${road}: ${level === 'cao' ? copy.high : copy.moderate}`);
    if (traffic.size === 2) break;
  }

  const notices = new Set<string>();
  for (const warning of validation.warnings) {
    if (warning.type === 'TIME_RESTRICTION' && validation.roadRules) continue;
    const message = warning.message?.trim() || warning.law?.trim();
    if (message) notices.add(message);
  }
  for (const rule of validation.roadRules || []) {
    notices.add(`${rule.road}: ${rule.restriction} (${rule.hours.join(', ')})`);
  }
  const rules = [...notices];
  if (!estimates.length && !rules.length) return null;

  return (
    <div className="space-y-2 text-sm">
      {rules.length > 0 && (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
          <h3 className="flex items-center gap-2 font-semibold"><TriangleAlert size={16} aria-hidden="true" />{copy.roadRules}</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {rules.slice(0, 2).map(rule => <li key={rule}>{rule}</li>)}
          </ul>
          {rules.length > 2 && (
            <details className="mt-1">
              <summary className="cursor-pointer font-medium">{copy.more} ({rules.length - 2})</summary>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {rules.slice(2).map(rule => <li key={rule}>{rule}</li>)}
              </ul>
            </details>
          )}
          <p className="mt-1 text-xs">{copy.signs}</p>
        </section>
      )}
      {estimates.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-3 text-slate-800">
          <h3 className="font-semibold">{copy.traffic}{!traffic.size && ` · ${copy.low}`}</h3>
          {traffic.size > 0 && <p className="mt-1">{[...traffic.values()].join(' · ')}</p>}
        </section>
      )}
    </div>
  );
}
