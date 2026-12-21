import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Minus, Siren } from 'lucide-react';
import { andonPartyCode, andonPartyKey, dayMinutes, fitAndonRows, getAndonLanes, isAndonUrgent, scheduledTimeLabel, tickLabel } from './andonSchedule';

const urgentStatuses = new Set(['LATE', 'URGENT', 'HOLD']);
const dockColumn = 'w-16 shrink-0 px-2 sm:w-28 sm:px-3';
const statusLabels = {
  ARRIVED: ['Datang', 'bg-green-700'], WAITING: ['Menunggu', 'bg-yellow-600'], CALLED: ['Dipanggil', 'bg-yellow-600'],
  IN_PROGRESS: ['Sedang proses', 'bg-blue-700'], LATE: ['Terlambat', 'bg-orange-700'],
  OVER_LIMIT: ['Over Limit', 'bg-red-700'], URGENT: ['Urgent', 'bg-purple-700'],
  COMPLETED: ['Selesai', 'bg-teal-700'], EXITED: ['Keluar', 'bg-teal-700'],
  NO_SHOW: ['No Show', 'bg-red-700'], HOLD: ['Ditahan', 'bg-amber-800'], LATE_FINISH: ['Lewat jadwal', 'bg-orange-700'],
  ROUTINE: ['Rutin', 'bg-slate-600'], REQUESTED: ['Menunggu persetujuan', 'bg-slate-600'],
};
const activities = {
  loading: { icon: ArrowUp, label: 'Loading (Muat)', tone: 'bg-indigo-950 text-indigo-100' },
  unloading: { icon: ArrowDown, label: 'Unloading (Bongkar)', tone: 'bg-slate-950 text-cyan-100' },
  unknown: { icon: Minus, label: 'Aktivitas belum ditentukan', tone: 'bg-slate-700 text-white' },
};

function ActivityMark({ type, decorative = false }) {
  const { icon: Icon, label, tone } = activities[type] || activities.unknown;
  return (
    <span role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined} className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded ${tone}`}>
      <Icon size={11} strokeWidth={2.6} aria-hidden="true" />
    </span>
  );
}

export function AndonActivityLegend({
  dark = true, execution = false, breaks = false, maintenance = false, offShift = false,
  activity, onActivityChange, conflictOnly, onConflictToggle, nextDayOnly, onNextDayToggle,
}) {
  const legendItem = (content, onClick, selected, title) => onClick
    ? <button type="button" aria-pressed={Boolean(selected)} title={title} onClick={onClick}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border px-2 py-1 font-semibold focus-visible:outline focus-visible:outline-cyan-500 ${dark
        ? selected ? 'border-cyan-300/70 bg-cyan-500/20 text-white' : 'border-slate-700 text-slate-200 hover:bg-slate-800'
        : selected ? 'border-cyan-500 bg-cyan-100 text-cyan-950' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}>{content}</button>
    : <span className="inline-flex items-center gap-1.5 whitespace-nowrap">{content}</span>;
  return (
    <div role="group" aria-label="Legenda jadwal" className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${dark ? 'text-slate-200' : 'text-slate-700'}`}>
      {['loading', 'unloading'].map((type) => {
        const content = <><ActivityMark type={type} decorative />{activities[type].label}</>;
        const selected = activity === type;
        return <div key={type}>{legendItem(content, onActivityChange && (() => onActivityChange(selected ? 'all' : type)),
          selected, selected ? 'Lepas filter aktivitas' : `Lihat ${activities[type].label}`)}</div>;
      })}
      {legendItem(<>
        <AlertTriangle size={14} className={dark ? 'text-rose-300' : 'text-rose-700'} aria-hidden="true" />
        Bentrok jadwal
      </>, onConflictToggle, conflictOnly, conflictOnly ? 'Lepas filter bentrok' : 'Lihat jadwal bentrok')}
      {legendItem('+1 hari berikutnya', onNextDayToggle, nextDayOnly,
        nextDayOnly ? 'Lepas filter hari berikutnya' : 'Lihat jadwal yang masuk hari berikutnya')}
      {execution && <span className="whitespace-nowrap"><b className="text-emerald-600">━</b> Aktual <b className="text-red-600">━</b> Over Limit</span>}
      {breaks && <span className="whitespace-nowrap"><b className="text-amber-600">▧</b> Istirahat</span>}
      {maintenance && <span className="whitespace-nowrap"><b className="text-rose-500">▧</b> Maintenance</span>}
      {offShift && <span className="whitespace-nowrap"><b className="text-slate-400">▧</b> Di luar shift</span>}
    </div>
  );
}

