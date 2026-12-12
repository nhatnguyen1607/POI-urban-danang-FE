import { useEffect, useId, useRef, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronRight, Focus, GitBranch, MapPin, Maximize2, Minus, Plus, Route, X } from 'lucide-react';
import type { GraphStop } from './TripGraphView';

const CANVAS_WIDTH = 728;
const NODE_WIDTH = 200;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;

type CanvasProps = {
  nodes: GraphStop[];
  selectedStopId: string;
  onSelectStop: (id: string, day: number) => void;
  options: { optionId: string; title: string }[];
  optionId: string;
  onSelectOption: (id: string) => void;
  collapsed: string[];
  onToggle: (id: string) => void;
  onSelectLeg: (node: GraphStop) => void;
  selectedLegId: string;
  message?: string;
  legDetail?: string;
};

type Item = {
  id: string;
  kind: 'option' | 'day' | 'leg' | 'stop';
  label: string;
  detail?: string;
  x: number;
  y: number;
  height: number;
  selected?: boolean;
  expanded?: boolean;
  action: () => void;
};

function buildCanvas({
  nodes, selectedStopId, onSelectStop, options, optionId, onSelectOption,
  collapsed, onToggle, onSelectLeg, selectedLegId,
}: CanvasProps) {
  const choices = [{ optionId: '', title: 'Lịch trình hiện tại' }, ...options];
  const items: Item[] = choices.map((choice, index) => ({
    id: `option:${choice.optionId}`, kind: 'option', label: choice.title,
    x: 24, y: 24 + index * 72, height: 56,
    selected: choice.optionId === optionId,
    action: () => onSelectOption(choice.optionId),
  }));
  const lines: [string, string][] = [];
  const stopsByDay = new Map<number, GraphStop[]>();
  for (const stop of nodes.filter(node => node.type === 'stop')) {
    const { dayNumber } = stop;
    if (dayNumber === undefined) continue;
    const siblings = stopsByDay.get(dayNumber);
    if (siblings) siblings.push(stop);
    else stopsByDay.set(dayNumber, [stop]);
  }
  let y = 24;

  for (const day of nodes.filter(node => node.type === 'day')) {
    const number = Number(day.id.split(':')[1]);
    const stops = (stopsByDay.get(number) || []).sort((a, b) => (a.order || 0) - (b.order || 0));
    const closed = collapsed.includes(day.id);
    const selectedInside = closed && stops.some(stop => stop.stopId === selectedStopId);
    items.push({
      id: day.id, kind: 'day', label: day.label,
      detail: selectedInside ? 'Có điểm đang chọn' : `${stops.length} điểm dừng`,
      x: 264, y, height: 56, expanded: !closed, action: () => onToggle(day.id),
    });
    lines.push([`option:${optionId}`, day.id]);

    if (closed || stops.length === 0) {
      y += 88;
      continue;
    }

    let previous = day.id;
    for (const [index, stop] of stops.entries()) {
      if (index > 0 || stop.travel) {
        const legId = `leg:${stop.id}`;
        const duration = stop.travel?.travelDurationMinutes;
        const durationLabel = stop.travel?.travelTimeKnown && typeof duration === 'number'
          ? `${duration} phút`
          : 'Chưa rõ thời gian';
        items.push({
          id: legId, kind: 'leg', label: `Chặng ${stop.order} · ${durationLabel}`,
          x: 504, y, height: 44, selected: selectedLegId === stop.id,
          action: () => onSelectLeg(stop),
        });
        lines.push([previous, legId]);
        previous = legId;
        y += 62;
      }
      items.push({
        id: stop.id, kind: 'stop', label: `${stop.order}. ${stop.label}`,
        detail: stop.arrivalTime && stop.departureTime ? `${stop.arrivalTime} – ${stop.departureTime}` : undefined,
        x: 504, y, height: 72, selected: Boolean(stop.stopId && stop.stopId === selectedStopId),
        action: () => { if (stop.stopId) onSelectStop(stop.stopId, number); },
      });
      lines.push([previous, stop.id]);
      previous = stop.id;
      y += 90;
    }
    y += 24;
  }
  return { items, lines, height: Math.max(160, y, choices.length * 72 + 32) };
}

