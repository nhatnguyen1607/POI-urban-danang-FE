import { useEffect, useState } from 'react';
import { apiClient } from '../../utils/apiClient';
type Media = { id: string; url: string; sourceUrl: string; provider: string; license: string; attribution: string; capturedAt: string | null; licenseUrl?: string; verifiedAt?: string; changes?: string };
export function TripPoiMedia({ poiId, cityId, tripId, stopId, optionId }: { poiId: string; cityId: string; tripId?: string; stopId?: string; optionId?: string }) {
  const [media, setMedia] = useState<Media[] | null>(null);
  const [broken, setBroken] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get(tripId && stopId ? `/api/v2/trips/${encodeURIComponent(tripId)}/stops/${encodeURIComponent(stopId)}/media${optionId ? `?optionId=${encodeURIComponent(optionId)}` : ''}` : `/api/v2/pois/${encodeURIComponent(poiId)}/media?cityId=${encodeURIComponent(cityId)}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setMedia(result.data.media); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [poiId, cityId, tripId, stopId, optionId]);
  return <section className="mt-3" aria-label="Ảnh địa điểm"><h4 className="font-semibold">Ảnh địa điểm</h4>{failed ? <p>Không thể tải ảnh có nguồn.</p> : !media ? <p>Đang tải ảnh…</p> : media.length === 0 ? <p>Chưa có ảnh được xác minh.</p> : <div className="mt-2 flex flex-wrap gap-3">{media.map(item => <figure key={item.id} className="max-w-[240px]"><img referrerPolicy="no-referrer" onError={() => setBroken(current => [...current, item.id])} loading="lazy" src={item.url} alt="Ảnh địa điểm được xác minh" className={`rounded-lg ${broken.includes(item.id) ? 'hidden' : ''}`} />{broken.includes(item.id) && <p>Ảnh không tải được. Bạn có thể mở trang nguồn bên dưới.</p>}<figcaption className="mt-1 text-xs">{item.attribution} · <a className="underline" href={item.licenseUrl || item.sourceUrl} target="_blank" rel="noreferrer">{item.license}</a> · {item.changes} · Đối chiếu nguồn: {item.verifiedAt || 'chưa rõ'} · {item.capturedAt || 'Chưa rõ ngày chụp'} · <a className="underline" href={item.sourceUrl} target="_blank" rel="noopener noreferrer">Nguồn {item.provider}</a></figcaption></figure>)}</div>}</section>;
}
