import { useState } from 'react';
import type { GraphStop } from './TripGraphView';

type Item = { id: string; label: string; x: number; y: number; height: number; selected?: boolean; expanded?: boolean; action: () => void };
export function TripGraphCanvas({ nodes, selectedStopId, onSelectStop, options, optionId, onSelectOption, collapsed, onToggle, onSelectLeg, selectedLegId }: { nodes: GraphStop[]; edges: { source: string; target: string; relation?: string }[]; selectedStopId: string; onSelectStop: (id: string, day: number) => void; options: { optionId: string; title: string }[]; optionId: string; onSelectOption: (id: string) => void; collapsed: string[]; onToggle: (id: string) => void; onSelectLeg: (node: GraphStop) => void; selectedLegId: string }) {
  const [zoom, setZoom] = useState(1);
  const items: Item[] = [], lines: [string, string][] = [];
  const choices = [{ optionId: '', title: 'Lịch trình hiện tại' }, ...options];
  choices.forEach((o, i) => items.push({ id: `option:${o.optionId}`, label: o.title, x: 24, y: 24 + i * 120, height: 100, selected: o.optionId === optionId, action: () => onSelectOption(o.optionId) }));
  let cursor = 24;
  nodes.filter(n => n.type === 'day').forEach(day => {
    const number = Number(day.id.split(':')[1]);
    const stops = nodes.filter(n => n.type === 'stop' && n.dayNumber === number).sort((a,b) => (a.order || 0) - (b.order || 0));
    const closed = collapsed.includes(day.id);
    const active = stops.some(n => n.stopId === selectedStopId);
    items.push({ id: day.id, label: `${day.label}${closed && active ? ' · có điểm đang chọn' : ''}`, x: 274, y: cursor, height: 100, expanded: !closed, action: () => onToggle(day.id) });
    lines.push([`option:${optionId}`, day.id]);
    let previous = day.id;
    if (!closed) stops.forEach((stop, index) => {
      if (index > 0 || stop.travel) {
        const id = `leg:${stop.id}`;
        items.push({ id, selected: selectedLegId === stop.id, label: `Chặng đến điểm ${stop.order}: ${stop.travel?.travelTimeKnown ? `${stop.travel.travelDurationMinutes} phút` : 'chưa rõ thời gian'}`, x: 524, y: cursor, height: 64, action: () => onSelectLeg(stop) });
        lines.push([previous, id]); previous = id; cursor += 88;
      }
      items.push({ id: stop.id, label: `${stop.order}. ${stop.label}`, x: 524, y: cursor, height: 100, selected: stop.stopId === selectedStopId, action: () => stop.stopId && onSelectStop(stop.stopId, number) });
      lines.push([previous, stop.id]); previous = stop.id; cursor += 132;
    });
    cursor += closed || !stops.length ? 132 : 48;
  });
  const height = Math.max(220, cursor, choices.length * 120 + 48);
  return <div className="mt-3 hidden overflow-hidden rounded-lg border border-slate-300 md:block">
    <div className="flex items-center gap-3 p-2 text-sm"><span>Sơ đồ phương án · chọn nút để khám phá</span><button type="button" aria-label="Thu nhỏ sơ đồ" className="min-h-11 px-3" onClick={() => setZoom(v => Math.max(.5, v - .25))}>−</button><span>{Math.round(zoom * 100)}%</span><button type="button" aria-label="Phóng to sơ đồ" className="min-h-11 px-3" onClick={() => setZoom(v => Math.min(1.5, v + .25))}>+</button></div>
    <div className="max-h-[480px] overflow-auto"><div style={{ width: 768 * zoom, height: height * zoom }}><div style={{ position: 'relative', width: 768, height, backgroundColor: '#fffdf7', backgroundImage: 'linear-gradient(#cbd5e180 1px, transparent 1px), linear-gradient(90deg, #cbd5e180 1px, transparent 1px)', backgroundSize: '24px 24px', transform: `scale(${zoom})`, transformOrigin: 'top left' }}>
      <svg width="768" height={height} className="pointer-events-none absolute inset-0" aria-hidden="true"><defs><marker id="trip-graph-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" /></marker></defs>{lines.map(([aId, bId], i) => { const a = items.find(n => n.id === aId), b = items.find(n => n.id === bId); if (!a || !b) return null; const sameColumn = a.x === b.x; const startY = a.y + a.height / 2, endY = b.y + b.height / 2; const bus = a.x + 220; const path = sameColumn ? `M ${a.x + 95} ${a.y + a.height} V ${b.y - 5}` : `M ${a.x + 190} ${startY} H ${bus} V ${endY} H ${b.x - 5}`; return <path key={i} d={path} stroke="#64748b" strokeWidth="1.5" fill="none" markerEnd="url(#trip-graph-arrow)" />; })}</svg>
      {items.map(item => <button key={item.id} title={item.label} type="button" aria-pressed={item.expanded === undefined ? Boolean(item.selected) : undefined} aria-expanded={item.expanded} onClick={item.action} style={{ position: 'absolute', left: item.x, top: item.y, width: 190, height: item.height }} className={`overflow-hidden break-words rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-teal-700 ${item.selected ? 'border-teal-700 bg-teal-100 font-semibold' : 'border-slate-300 bg-white'}`}><span className="line-clamp-3">{item.expanded === undefined ? '' : item.expanded ? 'Thu gọn: ' : 'Mở: '}{item.label}</span></button>)}
    </div></div></div>
  </div>;
}
