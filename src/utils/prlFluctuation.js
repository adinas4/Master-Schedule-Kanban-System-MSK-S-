export const getPrlFluctuation = (previousQty, currentQty) => {
  const previous = Number(previousQty);
  const current = Number(currentQty ?? 0);
  const neutralColor = [31, 41, 55];
  if (!Number.isFinite(previous) || previous <= 0 || !Number.isFinite(current)) {
    return { label: '-', color: neutralColor };
  }

  const percent = ((current - previous) / previous) * 100;
  let trend = '->';
  let color = neutralColor;
  if (percent > 5) {
    trend = 'UP';
    color = [185, 28, 28];
  } else if (percent < -5) {
    trend = 'DOWN';
    color = [21, 128, 61];
  }
  const roundedPercent = Math.round(percent).toLocaleString('id-ID', { maximumFractionDigits: 0 });
  return { label: `${trend} ${roundedPercent}%`, color };
};