function connectorPath(from: Item, to: Item) {
  if (from.x === to.x) {
    const center = from.x + NODE_WIDTH / 2;
    return `M ${center} ${from.y + from.height} V ${to.y - 4}`;
  }
  const startX = from.x + NODE_WIDTH;
  const startY = from.y + from.height / 2;
  const endX = to.x - 4;
  const endY = to.y + to.height / 2;
  if (startY === endY) return `M ${startX} ${startY} H ${endX}`;

  const bendX = (startX + endX) / 2;
  const direction = Math.sign(endY - startY);
  const radius = Math.min(10, (endX - startX) / 4, Math.abs(endY - startY) / 2);
  return `M ${startX} ${startY} H ${bendX - radius}
    Q ${bendX} ${startY} ${bendX} ${startY + direction * radius}
    V ${endY - direction * radius}
    Q ${bendX} ${endY} ${bendX + radius} ${endY} H ${endX}`;
}

const icons = { option: GitBranch, day: CalendarDays, leg: Route, stop: MapPin };
const toolbarButton = 'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ua-blue-700)] disabled:opacity-35 disabled:hover:bg-transparent';
const paper = 'bg-[#fffdf7] [background-image:linear-gradient(#dce8f2_1px,transparent_1px),linear-gradient(90deg,#dce8f2_1px,transparent_1px)] [background-size:24px_24px]';