export function AndonUrgentMark() {
  return (
    <span role="img" aria-label="Urgent" className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded bg-red-800 text-white">
      <Siren size={11} strokeWidth={2.5} aria-hidden="true" className="motion-safe:animate-bounce" />
    </span>
  );
}

export function AndonVehicle({ row, colors, className = '', style, title, onClick, conflicts, execution, flagUrgent = false, slidePosition, boardDate }) {
  const color = colors.get(andonPartyKey(row));
  const code = andonPartyCode(row) || '—';
  const plate = row.plate_number || '—';
  const activityType = String(row.activity_type || '').trim().toLowerCase();
  const activity = activityType === 'loading' || activityType === 'unloading' ? activityType : 'unknown';
  const time = scheduledTimeLabel(row, boardDate);
  const reasons = [...(conflicts || [])];
  const statusKey = execution?.overLimit ? 'OVER_LIMIT' : execution?.lateFinish ? 'LATE_FINISH' : execution?.status;
  const [statusText, dot] = statusLabels[statusKey] || ['Terjadwal', 'bg-slate-600'];
  const noShow = statusKey === 'NO_SHOW';
  const urgent = flagUrgent && isAndonUrgent(row, execution);
  const executionLine = execution?.timer
    ? `${execution.timer}${execution.overMinutes ? ` +${execution.overMinutes}m` : ''}`
    : `Datang ${execution?.arrival || '--:--'}`;
  const Card = onClick ? 'button' : 'div';
  const marks = (
    <span className="inline-flex shrink-0 items-center gap-0.5">
      {reasons.length > 0 && <AlertTriangle role="img" aria-label="Bentrok jadwal" size={12} strokeWidth={2.7} className="text-rose-900" />}
      {urgent && <AndonUrgentMark />}
      <ActivityMark type={activity} />
    </span>
  );
  return (
    <Card type={onClick ? 'button' : undefined} onClick={onClick}
      className={`min-w-0 rounded border border-black/10 px-1.5 text-left text-slate-950 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${reasons.length || urgent ? 'ring-2 ring-inset ring-rose-800' : ''} ${className}`}
      style={{ backgroundColor: color?.card || '#cbd5e1', ...style }}
      title={[title || `${code} · ${plate}`, time && `${time} WIB`, activities[activity].label,
        execution && statusText, execution?.arrival && `Datang ${execution.arrival}`,
        execution?.start && `Mulai ${execution.start} / batas ${execution.limit} menit`,
        execution?.finish && `Selesai ${execution.finish}`, execution?.exit && `Keluar ${execution.exit}`, ...reasons].filter(Boolean).join(' · ')}>
      <div className={`flex items-center gap-1 ${noShow ? 'min-h-3.5' : 'justify-between'}`} data-vehicle-heading>
        <span className="truncate text-[11px] font-extrabold leading-[12px] sm:text-xs">{code}</span>
        {noShow ? <span className="shrink-0 whitespace-nowrap rounded bg-red-800 px-1 text-[9px] font-bold leading-3 text-white">No Show</span> : marks}
      </div>
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-mono text-[10px] font-semibold leading-[11px] sm:text-[11px]">{plate}</span>
        {noShow && marks}
      </div>
      {time && <div data-booking-time className={`whitespace-nowrap font-mono font-extrabold leading-[12px] ${time.endsWith(' +1') ? 'text-[10px]' : 'text-[11px] sm:text-xs'}`}>{time}</div>}
      {execution && <>
        {!noShow && <div className="flex items-center gap-1 text-[10px] font-bold leading-[11px]">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
          <span className="truncate">{statusText}</span>
        </div>}
        <div className="flex items-center justify-between gap-0.5 font-mono text-[10px] font-semibold leading-[11px]">
          <span className="truncate">{executionLine}</span>
          {slidePosition && <span className="shrink-0 rounded bg-slate-950/85 px-0.5 text-[9px] text-white" title="Urutan jadwal yang berganti">{slidePosition}</span>}
        </div>
      </>}
    </Card>
  );
}

