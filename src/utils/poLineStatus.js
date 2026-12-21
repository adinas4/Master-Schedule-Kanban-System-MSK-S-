export const PO_SHORT_CLOSE_TOLERANCE_RATIO = 0.25;

const toFiniteNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const resolvePoLineDeliveryState = (line, toleranceRatio = PO_SHORT_CLOSE_TOLERANCE_RATIO) => {
  const qtyOrder = toFiniteNumber(line?.qty_order ?? line?.qtyOrder);
  const qtyReceived = toFiniteNumber(line?.qty_received ?? line?.qtyReceived);
  const packQty = toFiniteNumber(
    line?.qty_per_kanban
      ?? line?.qtyPerKanban
      ?? line?.pack_qty
      ?? line?.packQty,
  );
  const difference = qtyReceived - qtyOrder;

  if (difference > 0) {
    return {
      key: 'close-over',
      label: 'Close Over',
      displayRemaining: difference,
      outstandingQty: 0,
    };
  }

  if (difference === 0) {
    return {
      key: 'closed',
      label: 'Closed',
      displayRemaining: 0,
      outstandingQty: 0,
    };
  }

  const outstandingQty = Math.abs(difference);
  const closeUnderLimit = packQty > 0
    ? packQty * Math.max(0, toFiniteNumber(toleranceRatio))
    : 0;

  if (qtyReceived > 0 && closeUnderLimit > 0 && outstandingQty <= closeUnderLimit) {
    return {
      key: 'close-under',
      label: 'Close Under',
      displayRemaining: outstandingQty,
      outstandingQty: 0,
    };
  }

  if (qtyReceived > 0) {
    return {
      key: 'partial',
      label: 'Partial',
      displayRemaining: outstandingQty,
      outstandingQty,
    };
  }

  return {
    key: 'open',
    label: 'Open',
    displayRemaining: outstandingQty,
    outstandingQty,
  };
};