function GraphPanel({ canvas, expanded = false, onExpand, message, legDetail }: {
  canvas: ReturnType<typeof buildCanvas>;
  expanded?: boolean;
  onExpand?: () => void;
  message?: string;
  legDetail?: string;
}) {
  const arrowId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [manualZoom, setManualZoom] = useState<number | null>(expanded ? null : 1);
  const { items, lines, height } = canvas;
  const fit = size.width && size.height ? Math.min(1, size.width / CANVAS_WIDTH, size.height / height) : 1;
  const zoom = manualZoom ?? fit;
  const byId = new Map(items.map(item => [item.id, item]));

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fitCanvas = () => {
    setManualZoom(null);
    viewport.current?.scrollTo(0, 0);
  };

  return <>
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-[var(--ua-border)] bg-white px-2 py-1.5 sm:px-3">
      {!expanded && <span className="px-1 text-sm font-semibold text-[var(--ua-navy-950)]">Sơ đồ phương án</span>}
      <div className="flex flex-wrap items-center gap-0.5 text-[var(--ua-navy-950)]">
        <button type="button" className={toolbarButton} aria-label="Thu nhỏ sơ đồ" disabled={!!message || zoom <= MIN_ZOOM} onClick={() => setManualZoom(Math.max(MIN_ZOOM, zoom - 0.15))}><Minus size={17} aria-hidden="true" /></button>
        <output aria-label="Mức thu phóng" className="min-w-[3rem] text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</output>
        <button type="button" className={toolbarButton} aria-label="Phóng to sơ đồ" disabled={!!message || zoom >= MAX_ZOOM} onClick={() => setManualZoom(Math.min(MAX_ZOOM, zoom + 0.15))}><Plus size={17} aria-hidden="true" /></button>
        <button type="button" className={toolbarButton} disabled={!!message} onClick={fitCanvas}><Focus size={17} aria-hidden="true" /> Vừa khung</button>
      </div>
      {onExpand && <button type="button" className={`${toolbarButton} ml-auto text-[var(--ua-blue-700)]`} aria-haspopup="dialog" onClick={onExpand}><Maximize2 size={17} aria-hidden="true" /> Mở rộng sơ đồ</button>}
    </div>
    <div ref={viewport} tabIndex={0} role="region" aria-label="Sơ đồ lịch trình có thể cuộn" className={`${paper} overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ua-blue-700)] ${expanded ? 'min-h-0 flex-1' : 'h-[min(480px,65dvh)]'}`}>
      {message ? <p className="p-5 text-sm text-slate-700" role="status">{message}</p> :
        <div style={{ width: CANVAS_WIDTH * zoom, height: height * zoom }} className="relative mx-auto overflow-hidden">
          <div style={{ width: CANVAS_WIDTH, height, transform: `scale(${zoom})` }} className="absolute top-0 left-0 origin-top-left">
            <svg width={CANVAS_WIDTH} height={height} className="pointer-events-none absolute inset-0" aria-hidden="true">
              <defs>
                <marker id={arrowId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M1 1 L7 4 L1 7" fill="none" stroke="context-stroke" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </marker>
              </defs>
              {lines.map(([fromId, toId]) => {
                const from = byId.get(fromId)!;
                const to = byId.get(toId)!;
                const highlighted = Boolean(from.selected || to.selected);
                return <path key={toId} d={connectorPath(from, to)} stroke={highlighted ? '#0767c8' : '#72849a'} strokeWidth={highlighted ? 2.25 : 1.75} strokeLinecap="round" fill="none" markerEnd={`url(#${arrowId})`} />;
              })}
            </svg>
            {items.map(item => {
              const Icon = item.expanded === false ? ChevronRight : item.expanded ? ChevronDown : icons[item.kind];
              const style = item.selected
                ? 'border-[var(--ua-blue-700)] bg-[var(--ua-blue-100)] text-[var(--ua-navy-950)]'
                : item.kind === 'leg' ? 'border-slate-300 bg-[#f4f7fa] text-slate-700 hover:bg-sky-50'
                : 'border-slate-300 bg-white text-[var(--ua-navy-950)] hover:border-sky-500 hover:bg-sky-50';
              return <button key={item.id} type="button" title={item.label}
                aria-pressed={item.expanded === undefined ? Boolean(item.selected) : undefined}
                aria-expanded={item.expanded} onClick={item.action}
                style={{ left: item.x, top: item.y, width: NODE_WIDTH, height: item.height }}
                className={`absolute flex items-center gap-2.5 rounded-xl border px-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ua-blue-700)] ${style}`}>
                <Icon size={16} aria-hidden="true" className="shrink-0 text-[var(--ua-blue-700)]" />
                <span className="min-w-0">
                  <span className={`line-clamp-2 break-words ${item.kind === 'leg' ? 'text-xs' : 'text-[13px] font-semibold'}`}>{item.label}</span>
                  {item.detail && <span className="mt-0.5 block truncate text-xs text-slate-600">{item.detail}</span>}
                </span>
              </button>;
            })}
          </div>
        </div>}
    </div>
    {expanded && legDetail && !message && <p role="status" className="max-h-[20dvh] overflow-auto border-t border-[var(--ua-border)] px-4 py-2 text-sm text-slate-700">{legDetail}</p>}
  </>;
}

export function TripGraphCanvas(props: CanvasProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [expanded, setExpanded] = useState(false);
  const canvas = buildCanvas(props);
  const open = () => {
    dialog.current?.showModal();
    setExpanded(true);
  };

  return <>
    <div className="mt-3 hidden overflow-hidden rounded-xl border border-[var(--ua-border)] md:block">
      <GraphPanel canvas={canvas} message={props.message} onExpand={open} />
    </div>
    <button type="button" aria-haspopup="dialog" className={`${toolbarButton} mt-2 border border-[var(--ua-border)] bg-white text-[var(--ua-blue-700)] md:hidden`} onClick={open}><Maximize2 size={17} aria-hidden="true" /> Mở rộng sơ đồ</button>
    <dialog ref={dialog} aria-labelledby={titleId} onClose={() => setExpanded(false)}
      className="m-auto h-[calc(100dvh-1rem)] max-h-none w-[calc(100%-1rem)] max-w-none overflow-hidden rounded-2xl border border-[var(--ua-border)] bg-white p-0 text-[var(--ua-navy-950)] backdrop:bg-slate-950/55 sm:h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)]">
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex min-h-14 items-center justify-between gap-3 border-b border-[var(--ua-border)] px-4">
          <h2 id={titleId} className="text-base font-bold">Sơ đồ lịch trình</h2>
          <button type="button" className={toolbarButton} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /> Đóng</button>
        </header>
        {expanded && <GraphPanel canvas={canvas} expanded message={props.message} legDetail={props.legDetail} />}
      </div>
    </dialog>
  </>;
}