function AndonSlot({ card, top, colors, conflicts, showExecution, flagUrgent, onClick, slidePosition, interaction, boardDate }) {
  const { row, startX, endX, labelX, labelWidth, execution, actualBar } = card;
  const color = colors.get(andonPartyKey(row));
  const reasons = conflicts?.get(String(row.id));
  const barTop = top + (showExecution ? 62 : 40);
  return (
    <div data-andon-slot {...interaction}>
      <div data-andon-duration className="pointer-events-none absolute h-[3px] rounded-full" style={{
        left: startX, top: barTop, width: endX - startX, backgroundColor: color?.bar || '#94a3b8',
      }} />
      {actualBar && <div data-actual-duration className="pointer-events-none absolute h-[3px] rounded-full bg-emerald-400"
        style={{ left: actualBar.startX, top: barTop + 4, width: actualBar.endX - actualBar.startX }} />}
      {actualBar?.overX != null && <div data-over-limit-duration className="pointer-events-none absolute h-[3px] rounded-full bg-red-500"
        style={{ left: actualBar.overX, top: barTop + 4, width: actualBar.endX - actualBar.overX }} />}
      <div className={`absolute ${slidePosition ? 'overflow-hidden' : ''}`} style={{ left: labelX, top, width: labelWidth }}>
        <AndonVehicle key={slidePosition ? row.id : undefined} row={row} colors={colors}
          conflicts={reasons} execution={showExecution ? execution : null} flagUrgent={flagUrgent} boardDate={boardDate}
          slidePosition={slidePosition} onClick={onClick ? () => onClick(row, reasons) : undefined}
          title={[row.supplier_name, andonPartyCode(row), row.plate_number, row.status].filter(Boolean).join(' · ')}
          className={`w-full py-0 ${slidePosition ? 'andon-slide-down' : ''} ${!reasons?.size && urgentStatuses.has(row.status) ? 'ring-1 ring-inset ring-red-800' : ''}`} />
      </div>
    </div>
  );
}

function AndonSequence({ cards, onStackClick, onClick, ...slot }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (cards.length < 2 || hovered || focused) return undefined;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % cards.length), 6500);
    return () => window.clearInterval(timer);
  }, [cards.length, hovered, focused]);
  const selected = index % cards.length;
  return <div data-andon-sequence={cards.length}>
    <AndonSlot {...slot} card={cards[selected]} slidePosition={`${selected + 1}/${cards.length}`}
      onClick={onStackClick ? () => onStackClick(cards.map(({ row }) => row), cards[selected].row) : onClick}
      interaction={{ onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false),
        onFocus: () => setFocused(true), onBlur: () => setFocused(false) }} />
  </div>;
}

