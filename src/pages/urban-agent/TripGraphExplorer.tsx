import { useEffect, useRef, useState } from 'react';
import { apiClient, ApiClientError } from '../../utils/apiClient';
import { TripGraphView, type GraphStop } from './TripGraphView';
import { TripOptions } from './TripOptions';
import { TripPoiMedia } from './TripPoiMedia';

type GraphNode = GraphStop & { id: string; type: string; label: string; stopId?: string | null; poiId?: string | null; dayNumber?: number; order?: number; reason?: string | null; warnings?: string[]; travel?: { distanceMeters?: number | null; travelDurationMinutes?: number | null; distanceKnown?: boolean; travelTimeKnown?: boolean; calculationSource?: string } | null };
type Graph = { options: { optionId: string; title: string }[]; transport: string; cityId: string; option?: { optionId: string; title: string } | null; aiProvider?: 'gemini' | 'openai'; nodes: GraphNode[]; edges: { source: string; target: string; relation?: string }[]; needsReplan: boolean; truncated: boolean; updatedAt: string | null };
type Explanation = { answer: string; evidence: { id: string; text?: string; label?: string; source?: string; sourceUrl?: string; attribution?: string; observedAt?: string | null; kind?: string }[]; limitations: string[] };

export function TripGraphExplorer({ tripId, selectedStopId, onSelectStop, dirty, onApplied }: { tripId: string; selectedStopId: string; onSelectStop: (stopId: string, day: number) => void; dirty: boolean; onApplied: (trip: unknown) => void }) {
  const [open, setOpen] = useState(false);
  const [graph, setGraph] = useState<Graph | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [explainError, setExplainError] = useState('');
  const [explaining, setExplaining] = useState(false);
  const [question, setQuestion] = useState('');
  const [optionId, setOptionId] = useState('');
  const [optionStopId, setOptionStopId] = useState('');
  const activeStopId = optionId ? optionStopId : selectedStopId;
  const showingCurrentGraph = graph && (graph.option?.optionId || '') === optionId;
  const selectOption = (id: string) => { if (id === optionId) return; explanationRequest.current += 1; setExplanation(null); setExplainError(''); setExplaining(false); setLoading(true); setError(''); setOptionStopId(''); setOptionId(id); };
  const selectStop = (id: string, day: number) => { if (optionId) setOptionStopId(id); else onSelectStop(id, day); };
  const [mediaOpen, setMediaOpen] = useState(false);
  const [useAI, setUseAI] = useState(false);
  const explanationRequest = useRef(0);
  async function explain(input: { stopId?: string; question?: string; useAI?: boolean; optionId?: string }) {
    const requestId = ++explanationRequest.current;
    setExplaining(true); setExplainError(''); setExplanation(null);
    try {
      const result = await apiClient.post(`/api/v2/trips/${encodeURIComponent(tripId)}/explain`, input, { timeoutMs: input.useAI ? 45000 : 20000 });
      if (explanationRequest.current === requestId) setExplanation(result.data.explanation);
    } catch (err) {
      if (explanationRequest.current === requestId) {
        const messages: Record<string,string> = {
          MODEL_RATE_LIMIT: 'AI đã chạm giới hạn lượt gọi hoặc hạn mức. Hãy đợi rồi thử lại.',
          MODEL_TIMEOUT: 'BE kết nối tới AI quá lâu. Kiểm tra mạng rồi thử lại; bạn vẫn có thể xem lý do đã lưu.',
          MODEL_NOT_CONFIGURED: 'BE chưa cấu hình đầy đủ model và API key.',
          AI_NOT_CONFIGURED: 'Tính năng giải thích AI chưa được bật trên BE.',
          MODEL_ACCESS_DENIED: 'API key chưa có quyền gọi dịch vụ AI. Kiểm tra cấu hình BE.',
          MODEL_NOT_FOUND: 'Model được cấu hình trên BE không tồn tại hoặc chưa khả dụng với API key này.',
          MODEL_REQUEST_REJECTED: 'Dịch vụ AI từ chối cấu hình yêu cầu. Cần kiểm tra cấu hình BE.',
          MODEL_UNAVAILABLE: 'BE chưa kết nối được dịch vụ AI hoặc dịch vụ đang tạm lỗi. Hãy thử lại sau.',
          MODEL_INCOMPLETE: 'AI chưa trả lời hoàn chỉnh. Hãy thử câu hỏi ngắn hơn.',
        };
        setExplainError(err instanceof ApiClientError ? messages[err.code || ''] || 'Chưa giải thích được lúc này. Hãy thử lại.' : 'Không kết nối được BE. Hãy kiểm tra máy chủ.');
      }
    }
    finally { if (explanationRequest.current === requestId) setExplaining(false); }
  }
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    apiClient.get(`/api/v2/trips/${encodeURIComponent(tripId)}/graph${optionId ? `?optionId=${encodeURIComponent(optionId)}` : ''}`, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setGraph(result.data.graph); })
      .catch(() => { if (!controller.signal.aborted) setError('Không tải được quan hệ chuyến đi. Hãy thử lại hoặc kiểm tra tính năng đã được bật.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, tripId, optionId]);
  return <section className="mt-4 min-w-0 max-w-full overflow-hidden border-t border-slate-200 pt-4" aria-label="Khám phá quan hệ chuyến đi">
    <button type="button" onClick={() => { if (!open) { setLoading(true); setError(''); setGraph(null); } setOpen(!open); }} aria-expanded={open} className="rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">{open ? 'Đóng quan hệ chuyến đi' : 'Khám phá quan hệ chuyến đi'}</button>
    {open && <div className="mt-3 text-sm text-slate-700" aria-live="polite">
      {loading && <p>Đang tải chuyến đi đã lưu…</p>}
      {error && <p role="alert">{error} {optionId && <button type="button" className="text-teal-800 underline" onClick={() => { setLoading(true); setError(''); setOptionId(''); }}>Quay về lịch trình hiện tại</button>}</p>}
      {showingCurrentGraph && graph && <><p>Đây là bản đã lưu{graph.updatedAt ? ` · cập nhật ${new Date(graph.updatedAt).toLocaleString('vi-VN')}` : ''}. Các thay đổi chưa lưu không xuất hiện ở đây.</p>
        {graph.needsReplan && <p className="mt-2 text-amber-800">Lịch trình cần được tính lại; thông tin chặng có thể đã cũ.</p>}
        {graph.option && <p className="mt-2 text-amber-800">Đang xem bản chụp “{graph.option.title}”. Bản đồ phương án bên dưới hiển thị bản đang xem; lịch trình bên trên chỉ đổi khi bạn áp dụng.</p>}
      </>}
      {graph && (
        <TripGraphView
          nodes={graph.nodes} edges={graph.edges}
          selectedStopId={activeStopId} onSelectStop={selectStop}
          options={graph.options || []} optionId={optionId} onSelectOption={selectOption}
          transport={graph.transport || 'car'}
          message={showingCurrentGraph ? undefined : error || 'Đang tải sơ đồ phương án…'}
        />
      )}
      {showingCurrentGraph && graph && <>
        {(() => { const stop = graph.nodes.find(n => n.stopId === activeStopId); if (!stop) return null; const address = stop.poi?.address; const addressText = typeof address === 'string' ? address : address && typeof address === 'object' ? String(('current' in address && address.current) || ('raw' in address && address.raw) || '') : ''; return <section className="mt-3" aria-label="Chi tiết điểm đang chọn"><h4 className="font-semibold">{stop.label}</h4>{(stop.poi?.category || addressText) && <p>{[stop.poi?.category, addressText].filter(Boolean).join(' · ')}</p>}{stop.arrivalTime && stop.departureTime && <p>{stop.arrivalTime} – {stop.departureTime}</p>}</section>; })()}
        {graph.nodes.find(node => node.stopId && node.stopId === activeStopId) && <button type="button" disabled={explaining} className="mt-3 text-teal-800 underline disabled:opacity-50" onClick={() => void explain({ stopId: activeStopId, ...(optionId ? { optionId } : {}) })}>Xem lý do của điểm đang chọn</button>}
        {activeStopId && (() => { const leg = graph.nodes.find(node => node.stopId === activeStopId)?.travel; if (!leg) return null; return <p className="mt-2 text-xs text-slate-600">Chặng trước điểm này: {leg.travelTimeKnown && typeof leg.travelDurationMinutes === 'number' ? `${leg.travelDurationMinutes} phút` : 'chưa rõ thời gian'} · {leg.distanceKnown && typeof leg.distanceMeters === 'number' ? `${(leg.distanceMeters / 1000).toFixed(1)} km` : 'chưa rõ khoảng cách'} (ước tính từ bản lưu; không xác nhận giao thông hiện tại).</p>; })()}
        {graph.nodes.some(node => node.stopId === activeStopId) && <details className="mt-3" onToggle={event => setMediaOpen(event.currentTarget.open)}><summary className="cursor-pointer text-teal-800">Ảnh địa điểm</summary>{mediaOpen && <TripPoiMedia key={`${graph.cityId}:${activeStopId}`} poiId={graph.nodes.find(node => node.stopId === activeStopId)?.poiId || activeStopId} cityId={graph.cityId} tripId={tripId} stopId={activeStopId} optionId={optionId} />}</details>}
        {graph.option && <p className="mt-3 text-xs text-slate-600">Câu hỏi bên dưới sử dụng bản chụp phương án đang xem.</p>}
        <details className="mt-4 border-t border-slate-200 pt-3"><summary className="cursor-pointer font-semibold">Hỏi về hành trình</summary><form className="mt-3" onSubmit={event => { event.preventDefault(); if (question.trim()) void explain({ question, useAI, ...(optionId ? { optionId } : {}) }); }}><label htmlFor="trip-graph-question" className="font-semibold text-slate-900">Hỏi về {graph.option ? 'phương án đang xem' : 'chuyến đi đã lưu'}</label><p className="mt-1 text-xs text-slate-600">Không dùng AI: hỗ trợ đếm điểm dừng. Chọn một điểm để xem lý do đã lưu.</p><div className="mt-2 flex gap-2"><input id="trip-graph-question" value={question} onChange={event => setQuestion(event.target.value)} maxLength={500} placeholder="Có bao nhiêu điểm dừng?" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" /><button type="submit" disabled={explaining || !question.trim()} className="rounded-lg bg-teal-800 px-4 py-2 font-semibold text-white disabled:opacity-50">Hỏi</button></div><label className="mt-2 flex items-start gap-2 text-xs"><input type="checkbox" checked={useAI} onChange={event => setUseAI(event.target.checked)} />Dùng AI ({graph.aiProvider === 'gemini' ? 'Gemini' : 'OpenAI'}) và tra cứu Wikidata. Chỉ bật khi đồng ý gửi dữ liệu theo mô tả dưới đây.</label><details className="mt-2 text-xs text-slate-600"><summary className="cursor-pointer">Dữ liệu gửi đi</summary><p>Gửi câu hỏi, tên, tối đa 20 lý do và nguồn/cảnh báo điểm dừng, tối đa 20 chặng, tổng tuyến và thông tin phương án đang xem tới {graph.aiProvider === 'gemini' ? 'Google Gemini' : 'OpenAI'} để tổng hợp và kiểm tra bằng chứng của câu trả lời. Hệ thống gửi tối đa hai tên điểm tới Wikidata để tìm nguồn công khai; tọa độ được đối chiếu nội bộ, không gửi tới Wikidata.</p></details></form>
        {explaining && <p className="mt-3">Đang tìm thông tin đã lưu…</p>}{explainError && <p className="mt-3" role="alert">{explainError}</p>}{explanation && <div className="mt-3 rounded-xl bg-slate-50 p-3"><p className="font-semibold">{explanation.answer}</p>{explanation.evidence.map((item, index) => item.text && <details key={item.id} className="mt-2"><summary className="cursor-pointer text-teal-800">Nguồn {index + 1}: {item.label || 'Bản lưu chuyến đi'}</summary><p className="mt-1 break-words">{item.text}</p><p className="mt-1 text-xs text-slate-600">{item.source === 'wikidata_poi' ? 'Địa điểm đối chiếu với Wikidata (CC0)' : item.source === 'wikidata_city' ? 'Bối cảnh thành phố từ Wikidata (CC0)' : item.source === 'osrm_route_snapshot' ? 'Tuyến OSRM trong bản lưu' : item.source === 'saved_poi_snapshot' ? 'Thông tin địa điểm trong bản lưu' : item.source === 'saved_option_snapshot' ? 'Bản lưu phương án' : 'Bản lưu lịch trình'}{item.observedAt ? ` · ${new Date(item.observedAt).toLocaleString('vi-VN')}` : ' · Chưa rõ thời điểm'}</p>{item.sourceUrl === 'https://www.openstreetmap.org/copyright' && <a className="mt-1 block text-xs text-teal-800 underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">{item.attribution || 'OpenStreetMap contributors'}</a>}{item.sourceUrl && /^https:\/\/www\.wikidata\.org\/wiki\/Q[1-9]\d{0,11}$/.test(item.sourceUrl) && <a className="mt-1 block text-xs text-teal-800 underline" href={item.sourceUrl} target="_blank" rel="noreferrer">Wikidata · CC0</a>}</details>)}{explanation.limitations.map(item => <p key={item} className="mt-2 text-xs text-slate-600">{item}</p>)}</div>}
        </details>
        {!graph.nodes.some(n => n.type === 'stop') && <p className="mt-2">Chuyến đi chưa có điểm dừng.</p>}{graph.truncated && <p>Chỉ hiển thị 100 điểm dừng đầu tiên.</p>}<TripOptions tripId={tripId} selectedOptionId={optionId} dirty={dirty} onApplied={onApplied} onSelectOption={selectOption} /></>}
    </div>}
  </section>;
}
