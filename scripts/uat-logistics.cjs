const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { chromium } = require('playwright');
const dotenv = require('../server/node_modules/dotenv');
const { Pool } = require('../server/node_modules/pg');
const jwt = require('../server/node_modules/jsonwebtoken');

dotenv.config({ path: path.join(__dirname, '..', 'server', '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env'), override: false });

const baseUrl = 'http://localhost:3000';
const outputDir = path.join(__dirname, '..', 'artifacts');
let temporarySessionJti = null;

async function getActiveAdminToken() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  try {
    const result = await pool.query(`
      select s.session_jti, u.id, u.username, u.role, u.supplier_id
      from auth_sessions s
      join users u on u.id = s.user_id
      where s.status = 'active'
        and s.revoked_at is null
        and s.expires_at > now()
        and lower(u.role) = 'admin'
      order by coalesce(s.last_activity_at, s.last_seen_at, s.created_at) desc
      limit 1
    `);
    let row = result.rows[0];
    if (!row) {
      const adminResult = await pool.query(`select id,username,role,supplier_id from users where lower(role)='admin' order by id limit 1`);
      const admin = adminResult.rows[0];
      if (!admin) throw new Error('User admin untuk UAT UI tidak tersedia.');
      temporarySessionJti = crypto.randomUUID();
      await pool.query(
        `insert into auth_sessions
         (user_id,session_jti,status,device_label,last_seen_at,last_activity_at,expires_at)
         values ($1,$2,'active','UAT Logistics',now(),now(),now()+interval '10 minutes')`,
        [admin.id, temporarySessionJti],
      );
      row = { ...admin, session_jti: temporarySessionJti };
    }
    return jwt.sign({
      id: row.id,
      username: row.username,
      role: row.role,
      supplierId: row.supplier_id || null,
      sid: row.session_jti,
    }, process.env.JWT_SECRET || 'dev-secret-change', { expiresIn: '10m' });
  } finally {
    await pool.end();
  }
}

async function cleanupTemporarySession() {
  if (!temporarySessionJti) return;
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  try {
    await pool.query('delete from auth_sessions where session_jti=$1', [temporarySessionJti]);
  } finally {
    temporarySessionJti = null;
    await pool.end();
  }
}

async function waitForApi() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      const response = await fetch('http://localhost:4000/api/health');
      if (response.ok) return;
    } catch {
      // Backend PM2 may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('Backend API belum siap setelah 30 detik.');
}