export default function AndonBoard({
  docks, items, startMinute = 0, endMinute, currentMinute, colors, conflicts, onItemClick,
  label = 'Linimasa dock Andon TV', showExecution = false, breaks = [], dockUsage, liveClock = false,
  fitToScreen = false, onDockClick, onStackClick, boardDate,
}) {
  const board = useRef(null);
  const track = useRef(null);
  const [{ width, height, labelHeights }, setSize] = useState({ width: 0, height: 0, labelHeights: {} });
  const visibleDocks = docks.filter((dock) => dock.active !== false);
  const dockIds = JSON.stringify(visibleDocks.map((dock) => dock.id));
  useEffect(() => {
    const node = track.current;
    const container = board.current?.parentElement;
    if (!node) return undefined;
    const captions = [...board.current.querySelectorAll('[data-dock-caption]')];
    const measure = () => {
      const w = node.clientWidth;
      const style = fitToScreen && container ? getComputedStyle(container) : null;
      const h = style ? container.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) : 0;
      const heights = Object.fromEntries(captions.map((caption) => [caption.dataset.dockCaption, caption.offsetHeight]));
      setSize((current) => current.width === w && current.height === h
        && Object.keys(current.labelHeights).length === captions.length
        && captions.every((caption) => current.labelHeights[caption.dataset.dockCaption] === heights[caption.dataset.dockCaption])
        ? current : { width: w, height: h, labelHeights: heights });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    captions.forEach((caption) => observer.observe(caption));
    if (fitToScreen && container) observer.observe(container);
    return () => observer.disconnect();
  }, [fitToScreen, dockIds]);

  const duration = endMinute - startMinute;
  const tickStep = duration <= 720 ? (width < 420 ? 180 : width < 780 ? 120 : 60)
    : width < 420 ? 360 : width < 780 ? 240 : 120;
  const ticks = [startMinute];
  for (let minute = Math.ceil(startMinute / tickStep) * tickStep; minute <= endMinute - tickStep * 0.58; minute += tickStep) {
    if (minute - startMinute >= tickStep * 0.58) ticks.push(minute);
  }
  ticks.push(endMinute);
  const pct = (minute) => `${((minute - startMinute) / duration) * 100}%`;
  const showNow = currentMinute >= startMinute && currentMinute < endMinute;
  const laneHeight = showExecution ? 70 : 44;
  const dockRows = new Map();
  for (const item of items) {
    const key = String(item.row.dock_id);
    if (!dockRows.has(key)) dockRows.set(key, []);
    dockRows.get(key).push(item);
  }
  const layout = visibleDocks.map((dock) => ({
    dock,
    labelHeight: labelHeights[dock.id] ?? 0,
    ...(width > 0 ? getAndonLanes(dockRows.get(String(dock.id)) || [], width, endMinute, startMinute, showExecution)
      : { cards: [], count: 1 }),
  }));
  const axisHeight = showNow && liveClock ? 73 : 35;
  const fit = fitToScreen && height > 0 ? fitAndonRows(layout, Math.max(0, height - axisHeight), laneHeight) : null;
  const dockLayout = fit?.rows || layout.map((entry) => ({
    ...entry, height: Math.max(entry.count * laneHeight + 6, entry.labelHeight), extra: 0,
    slots: entry.cards.map((card) => ({ lane: card.lane, cards: [card] })),
  }));
  const hasSequences = dockLayout.some(({ slots }) => slots.some((slot) => slot.cards.length > 1));

  return (
    <section ref={board} aria-label={label} data-board-density={hasSequences ? 'rotation' : 'detail'}
      style={fit && fit.height + axisHeight > height ? { minHeight: fit.height + axisHeight } : undefined}
      className={`w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 ${liveClock ? 'overflow-clip' : 'overflow-hidden'} ${fitToScreen ? 'flex h-full min-h-0 flex-col' : ''}`}>
      <div className="sticky top-0 z-20 flex shrink-0 border-b border-slate-700 bg-slate-900">
        <div className={`flex items-center text-[10px] font-semibold uppercase tracking-wider text-slate-400 ${dockColumn}`}>Dock / WIB</div>
        <div ref={track} data-andon-track className="relative mr-2 h-8 min-w-0 flex-1">
          {ticks.map((minute) => (
            <span key={minute} className={`absolute top-2 whitespace-nowrap font-mono text-[10px] font-semibold text-slate-300 sm:text-xs ${minute === startMinute ? '' : minute === endMinute ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: pct(minute) }}>
              {minute === dayMinutes ? '24:00' : tickLabel(minute)}{minute > dayMinutes ? ' +1' : ''}
            </span>
          ))}
        </div>
      </div>
      {!visibleDocks.length && <p className="p-4 text-sm text-slate-400">Belum ada dock aktif.</p>}
      {dockLayout.map(({ dock, slots, height: rowHeight, extra }) => {
        const capacity = Number(dock.capacity) || 1;
        const inUse = dockUsage?.get(String(dock.id));
        return (
          <div key={dock.id} data-andon-dock className="flex shrink-0 border-b border-slate-800 last:border-b-0">
            <div className={`flex flex-col justify-center border-r border-slate-800 bg-slate-900 ${dockColumn}`}>
              <div data-dock-caption={dock.id} className="flex min-w-0 flex-col py-1">
                {onDockClick ? <button type="button" onClick={() => onDockClick(dock)}
                  aria-label={`Lihat jadwal Dock ${dock.dock_number}`}
                  className="truncate rounded text-left text-sm font-bold text-slate-100 hover:text-cyan-200 focus-visible:outline">
                  Dock {dock.dock_number}
                </button> : <span className="text-sm font-bold tabular-nums text-slate-100 sm:text-base">{dock.dock_number}</span>}
                <span className="whitespace-normal break-words text-[10px] leading-3 text-slate-400">{dock.name}</span>
                <span className="text-[10px] leading-3 text-slate-400">{inUse == null ? `Kapasitas ${capacity}` : `Terpakai ${inUse}/${capacity}`}</span>
              </div>
            </div>
            <div className="relative mr-2 min-w-0 flex-1" style={{ height: rowHeight }}>
              {ticks.slice(0, -1).map((minute) => (
                <div key={minute} className="pointer-events-none absolute inset-y-0 w-px bg-slate-800" style={{ left: pct(minute) }} />
              ))}
              {breaks.filter((period) => period.dockId == null || String(period.dockId) === String(dock.id))
                .map(({ start, end, kind, label: breakLabel }, index) => {
                  const shade = kind === 'maintenance' ? '244 63 94' : kind === 'off-shift' ? '148 163 184' : '245 158 11';
                  return <div key={index} className="absolute inset-y-0 border-x"
                  title={breakLabel} style={{ left: pct(start), right: `${100 - (end - startMinute) * 100 / duration}%`,
                    borderColor: `rgb(${shade} / 27%)`, backgroundColor: `rgb(${shade} / 6%)`,
                    backgroundImage: `repeating-linear-gradient(135deg, transparent 0 5px, rgb(${shade} / 23%) 5px 6px)` }} />;
                })}
              {showNow && <div aria-hidden="true" data-current-time-line
                className={`pointer-events-none absolute inset-y-0 ${liveClock ? 'w-0.5 -translate-x-1/2 bg-red-500' : 'w-px bg-cyan-300/70'}`}
                style={{ left: pct(currentMinute) }} />}
              {slots.map(({ lane, cards }) => {
                const top = lane * laneHeight + (fitToScreen ? 2 + Math.floor(extra / 2) : 5);
                const props = { top, colors, conflicts, showExecution, flagUrgent: true, onClick: onItemClick, boardDate };
                if (cards.length > 1) {
                  return <AndonSequence key={cards.map(({ row }) => row.id).join(':')} {...props}
                    cards={cards} onStackClick={onStackClick} />;
                }
                return <AndonSlot key={cards[0].row.id} {...props} card={cards[0]} />;
              })}
            </div>
          </div>
        );
      })}
      {fitToScreen && <div className="min-h-0 flex-1" />}
      {liveClock && showNow && (
        <div className="sticky bottom-0 z-20 flex shrink-0 rounded-b-xl border-t border-slate-700 bg-slate-900">
          <div className={`flex items-center text-[10px] font-bold uppercase tracking-wide text-red-200 ${dockColumn}`}>Sekarang</div>
          <div className="relative mr-2 h-9 min-w-0 flex-1">
            <span aria-hidden="true" className="absolute top-0 h-2 w-0.5 -translate-x-1/2 bg-red-500" style={{ left: pct(currentMinute) }} />
            <time className="absolute top-1.5 -translate-x-1/2 whitespace-nowrap rounded bg-red-700 px-2 py-0.5 font-mono text-xs font-extrabold tabular-nums text-white sm:text-sm"
              dateTime={tickLabel(currentMinute)} data-current-time
              style={{ left: `clamp(2.75rem, ${pct(currentMinute)}, calc(100% - 2.75rem))` }}>
              {tickLabel(currentMinute)} WIB
            </time>
          </div>
        </div>
      )}
    </section>
  );
}
