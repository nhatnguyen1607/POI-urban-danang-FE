import { useEffect, useRef, useState } from 'react';
import { apiClient, ApiClientError } from '../../utils/apiClient';

type Option = { optionId: string; title: string; createdAt: string; needsReplan: boolean; preview: { stops?: unknown[]; optimization?: { method?: string; originalMeters: number; proposedMeters: number; improvedDays: number; skippedDays: number[] }; routeSummary?: { totalDistanceKm?: number | null; totalTravelMinutes?: number | null; status?: string } } };
type Assessment = { canApply: boolean; reviewToken: string; days: { dayNumber: number; status: string }[]; legs: { toStopId: string; dayNumber: number; distanceMeters: number | null; durationMinutes: number | null; source: string }[]; schedule: { stopId: string; label: string; dayNumber: number; arrivalTime: string | null; departureTime: string | null }[]; warnings: string[]; limitations: string[] };
const numberOrUnknown = (value: number | null | undefined, unit: string) => typeof value === 'number' && Number.isFinite(value) ? `${value} ${unit}` : 'Chưa biết';

export function TripOptions({ tripId, selectedOptionId, onSelectOption, dirty, onApplied }: { tripId: string; selectedOptionId: string; onSelectOption: (id: string) => void; dirty: boolean; onApplied: (trip: unknown) => void }) {
  const [options, setOptions] = useState<Option[]>([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const feedbackRef = useRef<HTMLDivElement>(null);
  const [optimizing, setOptimizing] = useState<'distance' | 'road' | null>(null);
  const [resultId, setResultId] = useState('');
  useEffect(() => { if (notice || error) feedbackRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [notice, error]);
  const [saving, setSaving] = useState(false);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [assessing, setAssessing] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [startAtFirstStop, setStartAtFirstStop] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get(`/api/v2/trips/${encodeURIComponent(tripId)}/options`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setOptions(result.data.options); })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được các phương án.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [tripId]);
  async function save() {
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiClient.post(`/api/v2/trips/${encodeURIComponent(tripId)}/options`, { title: title.trim() });
      setOptions(current => [result.data.option, ...current].slice(0, 20)); setTitle('');
    } catch { setError('Không lưu được phương án. Hãy lưu lịch trình có điểm dừng và thử lại.'); }
    finally { setSaving(false); }
  }
  async function optimize() {
    if (saving || assessing || loading) return;
    if (dirty) { setError('Lưu và tính lại lịch trình trước khi tối ưu.'); return; }
    setOptimizing('distance'); setResultId('');
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiClient.post(`/api/v2/trips/${encodeURIComponent(tripId)}/options/optimize`, {});
      if (!result.data.option) { setNotice(result.data.message || 'Chưa tìm được phương án tốt hơn.'); return; }
      setOptions(current => [result.data.option, ...current].slice(0, 20));
      setResultId(result.data.option.optionId);
      setNotice('Đã tạo phương án mới. Chọn Xem kết quả để kiểm tra trên sơ đồ và bản đồ trước khi áp dụng.');
    } catch (err) {
      setError(err instanceof ApiClientError && err.code === 'NO_IMPROVEMENT' ? 'Chưa tìm được thứ tự ngắn hơn với tọa độ hiện có; mỗi ngày cần từ 3 đến 8 điểm có tọa độ.' : err instanceof ApiClientError && err.code === 'TRIP_NOT_READY' ? 'Hãy lưu và tính lại lịch trình trước khi tạo phương án.' : 'Không thể tạo phương án. Hãy thử lại.');
    } finally { setSaving(false); setOptimizing(null); }
  }
  async function assess() {
    if (!selectedOptionId) return;
    setAssessing(true); setAssessment(null); setAcknowledged(false); setError('');
    try {
      const result = await apiClient.post(`/api/v2/trips/${encodeURIComponent(tripId)}/options/${encodeURIComponent(selectedOptionId)}/assess`, { startAtFirstStop }, { timeoutMs: 90000 });
      setAssessment(result.data.assessment);
    } catch (err) { setError(err instanceof ApiClientError && err.code === 'TRIP_CHANGED' ? 'Lịch trình đã thay đổi sau khi lưu phương án; hãy tạo lại phương án.' : err instanceof ApiClientError && err.code === 'ROUTE_UNAVAILABLE' ? 'Không kết nối được dịch vụ tuyến đường bộ; chưa thể kiểm tra phương án.' : 'Không đủ dữ liệu hoặc phương tiện chưa được hỗ trợ để kiểm tra phương án.'); }
    finally { setAssessing(false); }
  }
  async function apply() {
    if (!assessment?.canApply || !acknowledged || dirty) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiClient.post(`/api/v2/trips/${encodeURIComponent(tripId)}/options/${encodeURIComponent(selectedOptionId)}/apply`, { reviewToken: assessment.reviewToken, acknowledgeUnknownHours: true, startAtFirstStop }, { timeoutMs: 90000 });
      onApplied(result.data.trip);
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : null;
      setAssessment(null); setAcknowledged(false);
      setError(code === 'OPTION_LIMIT' ? 'Đã đủ 20 phương án, không còn chỗ lưu bản sao trước khi áp dụng.' : code === 'TRIP_CHANGED' || code === 'ASSESSMENT_CHANGED' ? 'Lịch trình hoặc tuyến đã thay đổi; hãy tải lại và kiểm tra lại phương án.' : 'Không thể áp dụng phương án. Hãy kiểm tra lại tuyến và khung giờ.');
    } finally { setSaving(false); }
  }
  async function optimizeRoad() {
    if (saving || assessing || loading) return;
    if (dirty) { setError('Lưu và tính lại lịch trình trước khi tối ưu.'); return; }
    setOptimizing('road'); setResultId('');
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await apiClient.post(`/api/v2/trips/${encodeURIComponent(tripId)}/options/optimize-road`, {}, { timeoutMs: 90000 });
      if (!result.data.option) { setNotice(result.data.message || 'Chưa tìm được phương án tốt hơn.'); return; }
      setOptions(current => [result.data.option, ...current].slice(0, 20));
      setResultId(result.data.option.optionId);
      setNotice('Đã tạo phương án mới. Chọn Xem kết quả để kiểm tra trên sơ đồ và bản đồ trước khi áp dụng.');
    } catch (err) {
      const code = err instanceof ApiClientError ? err.code : null;
      setError(code === 'NO_IMPROVEMENT' ? 'Không tìm được thứ tự đường bộ nhanh hơn với dữ liệu hiện có.' : code === 'WINDOW_CONFLICT' ? 'Không có thứ tự nào phù hợp khung giờ với các điểm và thời lượng hiện có.' : code === 'ROUTE_UNAVAILABLE' ? 'Không kết nối được dịch vụ tuyến đường bộ.' : 'Không thể tạo phương án đường bộ. Kiểm tra phương tiện, tọa độ và thời lượng các điểm.');
    } finally { setSaving(false); setOptimizing(null); }
  }
  return <section className="mt-5 border-t border-slate-200 pt-4"><h3 className="font-semibold text-slate-950">Phương án hành trình</h3>
    <form className="mt-3 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (title.trim()) void save(); }}><label htmlFor="trip-option-title" className="sr-only">Tên phương án</label><input id="trip-option-title" maxLength={120} value={title} onChange={event => setTitle(event.target.value)} placeholder="Tên phương án" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" /><button type="submit" disabled={saving || !title.trim()} className="rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white disabled:opacity-50">{saving && !optimizing ? 'Đang lưu…' : 'Lưu phương án'}</button></form>
    <button type="button" disabled={saving || assessing || loading || dirty} onClick={() => void optimize()} className="mt-3 rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50" aria-busy={optimizing === 'distance'}>{optimizing === 'distance' ? 'Đang tìm thứ tự ngắn hơn…' : 'Tối ưu khoảng cách'}</button><details className="mt-1 text-xs text-slate-600"><summary className="cursor-pointer">Cách tính khoảng cách</summary><p>Giữ các điểm trong từng ngày; ngày đầu có thể đổi điểm đầu nếu đã có vị trí xuất phát. So sánh theo đường chim bay, chưa phải đường đi thực tế. Cần kiểm tra lại lịch trình trước khi sử dụng.</p></details>
    <button type="button" disabled={saving || assessing || loading || dirty} onClick={() => void optimizeRoad()} className="mt-3 rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50" aria-busy={optimizing === 'road'}>{optimizing === 'road' ? 'Đang tính tuyến OSRM…' : 'Tối ưu đường bộ'}</button><details className="mt-1 text-xs text-slate-600"><summary className="cursor-pointer">Dữ liệu gửi OSRM và giới hạn</summary><p>Gửi tọa độ các điểm đến OSRM để tính thời gian lái xe, giữ điểm trong từng ngày. Khung giờ chỉ được xét khi có điểm xuất phát và giờ hợp lệ; giờ mở cửa và giao thông thực tế chưa được xác minh.</p></details>
    <div ref={feedbackRef} className="mt-3" aria-live="polite" aria-atomic="true">
      {optimizing && <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">{optimizing === 'road' ? 'Đang so sánh thứ tự các điểm qua OSRM. Việc này có thể mất vài chục giây.' : 'Đang so sánh khoảng cách giữa các thứ tự điểm dừng…'}</p>}
      {notice && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950"><p>{notice}</p>{resultId && <button type="button" className="mt-2 min-h-11 rounded-lg bg-teal-800 px-3 py-2 font-semibold text-white" onClick={() => onSelectOption(resultId)}>Xem kết quả</button>}</div>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </div>
    {selectedOptionId && <div className="mt-3"><label className="mb-2 flex items-start gap-2 text-xs"><input type="checkbox" disabled={assessing || saving} checked={startAtFirstStop} onChange={event => { setStartAtFirstStop(event.target.checked); setAssessment(null); setAcknowledged(false); }} />Với ngày chưa có điểm xuất phát, tôi bắt đầu tại điểm dừng đầu tiên; đường đi tới điểm đó chưa được tính.</label><button type="button" disabled={assessing || saving} onClick={() => void assess()} className="rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 disabled:opacity-50">{assessing ? 'Đang kiểm tra tuyến…' : 'Kiểm tra tuyến và khung giờ qua OSRM'}</button>{assessment && <div className="mt-2 text-sm"><p>Đã tính {assessment.legs.filter(leg => leg.source === 'osrm-driving').length} chặng đường bộ tham khảo.</p>{assessment.days.map(day => <div key={day.dayNumber}><p>Ngày {day.dayNumber}: {day.status === 'within_window' ? 'nằm trong khung giờ theo ước tính' : day.status === 'window_conflict' ? 'vượt khung giờ' : 'chưa đủ dữ liệu để xác nhận khung giờ'}</p><ol className="ml-5 list-decimal text-xs text-slate-600">{assessment.schedule.filter(item => item.dayNumber === day.dayNumber).map(item => <li key={item.stopId}>{item.label}: {item.arrivalTime && item.departureTime ? `${item.arrivalTime}–${item.departureTime}` : 'Chưa xác định giờ đến và giờ rời đi'}</li>)}</ol></div>)}{assessment.warnings.map(warning => <p key={warning} className="mt-1 text-xs text-amber-800">{warning}</p>)}{assessment.limitations.map(item => <p key={item} className="mt-1 text-xs text-slate-600">{item}</p>)}</div>}</div>}
    {assessment?.canApply && <div className="mt-3"><label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} />Tôi hiểu giờ mở cửa, giao thông thực tế và hạn chế phương tiện chưa được xác minh.</label>{dirty && <p className="mt-1 text-xs text-amber-800">Hãy lưu hoặc tính lại các thay đổi trên lịch trình trước khi áp dụng.</p>}<button type="button" disabled={!acknowledged || dirty || saving} onClick={() => void apply()} className="mt-2 rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Đang áp dụng…' : 'Áp dụng phương án đã kiểm tra'}</button><p className="mt-1 text-xs text-slate-600">Hệ thống gửi lại tọa độ tới OSRM để kiểm tra tuyến và lưu một bản trước khi áp dụng.</p></div>}
    {dirty && <p className="mt-2 text-sm text-amber-800">Lưu và tính lại lịch trình trước khi tối ưu.</p>}
    {loading && <p className="mt-3 text-sm">Đang tải phương án…</p>}
    {!loading && !options.length && <p className="mt-3 text-sm text-slate-600">Chưa có phương án nào được lưu.</p>}
    {options.length > 0 && <div className="mt-3 overflow-x-auto"><button type="button" className="mb-2 text-teal-800 underline" onClick={() => onSelectOption('')} disabled={!selectedOptionId}>Xem lịch trình hiện tại</button><table className="w-full min-w-[500px] text-left text-sm"><thead><tr className="border-b border-slate-200"><th className="p-2">Phương án</th><th className="p-2">Điểm dừng</th><th className="p-2">Quãng đường</th><th className="p-2">Thời gian di chuyển</th></tr></thead><tbody>{options.map(option => <tr key={option.optionId} className="border-b border-slate-100"><td className="p-2 font-semibold"><button type="button" aria-pressed={selectedOptionId === option.optionId} onClick={() => onSelectOption(option.optionId)} className="text-teal-800 underline">{option.title}</button>{option.needsReplan && <span className="block text-xs font-normal text-amber-800">Cần tính lại</span>}{option.preview.optimization && <span className="block text-xs font-normal text-slate-600">{(option.preview.optimization.originalMeters / 1000).toFixed(1)} → {(option.preview.optimization.proposedMeters / 1000).toFixed(1)} km {option.preview.optimization.method === 'osrm-driving-duration' ? 'đường bộ ước tính' : 'đường chim bay'} trong các ngày đủ dữ liệu{option.preview.optimization.skippedDays.length ? `; bỏ qua ngày ${option.preview.optimization.skippedDays.join(', ')}` : ''}</span>}</td><td className="p-2">{option.preview.stops?.length ?? 'Chưa biết'}</td><td className="p-2">{numberOrUnknown(option.preview.routeSummary?.totalDistanceKm, 'km')}</td><td className="p-2">{numberOrUnknown(option.preview.routeSummary?.totalTravelMinutes, 'phút')}</td></tr>)}</tbody></table><p className="mt-2 text-xs text-slate-600">Số liệu lấy từ bản lưu của planner và có thể là ước tính; xem cảnh báo trong lịch trình trước khi sử dụng.</p></div>}
  </section>;
}