async function run() {
  await waitForApi();
  const token = await getActiveAdminToken();
  fs.mkdirSync(outputDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });

  await page.addInitScript((authToken) => localStorage.setItem('authToken', authToken), token);
  await page.goto(`${baseUrl}/dashboard`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Logistics', exact: true }).first().click();
  await page.waitForURL(`${baseUrl}/logistics`, { timeout: 10000 });
  await page.getByRole('heading', { name: 'LogiOps Planner' }).waitFor({ timeout: 20000 });
  await page.getByRole('heading', { name: 'Planner', exact: true }).waitFor();
  const verifyHelp = async (title) => {
    await page.locator('button[aria-label^="Bantuan SOP -"]').first().click();
    await page.getByText(title, { exact: true }).last().waitFor();
    await page.getByText('SOP ringkas', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
  };
  await verifyHelp('Logistics - Planner');
  await page.screenshot({ path: path.join(outputDir, 'logistics-concept-planner.png'), fullPage: true });

  await page.getByRole('button', { name: 'Supplier', exact: true }).click();
  await page.getByRole('heading', { name: 'Simulator Cycle X-Y-Z' }).waitFor();
  await verifyHelp('Logistics - Supplier');
  const pickSupplier = async (label, keyword = 'steel tube') => {
    const field = page.getByRole('combobox', { name: label, exact: true });
    await field.fill(keyword);
    const options = page.getByRole('listbox', { name: label, exact: true });
    try {
      await options.getByRole('option', { name: /^ISTW(?:\s|$)/i }).click({ timeout: 6000 });
    } catch (error) {
      const snapshot = await options.count() ? await options.ariaSnapshot() : '(tertutup)';
      throw new Error(`Dropdown ${label}: ${await field.inputValue()} / ${snapshot}\n${error.message}`);
    }
    if (!/^ISTW(?:\s|$)/.test(await field.inputValue())) throw new Error(`Supplier belum terpilih di ${label}.`);
  };
  await pickSupplier('Pilih Supplier');
  await page.getByRole('button', { name: 'Hitung kedatangan' }).click();
  await page.getByText('Selang slot').waitFor({ timeout: 10000 });

  const historyToken = 'UAT-HISTORY-TRUCK-LINK-TOKEN-12345678901234567890';
  let truckRequestEmailSent = false;
  await page.route('**/api/logistics/truck-requests**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/999/link')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 999, token: historyToken }) });
      return;
    }
    if (route.request().method() === 'POST' && url.pathname.endsWith('/999/email')) {
      truckRequestEmailSent = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sent: true, to: 'supplier-uat@example.test', email_smtp_status: 'accepted' }) });
      return;
    }
    if (route.request().method() === 'POST' && url.pathname.endsWith('/truck-requests')) {
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 1000, supplier_name: 'PT UAT SUPPLIER', token: historyToken, status: 'open', submission_count: 0 }) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: 999, supplier_name: 'PT UAT SUPPLIER', supplier_email: 'supplier-uat@example.test', status: 'open', expires_at: '2099-12-31T23:59:59.000Z', submission_count: 0, expired: false, has_recoverable_link: true, email_sent_at: truckRequestEmailSent ? '2026-11-24T08:00:00.000Z' : null, email_sent_to: truckRequestEmailSent ? 'supplier-uat@example.test' : null, email_send_count: truckRequestEmailSent ? 1 : 0, email_smtp_status: truckRequestEmailSent ? 'accepted' : null }]),
    });
  });

  const views = [
    ['Trucking', 'Trucking', 'Logistics - Trucking'],
    ['Jadwal', 'Jadwal Bongkar-Muat', 'Logistics - Jadwal'],
    ['Gate', 'Gate — Registrasi Kedatangan', 'Logistics - Gate'],
    ['Operasi', 'Operations — Queue & Timer', 'Logistics - Operasi'],
    ['Urgent', 'Urgent & Override', 'Logistics - Urgent & Override'],
    ['Kapasitas', 'Kapasitas', 'Logistics - Kapasitas'],
    ['KPI', 'KPI Logistik', 'Logistics - KPI'],
    ['Audit', 'Audit Log Logistik', 'Logistics - Audit'],
  ];
  for (const [button, heading, helpTitle] of views) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.getByRole('heading', { name: heading, exact: true }).waitFor();
    if (button === 'Gate') {
      await page.getByRole('button', { name: 'Registrasi di Luar Jadwal' }).click();
      await pickSupplier('Supplier', 'istw');
      await page.getByLabel('Nomor polisi aktual', { exact: true }).waitFor();
      const status = page.getByLabel('Status awal', { exact: true });
      await status.selectOption('HOLD');
      await status.selectOption('URGENT');
      await page.getByRole('button', { name: 'Tutup Form', exact: true }).click();
    }
    if (button === 'Trucking') {
      await page.getByText('Minta Data Armada dari Supplier', { exact: true }).waitFor();
      await pickSupplier('Supplier permintaan armada');
      await pickSupplier('Supplier master armada', 'istw');
      await page.getByRole('button', { name: 'Buat Link Supplier', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Lihat', exact: true }).click();
      await page.locator('[title="0 kendaraan sudah mengisi"]').waitFor();
      await page.getByRole('button', { name: 'Tampilkan', exact: true }).last().click();
      await page.locator(`input[value$="${historyToken}"]`).waitFor();
      await page.getByRole('button', { name: 'Sembunyikan', exact: true }).last().click();
      await page.getByRole('button', { name: 'Salin Link', exact: true }).waitFor();
      page.once('dialog', (dialog) => dialog.accept());
      await page.getByRole('button', { name: 'Kirim Email', exact: true }).click();
      await page.getByText(/Email terakhir:/).waitFor();
      await page.getByText('ACCEPTED', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Buat Link Supplier', exact: true }).click();
      await page.getByText('Link siap dikirim', { exact: true }).waitFor();
      await page.locator('input[value^="••••"]').waitFor();
    }
    if (button === 'Kapasitas') {
      if (await page.getByLabel('Nama', { exact: true }).count()) throw new Error('Form tambah Dock tampil sebelum diminta.');
      if (await page.getByLabel('Nama Shift', { exact: true }).count()) throw new Error('Form tambah Shift tampil sebelum diminta.');
      await page.getByRole('button', { name: 'Tambah Dock', exact: true }).click();
      await page.getByText('Tambah Dock', { exact: true }).last().waitFor();
      await page.getByLabel('Nama', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Batal', exact: true }).click();
      await page.getByRole('button', { name: /^Edit Dock / }).first().click();
      await page.getByText('Edit Dock', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Batal', exact: true }).click();
      await page.getByRole('button', { name: /^Edit Shift / }).first().waitFor();
      await page.getByRole('button', { name: /^Hapus Shift / }).first().waitFor();
      const deleteDock = page.getByRole('button', { name: /^Hapus Dock / }).first();
      const confirmDelete = page.waitForEvent('dialog');
      const clickDelete = deleteDock.click();
      const dialog = await confirmDelete;
      await dialog.dismiss();
      await clickDelete;
      if (!/secara permanen/.test(dialog.message())) throw new Error('Konfirmasi hapus dock belum jelas.');
      await page.getByRole('button', { name: 'Tambah Shift', exact: true }).click();
      await page.getByText('Tambah Shift & Break', { exact: true }).waitFor();
      await page.getByLabel('Nama Shift', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Batal', exact: true }).click();
    }
    if (button === 'Jadwal') {
      await page.getByText('Jadwal master tetap.', { exact: false }).waitFor();
      await page.getByRole('heading', { name: 'Visual Capacity Board' }).waitFor();
      const boardDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
      const todayWeekday = new Date(boardDate).getUTCDay();
      const weekdayPicker = page.getByRole('combobox', { name: 'Hari jadwal' });
      if (Number(await weekdayPicker.inputValue()) !== todayWeekday) throw new Error('Papan belum dibuka pada hari ini di WIB.');
      const otherWeekday = todayWeekday === 1 ? 2 : 1;
      const shiftId = await page.getByRole('combobox', { name: 'Shift board' }).inputValue();
      const dockResponse = await page.request.get(`${baseUrl}/api/logistics/docks`, { headers: { Authorization: `Bearer ${token}` } });
      const dock = (await dockResponse.json()).find((item) => item.active);
      const dailyFixture = async (route) => {
        const response = await route.fetch();
        if (!response.ok()) return route.fulfill({ response });
        const rows = await response.json();
        rows.push({ id: 'uat-board-print', dock_id: dock.id, planned_date: boardDate, planned_start_time: '08:00',
          planned_end_time: '09:00', supplier_name: 'PT. UAT Kapasitas', activity_type: 'unloading', status: 'SCHEDULED',
          supplier_id: 'UAT-A', rit: '2', appointment_number: 'APT-UAT-DAILY' });
        rows.push({ id: 'uat-board-print-b', dock_id: dock.id, planned_date: boardDate, planned_start_time: '10:00',
          planned_end_time: '11:00', supplier_id: 'UAT-B', supplier_name: 'PT. UAT Kedua', activity_type: 'unloading', status: 'SCHEDULED' });
        await route.fulfill({ response, json: rows });
      };
      const masterFixture = async (route) => {
        const response = await route.fetch();
        if (!response.ok()) return route.fulfill({ response });
        const rows = await response.json();
        rows.push({ id: 'uat-recurring-a', active: true, weekday: otherWeekday, shift_id: shiftId, dock_id: dock.id, dock_number: dock.dock_number,
          supplier_id: 'UAT-A', supplier_name: 'PT. UAT Kapasitas', activity_type: 'unloading', planned_start_time: '08:00', planned_end_time: '09:00', rit: '2' });
        await route.fulfill({ response, json: rows });
      };
      await page.route('**/api/logistics/appointments', dailyFixture);
      await page.route('**/api/logistics/schedule-masters', masterFixture);
      await page.getByRole('button', { name: 'Refresh jadwal' }).click();
      const supplierA = page.locator('button[title^="PT. UAT Kapasitas"]');
      const supplierB = page.locator('button[title^="PT. UAT Kedua"]');
      await supplierA.waitFor();
      await supplierA.getByText('UAT-A', { exact: true }).waitFor();
      const color = (element) => element.style.backgroundColor;
      const colorA = await supplierA.evaluate(color);
      const colorB = await supplierB.evaluate(color);
      if (colorA === colorB) throw new Error('Dua supplier harus punya warna berbeda.');
      await weekdayPicker.selectOption(String(otherWeekday));
      await supplierA.waitFor();
      if (await page.getByText('Pola jadwal rutin', { exact: true }).count()) throw new Error('Label lama masih terlihat pada visual board.');
      if (await supplierA.evaluate(color) !== colorA || await supplierB.count()) throw new Error('Pola master dan warna supplier harus konsisten antar hari.');
      await weekdayPicker.selectOption('all');
      for (const weekday of ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']) {
        await page.getByRole('heading', { name: weekday, exact: true }).waitFor();
        await page.getByRole('button', { name: `Cetak / PDF ${weekday}`, exact: true }).waitFor();
      }
      if (await supplierA.count() !== 2 || await supplierB.count() !== 1) throw new Error('Mode Semua Hari harus menggabungkan jadwal tanpa menduplikasinya di hari lain.');
      await weekdayPicker.selectOption(String(todayWeekday));
      await supplierB.waitFor();
      const pdfDir = path.join(__dirname, '..', 'tmp', 'pdfs');
      fs.mkdirSync(pdfDir, { recursive: true });
      const [dailyPrint] = await Promise.all([
        page.waitForEvent('popup'), page.getByRole('button', { name: 'Cetak / PDF Visual Board' }).click(),
      ]);
      await dailyPrint.getByRole('heading', { name: 'Visual Capacity Board' }).waitFor();
      await dailyPrint.locator('.booking-bar').filter({ hasText: 'UAT-A' }).waitFor();
      if (await dailyPrint.locator('.booking-bar').filter({ hasText: 'UAT-A' }).evaluate(color) !== colorA) {
        throw new Error('Warna supplier pada PDF dan papan harus sama.');
      }
      await dailyPrint.getByText('APT-UAT-DAILY', { exact: true }).waitFor();
      await dailyPrint.waitForFunction(() => globalThis.document.querySelector('#letterhead-logo')?.naturalWidth > 0);
      await dailyPrint.pdf({ path: path.join(pdfDir, 'uat-visual-capacity-board.pdf'), preferCSSPageSize: true, printBackground: true });
      await dailyPrint.close();
      await page.unroute('**/api/logistics/appointments', dailyFixture);
      await page.unroute('**/api/logistics/schedule-masters', masterFixture);
      await page.getByRole('button', { name: 'Lihat detail harian' }).click();
      const weeklyDialog = page.getByRole('dialog', { name: 'Jadwal Dock Mingguan' });
      await weeklyDialog.waitFor();
      await page.getByRole('heading', { name: 'Jadwal Dock Mingguan' }).waitFor();
      await page.getByRole('columnheader', { name: /Senin/ }).waitFor();
      const printButton = page.getByRole('button', { name: 'Cetak / PDF', exact: true });
      // Use an in-browser fixture so the print check never creates production bookings.
      const printFixture = async (route) => {
        const response = await route.fetch();
        if (!response.ok()) return route.fulfill({ response });
        const data = await response.json();
        const firstDate = data.days[0].date;
        data.reservations.push({
          date: firstDate, shiftDate: firstDate, startTime: '08:00', endTime: '09:00',
          supplierName: 'PT. UAT & <Logistik>', activityType: 'unloading', rit: '2',
          status: 'SCHEDULED', appointmentNumber: 'APT-UAT-PRINT',
        });
        await route.fulfill({ response, json: data });
      };
      await page.route('**/api/logistics/weekly-slots?*', printFixture);
      await page.getByRole('button', { name: /Minggu depan/ }).click();
      await page.getByText('PT. UAT & <Logistik>', { exact: true }).waitFor();
      const [printPage] = await Promise.all([page.waitForEvent('popup'), printButton.click()]);
      await printPage.getByRole('heading', { name: 'Jadwal Dock Mingguan' }).waitFor();
      await printPage.getByText('PT. MATRA RODA PIRANTI', { exact: true }).waitFor();
      await printPage.getByText('PT. UAT & <Logistik>', { exact: true }).waitFor();
      await printPage.waitForFunction(() => globalThis.document.querySelector('#letterhead-logo')?.naturalWidth > 0);
      await printPage.pdf({ path: path.join(pdfDir, 'uat-jadwal-dock.pdf'), preferCSSPageSize: true, printBackground: true });
      await printPage.close();
      await page.unroute('**/api/logistics/weekly-slots?*', printFixture);
      await page.getByRole('button', { name: /Minggu lalu/ }).click();
      await page.getByRole('button', { name: 'Tampilkan pilihan jam kosong' }).click();
      await page.getByRole('button', { name: 'Sembunyikan pilihan jam' }).click();
      await page.screenshot({ path: path.join(outputDir, 'logistics-weekly-board.png'), fullPage: true });
      await page.getByRole('columnheader', { name: /Senin/ }).getByRole('button').click();
      await weeklyDialog.waitFor({ state: 'hidden' });
      await page.getByText('Visual Capacity Board', { exact: true }).waitFor();
      await page.getByText('Master Jadwal Aktif', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'Lihat', exact: true }).click();
      await page.getByText('Berulang setiap minggu', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Edit', exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Sembunyikan', exact: true }).click();
      await page.getByRole('button', { name: 'Jadwal Khusus', exact: true }).click();
      await page.getByRole('heading', { name: /Tambah Jadwal/ }).waitFor();
      await page.getByRole('button', { name: 'Batal', exact: true }).click();
    }
    await verifyHelp(helpTitle);
  }

  await page.route('**/api/logistics/weekly-slots?*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('picker') !== '1') return route.continue();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const data = await response.json();
    // Simulate a grid offset after a break independently of the live shift configuration.
    data.candidateStarts = data.candidateStarts.filter((time) => time !== '12:45');
    data.days.forEach((day) => { day.slots = day.slots.filter((slot) => slot.startTime !== '12:45'); });
    await route.fulfill({ response, json: data });
  });
  await page.getByRole('button', { name: 'Jadwal', exact: true }).click();
  await page.getByRole('button', { name: 'Tambah Jadwal' }).click();
  await page.getByRole('heading', { name: /Tambah Jadwal/ }).waitFor();
  await page.getByRole('dialog', { name: /Tambah Jadwal/ }).waitFor();
  await pickSupplier('Supplier');
  await page.getByText('Pilih Jam Mulai').waitFor();
  const dayPicker = page.getByRole('group', { name: 'Pilih Hari' });
  await dayPicker.getByRole('button', { name: /Senin.*pilihan jam/ }).waitFor();
  await dayPicker.getByRole('button', { name: /Senin.*pilihan jam/ }).click();
  if (await page.getByLabel('Shift', { exact: true }).last().getByRole('option', { name: /^(Break|Istirahat)/i }).count()) {
    throw new Error('Pilihan Shift masih menampilkan record Break.');
  }
  if (!await page.getByRole('button', { name: /^11:45 Istirahat$/i }).isDisabled()) {
    throw new Error('Jam istirahat masih bisa dipilih.');
  }
  if (!await page.getByRole('button', { name: /^08:45 Melintasi Break 1$/i }).isDisabled()) {
    throw new Error('Jam sebelum break harus menjelaskan bahwa rentang proses melintasi break.');
  }
  if (!await page.getByRole('button', { name: /^12:45 Di luar interval$/i }).isDisabled()) {
    throw new Error('Jam di luar interval harus ditandai berbeda dari slot terisi.');
  }
  const slot = page.getByRole('dialog').getByRole('button', { name: /^\d\d:\d\d Tersedia$/ }).first();
  await slot.click();
  if ((await slot.getAttribute('aria-pressed')) !== 'true') throw new Error('Slot terpilih belum ditandai.');
  await page.getByRole('dialog').getByText(/^✓ .*WIB.*Dock/).waitFor();
  await page.screenshot({ path: path.join(outputDir, 'logistics-concept-slot-picker.png'), fullPage: true });
  await page.locator('.fixed.inset-0').getByRole('button').first().click();

  await page.getByRole('navigation').last().getByRole('button', { name: 'Andon TV' }).click();
  await page.getByRole('heading', { name: 'Loading & Unloading Operational Control' }).waitFor();
  await page.screenshot({ path: path.join(outputDir, 'logistics-concept-andon.png'), fullPage: true });
  await page.getByRole('button', { name: 'Bantuan SOP - Logistics - Andon TV' }).last().click();
  await page.getByText('Logistics - Andon TV', { exact: true }).last().waitFor();
  await page.getByText('SOP ringkas', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Tutup Andon TV' }).click();

  const publicPage = await context.newPage();
  const publicToken = 'UAT-PUBLIC-TRUCK-REQUEST-TOKEN-1234567890';
  let publicVehicles = [];
  await publicPage.route(`**/api/public/logistics/truck-request/${publicToken}`, async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      const current = publicVehicles.find((row) => String(row.id) === String(body.truckId));
      const vehicle = {
        id: current?.id || 9001,
        plate_number: body.plateNumber,
        truck_type: body.truckType,
        capacity_kg: body.capacityKg,
        capacity_cbm: body.capacityCbm || null,
        driver_name: body.driverName,
        driver_phone: body.driverPhone,
        submitter_name: body.submitterName,
        submitted_at: new Date().toISOString(),
        revision_count: Number(current?.revision_count || 0) + 1,
      };
      publicVehicles = current ? publicVehicles.map((row) => row.id === current.id ? vehicle : row) : [...publicVehicles, vehicle];
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, supplierName: 'PT UAT SUPPLIER', truck: { id: vehicle.id, plateNumber: vehicle.plate_number, truckType: vehicle.truck_type, capacityKg: vehicle.capacity_kg, driverName: vehicle.driver_name } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: 999999, status: 'open', expires_at: '2099-12-31T23:59:59.000Z', submission_count: publicVehicles.reduce((sum, row) => sum + row.revision_count, 0), vehicle_count: publicVehicles.length, vehicles: publicVehicles, supplier_id: 'UAT', supplier_name: 'PT UAT SUPPLIER' }),
    });
  });
  await publicPage.goto(`${baseUrl}/public/logistics/truck-request/${publicToken}`, { waitUntil: 'domcontentloaded' });
  await publicPage.getByRole('heading', { name: 'Form Data Armada' }).waitFor();
  await publicPage.getByText('PT UAT SUPPLIER', { exact: true }).first().waitFor();
  await publicPage.getByLabel('Nama Pengisi *').fill('PIC UAT');
  await publicPage.getByLabel('Nomor Polisi *').fill('B 1234 UAT');
  await publicPage.getByLabel('Jenis / Kategori Armada *').fill('Wingbox');
  await publicPage.getByLabel('Kapasitas Kendaraan (kg) *').fill('8000');
  await publicPage.getByLabel('Nama Driver *').fill('Driver UAT');
  await publicPage.getByLabel('Nomor Telepon Driver *').fill('081234567890');
  await publicPage.getByRole('button', { name: 'Kirim Data Armada' }).click();
  await publicPage.getByText('Data armada berhasil dikirim', { exact: true }).waitFor();
  await publicPage.getByText('1 armada', { exact: true }).waitFor();
  await publicPage.getByRole('button', { name: 'Edit', exact: true }).click();
  await publicPage.getByText('Mode revisi: B 1234 UAT', { exact: true }).waitFor();
  await publicPage.getByLabel('Nama Driver *').fill('Driver UAT Revisi');
  await publicPage.getByRole('button', { name: 'Simpan Revisi Armada' }).click();
  await publicPage.getByText('2 versi', { exact: false }).waitFor();
  await publicPage.close();

  if (pageErrors.length > 0) throw new Error(`Browser error: ${pageErrors.join(' | ')}`);
  console.log('UAT UI Logistics Main Menu PASS');
  console.log('Checked: main menu + /logistics route, secure supplier-link UI, supplier email action and SMTP history, repeated public submissions, vehicle history and revision, SOP context for every Logistics submenu, LOGITRUCK navigation, Planner, Supplier cycle, Trucking, fixed workday master schedule, date-specific special schedule, Jadwal slot picker, flexible actual truck at Gate API, Operations, Urgent, on-demand Capacity forms, Admin edit controls, KPI, Audit, Andon TV.');
  await context.close();
  await browser.close();
  await cleanupTemporarySession();
}

run().catch(async (error) => {
  await cleanupTemporarySession().catch(() => {});
  console.error('UAT UI Logistics Main Menu FAILED');
  console.error(error.message || error);
  process.exit(1);
});
