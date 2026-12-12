import { useState } from 'react';
import { ChevronDown, ChevronRight, Route } from 'lucide-react';
import { TripPreviewDayMap } from './TripPreviewDayMap';
import { TripGraphCanvas } from './TripGraphCanvas';

export type GraphStop = { id: string; type: string; label: string; stopId?: string | null; dayNumber?: number; order?: number; poi?: { name: string; location?: unknown; address?: unknown; category?: string }; arrivalTime?: string | null; departureTime?: string | null; travel?: { distanceMeters?: number | null; travelDurationMinutes?: number | null; distanceKnown?: boolean; travelTimeKnown?: boolean; calculationSource?: string } | null };
type Edge = { source: string; target: string; relation?: string };
export function TripGraphView({ nodes, edges, selectedStopId, onSelectStop, options, optionId, onSelectOption, transport, message }: { nodes: GraphStop[]; edges: Edge[]; selectedStopId: string; onSelectStop: (id: string, day: number) => void; options: { optionId: string; title: string }[]; optionId: string; onSelectOption: (id: string) => void; transport: string; message?: string }) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [mapVisible, setMapVisible] = useState(false);
  const [legId, setLegId] = useState('');
  const days = nodes.filter(n => n.type === 'day');
  const stops = nodes.filter(n => n.type === 'stop');
  const selected = stops.find(n => n.stopId === selectedStopId);
  const day = selected?.dayNumber || Number(days[0]?.id.split(':')[1]) || 1;
  const toggle = (id: string) => setCollapsed(current => current.includes(id) ? current.filter(v => v !== id) : [...current, id]);
  const select = (stop: GraphStop) => { setLegId(''); if (stop.stopId) onSelectStop(stop.stopId, stop.dayNumber || 1); };
  const selectedLeg = stops.find(n => n.id === legId);
  const travel = selectedLeg?.travel;
  const distance = travel?.distanceKnown && typeof travel.distanceMeters === 'number'
    ? `${(travel.distanceMeters / 1000).toFixed(1)} km`
    : 'chưa rõ khoảng cách';
  const duration = travel?.travelTimeKnown && typeof travel.travelDurationMinutes === 'number'
    ? `${travel.travelDurationMinutes} phút`
    : 'chưa rõ thời gian';
  const legDetail = selectedLeg
    ? `Chặng đến ${selectedLeg.label}: ${distance} · ${duration}. Nguồn: ${travel?.calculationSource || 'bản lưu planner'}. Số liệu ước tính, không xác nhận giao thông hiện tại.`
    : undefined;
  const selectOption = (id: string) => {
    if (id === optionId) return;
    setLegId('');
    onSelectOption(id);
  };
  const buttonClass = 'min-h-11 rounded-lg px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-teal-700';
  return <div className="mt-4 min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
    <button type="button" className={`${buttonClass} flex w-full items-center gap-2 bg-slate-900 font-semibold text-white`} aria-expanded={!collapsed.includes('trip')} onClick={() => toggle('trip')}>{collapsed.includes('trip') ? <ChevronRight size={18} /> : <ChevronDown size={18} />}{nodes.find(n => n.type === 'trip')?.label}</button>
    {collapsed.includes('trip') ? <p className="mt-2">Đã thu gọn chuyến đi{selected ? ` · đang chọn ${selected.label}` : ''}.</p> : <>
      <TripGraphCanvas
        nodes={nodes} message={message} legDetail={legDetail}
        selectedStopId={selectedStopId} selectedLegId={legId}
        options={options} optionId={optionId} onSelectOption={selectOption}
        collapsed={collapsed} onToggle={toggle}
        onSelectStop={(id, day) => { setLegId(''); onSelectStop(id, day); }}
        onSelectLeg={stop => { select(stop); setLegId(stop.id); }}
      />
      <div className={message ? "hidden" : "ml-2 border-l border-slate-300 pl-3 md:hidden"} aria-label="Các phương án trên đồ thị">
        {[{ optionId: '', title: 'Lịch trình hiện tại' }, ...options].map(option => <button key={option.optionId} type="button" aria-pressed={optionId === option.optionId} className={`${buttonClass} my-2 block w-full border ${optionId === option.optionId ? 'border-teal-700 bg-teal-100 font-semibold' : 'border-slate-300 bg-white'}`} onClick={() => selectOption(option.optionId)}>{option.title}{optionId === option.optionId ? ' · Đang xem' : ''}</button>)}
        {days.map(dayNode => { const number = Number(dayNode.id.split(':')[1]); const group = stops.filter(n => n.dayNumber === number); const closed = collapsed.includes(dayNode.id); return <div key={dayNode.id} className="mt-3">
          <button type="button" className={`${buttonClass} flex w-full items-center gap-2 font-semibold`} aria-expanded={!closed} onClick={() => toggle(dayNode.id)}>{closed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}{dayNode.label} · {group.length} điểm{closed && selected?.dayNumber === number ? ` · đang chọn ${selected.label}` : ''}</button>
          {!closed && <div className="ml-2 border-l border-slate-300 pl-3">{group.map(stop => <div key={stop.id}>
            {edges.some(e => e.relation === 'NEXT' && e.target === stop.id) && <button type="button" aria-pressed={legId === stop.id} className={`${buttonClass} flex w-full items-center gap-2 text-sm text-teal-800 underline`} onClick={() => { select(stop); setLegId(stop.id); }}><Route size={16} />Chặng đến {stop.label}</button>}
            <button type="button" aria-pressed={selectedStopId === stop.stopId} onClick={() => select(stop)} className={`${buttonClass} block w-full border ${selectedStopId === stop.stopId ? 'border-teal-700 bg-teal-100' : 'border-slate-300 bg-white'}`}><strong>{stop.order}. {stop.label}</strong><span className="block text-sm">{stop.arrivalTime || '--'} – {stop.departureTime || '--'}</span></button>
          </div>)}</div>}
        </div>; })}
      </div>
      {legDetail && !message && <p role="status" className="mt-3 break-words">{legDetail}</p>}
      {!message && <button type="button" aria-expanded={mapVisible} className={`${buttonClass} mt-3 text-teal-800 underline`} onClick={() => setMapVisible(v => !v)}>{mapVisible ? 'Ẩn bản đồ phương án' : 'Xem bản đồ phương án'}</button>}
      {!message && mapVisible && (collapsed.includes(`day:${day}`) ? <p>Ngày {day} đang thu gọn. Mở ngày để xem các điểm trên bản đồ.</p> : <TripPreviewDayMap key={optionId} dayStops={stops.filter(n => n.dayNumber === day && n.stopId).map(n => ({ stopId: n.stopId!, order: n.order || 1, dayNumber: n.dayNumber || 1, poi: n.poi, arrivalTime: n.arrivalTime, departureTime: n.departureTime }))} selectedStopId={selectedStopId} selectedLegStopId={selectedLeg?.stopId || undefined} onSelectLeg={id => { const node = stops.find(n => n.stopId === id); if (node) { select(node); setLegId(node.id); } }} authenticated transport={transport} isVisible onSelectStop={id => { const node = stops.find(n => n.stopId === id); if (node) select(node); }} />)}
    </>}
  </div>;
}
