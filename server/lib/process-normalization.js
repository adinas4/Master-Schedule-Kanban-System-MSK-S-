const normalizeNameKey = (value) => String(value || "")
  .trim()
  .toUpperCase()
  .replace(/[^A-Z0-9]+/g, "");

const slugCode = (value) => String(value || "PROCESS")
  .trim()
  .toUpperCase()
  .replace(/[^A-Z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "") || "PROCESS";

const canonicalAliases = new Map(Object.entries({
  BEND: "BDG",
  CNCBENDINGWIRE: "BW01",
  CNCEDGEWIRE: "EW01",
  CNCINSERTWIRE: "IW01",
  CNCSPRINGCUSHION: "SC01",
  HOGRING: "HGR",
  INSERTWIRE: "IW01",
  NOTCHING: "NTC",
  PRESSHIDROLIK: "PSH",
  PROJECTIONWELDING: "LPW1",
  REWORK: "RW01",
  SHEARING: "SH01",
  SLITING: "SL01",
  SPOT: "SW01",
  SPRINGS: "SS01",
  STRAIGHTENER: "STR",
  WELD: "WLD",
}));

const inferProcessType = (name, fallback = "") => {
  const key = normalizeNameKey(name);
  if (key.includes("ASSY")) return "Assembly";
  if (key.includes("BEND")) return "Bending";
  if (key.includes("WELD") || key.includes("SPOT")) return "Welding";
  if (key.includes("STAMP") || key.includes("PRESS") || key.includes("BLANK") || key.includes("PROGRESSIVE")) return "Press & Stamping";
  if (key.includes("NOTCH") || key.includes("BROACH")) return "Notching";
  if (key.includes("SPRING")) return "Spring";
  if (key.includes("REPAIR") || key.includes("REWORK")) return "Repair & Rework";
  if (key.includes("CHECK") || key.includes("INSPECT")) return "Inspection";
  return String(fallback || name || "Process").trim();
};

const mostFrequent = (values, fallback = "") => {
  const counts = new Map();
  values.map((value) => String(value || "").trim()).filter(Boolean).forEach((value) => {
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || fallback;
};

const replaceRoutingValue = (value, mapping) => {
  if (!Array.isArray(value)) return { value: [], changed: false };
  let changed = false;
  const next = value.map((step) => {
    if (typeof step === "string") {
      const target = mapping.get(step);
      if (!target) return step;
      changed = true;
      return target.code;
    }
    if (!step || typeof step !== "object") return step;
    const sourceCode = String(step.code || step.processCode || step.process_code || "").trim();
    const target = mapping.get(sourceCode);
    if (!target) return step;
    changed = true;
    const updated = { ...step };
    if (Object.prototype.hasOwnProperty.call(updated, "code")) updated.code = target.code;
    if (Object.prototype.hasOwnProperty.call(updated, "processCode")) updated.processCode = target.code;
    if (Object.prototype.hasOwnProperty.call(updated, "process_code")) updated.process_code = target.code;
    if (!updated.code && !updated.processCode && !updated.process_code) updated.code = target.code;
    if (Object.prototype.hasOwnProperty.call(updated, "name")) updated.name = target.name;
    if (Object.prototype.hasOwnProperty.call(updated, "processName")) updated.processName = target.name;
    if (Object.prototype.hasOwnProperty.call(updated, "process_name")) updated.process_name = target.name;
    return updated;
  });
  return { value: next, changed };
};

const resolveCanonicalProcesses = (processes) => {
  const imported = processes.filter((row) => String(row.code || "").toUpperCase().startsWith("XLSX-"));
  const standard = processes.filter((row) => !String(row.code || "").toUpperCase().startsWith("XLSX-"));
  const standardByCode = new Map(standard.map((row) => [String(row.code), row]));
  const standardByName = new Map();
  standard.forEach((row) => {
    const key = normalizeNameKey(row.name);
    if (!standardByName.has(key)) standardByName.set(key, []);
    standardByName.get(key).push(row);
  });
  const grouped = new Map();
  imported.forEach((row) => {
    const key = normalizeNameKey(row.name || String(row.code).replace(/^XLSX-/i, "").replace(/-\d+$/, ""));
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  });

  const reservedCodes = new Set(processes.map((row) => String(row.code)));
  const targets = [];
  const mapping = new Map();
  for (const [nameKey, rows] of grouped.entries()) {
    const aliasCode = canonicalAliases.get(nameKey);
    const exactRows = standardByName.get(nameKey) || [];
    let existing = aliasCode ? standardByCode.get(aliasCode) : null;
    if (!existing && exactRows.length === 1) existing = exactRows[0];
    if (!existing && exactRows.length > 1) {
      existing = exactRows.find((row) => String(row.code) === canonicalAliases.get(nameKey))
        || [...exactRows].sort((a, b) => String(a.code).length - String(b.code).length || String(a.code).localeCompare(String(b.code)))[0];
    }

    const representativeName = mostFrequent(rows.map((row) => row.name), rows[0]?.name || nameKey);
    let code = existing?.code || aliasCode || `STD-${slugCode(representativeName)}`;
    if (!existing && reservedCodes.has(code)) {
      let suffix = 2;
      while (reservedCodes.has(`${code}-${suffix}`)) suffix += 1;
      code = `${code}-${suffix}`;
    }
    reservedCodes.add(code);
    const target = existing || {
      code,
      name: representativeName,
      process_type: inferProcessType(representativeName, mostFrequent(rows.map((row) => row.process_type))),
      applies_to_level: mostFrequent(rows.map((row) => row.applies_to_level), "All"),
      work_center: mostFrequent(rows.map((row) => row.work_center), ""),
      sequence: Math.min(...rows.map((row) => Number(row.sequence || 0)).filter((value) => value > 0), 0),
      standard_time: Math.max(...rows.map((row) => Number(row.standard_time || 0)), 0),
      needsInsert: true,
    };
    targets.push(target);
    rows.forEach((row) => mapping.set(String(row.code), { code: String(target.code), name: String(target.name) }));
  }
  return { imported, targets, mapping };
};

export const normalizeXlsxProcesses = async (pool, { apply = false } = {}) => {
  const client = await pool.connect();
  try {
    const processes = (await client.query(`
      select code, name, process_type, applies_to_level, work_center, sequence, standard_time
      from master_processes
      order by code
    `)).rows;
    const { imported, targets, mapping } = resolveCanonicalProcesses(processes);
    if (imported.length === 0) return { applied: false, imported: 0, canonical: 0, updated: {} };

    const [itemsResult, bomResult, cardsResult, stepsResult] = await Promise.all([
      client.query("select code, line_production, process_flow, process_routing from items"),
      client.query("select id, line_production, process_code, process_flow, process_routing from master_bom"),
      client.query("select id, routing_snapshot from kanban_process_cards"),
      client.query("select id, process_code, process_name from kanban_process_card_steps"),
    ]);
    const changedItems = itemsResult.rows.map((row) => {
      const flow = replaceRoutingValue(row.process_flow, mapping);
      const routing = replaceRoutingValue(row.process_routing, mapping);
      const lineTarget = mapping.get(String(row.line_production || ""));
      return { ...row, nextLine: lineTarget?.code || row.line_production, nextFlow: flow.value, nextRouting: routing.value, changed: Boolean(lineTarget || flow.changed || routing.changed) };
    }).filter((row) => row.changed);
    const changedBom = bomResult.rows.map((row) => {
      const flow = replaceRoutingValue(row.process_flow, mapping);
      const routing = replaceRoutingValue(row.process_routing, mapping);
      const lineTarget = mapping.get(String(row.line_production || ""));
      const processTarget = mapping.get(String(row.process_code || ""));
      return { ...row, nextLine: lineTarget?.code || row.line_production, nextProcess: processTarget?.code || row.process_code, nextFlow: flow.value, nextRouting: routing.value, changed: Boolean(lineTarget || processTarget || flow.changed || routing.changed) };
    }).filter((row) => row.changed);
    const changedCards = cardsResult.rows.map((row) => {
      const snapshot = replaceRoutingValue(row.routing_snapshot, mapping);
      return { ...row, nextSnapshot: snapshot.value, changed: snapshot.changed };
    }).filter((row) => row.changed);
    const changedSteps = stepsResult.rows.map((row) => {
      const target = mapping.get(String(row.process_code || ""));
      return target ? { ...row, nextCode: target.code, nextName: target.name } : null;
    }).filter(Boolean);

    const summary = {
      applied: apply,
      imported: imported.length,
      canonical: targets.length,
      createdCanonical: targets.filter((row) => row.needsInsert).length,
      reusedCanonical: targets.filter((row) => !row.needsInsert).length,
      updated: { items: changedItems.length, bom: changedBom.length, processCards: changedCards.length, processSteps: changedSteps.length },
      mapping: Object.fromEntries(mapping),
    };
    if (!apply) return summary;

    await client.query("begin");
    await client.query(`
      create table if not exists process_normalization_audits (
        id bigserial primary key,
        migration_key text not null unique,
        snapshot jsonb not null,
        created_at timestamptz not null default now()
      )
    `);
    await client.query(
      `insert into process_normalization_audits (migration_key, snapshot)
       values ($1, $2::jsonb)
       on conflict (migration_key) do nothing`,
      ["normalize-xlsx-processes-v1", JSON.stringify({ imported, changedItems, changedBom, changedCards, changedSteps, summary })],
    );
    for (const target of targets.filter((row) => row.needsInsert)) {
      await client.query(
        `insert into master_processes (code, name, process_type, applies_to_level, work_center, sequence, standard_time)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (code) do nothing`,
        [target.code, target.name, target.process_type, target.applies_to_level, target.work_center, target.sequence, target.standard_time],
      );
    }
    for (const row of changedItems) {
      await client.query("update items set line_production=$1, process_flow=$2::jsonb, process_routing=$3::jsonb where code=$4", [row.nextLine, JSON.stringify(row.nextFlow), JSON.stringify(row.nextRouting), row.code]);
    }
    for (const row of changedBom) {
      await client.query("update master_bom set line_production=$1, process_code=$2, process_flow=$3::jsonb, process_routing=$4::jsonb where id=$5", [row.nextLine, row.nextProcess, JSON.stringify(row.nextFlow), JSON.stringify(row.nextRouting), row.id]);
    }
    for (const row of changedCards) {
      await client.query("update kanban_process_cards set routing_snapshot=$1::jsonb, updated_at=now() where id=$2", [JSON.stringify(row.nextSnapshot), row.id]);
    }
    for (const row of changedSteps) {
      await client.query("update kanban_process_card_steps set process_code=$1, process_name=$2 where id=$3", [row.nextCode, row.nextName, row.id]);
    }
    await client.query("delete from master_processes where upper(code) like 'XLSX-%'");
    const remaining = Number((await client.query("select count(*)::int as count from master_processes where upper(code) like 'XLSX-%'")).rows[0]?.count || 0);
    if (remaining !== 0) throw new Error(`Normalisasi proses belum tuntas: ${remaining} kode XLSX masih tersisa.`);
    await client.query("commit");
    return summary;
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
};
