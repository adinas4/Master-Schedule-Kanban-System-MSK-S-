export const dayMinutes = 24 * 60;
const dayMs = 86400000;
const hiddenStatuses = new Set(['CANCELLED', 'REJECTED']);
const scheduledStatuses = new Set([
  'ROUTINE', 'REQUESTED', 'SCHEDULED', 'CONFIRMED', 'IN_TRANSIT', 'ARRIVED',
  'WAITING', 'CALLED', 'IN_PROGRESS', 'LATE', 'URGENT', 'HOLD',
]);

export const andonPartyCode = (row) => String(row.customer_id || row.supplier_id || '').trim();
export const isAndonUrgent = (row, execution) => row.status === 'URGENT' || execution?.status === 'URGENT';
export const andonPartyKey = (row) => {
  const code = andonPartyCode(row).toUpperCase();
  if (code) return `${row.customer_id ? 'customer' : 'supplier'}:${code}`;
  return `unknown:${row.supplier_name || row.appointment_number || ''}`;
};

export function andonPartyColors(rows) {
  const keys = [...new Set(rows.map(andonPartyKey))].sort();
  return new Map(keys.map((key, index) => {
    const hue = (205 + index * 137.50776405) % 360;
    const lightness = [79, 68, 86][index % 3];
    return [key, {
      card: `hsl(${hue}, 79%, ${lightness}%)`,
      bar: `hsl(${hue}, 88%, ${lightness - 9}%)`,
    }];
  }));
}

const minutesOf = (value) => {
  const match = /^(\d{2}):(\d{2})/.exec(String(value || ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
};
export const tickLabel = (minute) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

const endsOvernight = (row, from, to) => Boolean(row.ends_next_day || to < from);

export function isAndonNextDay(row, boardDate) {
  const from = minutesOf(row.planned_start_time);
  const to = minutesOf(row.planned_end_time);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return false;
  const plannedDate = String(row.planned_date || '').slice(0, 10);
  const offset = boardDate && plannedDate ? (Date.parse(plannedDate) - Date.parse(boardDate)) / dayMs : 0;
  return offset + Number(endsOvernight(row, from, to)) > 0;
}

export function scheduledTimeLabel(row, boardDate) {
  const from = minutesOf(row.planned_start_time);
  const to = minutesOf(row.planned_end_time);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return `${tickLabel(from)}–${tickLabel(to)}${isAndonNextDay(row, boardDate) ? ' +1' : ''}`;
}

export function getAndonSchedule(appointments, date, shift) {
  const dateStart = Date.parse(date);
  const shiftStart = minutesOf(shift?.start_time);
  const shiftEnd = minutesOf(shift?.end_time);
  const hasShift = Number.isFinite(shiftStart) && Number.isFinite(shiftEnd);
  const startMinute = hasShift ? shiftStart : 0;
  const windowEnd = hasShift
    ? shiftEnd + (shift.crosses_midnight || shiftEnd <= shiftStart ? dayMinutes : 0)
    : dayMinutes;
  const items = [];
  let endMinute = windowEnd;
  for (const row of appointments) {
    if (hiddenStatuses.has(row.status)) continue;
    const offset = (Date.parse(String(row.planned_date || '').slice(0, 10)) - dateStart) / dayMs;
    const from = minutesOf(row.planned_start_time);
    const to = minutesOf(row.planned_end_time);
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    const end = to + (endsOvernight(row, from, to) ? dayMinutes : 0) + offset * dayMinutes;
    const start = from + offset * dayMinutes;
    if (!(start < windowEnd && end > startMinute && end > start)) continue;
    items.push({ row, start: Math.max(startMinute, start), end: hasShift ? Math.min(windowEnd, end) : end });
    if (!hasShift) endMinute = Math.max(endMinute, Math.ceil(end / 60) * 60);
  }
  return { items, startMinute, endMinute };
}

export function getScheduleConflicts(items, docks) {
  const dockCapacity = new Map(docks.map((dock) => [String(dock.id), Math.max(1, Number(dock.capacity) || 1)]));
  const groups = new Map();
  const conflicts = new Map();
  const add = (key, item, capacity, reason) => {
    if (!groups.has(key)) groups.set(key, { items: [], capacity, reason });
    groups.get(key).items.push(item);
  };
  for (const item of items) {
    const { row } = item;
    if (!scheduledStatuses.has(row.status)) continue;
    const dock = String(row.dock_id);
    const plate = String(row.plate_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (dockCapacity.has(dock)) add(`dock:${dock}`, item, dockCapacity.get(dock), 'Kapasitas dock terlampaui');
    if (row.truck_id) add(`truck:${row.truck_id}`, item, 1, 'Armada dijadwalkan pada jam yang sama');
    if (plate) add(`plate:${plate}`, item, 1, 'Armada dijadwalkan pada jam yang sama');
  }
  for (const { items: bookings, capacity, reason } of groups.values()) {
    let active = [];
    for (const booking of bookings.sort((a, b) => a.start - b.start)) {
      active = active.filter((item) => item.end > booking.start);
      active.push(booking);
      if (active.length <= capacity) continue;
      for (const { row } of active) {
        const key = String(row.id);
        if (!conflicts.has(key)) conflicts.set(key, new Set());
        conflicts.get(key).add(reason);
      }
    }
  }
  return conflicts;
}

export function getAndonLanes(items, width, endMinute, startMinute = 0, showExecution = false) {
  const scale = width / (endMinute - startMinute);
  const labelWidth = Math.min(width, showExecution ? (width < 440 ? 110 : 125) : (width < 440 ? 96 : 116));
  const laneEnds = [];
  const cards = items.map((item) => {
    const startX = (item.start - startMinute) * scale;
    const endX = (item.end - startMinute) * scale;
    const labelX = Math.max(0, Math.min(startX, width - labelWidth));
    const actual = showExecution ? item.execution?.actual : null;
    const actualStart = actual ? Math.max(startMinute, actual.start) : null;
    const actualEnd = actual ? Math.min(endMinute, actual.end) : null;
    const actualBar = actual && actualEnd > actualStart ? {
      startX: (actualStart - startMinute) * scale,
      endX: (actualEnd - startMinute) * scale,
      overX: actual.overFrom != null && actual.overFrom < actualEnd
        ? (Math.max(actualStart, actual.overFrom) - startMinute) * scale : null,
    } : null;
    const usedFrom = Math.min(labelX, actualBar?.startX ?? Infinity);
    const usedTo = Math.max(labelX + labelWidth, endX, actualBar?.endX ?? 0);
    return { ...item, startX, endX, labelX, labelWidth, actualBar, usedFrom, usedTo };
  }).sort((left, right) => left.usedFrom - right.usedFrom || left.startX - right.startX);
  for (const card of cards) {
    const freeLane = laneEnds.findIndex((end) => end + 4 <= card.usedFrom);
    card.lane = freeLane < 0 ? laneEnds.length : freeLane;
    laneEnds[card.lane] = card.usedTo;
  }
  return { cards, count: Math.max(1, laneEnds.length) };
}

function andonClusters(cards) {
  const clusters = [];
  for (const card of cards) {
    const current = clusters.at(-1);
    if (current && current.end + 4 > card.usedFrom) {
      current.cards.push(card);
      current.end = Math.max(current.end, card.usedTo);
    } else {
      clusters.push({ cards: [card], end: card.usedTo });
    }
  }
  return clusters;
}

function packAndonCluster(cards, laneCount) {
  const lanes = Array.from({ length: laneCount }, () => []);
  const overlaps = (left, right) => left.start < right.end + 4 && left.end + 4 > right.start;
  const group = (card, urgent) => ({ start: card.usedFrom, end: card.usedTo, cards: [card], urgent });
  const ordered = cards.map((card) => ({ card, urgent: isAndonUrgent(card.row, card.execution) }))
    .sort((left, right) => Number(right.urgent) - Number(left.urgent) || left.card.usedFrom - right.card.usedFrom);
  for (const { card, urgent } of ordered) {
    const next = group(card, urgent);
    const occupied = lanes.map((lane) => lane.filter((slot) => overlaps(slot, next)));
    const clearLane = occupied.findIndex((slots) => !slots.length);
    if (clearLane >= 0) {
      lanes[clearLane].push(next);
      continue;
    }
    const choices = occupied.flatMap((slots, lane) => {
      const slot = slots[0];
      if (urgent || slots.length !== 1 || slot.urgent) return [];
      const combined = { start: Math.min(slot.start, next.start), end: Math.max(slot.end, next.end) };
      if (lanes[lane].some((other) => other !== slot && overlaps(other, combined))) return [];
      return [{ slot, combined, lane, growth: combined.end - combined.start - (slot.end - slot.start) }];
    }).sort((a, b) => a.growth - b.growth || Number(b.slot.cards.length > 1) - Number(a.slot.cards.length > 1) || b.lane - a.lane);
    const best = choices[0];
    if (best) {
      Object.assign(best.slot, best.combined);
      best.slot.cards.push(card);
    } else {
      // An unexpected collision must not hide a booking.
      lanes.push([next]);
    }
  }
  return lanes.flatMap((groups, lane) => groups.map(({ cards: members }) => ({
    lane,
    cards: members.sort((a, b) => a.start - b.start || a.end - b.end),
  })));
}

export function fitAndonRows(layout, availableHeight, laneHeight) {
  const rows = layout.map((entry) => {
    const clusters = andonClusters(entry.cards).map(({ cards }) => {
      const original = 1 + Math.max(...cards.map(({ lane }) => lane));
      const urgentCount = cards.filter(({ row, execution }) => isAndonUrgent(row, execution)).length;
      const minimum = Math.min(original, Math.max(1, urgentCount + Number(urgentCount < cards.length)));
      const chronological = [...cards].sort((a, b) => a.start - b.start || a.end - b.end);
      const sequential = chronological.every((card, index) => index === 0 || chronological[index - 1].end <= card.start);
      // Let successive bookings share a rotating card when their labels would form a tall stack.
      const preferred = sequential ? Math.min(original, Math.max(2, minimum)) : original;
      return { cards, minimum, preferred };
    });
    return { ...entry, clusters, minimum: Math.max(1, ...clusters.map((cluster) => cluster.minimum)),
      lanes: Math.max(1, ...clusters.map((cluster) => cluster.preferred)) };
  });
  const rowHeight = (row) => Math.max((row.labelHeight ?? 0) + 1, row.cards.length ? row.lanes * laneHeight + 5 : 39);
  let used = rows.reduce((sum, row) => sum + rowHeight(row), 0);
  while (used > availableHeight) {
    const target = rows.filter((row) => row.lanes > row.minimum)
      .sort((a, b) => (b.lanes - a.lanes) || (b.cards.length - a.cards.length))[0];
    if (!target) break;
    const previousHeight = rowHeight(target);
    target.lanes -= 1;
    used -= previousHeight - rowHeight(target);
  }
  const packedRows = rows.map((entry) => {
    const slots = entry.clusters.flatMap(({ cards, preferred }) => {
      const lanes = Math.min(entry.lanes, preferred);
      return cards.every(({ lane }) => lane < lanes)
        ? cards.map((card) => ({ lane: card.lane, cards: [card] }))
        : packAndonCluster(cards, lanes);
    });
    return { ...entry, slots, lanes: Math.max(entry.lanes, ...slots.map((slot) => slot.lane + 1)) };
  });
  used = packedRows.reduce((sum, row) => sum + rowHeight(row), 0);
  const extra = Math.floor(Math.max(0, availableHeight - used) / Math.max(1, rows.length));
  return {
    height: used + extra * rows.length,
    rows: packedRows.map((entry) => ({
      ...entry, height: rowHeight(entry) - 1 + extra, extra,
    })),
  };
}
