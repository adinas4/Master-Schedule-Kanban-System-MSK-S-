import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle, AlertTriangle, Clock, Plus, Save, Trash2, Package, 
  RefreshCw, Download, Printer, Sparkles, MessageSquare, X, Copy, Loader2, 
  Trophy, Star, Split, CalendarDays, Wand2, ArrowRightCircle, Percent, 
  Image as ImageIcon, Upload, CalendarOff, Search, Filter, Users, Edit, Bell,
  FileSpreadsheet, ChevronDown, FileUp, Calendar, Bot, Send, MessageCircle, 
  Minimize2, FileText, Mail, Truck, GitFork, LogOut, Lock, User, Rocket,
  QrCode, BarChart3, ArrowDownUp, MapPin, TrendingDown, TrendingUp, Scissors,
  Play, Pause, Eye, EyeOff, Check, X as XIcon, Coins, ListChecks, HelpCircle,
  ShieldCheck, Menu as MenuIcon
} from 'lucide-react';
import LoginScreen from './components/LoginScreen';
import logoMatra from './assets/logo-matra.png';
import logoPrl from './assets/kop-mrp.png';
import {
  parseModelCodes,
  buildModelMap,
  formatModelCodes,
  joinModelCodes,
} from './utils/modelUtils';
import { formatMaterialSpecification } from './utils/materialSpecification';
import { formatMasterLocationLabel } from './utils/masterLocation';
import { buildPrlPdf } from './utils/prlPdf';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { useScheduleStore } from './stores/useScheduleStore';
import {
  MAIN_MENU_DESCRIPTIONS,
  REPORT_DESCRIPTIONS,
  REPORT_GROUP_DESCRIPTIONS,
} from './data/menuDescriptions';

const standardKanbanIdFormat = 'KB-{CATEGORY}-{UNIQ}';
const standardKanbanCardIdFormat = 'KB-{CATEGORY}-{UNIQ}-{TOTAL:02}-{SEQ:02}';
const standardKanbanQrRule = 'KANBAN_ID|ITEM|CATEGORY|QTY|AREA|CYCLE|RIT|TIME';

// PENTING: Hapus tanda '//' di bawah ini di komputer Anda agar fitur Excel aktif

const TabDashboard = React.lazy(() => import('./tabs/TabDashboard'));
const TabInbound = React.lazy(() => import('./tabs/TabInbound'));
const TabFifo = React.lazy(() => import('./tabs/TabFifo'));
const TabInventory = React.lazy(() => import('./tabs/TabInventory'));
  const TabPrl = React.lazy(() => import('./tabs/TabPrl'));
const TabMasterRef = React.lazy(() => import('./tabs/TabMasterRef'));
const TabKanban = React.lazy(() => import('./tabs/TabKanban'));
const TabReports = React.lazy(() => import('./tabs/TabReports'));
const TabSubcon = React.lazy(() => import('./tabs/TabSubcon'));
const TabQuality = React.lazy(() => import('./tabs/TabQuality'));
const TabSettings = React.lazy(() => import('./tabs/TabSettings'));
const TabSupplierPortal = React.lazy(() => import('./tabs/TabSupplierPortal'));
const TabAuditLogs = React.lazy(() => import('./tabs/TabAuditLogs'));
const TabAndon = React.lazy(() => import('./tabs/TabAndon'));
const TabLogistics = React.lazy(() => import('./tabs/TabLogisticsConcept'));
const PublicTruckRequestPage = React.lazy(() => import('./public/PublicTruckRequestPage'));
const PublicIdentificationLabelPage = React.lazy(() => import('./components/IdentificationLabelModal').then((module) => ({
  default: module.PublicIdentificationLabelPage,
})));

const NOTIFICATION_MODULE_OPTIONS = [
  { value: 'all', label: 'Semua Modul' },
  { value: 'BOM', label: 'BOM' },
  { value: 'Kanban', label: 'Kanban' },
  { value: 'Stock Opname', label: 'Stock Opname' },
  { value: 'Inbound', label: 'Inbound' },
  { value: 'Auth', label: 'Auth' },
  { value: 'Master Ref', label: 'Master Ref' },
  { value: 'System', label: 'System' },
  { value: 'Activity', label: 'Activity' },
];

const HELP_REPORT_LABELS = {
  rekap: 'Report Rekap Supplier/PO',
  scorecard: 'Rapor Kinerja Supplier',
  'stock-coverage': 'Stock Coverage',
  'daily-stock-summary': 'Daily Stock Summary',
  'stock-by-customer': 'Stok per Customer',
  'slow-moving': 'Slow & Dead Stock',
  'item-summary': 'Laporan per Barang',
  'rn-report': 'Laporan per RN',
  'master-po-report': 'Laporan Master PO',
  'inbound-performance': 'Inbound Performance',
  'inbound-matrix': 'Delivery Matrix Inbound',
  'fifo-violations': 'FIFO Violation Log',
  'inventory-value': 'Inventory Value',
  'supplier-shortage': 'Report Shortage Supplier',
  'all-mutations': 'All Laporan Mutasi',
  'sasaran-mutu': 'Sasaran Mutu',
  'qc-report': 'Laporan QC',
  'outstanding-prl': 'Outstanding PRL',
  'capacity-planning': 'Capacity Planning',
};

const REPORT_CATEGORY_BY_TAB = {
  rekap: 'supplier',
  scorecard: 'supplier',
  'supplier-shortage': 'supplier',
  'stock-coverage': 'inventory',
  'daily-stock-summary': 'inventory',
  'stock-by-customer': 'inventory',
  'slow-moving': 'inventory',
  'item-summary': 'inventory',
  'fifo-violations': 'inventory',
  'inventory-value': 'inventory',
  'all-mutations': 'inventory',
  'rn-report': 'inbound',
  'master-po-report': 'inbound',
  'inbound-performance': 'inbound',
  'inbound-matrix': 'inbound',
  'sasaran-mutu': 'supplier',
  'qc-report': 'quality',
  'outstanding-prl': 'prl',
  'capacity-planning': 'production',
};

const HELP_MASTER_REF_LABELS = {
  org: 'Org',
  vendor: 'Vendor',
  customer: 'Customer',
  bom: 'BOM',
  model: 'Model',
  process: 'Process',
  category: 'Category',
  item: 'Item',
  packing: 'Packing',
  config: 'Config',
};

const HELP_KANBAN_LABELS = {
  master: 'Setup Master Kanban',
  dashboard: 'Dashboard Kanban',
  items: 'Kanban Item',
  requests: 'Kanban Request',
  dn: 'Delivery Note',
  delivery: 'Delivery',
  receiving: 'Receiving',
  empty: 'Kanban Kosong',
  production: 'Production',
  scan: 'Scan QR',
};

const QUALITY_TAB_PATHS = {
  incoming: 'incoming-rn',
  production: 'production-ng',
  material: 'material-ng-line',
  return: 'delivery-return',
  millsheet: 'mill-sheet',
  cases: 'qc-check-log',
};

const QUALITY_PATH_TABS = Object.fromEntries(Object.entries(QUALITY_TAB_PATHS).map(([key, value]) => [value, key]));

const INVENTORY_TAB_PATHS = {
  overview: 'overview',
  stock: 'kartu-stok',
  lot: 'kartu-stok-lot',
  opname: 'stock-opname',
  packing: 'packing',
};

const INVENTORY_PATH_TABS = {
  overview: 'overview',
  stock: 'stock',
  'kartu-stok': 'stock',
  lot: 'lot',
  'kartu-stok-lot': 'lot',
  opname: 'opname',
  'stock-opname': 'opname',
  packing: 'packing',
};

const normalizeAppPathSegment = (value) => String(value || '').trim().toLowerCase().replace(/_/g, '-');

const parseAppRouteFromLocation = () => {
  if (typeof window === 'undefined') return { mainTab: 'dashboard' };
  const normalizedPath = String(window.location.pathname || '/')
    .replace(/\/+/g, '/')
    .replace(/\/$/, '');
  const [, firstRaw = '', secondRaw = ''] = normalizedPath.split('/');
  const first = normalizeAppPathSegment(firstRaw);
  const second = normalizeAppPathSegment(secondRaw);
  if (!first) return { mainTab: 'dashboard' };
  if (first === 'preview' && second === 'logistics') return { mainTab: 'logistics' };
  if (['logistics', 'logistic', 'logistik'].includes(first)) return { mainTab: 'logistics' };
  if (['dashboard', 'home'].includes(first)) return { mainTab: 'dashboard' };
  if (['inbound', 'inbound-schedule', 'monitoring'].includes(first)) return { mainTab: 'monitoring' };
  if (first === 'quality' || first === 'qc') {
    const qualityTab = QUALITY_PATH_TABS[second] || (Object.prototype.hasOwnProperty.call(QUALITY_TAB_PATHS, second) ? second : 'incoming');
    return { mainTab: 'quality', qualityTab };
  }
  if (first === 'inventory') {
    return { mainTab: 'inventory', inventoryTab: INVENTORY_PATH_TABS[second] || 'overview' };
  }
  if (['field', 'lapangan'].includes(first)) {
    if (['production', 'produksi'].includes(second)) {
      return {
        mainTab: 'kanban',
        kanbanView: 'board',
        kanbanSubTab: 'production',
        fieldQuickAction: 'production',
      };
    }
    return {
      mainTab: 'kanban',
      kanbanView: 'board',
      kanbanSubTab: 'receiving',
      fieldQuickAction: 'pcd',
    };
  }
  if (first === 'kanban') {
    const kanbanSubTab = second || 'requests';
    return {
      mainTab: 'kanban',
      kanbanView: kanbanSubTab === 'master' ? 'master' : 'board',
      kanbanSubTab: kanbanSubTab === 'master' ? 'items' : kanbanSubTab,
    };
  }
  if (['fifo', 'management-fifo'].includes(first)) return { mainTab: 'fifo' };
  if (first === 'prl') return { mainTab: 'prl' };
  if (first === 'production' && ['andon', 'andon-tv', 'tv'].includes(second)) return { mainTab: 'andon' };
  if (first === 'subcon') return { mainTab: 'subcon' };
  if (['supplier', 'supplier-portal'].includes(first)) return { mainTab: 'supplier' };
  if (['master-reference', 'master-referensi', 'masterref'].includes(first)) {
    return { mainTab: 'masterref', masterRefTab: second || 'org' };
  }
  if (['reports', 'laporan'].includes(first)) return { mainTab: 'reports', reportTab: second || 'rekap' };
  if (first === 'settings' || first === 'pengaturan') return { mainTab: 'settings' };
  if (first === 'audit') return { mainTab: 'audit' };
  return { mainTab: 'dashboard' };
};

const buildAppPathFromState = ({
  mainTab,
  activeInventoryHelpTab,
  activeQualityHelpTab,
  kanbanView,
  kanbanSubTab,
  masterRefTab,
  reportTab,
}) => {
  const tab = String(mainTab || 'dashboard');
  if (tab === 'dashboard') return '/dashboard';
  if (tab === 'logistics') return '/logistics';
  if (tab === 'monitoring') return '/inbound';
  if (tab === 'quality') return `/quality/${QUALITY_TAB_PATHS[activeQualityHelpTab] || 'incoming-rn'}`;
  if (tab === 'inventory') return `/inventory/${INVENTORY_TAB_PATHS[activeInventoryHelpTab] || 'overview'}`;
  if (tab === 'kanban') {
    return kanbanView === 'master'
      ? '/kanban/master'
      : `/kanban/${normalizeAppPathSegment(kanbanSubTab) || 'requests'}`;
  }
  if (tab === 'fifo') return '/fifo';
  if (tab === 'prl') return '/prl';
  if (tab === 'andon') return '/production/andon';
  if (tab === 'subcon') return '/subcon';
  if (tab === 'supplier') return '/supplier';
  if (tab === 'masterref') return `/master-reference/${normalizeAppPathSegment(masterRefTab) || 'org'}`;
  if (tab === 'reports') return `/reports/${normalizeAppPathSegment(reportTab) || 'rekap'}`;
  if (tab === 'settings') return '/settings';
  if (tab === 'audit') return '/audit';
  return '/dashboard';
};

const HELP_CONTENT = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Pantau ringkasan operasional, risiko keterlambatan, dan tindak lanjut lintas modul.',
    sop: [
      'Cek kartu ringkasan harian untuk membaca kondisi PRL, kanban, inbound, inventory, quality, dan master data.',
      'Prioritaskan kartu atau notifikasi yang menunjukkan stok kritis, inbound terlambat, request pending, atau data master tidak lengkap.',
      'Klik menu terkait untuk menelusuri sumber angka sebelum membuat koreksi transaksi.',
      'Jika angka kosong atau tidak wajar, validasi master referensi, periode laporan, dan histori mutasi.',
      'Gunakan dashboard sebagai monitoring awal; input atau koreksi tetap dilakukan di menu transaksi masing-masing.',
    ],
    links: [
      { label: 'Inbound Schedule', description: 'Cek jadwal datang, pending, partial, dan follow up supplier.', mainTab: 'monitoring' },
      { label: 'Kanban Board', description: 'Cek request, reserved, delivery, receiving, dan kartu kosong.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'requests' },
      { label: 'Inventory', description: 'Cek on hand, reserved, available, dan kartu stok.', mainTab: 'inventory' },
      { label: 'Quality Control', description: 'Cek incoming QC, hold/reject, dan case mutu terbuka.', mainTab: 'quality' },
      { label: 'Laporan Mutasi', description: 'Cek aliran masuk dan keluar material bila angka dashboard perlu ditelusuri.', mainTab: 'reports', reportTab: 'all-mutations' },
    ],
  },
  monitoring: {
    title: 'Inbound Schedule',
    subtitle: 'Kelola PO inbound, jadwal kedatangan, penerimaan aktual, dan follow up supplier.',
    sop: [
      'Gunakan filter tanggal, supplier, status, dan pencarian PO/item untuk memastikan baris yang diproses benar.',
      'Untuk penerimaan aktual, pilih PO, isi tanggal tiba, No. SJ/DO, nomor polisi, nama sopir, remarks, lalu masukkan qty per item.',
      'No. SJ/DO wajib unik per supplier. Jika nomor sudah pernah dipakai, cek duplikasi sebelum menyimpan.',
      'Validasi tanggal jadwal terhadap surat jalan aktual; kedatangan H-1 tetap dihitung On Time dengan tanda H-1 Early.',
      'Aktifkan Izin Over Qty hanya bila penerimaan melebihi sisa PO sudah disetujui oleh pihak berwenang.',
      'Gunakan Kirim PDF Langsung untuk mengirim schedule resmi ke supplier; gunakan Reminder untuk follow up jadwal yang belum terpenuhi.',
      'Reminder dan kirim PDF sama-sama mencatat metadata email pada baris schedule, sehingga indikator email dan riwayat tetap konsisten.',
      'Setelah receiving tersimpan, cek perubahan stok di Inventory, antrian Incoming QC, dan laporan inbound.',
      'Jika status tidak berubah, refresh data lalu telusuri transaksi sumber lewat Global Search, notifikasi, atau laporan mutasi.',
    ],
    links: [
      { label: 'Quality Control', description: 'Cek Incoming RN setelah penerimaan dan validasi RN + No. SJ/DO.', mainTab: 'quality' },
      { label: 'Inventory', description: 'Validasi lot, saldo, dan status stok setelah receiving.', mainTab: 'inventory' },
      { label: 'Inbound Performance', description: 'Cek kinerja kedatangan supplier dan ketepatan schedule vs aktual.', mainTab: 'reports', reportTab: 'inbound-performance' },
      { label: 'Laporan QC', description: 'Cek item datang, Qty OK/NG, dan PPM dari penerimaan.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
  kanban: {
    title: 'Kanban Board',
    subtitle: 'Proses scan, request, delivery, receiving, dan kanban kosong.',
    sop: [
      'Mulai dari scan QR untuk mencatat konsumsi atau status kartu.',
      'QR Kanban menunjukkan kartu dan kebutuhan item, bukan nomor lot fisik. Untuk bukti lot aktual, gunakan QR Label Lot/Part dari Inventory > Kartu Stok per Lot.',
      'Jika stok habis atau Available tidak cukup, cek Kanban Kosong dan buat request kanban dari Kanban ID yang sesuai.',
      'Request manual dari Kanban ID mengisi item/on hand/qty otomatis dan menyimpan catatan kartu agar operator memakai kartu yang sama saat scan.',
      'Request yang masih aktif menjadi Reserved di Inventory sampai request ditutup, diterima, dibatalkan, atau ditolak.',
      'Jika konfigurasi supply source memakai PRL, qty request divalidasi terhadap sisa PRL bulan berjalan dan dapat muncul sebagai Over PRL.',
      'Create Schedule hanya muncul untuk supplier/vendor dengan role Schedule. Vendor role Delivery Note diproses lewat DN Register/Delivery tanpa popup schedule.',
      'Untuk incoming dari supplier, scan QR Label Incoming yang dicetak supplier dari Supplier Portal > Tracking DN.',
      'Flow Subcon diarahkan ke proses Subcon dan tidak diproses otomatis oleh user produksi biasa.',
      'Lanjutkan proses ke Delivery/Receiving sampai stok, reservasi, dan status request berubah sesuai transaksi.',
      'Untuk pelanggaran FIFO, Over PRL, atau konsumsi tanpa reorder, cek notifikasi, health request, dan laporan terkait.',
    ],
    links: [
      { label: 'Scan QR', description: 'Input konsumsi atau perpindahan kanban.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'scan' },
      { label: 'Manual Request', description: 'Buat request dari Kanban ID lalu kirim ke Scan.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'requests' },
      { label: 'Kanban Kosong', description: 'Cek kartu kosong yang perlu diisi ulang.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'empty' },
      { label: 'Inventory', description: 'Cek efek request/scan ke reserved, available, dan stok.', mainTab: 'inventory' },
      { label: 'PRL', description: 'Cek sisa PRL bulan berjalan bila request terkena Over PRL.', mainTab: 'prl' },
      { label: 'Subcon', description: 'Lanjutkan kartu yang terdeteksi sebagai flow Subcon.', mainTab: 'subcon' },
    ],
  },
  quality: {
    title: 'Quality Control',
    subtitle: 'Kontrol mutu receiving, klaim supplier, dan sasaran mutu operasional.',
    sop: [
      'Incoming dari RN atau Inbound masuk ke Incoming QC sebagai sampling; kolom Source menampilkan RN dan No. SJ/DO untuk validasi dokumen.',
      'Jika hasil incoming sampling OK, Release barang agar stok bisa dipakai produksi.',
      'Jika RN sudah dibatalkan/reversal karena salah item, qty, SJ/DO, atau tanggal, QC tidak boleh Release/Hold/Reject/Return lagi. Row tersebut ditutup dengan Close Review sebagai bukti koreksi.',
      'Close Review RN batal hanya memastikan alasan reversal jelas, stok/PO/schedule sudah kembali benar, dan penerimaan baru dibuat ulang bila barang fisik tetap diterima.',
      'Jika masalahnya defect/NG material, jangan batalkan RN. Gunakan Hold, Reject, atau Return Supplier agar histori kualitas supplier tetap tercatat.',
      'Jika raw material NG baru ditemukan di line setelah release, jangan batalkan RN dan jangan balik ke Incoming QC. Catat sebagai Material NG Line.',
      'Pada Material NG Line, pilih item lalu ketik/cari batch FIFO/RN, isi qty NG, line, proses, operator/shift, dan detail defect. Sistem akan menahan stok batch terkait.',
      'Gunakan disposition Sortir, Return, Scrap, Rework, atau Use As Is sesuai keputusan QC. Performance supplier membaca QC incoming dan Line Claim.',
      'Gunakan Laporan QC untuk membaca seluruh item datang, Qty OK/NG, total PPM, case open, top defect, dan performance supplier.',
    ],
    links: [
      { label: 'Inbound Schedule', description: 'Cek dokumen penerimaan sumber quality.', mainTab: 'monitoring' },
      { label: 'Inventory', description: 'Validasi lot, batch hold, dan stok available setelah QC.', mainTab: 'inventory' },
      { label: 'Laporan QC', description: 'Pantau item datang, PPM, defect, dan performance QC supplier.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
  fifo: {
    title: 'Management FIFO',
    subtitle: 'Kelola lot masuk, lot keluar, dan urutan oldest first.',
    sop: [
      'Terima material melalui RN/Inbound agar lot, tanggal received, tanggal produksi, expiry, dan No. SJ/DO tercatat.',
      'Setelah receiving membuat lot, cetak Label Lot/Part dari Inventory > Kartu Stok per Lot lalu tempel ke barang fisik.',
      'Saat issue material, pakai lot paling tua atau lot expiry terdekat sesuai konfigurasi FIFO kategori item.',
      'Scan kanban dipakai untuk konsumsi/request, sedangkan scan label lot dipakai untuk memastikan item dan lot fisik saat cek aktual atau stok opname.',
      'Jika QC menahan atau reject batch, jangan keluarkan lot tersebut sampai disposition selesai.',
      'Jika aktual lot berbeda dari sistem, catat koreksi lewat stok opname atau transaksi penyesuaian dan dokumentasikan penyebabnya.',
      'Pelanggaran FIFO dibaca di laporan FIFO Violation Log dan dibandingkan dengan Kartu Stok per Lot.',
    ],
    links: [
      { label: 'Inventory', description: 'Cek saldo per item, batch, dan Kartu Stok per Lot.', mainTab: 'inventory' },
      { label: 'Quality Control', description: 'Pastikan batch hold/reject tidak dipakai sebelum disposition selesai.', mainTab: 'quality' },
      { label: 'FIFO Violation Log', description: 'Baca pelanggaran urutan lot.', mainTab: 'reports', reportTab: 'fifo-violations' },
      { label: 'All Laporan Mutasi', description: 'Telusuri mutasi masuk/keluar.', mainTab: 'reports', reportTab: 'all-mutations' },
    ],
  },
  inventory: {
    title: 'Inventory',
    subtitle: 'Pantau on hand, reserved, available, kartu stok, lot FIFO, dan stok opname.',
    sop: [
      'Gunakan pencarian item untuk cek saldo on hand, reserved, available, dan threshold min/max.',
      'Reserved adalah kebutuhan kanban/request aktif, bukan stok fisik. Available dihitung dari On Hand dikurangi Reserved.',
      'Jika On Hand 0 tetapi Reserved masih ada, Available menjadi minus. Artinya ada kebutuhan aktif yang belum terpenuhi, bukan stok fisik benar-benar negatif.',
      'Klik detail atau analytics pada kartu item untuk membaca sumber angka, aging, min/max, dan relasi kebutuhan.',
      'Cek Kartu Stok dan Kartu Stok per Lot untuk melihat histori transaksi, batch, No. SJ/DO, dan sisa qty.',
      'Untuk memastikan koneksi aktual, pilih batch di Kartu Stok per Lot, klik Label Lot/Part, print, lalu tempel ke barang yang diterima.',
      'Saat stok opname, cocokkan barang fisik dengan QR Label Lot/Part. Jika lot fisik berbeda dari urutan FIFO sistem, catat koreksi dan indikasi pelanggaran FIFO.',
      'Batch QC Hold/Reject tidak boleh dianggap available untuk produksi sampai QC memberi disposition final.',
      'Jika saldo hilang setelah sync, cek sumber kanban/RN, laporan mutasi, dan referensi master item.',
    ],
    links: [
      { label: 'Kanban Board', description: 'Cek sumber sync dan status kartu.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'items' },
      { label: 'Management FIFO', description: 'Cek urutan lot FIFO dan lot yang harus dipakai lebih dulu.', mainTab: 'fifo' },
      { label: 'Laporan Mutasi', description: 'Telusuri transaksi masuk dan keluar.', mainTab: 'reports', reportTab: 'all-mutations' },
      { label: 'Master Item', description: 'Validasi kategori, lokasi, supplier, customer, model, packing.', mainTab: 'masterref', masterRefTab: 'item' },
      { label: 'Quality Control', description: 'Cek batch yang masih hold/reject sebelum dipakai produksi.', mainTab: 'quality' },
    ],
  },
  subcon: {
    title: 'Subcon',
    subtitle: 'Kelola kebutuhan dan pergerakan material subcontractor.',
    sop: [
      'Pastikan vendor bertipe/berperan Subcon, warehouse subcon, routing BOM, dan item terkait sudah lengkap di Master Referensi.',
      'Buka BOM Routing Subcon untuk melihat item yang memiliki langkah proses Subcon sebelum membuat pengiriman.',
      'Catat Kirim Bahan/RM ke Subcon dengan vendor, tanggal, nomor SJ Subcon, item, qty, dan catatan yang jelas.',
      'Gunakan DO Subcon atau referensi dokumen yang tersedia saat menerima hasil dari vendor.',
      'Catat Receipt Subcon agar saldo warehouse subcon, inventory internal, dan histori proses tetap sinkron.',
      'Pantau Subcon Stock Card untuk melihat saldo per item/vendor dan membandingkan pergerakan keluar/masuk.',
      'Jika ada selisih, tahan proses berikutnya sampai dokumen, stok, dan pihak terkait sudah dikonfirmasi.',
    ],
    links: [
      { label: 'Inventory', description: 'Cek stok yang terdampak proses subcon.', mainTab: 'inventory' },
      { label: 'Master Vendor', description: 'Validasi vendor Subcon, role, email, dan warehouse terkait.', mainTab: 'masterref', masterRefTab: 'vendor' },
      { label: 'Master Item', description: 'Validasi routing BOM, kategori Subcon, dan relasi item.', mainTab: 'masterref', masterRefTab: 'item' },
      { label: 'Laporan Mutasi', description: 'Cek histori material keluar/masuk Subcon.', mainTab: 'reports', reportTab: 'all-mutations' },
    ],
  },
  prl: {
    title: 'PRL',
    subtitle: 'Daftar kebutuhan part per model dan bulan.',
    sop: [
      'Pilih tahun, bulan fokus, model, category, dan supplier sebelum menampilkan kebutuhan.',
      'Pastikan model item berasal dari Master Model dan master item hanya memakai kode model yang valid.',
      'Import PRL dari template yang benar, cek riwayat import, lalu validasi item, model, supplier, dan qty per bulan.',
      'Review qty kebutuhan, forecast, suggested qty, dan mapping item sebelum PRL dirilis.',
      'Rilis PRL setelah kebutuhan disetujui; PRL menjadi referensi forecast supplier dan kontrol supply source bila mode PRL aktif.',
      'Gunakan PRL to Supplier untuk menyiapkan preview/print kebutuhan supplier setelah data rilis.',
      'Jika scan/request kanban ditolak karena PRL belum ada atau Over PRL, cek PRL bulan berjalan dan sisa PRL item tersebut.',
      'Pantau Outstanding PRL untuk memastikan kebutuhan yang sudah rilis benar-benar ditindaklanjuti.',
    ],
    links: [
      { label: 'Master Model', description: 'Validasi kode model sumber PRL.', mainTab: 'masterref', masterRefTab: 'model' },
      { label: 'Master Item', description: 'Cek mapping item ke model/supplier/customer.', mainTab: 'masterref', masterRefTab: 'item' },
      { label: 'Kanban Request', description: 'Cek request yang memakai validasi PRL dan status Over PRL.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'requests' },
      { label: 'Outstanding PRL', description: 'Cek PRL yang belum selesai.', mainTab: 'reports', reportTab: 'outstanding-prl' },
    ],
  },
  masterref: {
    title: 'Master Referensi',
    subtitle: 'Sumber utama Org, Vendor, Customer, Model, Process, Category, Packing, Config, dan Item.',
    sop: [
      'Tambah atau update referensi dari tab yang sesuai: org, vendor, customer, model, process, category, item, packing, atau config.',
      'Pastikan kode referensi unik, konsisten, dan tidak berubah sembarangan karena dipakai transaksi lintas modul.',
      'Lengkapi relasi item ke supplier, customer, model, lokasi, kategori, packing, process routing, dan parameter min/max.',
      'Set vendor type/role dengan benar: Supplier Schedule, Delivery Note, atau Subcon menentukan alur Inbound, DN, dan Subcon.',
      'Pastikan email vendor diisi dan valid agar Kirim PDF Langsung, Reminder, dan notifikasi supplier dapat terkirim.',
      'Gunakan pencarian di setiap tab untuk validasi data sebelum import atau proses transaksi.',
      'Konfigurasi format DN, RN, SJ Subcon, PRL, QR, FIFO method, QC status, dan supply source dilakukan di tab Config.',
      'Jangan mengisi default manual di modul lain; modul operasional harus mengambil data dari Master Referensi.',
      'Setelah update besar, cek Dashboard, Inventory, Kanban, PRL, dan laporan untuk memastikan data terbaca benar.',
    ],
    links: [
      { label: 'Master Item', description: 'Mapping referensi ke item.', mainTab: 'masterref', masterRefTab: 'item' },
      { label: 'Master Model', description: 'Sumber kode model.', mainTab: 'masterref', masterRefTab: 'model' },
      { label: 'Master Vendor', description: 'Sumber supplier/vendor.', mainTab: 'masterref', masterRefTab: 'vendor' },
      { label: 'Master Config', description: 'Atur format dokumen, QR, FIFO, QC status, dan supply source.', mainTab: 'masterref', masterRefTab: 'config' },
      { label: 'Setup Kanban', description: 'Generate dan cek master kanban dari referensi item.', mainTab: 'kanban', kanbanView: 'master' },
    ],
  },
  settings: {
    title: 'Pengaturan',
    subtitle: 'Atur parameter sistem, akses, dan konfigurasi pendukung.',
    sop: [
      'Ubah konfigurasi hanya jika dampaknya sudah dipahami oleh admin dan sudah disetujui.',
      'Kelola user, role, akses menu, dan parameter sistem sesuai tanggung jawab operasional.',
      'Cek kembali master referensi setelah perubahan konfigurasi yang memengaruhi transaksi.',
      'Lakukan uji singkat pada menu terdampak setelah konfigurasi disimpan.',
      'Gunakan Audit Log untuk menelusuri perubahan penting dan aktivitas user.',
    ],
    links: [
      { label: 'Master Config', description: 'Cek konfigurasi operasional yang dipakai transaksi.', mainTab: 'masterref', masterRefTab: 'config' },
      { label: 'Master Vendor', description: 'Cek email dan role supplier/subcon yang terdampak setting email.', mainTab: 'masterref', masterRefTab: 'vendor' },
      { label: 'Audit Log', description: 'Telusuri perubahan user, akses, dan konfigurasi.', mainTab: 'audit' },
    ],
  },
  audit: {
    title: 'Audit Log',
    subtitle: 'Lacak aktivitas dan perubahan penting di sistem.',
    sop: [
      'Gunakan filter user, modul, status, dan rentang tanggal untuk mempersempit pencarian aktivitas.',
      'Buka detail audit sebelum melakukan koreksi data atau eskalasi masalah.',
      'Bandingkan temuan audit dengan transaksi sumber di laporan mutasi, inbound, kanban, atau master referensi.',
      'Catat aktivitas berisiko seperti perubahan master, pembatalan transaksi, dan update akses user.',
      'Gunakan hasil audit sebagai bukti pendukung, bukan sebagai tempat koreksi transaksi.',
    ],
    links: [
      { label: 'Pengaturan', description: 'Cek konfigurasi dan akses.', mainTab: 'settings' },
      { label: 'Laporan Mutasi', description: 'Bandingkan aktivitas dengan transaksi.', mainTab: 'reports', reportTab: 'all-mutations' },
    ],
  },
  reports: {
    title: 'Laporan',
    subtitle: 'Baca rekap operasional, mutasi, performa, FIFO, shortage, dan capacity planning.',
    sop: [
      'Pilih jenis laporan dari menu Laporan sesuai kebutuhan analisis.',
      'Isi periode, supplier, kategori, lokasi, model, atau filter lain yang diperlukan.',
      'Tampilkan data lalu cek total, status, dan baris exception sebelum export atau print.',
      'Gunakan Print/PDF atau export hanya setelah filter dan periode sudah benar.',
      'Jika laporan kosong, cek periode, kategori, lokasi, serta apakah transaksi sumber sudah tercatat.',
      'Untuk angka yang tidak sesuai, telusuri detail melalui laporan mutasi, inbound, kanban, atau master referensi.',
    ],
    links: [
      { label: 'All Laporan Mutasi', description: 'Sumber utama histori masuk/keluar.', mainTab: 'reports', reportTab: 'all-mutations' },
      { label: 'FIFO Violation Log', description: 'Cek pelanggaran FIFO.', mainTab: 'reports', reportTab: 'fifo-violations' },
      { label: 'Inventory', description: 'Bandingkan saldo laporan dengan overview.', mainTab: 'inventory' },
      { label: 'Inbound Schedule', description: 'Cek transaksi sumber inbound.', mainTab: 'monitoring' },
    ],
  },
  supplier: {
    title: 'Supplier Portal',
    subtitle: 'Area supplier untuk melihat jadwal, dokumen, dan tindak lanjut pengiriman.',
    sop: [
      'Supplier login lalu cek jadwal dan kebutuhan pengiriman yang aktif.',
      'Buka Tracking DN, expand detail DN, lalu cetak Label Incoming per package sebelum barang dikirim.',
      'Isi Qty Kirim Aktual jika pengiriman partial, isi Lot Supplier, dan gunakan custom package jika packing aktual tidak sesuai SNP.',
      'Update status sesuai proses yang tersedia agar admin dapat memantau progress pengiriman.',
      'Koordinasikan perubahan jadwal, qty, atau dokumen melalui Inbound Schedule dan notifikasi terkait.',
    ],
    links: [
      { label: 'Inbound Schedule', description: 'Cek jadwal pengiriman.', mainTab: 'monitoring' },
      { label: 'Report Rekap', description: 'Cek rekap supplier/PO.', mainTab: 'reports', reportTab: 'rekap' },
    ],
  },
  logistics: {
    title: 'Logistics',
    subtitle: 'Rencanakan slot dock, armada, antrean gate, dan proses loading/unloading.',
    sop: [
      'Mulai dari Planner untuk meninjau kebutuhan muatan, armada, gudang, dan rencana operasional.',
      'Pastikan cycle supplier, rit, jam delivery, dock, shift, break, dan armada sudah lengkap sebelum membuat jadwal.',
      'Buat appointment pada slot yang tersedia; sistem memeriksa bentrok dock, armada, break, buffer, dan kapasitas.',
      'Saat kendaraan datang, registrasikan di Gate lalu lanjutkan status secara berurutan sampai kendaraan keluar.',
      'Gunakan Urgent atau Hold hanya dengan alasan yang jelas dan permission yang sesuai.',
      'Pantau kapasitas, KPI, audit, dan Andon TV untuk memastikan operasi berjalan sesuai rencana.',
    ],
    links: [
      { label: 'Planner', description: 'Susun rencana logistik awal.', mainTab: 'logistics', logisticsView: 'planner' },
      { label: 'Jadwal', description: 'Atur appointment dan slot dock.', mainTab: 'logistics', logisticsView: 'schedule' },
      { label: 'Gate', description: 'Registrasikan kendaraan yang tiba.', mainTab: 'logistics', logisticsView: 'gate' },
      { label: 'Operasi', description: 'Jalankan antrean dan proses dock.', mainTab: 'logistics', logisticsView: 'operations' },
    ],
  },
};

const HELP_LOGISTICS_TAB_CONTENT = {
  planner: {
    title: 'Logistics - Planner',
    subtitle: 'Susun kebutuhan muatan, armada, gudang, dan rencana kerja logistik.',
    sop: [
      'Pilih atau tambahkan muatan berdasarkan item yang akan dikirim atau diterima.',
      'Pilih armada yang kapasitas dan statusnya sesuai kebutuhan muatan.',
      'Tentukan gudang asal, gudang tujuan, prioritas, dan catatan operasional.',
      'Klik Generate Rencana Logistik lalu review hasil sebelum membuat appointment di Jadwal.',
      'Jika kapasitas tidak cukup, ubah armada atau pecah pengiriman; jangan memaksakan muatan melebihi kapasitas.',
    ],
    links: [
      { label: 'Supplier', description: 'Validasi cycle, rit, dan jam delivery.', mainTab: 'logistics', logisticsView: 'supplier' },
      { label: 'Trucking', description: 'Validasi armada dan driver.', mainTab: 'logistics', logisticsView: 'trucking' },
      { label: 'Jadwal', description: 'Tempatkan rencana ke slot dock.', mainTab: 'logistics', logisticsView: 'schedule' },
    ],
  },
  supplier: {
    title: 'Logistics - Supplier',
    subtitle: 'Baca cycle X-Y-Z, rit, dan jam delivery dari master supplier existing.',
    sop: [
      'Pilih supplier; akun supplier hanya dapat melihat supplier yang terhubung dengan session-nya.',
      'Pastikan cycle dibaca sebagai X hari, Y pengiriman per hari, dan Z selang urutan slot.',
      'Cocokkan jumlah rit dan jam delivery dengan delivery schedule pada master vendor.',
      'Gunakan Simulator Cycle untuk menguji tanggal order, jam order, rit, dan perkiraan kedatangan.',
      'Jika hasil tidak sesuai, koreksi master vendor; jangan membuat rumus cycle baru di appointment.',
    ],
    links: [
      { label: 'Master Vendor', description: 'Periksa sumber cycle dan delivery schedule.', mainTab: 'masterref', masterRefTab: 'vendor' },
      { label: 'Jadwal', description: 'Terapkan hasil cycle ke appointment.', mainTab: 'logistics', logisticsView: 'schedule' },
    ],
  },
  trucking: {
    title: 'Logistics - Trucking',
    subtitle: 'Kelola armada supplier, kapasitas kendaraan, dan identitas driver.',
    sop: [
      'Untuk meminta data, pilih supplier pada panel Minta Data Armada, tentukan masa berlaku, lalu klik Buat Link Supplier.',
      'Kirim link melalui Email, WhatsApp, atau Salin Link. Email memakai alamat pada Master Supplier dan konfigurasi SMTP yang sama dengan DN/Schedule.',
      'Periksa status ACCEPTED/PARTIAL dan waktu kirim pada Riwayat Link. Link baru otomatis mencabut link aktif sebelumnya untuk supplier yang sama.',
      'Supplier membuka link tanpa login; perusahaan otomatis mengikuti Master Supplier dan tidak dapat diganti.',
      'Supplier mengisi nama PIC, nomor polisi, jenis kendaraan, kapasitas, nama driver, dan telepon lalu mengirim form.',
      'Link dapat dipakai berulang untuk menambahkan lebih dari satu armada. Armada yang sudah dikirim tampil pada bagian riwayat di halaman supplier.',
      'Untuk memperbaiki jawaban, supplier memilih Edit pada armada terkait, memperbarui data, lalu klik Simpan Revisi Armada.',
      'Pastikan nomor polisi tidak duplikat dan status armada tersedia sebelum dijadwalkan.',
      'Data baru masuk ke Master Armada; nomor polisi supplier yang sama akan diperbarui, sedangkan nomor polisi milik supplier lain ditolak.',
      'Cabut link dari Riwayat Link bila permintaan sudah selesai atau link tidak boleh digunakan lagi.',
    ],
    links: [
      { label: 'Planner', description: 'Pilih armada untuk rencana muatan.', mainTab: 'logistics', logisticsView: 'planner' },
      { label: 'Jadwal', description: 'Pasangkan armada ke appointment.', mainTab: 'logistics', logisticsView: 'schedule' },
      { label: 'Gate', description: 'Validasi kendaraan saat tiba.', mainTab: 'logistics', logisticsView: 'gate' },
    ],
  },
  schedule: {
    title: 'Logistics - Jadwal',
    subtitle: 'Tetapkan pola jadwal master satu minggu dan kelola jadwal khusus per tanggal.',
    sop: [
      'Admin atau PPIC menetapkan jadwal master per hari dalam satu minggu; pola tersebut berulang pada minggu berikutnya.',
      'Visual Capacity Board dibuka pada hari ini (WIB). Pilih nama hari untuk melihat pola rutin atau gunakan ikon printer untuk mencetak hari dan shift yang dipilih.',
      'Lihat detail harian membuka popup Jadwal Dock Mingguan. Cetak / PDF di popup memakai minggu, dock, dan shift yang dipilih. Kedua cetakan memakai kop resmi pada A4 landscape.',
      'Supplier melihat hari, jam, dock, rit, cycle, dan lead time di Portal Supplier → Jadwal Rutin Saya. Angka pertama cycle adalah lead time. Acuan order ditampilkan sebagai informasi.',
      'Dalam hari yang sama, sistem menolak bentrok dock maupun armada. Slot pada hari berbeda boleh memakai jam yang sama.',
      'Slot yang melintasi jam break tidak dapat dipilih dan akan ditolak kembali oleh server bila dikirim melalui API.',
      'Master tidak berubah oleh transaksi harian. Gunakan Edit Master hanya saat pola tetap memang perlu diubah dan isi alasan perubahan.',
      'Untuk Sabtu, Minggu, hari libur, atau permintaan insidental, gunakan Jadwal Khusus agar master tetap tidak berubah.',
      'Pilih tanggal dan shift, lalu tinjau Visual Capacity Board sebelum menambah jadwal khusus.',
      'Pilih dock, aktivitas loading/unloading, durasi, supplier, dan armada.',
      'Pilih slot yang tersedia; hindari break, jadwal bentrok, buffer antarkendaraan, dan kapasitas penuh.',
      'Isi cycle, rit, serta catatan muatan agar appointment dapat ditelusuri ke sumbernya.',
      'Untuk bongkar reguler, buka Portal Supplier → Booking Dock Mingguan, pilih tanggal order dan rit, lalu konfirmasi hari dan jam yang tersedia.',
      'Papan mingguan memakai cycle dan lead time dari Master Supplier. Slot ditutup saat break dan ketika kapasitas dock terisi.',
      'Permintaan jadwal khusus supplier masuk sebagai Requested untuk ditinjau petugas.',
      'Jangan menyimpan jadwal dari data simulasi; lengkapi master Dock dan Shift terlebih dahulu.',
    ],
    links: [
      { label: 'Kapasitas', description: 'Atur dock, shift, break, dan kapasitas.', mainTab: 'logistics', logisticsView: 'capacity' },
      { label: 'Gate', description: 'Registrasikan appointment saat kendaraan tiba.', mainTab: 'logistics', logisticsView: 'gate' },
      { label: 'Urgent', description: 'Tangani prioritas atau hold dengan alasan.', mainTab: 'logistics', logisticsView: 'urgent' },
    ],
  },
  gate: {
    title: 'Logistics - Gate',
    subtitle: 'Registrasikan kendaraan datang dan terbitkan nomor antrean.',
    sop: [
      'Cari appointment hari ini dan cocokkan nomor appointment serta supplier.',
      'Isi nomor polisi aktual saat kendaraan datang. Nomor ini boleh berbeda dari armada rencana pada jadwal master.',
      'Perbedaan kendaraan aktual tidak mengubah Master Armada maupun jadwal master.',
      'Sistem memberi nomor antrean dan mengubah status kedatangan sesuai toleransi waktu.',
      'Arahkan kendaraan ke area tunggu sampai dipanggil oleh petugas operasi.',
      'Untuk kendaraan di luar jadwal, pilih Registrasi di Luar Jadwal. Isi supplier, dock tujuan, nomor polisi aktual, dan alasan. Gunakan Hold untuk menunggu atau Urgent untuk prioritas.',
      'Setelah registrasi, panggil kendaraan dari antrean. Mulai proses saat dock tersedia. Gunakan Release di menu Urgent saat kendaraan Hold siap mengantre kembali.',
    ],
    links: [
      { label: 'Jadwal', description: 'Periksa appointment sumber.', mainTab: 'logistics', logisticsView: 'schedule' },
      { label: 'Operasi', description: 'Panggil antrean dan mulai proses dock.', mainTab: 'logistics', logisticsView: 'operations' },
    ],
  },
  operations: {
    title: 'Logistics - Operasi',
    subtitle: 'Jalankan antrean kendaraan dan timer loading/unloading di dock.',
    sop: [
      'Panggil kendaraan sesuai nomor antrean dan prioritas yang berlaku.',
      'Pastikan dock tersedia sebelum mengubah status menjadi In Progress.',
      'Mulai proses saat kendaraan benar-benar berada di dock agar timer akurat.',
      'Setelah aktivitas selesai, ubah status menjadi Completed lalu Exited saat kendaraan keluar area.',
      'Pantau durasi maksimum; eskalasi proses yang over limit atau tertahan.',
      'Jangan melompati urutan Arrived, Called, In Progress, Completed, dan Exited tanpa alasan serta hak akses.',
    ],
    links: [
      { label: 'Gate', description: 'Periksa antrean kendaraan datang.', mainTab: 'logistics', logisticsView: 'gate' },
      { label: 'Urgent', description: 'Kelola urgent, hold, dan release.', mainTab: 'logistics', logisticsView: 'urgent' },
      { label: 'Andon TV', description: 'Pantau status operasi layar penuh.', mainTab: 'logistics', logisticsView: 'andon' },
    ],
  },
  urgent: {
    title: 'Logistics - Urgent & Override',
    subtitle: 'Kelola prioritas, hold, release, dan penolakan dengan kontrol akses.',
    sop: [
      'Pilih appointment yang benar dan tinjau status serta dampaknya terhadap antrean.',
      'Gunakan Urgent hanya untuk kebutuhan prioritas yang sudah mendapat persetujuan.',
      'Gunakan Hold bila kendaraan, dokumen, material, dock, atau kondisi keselamatan belum siap.',
      'Isi alasan yang spesifik; alasan wajib tersimpan pada audit trail.',
      'Release hanya setelah penyebab hold selesai, dan Reject hanya untuk permintaan yang memang tidak dapat dipenuhi.',
    ],
    links: [
      { label: 'Jadwal', description: 'Periksa appointment dan slot terkait.', mainTab: 'logistics', logisticsView: 'schedule' },
      { label: 'Operasi', description: 'Lanjutkan antrean setelah release.', mainTab: 'logistics', logisticsView: 'operations' },
      { label: 'Audit', description: 'Telusuri alasan dan pengguna yang melakukan perubahan.', mainTab: 'logistics', logisticsView: 'audit' },
    ],
  },
  capacity: {
    title: 'Logistics - Kapasitas',
    subtitle: 'Kelola master dock, shift, break, durasi maksimum, dan kapasitas paralel.',
    sop: [
      'Buat dock dengan nomor, nama, jenis aktivitas, durasi maksimum, dan kapasitas yang benar.',
      'Buat shift dengan jam mulai, jam selesai, dan periode break sesuai kondisi operasional.',
      'Gunakan aktivitas Both hanya jika dock memang dapat melayani loading dan unloading.',
      'Perubahan master hanya dilakukan oleh pengguna dengan permission Master Data.',
      'Setelah perubahan, kembali ke Jadwal dan pastikan slot serta Capacity Board terbentuk dengan benar.',
    ],
    links: [
      { label: 'Jadwal', description: 'Validasi hasil konfigurasi slot.', mainTab: 'logistics', logisticsView: 'schedule' },
      { label: 'KPI', description: 'Pantau pemakaian dan utilisasi dock.', mainTab: 'logistics', logisticsView: 'kpi' },
    ],
  },
  kpi: {
    title: 'Logistics - KPI',
    subtitle: 'Pantau ketepatan waktu, utilisasi dock, durasi proses, dan kinerja supplier.',
    sop: [
      'Pilih periode yang sesuai sebelum membaca angka kinerja.',
      'Bandingkan jumlah terjadwal, datang, selesai, terlambat, urgent, dan over limit.',
      'Tinjau utilisasi dock untuk menemukan slot kosong atau beban berlebih.',
      'Gunakan kinerja supplier untuk menindaklanjuti keterlambatan dan ketidaksesuaian appointment.',
      'Telusuri anomali ke Jadwal, Operasi, atau Audit sebelum mengambil keputusan.',
    ],
    links: [
      { label: 'Jadwal', description: 'Periksa sumber appointment KPI.', mainTab: 'logistics', logisticsView: 'schedule' },
      { label: 'Operasi', description: 'Periksa durasi dan status aktual.', mainTab: 'logistics', logisticsView: 'operations' },
      { label: 'Audit', description: 'Telusuri perubahan yang memengaruhi KPI.', mainTab: 'logistics', logisticsView: 'audit' },
    ],
  },
  audit: {
    title: 'Logistics - Audit',
    subtitle: 'Telusuri perubahan appointment, prioritas, master, gate, dan operasi.',
    sop: [
      'Gunakan pencarian dan periode untuk menemukan aktivitas Logistics yang relevan.',
      'Cocokkan pengguna, waktu, aksi, entity, nilai sebelum, dan nilai sesudah.',
      'Prioritaskan pemeriksaan perubahan Urgent, Hold, Reject, slot, dock, dan master kapasitas.',
      'Bandingkan hasil audit dengan appointment serta status operasi sumber.',
      'Audit hanya digunakan untuk penelusuran; koreksi dilakukan melalui submenu transaksi yang sesuai.',
    ],
    links: [
      { label: 'Urgent', description: 'Periksa transaksi prioritas dan hold.', mainTab: 'logistics', logisticsView: 'urgent' },
      { label: 'Jadwal', description: 'Periksa appointment yang berubah.', mainTab: 'logistics', logisticsView: 'schedule' },
    ],
  },
  andon: {
    title: 'Logistics - Andon TV',
    subtitle: 'Pantau status dock, antrean, keterlambatan, urgent, dan over limit secara real time.',
    sop: [
      'Tampilkan Andon TV pada layar monitoring area gate atau loading/unloading.',
      'Pantau waktu sekarang, ringkasan status, timeline dock, serta antrean aktif.',
      'Respons segera terhadap indikator Late, Urgent, Hold, atau Over Limit.',
      'Gunakan Gate atau Operasi untuk memperbarui transaksi; Andon hanya untuk monitoring.',
      'Data diperbarui otomatis; jika tidak berubah, periksa koneksi API lalu gunakan Refresh pada menu Logistics.',
    ],
    links: [
      { label: 'Gate', description: 'Perbarui kedatangan kendaraan.', mainTab: 'logistics', logisticsView: 'gate' },
      { label: 'Operasi', description: 'Perbarui antrean dan status dock.', mainTab: 'logistics', logisticsView: 'operations' },
      { label: 'Urgent', description: 'Tangani alert prioritas atau hold.', mainTab: 'logistics', logisticsView: 'urgent' },
    ],
  },
};

const HELP_INVENTORY_TAB_CONTENT = {
  overview: {
    title: 'Inventory Overview',
    subtitle: 'Pantau saldo item, reserved, available, status min/max, aging, dan risiko stok.',
    sop: [
      'Gunakan pencarian item dan filter health untuk menemukan stok kritis, overstock, slow moving, atau item dengan available minus.',
      'Baca On Hand sebagai saldo sistem, Reserved sebagai kebutuhan request aktif, dan Available sebagai On Hand dikurangi Reserved.',
      'Jika Available minus, telusuri request aktif di Kanban Board sebelum menganggap stok fisik bermasalah.',
      'Klik detail atau analytics item untuk melihat sumber saldo, aging, supplier/customer/model, dan rekomendasi tindak lanjut.',
      'Cek batch QC Hold/Reject sebelum item dipakai produksi karena saldo tersebut tidak boleh dianggap bebas pakai.',
      'Jika saldo tidak cocok, lanjutkan pengecekan ke Kartu Stok, Kartu Stok per Lot, dan Laporan Mutasi.',
    ],
    links: [
      { label: 'Kartu Stok (Main Warehouse)', description: 'Telusuri histori masuk/keluar per item.', mainTab: 'inventory', inventoryTab: 'stock' },
      { label: 'Kartu Stok per Lot', description: 'Cek batch, FIFO, No. SJ/DO, dan label lot.', mainTab: 'inventory', inventoryTab: 'lot' },
      { label: 'Stock Opname', description: 'Cocokkan stok sistem dengan hasil hitung fisik.', mainTab: 'inventory', inventoryTab: 'opname' },
      { label: 'Kanban Board', description: 'Cek request aktif yang membentuk reserved.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'requests' },
      { label: 'Laporan Mutasi', description: 'Audit transaksi masuk/keluar secara lengkap.', mainTab: 'reports', reportTab: 'all-mutations' },
      { label: 'Master Item', description: 'Validasi kategori, lokasi, min/max, supplier, dan model.', mainTab: 'masterref', masterRefTab: 'item' },
    ],
  },
  stock: {
    title: 'Kartu Stok (Main Warehouse)',
    subtitle: 'Telusuri histori mutasi main warehouse per item dan periode.',
    sop: [
      'Pilih item dan periode sebelum memuat kartu stok agar histori yang tampil sesuai kebutuhan audit.',
      'Gunakan kartu stok untuk membaca urutan transaksi masuk, keluar, adjustment, receiving, issue, dan koreksi.',
      'Bandingkan saldo awal, qty masuk, qty keluar, dan saldo akhir dengan Inventory Overview.',
      'Jika ada transaksi tidak dikenal, catat nomor dokumen, tanggal, user, dan sumber transaksi untuk ditelusuri di Laporan Mutasi.',
      'Untuk validasi batch fisik, lanjutkan ke Kartu Stok per Lot karena kartu stok main warehouse hanya merangkum item.',
      'Jangan melakukan koreksi manual sebelum sumber selisih dari RN, kanban, QC, atau stock opname dikonfirmasi.',
    ],
    links: [
      { label: 'Inventory Overview', description: 'Bandingkan saldo akhir item dengan ringkasan inventory.', mainTab: 'inventory', inventoryTab: 'overview' },
      { label: 'Kartu Stok per Lot', description: 'Cek batch yang membentuk saldo item.', mainTab: 'inventory', inventoryTab: 'lot' },
      { label: 'Laporan Mutasi', description: 'Telusuri dokumen transaksi lintas modul.', mainTab: 'reports', reportTab: 'all-mutations' },
      { label: 'Kanban Board', description: 'Cek konsumsi/request yang membuat mutasi keluar atau reserved.', mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'requests' },
    ],
  },
  lot: {
    title: 'Kartu Stok per Lot',
    subtitle: 'Pantau batch, sisa qty lot, FIFO, expiry, No. SJ/DO, dan label lot/part.',
    sop: [
      'Pilih item untuk memuat daftar batch, lalu pilih batch yang perlu diaudit atau dicetak labelnya.',
      'Validasi batch no, tanggal datang, No. SJ/DO, supplier, qty awal, sisa qty, expiry, dan status QC.',
      'Cetak QR Label Lot/Part dari batch yang benar lalu tempelkan ke barang fisik agar scan opname dan FIFO konsisten.',
      'Saat mengambil material, pakai lot paling tua atau expiry terdekat sesuai metode FIFO item.',
      'Jika lot berstatus Hold atau Reject, tahan penggunaan sampai QC memberi disposition final.',
      'Jika qty fisik lot berbeda dari sistem, lanjutkan ke Stock Opname atau adjustment sesuai approval.',
    ],
    links: [
      { label: 'Inventory Overview', description: 'Lihat dampak batch terhadap saldo item.', mainTab: 'inventory', inventoryTab: 'overview' },
      { label: 'Management FIFO', description: 'Cek urutan lot dan potensi pelanggaran FIFO.', mainTab: 'fifo' },
      { label: 'Quality Control', description: 'Cek batch hold/reject dan disposition QC.', mainTab: 'quality' },
      { label: 'Stock Opname', description: 'Cocokkan batch fisik dengan saldo sistem.', mainTab: 'inventory', inventoryTab: 'opname' },
      { label: 'Laporan Mutasi', description: 'Telusuri histori transaksi batch/item.', mainTab: 'reports', reportTab: 'all-mutations' },
    ],
  },
  opname: {
    title: 'Stock Opname',
    subtitle: 'Hitung fisik, scan label lot, review selisih, dan tutup opname dengan koreksi terkontrol.',
    sop: [
      'Pastikan hanya satu sesi opname yang open dan koordinasikan penghentian sementara transaksi receiving/produksi selama hitung fisik.',
      'Gunakan QR Label Lot/Part untuk mencocokkan item dan batch fisik dengan data sistem.',
      'Input hasil hitung fisik per item/lot, lalu review selisih plus/minus sebelum finalisasi.',
      'Investigasi selisih besar dengan membandingkan Kartu Stok, Kartu Stok per Lot, QC Hold/Reject, dan Laporan Mutasi.',
      'Tambahkan catatan penyebab koreksi agar audit trail jelas dan bisa ditindaklanjuti.',
      'Tutup sesi opname hanya setelah supervisor menyetujui hasil hitung dan koreksi yang diperlukan.',
    ],
    links: [
      { label: 'Inventory Overview', description: 'Cek saldo sistem sebelum dan sesudah opname.', mainTab: 'inventory', inventoryTab: 'overview' },
      { label: 'Kartu Stok per Lot', description: 'Validasi batch dan label yang dipakai saat hitung fisik.', mainTab: 'inventory', inventoryTab: 'lot' },
      { label: 'Kartu Stok (Main Warehouse)', description: 'Telusuri histori item penyebab selisih.', mainTab: 'inventory', inventoryTab: 'stock' },
      { label: 'Laporan Mutasi', description: 'Audit koreksi dan transaksi terkait opname.', mainTab: 'reports', reportTab: 'all-mutations' },
      { label: 'Management FIFO', description: 'Cek indikasi lot fisik tidak sesuai urutan FIFO.', mainTab: 'fifo' },
      { label: 'Master Item', description: 'Validasi lokasi, satuan, kategori, dan parameter item.', mainTab: 'masterref', masterRefTab: 'item' },
    ],
  },
};

const HELP_QUALITY_TAB_CONTENT = {
  incoming: {
    title: 'Incoming RN',
    subtitle: 'Inspeksi material dari receiving/RN sebelum stok dipakai produksi.',
    sop: [
      'Buka baris Incoming RN berdasarkan tanggal, item, supplier, RN, atau No. SJ/DO yang diterima.',
      'Cocokkan fisik barang dengan RN, PO, No. SJ/DO, label supplier, qty datang, dan dokumen Mill Sheet bila wajib.',
      'Isi catatan QC untuk hasil sampling, defect, dokumen kurang, atau koreksi penerimaan yang perlu ditindaklanjuti.',
      'Klik Release jika hasil inspeksi OK agar stok bisa dipakai produksi.',
      'Klik Hold jika perlu investigasi lanjutan; batch harus tetap ditahan sampai keputusan final.',
      'Klik Reject atau Return jika material NG dikembalikan/ditolak supplier, jangan batalkan RN untuk kasus defect aktual.',
      'Jika RN sudah reversal karena salah input item, qty, tanggal, atau SJ/DO, tutup dengan Close Review setelah alasan koreksi jelas.',
    ],
    links: [
      { label: 'Inbound Schedule', description: 'Cek PO, jadwal datang, RN, dan No. SJ/DO sumber QC.', mainTab: 'monitoring' },
      { label: 'Kartu Stok per Lot', description: 'Cek batch, sisa qty, dan status QC lot hasil receiving.', mainTab: 'inventory', inventoryTab: 'lot' },
      { label: 'Mill Sheet', description: 'Review dokumen material yang wajib mill sheet.', mainTab: 'quality', qualityTab: 'millsheet' },
      { label: 'Laporan QC', description: 'Pantau Qty OK/NG, case, defect, dan PPM supplier.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
  production: {
    title: 'Production NG',
    subtitle: 'Catat NG produksi yang muncul dari proses produksi internal.',
    sop: [
      'Gunakan tab ini untuk NG yang terjadi pada proses produksi, bukan NG raw material dari receiving.',
      'Cari case berdasarkan item, dokumen, line, defect, atau status untuk memastikan duplikasi tidak dibuat.',
      'Review qty NG, defect, severity, proses, operator/shift, dan catatan penyebab sebelum tindakan lanjutan.',
      'Gunakan catatan QC untuk keputusan sortir, rework, scrap, use as is, atau tindak lanjut produksi.',
      'Jika penyebabnya material supplier yang baru ditemukan di line, catat lewat Material NG Line agar performa supplier ikut terbaca.',
      'Tutup case hanya setelah disposition dan koreksi stok/proses sudah selesai.',
    ],
    links: [
      { label: 'Material NG Line', description: 'Catat NG raw material yang ditemukan setelah release ke line.', mainTab: 'quality', qualityTab: 'material' },
      { label: 'Inventory', description: 'Cek dampak hold/reject terhadap available stock.', mainTab: 'inventory' },
      { label: 'Laporan QC', description: 'Cek rekap NG, defect, dan PPM.', mainTab: 'reports', reportTab: 'qc-report' },
      { label: 'Master Item', description: 'Validasi item, model, supplier, dan kategori material.', mainTab: 'masterref', masterRefTab: 'item' },
    ],
  },
  material: {
    title: 'Material NG Line',
    subtitle: 'Catat raw material NG yang baru ditemukan di line setelah incoming QC release.',
    sop: [
      'Pilih item NG lalu pilih batch FIFO/RN yang benar agar klaim mengarah ke lot dan supplier yang tepat.',
      'Isi qty NG, line, proses, operator/shift, kategori defect, severity, dan deskripsi masalah.',
      'Pastikan qty NG tidak melebihi sisa batch dan batch yang dipilih memang material fisik yang ditemukan di line.',
      'Simpan case untuk menahan stok batch terkait dan membuat histori kualitas supplier.',
      'Gunakan disposition Sortir, Return, Scrap, Rework, atau Use As Is sesuai keputusan QC.',
      'Jangan mengembalikan kasus ini ke Incoming RN karena barang sebelumnya sudah release dan masalah ditemukan setelah dipakai line.',
    ],
    links: [
      { label: 'Kartu Stok per Lot', description: 'Validasi batch FIFO/RN dan sisa qty sebelum membuat case.', mainTab: 'inventory', inventoryTab: 'lot' },
      { label: 'Management FIFO', description: 'Cek apakah lot yang dipakai sesuai urutan FIFO.', mainTab: 'fifo' },
      { label: 'Incoming RN', description: 'Telusuri RN awal jika perlu melihat dokumen penerimaan.', mainTab: 'quality', qualityTab: 'incoming' },
      { label: 'Laporan QC', description: 'Pantau Line Claim dan performa supplier.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
  return: {
    title: 'Delivery Return',
    subtitle: 'Catat return delivery/customer/supplier yang perlu review QC.',
    sop: [
      'Gunakan tab ini untuk barang return yang perlu dicatat sebagai case QC, bukan koreksi salah input RN.',
      'Isi sumber dokumen, item, qty return, customer atau supplier terkait, kategori defect, severity, dan deskripsi.',
      'Validasi qty dan dokumen return agar tidak dobel dengan case Incoming RN atau Material NG Line.',
      'Putuskan disposition material return: sort, rework, scrap, return supplier, atau use as is sesuai approval.',
      'Pastikan efek stok return/hold/reject ditelusuri di Inventory dan laporan mutasi.',
      'Tutup case setelah disposition, catatan penyebab, dan tindak lanjut dokumen sudah lengkap.',
    ],
    links: [
      { label: 'Inventory', description: 'Cek saldo dan status stok barang return.', mainTab: 'inventory' },
      { label: 'Kartu Stok (Main Warehouse)', description: 'Telusuri mutasi return dan adjustment terkait.', mainTab: 'inventory', inventoryTab: 'stock' },
      { label: 'Laporan Mutasi', description: 'Audit transaksi return/adjustment lintas modul.', mainTab: 'reports', reportTab: 'all-mutations' },
      { label: 'Laporan QC', description: 'Cek dampak return terhadap case QC dan PPM.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
  millsheet: {
    title: 'Mill Sheet',
    subtitle: 'Review kelengkapan dan status dokumen Mill Sheet material.',
    sop: [
      'Cek daftar RN yang belum lengkap Mill Sheet dan dokumen yang menunggu review QC.',
      'Cocokkan dokumen Mill Sheet dengan RN, item, heat/lot, supplier, spesifikasi material, dan No. SJ/DO.',
      'Approve jika dokumen sesuai dan bisa menjadi bukti kelengkapan material.',
      'Reject jika dokumen salah, tidak terbaca, tidak cocok dengan item/lot, atau tidak memenuhi syarat.',
      'Gunakan catatan review agar supplier/admin tahu kekurangan dokumen yang harus diperbaiki.',
      'Jika Mill Sheet wajib tetapi belum ada, jangan release incoming QC sebelum risiko dokumen diputuskan sesuai approval.',
    ],
    links: [
      { label: 'Incoming RN', description: 'Release/Hold incoming setelah kelengkapan dokumen jelas.', mainTab: 'quality', qualityTab: 'incoming' },
      { label: 'Inbound Schedule', description: 'Cek RN, supplier, dan No. SJ/DO sumber dokumen.', mainTab: 'monitoring' },
      { label: 'Supplier Portal', description: 'Area supplier untuk upload dan cek dokumen pengiriman.', mainTab: 'supplier' },
      { label: 'Laporan QC', description: 'Pantau case dokumen dan dampaknya ke QC.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
  cases: {
    title: 'QC Check Log',
    subtitle: 'Log case QC untuk audit status, defect, disposition, dan tindak lanjut.',
    sop: [
      'Gunakan pencarian untuk menemukan case berdasarkan item, dokumen, supplier/customer, defect, atau status.',
      'Review sumber case: Incoming RN, Production NG, Material NG Line, Delivery Return, atau Mill Sheet.',
      'Pastikan setiap case memiliki qty, severity, defect, catatan QC, status, dan disposition yang jelas.',
      'Prioritaskan case open/hold/reject yang memblokir stok atau pengiriman.',
      'Cocokkan case dengan Inventory dan Kartu Stok per Lot untuk memastikan batch hold/reject tidak dipakai.',
      'Gunakan log ini sebagai bukti audit sebelum membaca ringkasan PPM dan performa supplier di Laporan QC.',
    ],
    links: [
      { label: 'Incoming RN', description: 'Buka sumber case receiving/incoming.', mainTab: 'quality', qualityTab: 'incoming' },
      { label: 'Material NG Line', description: 'Buka sumber case line claim material.', mainTab: 'quality', qualityTab: 'material' },
      { label: 'Kartu Stok per Lot', description: 'Cek batch yang tertahan atau reject.', mainTab: 'inventory', inventoryTab: 'lot' },
      { label: 'Laporan QC', description: 'Lihat rekap PPM, defect, dan status case.', mainTab: 'reports', reportTab: 'qc-report' },
    ],
  },
};

const normalizeNotificationPayload = (payload) => {
  if (!payload) return {};
  if (typeof payload === 'object' && !Array.isArray(payload)) return payload;
  if (typeof payload === 'string') {
    try {
      const parsed = JSON.parse(payload);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
};

const getNotificationItemCode = (item) => {
  const payload = normalizeNotificationPayload(item?.payload);
  return String(
    payload.itemCode
    || payload.item_code
    || payload.productCode
    || payload.product_code
    || item?.entity_id
    || '',
  ).trim();
};

const resolveNotificationTarget = (item) => {
  const payload = normalizeNotificationPayload(item?.payload);
  const moduleKey = String(item?.module || '').trim().toLowerCase();
  const entityType = String(item?.entity_type || item?.entityType || '').trim().toLowerCase();
  const title = String(item?.title || '').trim().toLowerCase();
  const detail = String(item?.detail || '').trim().toLowerCase();
  const itemCode = getNotificationItemCode(item);
  const prlPlan = normalizeNotificationPayload(payload.prlPlan || payload.prl_plan);
  const rnNumber = String(payload.rnNumber || payload.rn_number || '').trim();
  const rnId = String(payload.rnId || payload.rn_id || item?.entity_id || '').trim();

  if (moduleKey.includes('kanban')) {
    if (
      entityType.includes('receive_note')
      || entityType.includes('receipt')
      || entityType === 'rn'
      || rnNumber
    ) {
      return {
        mainTab: 'kanban',
        kanbanView: 'board',
        kanbanSubTab: 'receiving',
        rnSearch: rnNumber || rnId,
      };
    }
    const isPrlGap = entityType.includes('scan')
      && (
        String(payload.actionType || payload.action_type || '').toLowerCase() === 'consumption_only'
        || title.includes('tanpa reorder')
        || detail.includes('prl')
      );
    if (isPrlGap) {
      return {
        mainTab: 'prl',
        prl: {
          search: itemCode,
          month: String(prlPlan.monthKey || prlPlan.month || '').toLowerCase(),
          year: prlPlan.year ? String(prlPlan.year) : '',
        },
      };
    }
    if (entityType.includes('request') || payload.requestGroup || payload.requestCode) {
      return {
        mainTab: 'kanban',
        kanbanView: 'board',
        kanbanSubTab: 'requests',
        kanbanRequestFilters: {
          requestId: String(payload.requestGroup || payload.requestCode || item?.entity_id || '').trim(),
          item: itemCode,
        },
      };
    }
    if (entityType.includes('setting')) {
      return { mainTab: 'kanban', kanbanView: 'master', kanbanSearch: itemCode };
    }
    return { mainTab: 'kanban', kanbanView: 'board', kanbanSubTab: 'scan', kanbanSearch: itemCode };
  }

  if (moduleKey.includes('inbound')) return { mainTab: 'monitoring' };
  if (moduleKey.includes('stock opname')) return { mainTab: 'inventory', inventoryTab: 'opname' };
  if (moduleKey.includes('bom') || moduleKey.includes('master')) return { mainTab: 'masterref' };
  if (moduleKey.includes('prl')) return { mainTab: 'prl', prl: { search: itemCode } };
  return { mainTab: 'dashboard' };
};

const resolveApiBase = () => {
  const envValue = String(import.meta.env.VITE_API_BASE || '').trim();
  if (!envValue) return '';
  if (/HOST_IP/i.test(envValue)) return '';
  return envValue;
};

const API_BASE = resolveApiBase();
const API_BASE_LABEL = (() => {
  const envValue = String(import.meta.env.VITE_API_BASE || '').trim();
  if (envValue) return envValue;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api`;
  }
  return '/api';
})();
if (typeof window !== 'undefined') {
  const envValue = String(import.meta.env.VITE_API_BASE || '').trim();
  if (envValue && envValue !== API_BASE) {
    console.warn(`VITE_API_BASE invalid: "${envValue}". Fallback ke ${API_BASE_LABEL}`);
  }
}
const API_TIMEOUT_MS = 20000;
const API_HEALTH_INTERVAL_MS = 15000;
const AUTO_LOGOUT_IDLE_MS = 15 * 60 * 1000;
const PUBLIC_APP_URL = String(import.meta.env.VITE_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
const ADMIN_WHATSAPP_NUMBER = String(import.meta.env.VITE_ADMIN_WHATSAPP_NUMBER || '').replace(/[^\d]/g, '');
const ADMIN_WHATSAPP_MESSAGE = encodeURIComponent('Halo Admin/IT, saya lupa password. Mohon bantu reset password akun saya. Terima kasih.');
const ADMIN_WHATSAPP_LINK = ADMIN_WHATSAPP_NUMBER
  ? `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${ADMIN_WHATSAPP_MESSAGE}`
  : '';

const pad2 = (value) => String(value).padStart(2, '0');

const formatDateKeyLocal = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};

const formatMonthKeyLocal = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
};

const sanitizeApiErrorMessage = (value, fallback = '') => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return fallback;
  if (/^<!doctype html/i.test(text) || /^<html[\s>]/i.test(text) || /<\/?[a-z][\s\S]*>/i.test(text)) {
    return fallback;
  }
  if (/^cannot (get|post|put|patch|delete)\s+/i.test(text)) {
    return fallback || 'Rute API tidak ditemukan.';
  }
  return text.length > 240 ? `${text.slice(0, 237)}...` : text;
};

const getCurrentMonthRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    start: formatDateKeyLocal(start),
    end: formatDateKeyLocal(end),
  };
};

const normalizeDuplicateKey = (value) => String(value ?? '').trim().toLowerCase();

const normalizeItemActiveStatus = (value) => {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'active';
  const compact = raw.replace(/[^a-z0-9]+/g, '');
  return ['inactive', 'nonactive', 'nonaktif', 'tidakaktif', 'disabled', 'disable', '0', 'false'].includes(compact)
    ? 'inactive'
    : 'active';
};

const apiRequest = async (path, options = {}, token) => {
  const {
    timeoutMs = API_TIMEOUT_MS,
    signal: externalSignal,
    headers: optionHeaders,
    ...fetchOptions
  } = options || {};
  const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
  const isBinaryBody =
    (typeof Blob !== 'undefined' && fetchOptions.body instanceof Blob)
    || (typeof ArrayBuffer !== 'undefined' && fetchOptions.body instanceof ArrayBuffer)
    || (typeof URLSearchParams !== 'undefined' && fetchOptions.body instanceof URLSearchParams)
    || (typeof ReadableStream !== 'undefined' && fetchOptions.body instanceof ReadableStream);
  const shouldSerializeJsonBody =
    fetchOptions.body != null
    && typeof fetchOptions.body === 'object'
    && !isFormData
    && !isBinaryBody;
  const requestBody = shouldSerializeJsonBody
    ? JSON.stringify(fetchOptions.body)
    : fetchOptions.body;
  const headers = isFormData
    ? { ...(optionHeaders || {}) }
    : { 'Content-Type': 'application/json', ...(optionHeaders || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const controller = new AbortController();
  const startedAt = Date.now();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let abortListener = null;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      abortListener = () => controller.abort();
      externalSignal.addEventListener('abort', abortListener, { once: true });
    }
  }
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      body: requestBody,
      headers,
      signal: controller.signal,
    });
    const elapsed = Date.now() - startedAt;
    if (elapsed > 8000 && typeof window !== 'undefined') {
      console.warn(`API slow: ${path} (${elapsed}ms)`);
    }
    if (!response.ok) {
      let data = null;
      const contentType = response.headers.get('content-type') || '';
      const fallbackMessage = response.status === 404
        ? `Endpoint ${path} tidak ditemukan.`
        : `HTTP ${response.status}`;
      if (contentType.includes('application/json')) {
        data = await response.json().catch(() => null);
      } else {
        const text = await response.text().catch(() => '');
        data = text ? { error: text } : null;
      }
      const error = new Error(
        sanitizeApiErrorMessage(data?.error || data?.message || data?.detail, fallbackMessage),
      );
      error.status = response.status;
      error.response = data;
      throw error;
    }
    if (response.status === 204) return null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return response.json();
    }
    return response.text();
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (externalSignal?.aborted) throw error;
      throw Object.assign(new Error('Request timeout. Coba lagi.'), { code: 'API_TIMEOUT' });
    }
    const message = String(error?.message || '');
    if (/failed to fetch|networkerror|load failed|disconnected/i.test(message)) {
      throw new Error(`API tidak tersedia. Pastikan server berjalan di ${API_BASE_LABEL}.`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (abortListener && externalSignal) {
      externalSignal.removeEventListener('abort', abortListener);
    }
  }
};

class TabErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
    this.handleRetry = this.handleRetry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    if (typeof window !== 'undefined') {
      console.error('Tab render error:', error, info);
      const message = String(error?.message || '');
      const isChunkLoadError = /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(message);
      const isStaleReactRuntimeError = /Cannot read properties of null \(reading ['"]use(?:State|Effect|Memo|Callback|Ref|Context|Reducer)['"]\)|Invalid hook call/i.test(message);
      const reloadKey = 'msks-tab-chunk-reload';
      if ((isChunkLoadError || isStaleReactRuntimeError) && window.sessionStorage?.getItem(reloadKey) !== '1') {
        window.sessionStorage.setItem(reloadKey, '1');
        const url = new URL(window.location.href);
        url.searchParams.set('v', String(Date.now()));
        window.location.replace(url.toString());
      }
    }
  }

  handleRetry() {
    if (typeof window !== 'undefined') {
      window.sessionStorage?.removeItem('msks-tab-chunk-reload');
    }
    this.setState({ hasError: false, error: null });
    if (typeof this.props.onRetry === 'function') {
      this.props.onRetry();
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
        <div className="font-semibold">Gagal memuat tab.</div>
        <div className="mt-1 text-xs text-red-600">
          {this.state.error?.message ? `Detail: ${this.state.error.message}` : 'Silakan coba lagi.'}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={this.handleRetry}
            className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            Muat Ulang Tab
          </button>
          {typeof window !== 'undefined' && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Reload Halaman
            </button>
          )}
        </div>
      </div>
    );
  }
}

const ApiStatusBanner = ({ online, checking, lastCheckedAt, lastError, lastLatencyMs, onRetry }) => {
  if (online) return null;
  const lastCheckLabel = lastCheckedAt
    ? new Date(lastCheckedAt).toLocaleTimeString()
    : 'Belum dicek';
  const latencyLabel = Number.isFinite(lastLatencyMs) ? `${Math.round(lastLatencyMs)}ms` : '-';
  const errorLabel = lastError ? String(lastError) : 'Tidak ada detail';
  return (
    <div className="fixed top-0 inset-x-0 z-[60] bg-red-600 text-white text-xs font-semibold px-4 py-2 text-center shadow-lg">
      <div>
        <span>API offline.</span>
        <span className="ml-2">Pastikan server backend menyala di {API_BASE_LABEL}.</span>
        {checking && <span className="ml-2 opacity-80">Mencoba ulang...</span>}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-3 text-[11px] font-normal opacity-90">
        <span>Terakhir cek: {lastCheckLabel}</span>
        <span>Latency: {latencyLabel}</span>
        <span>Detail: {errorLabel}</span>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md border border-white/40 bg-white/10 px-2 py-0.5 font-semibold hover:bg-white/20"
          disabled={checking}
        >
          Coba lagi
        </button>
      </div>
    </div>
  );
};

const useApiHealth = () => {
  const [state, setState] = useState({
    online: true,
    checking: false,
    lastCheckedAt: null,
    lastError: '',
    lastLatencyMs: null,
  });
  const aliveRef = useRef(true);

  const checkNow = useCallback(async () => {
    if (!aliveRef.current) return;
    setState((prev) => ({ ...prev, checking: true }));
    const controller = new AbortController();
    const startedAt = Date.now();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      const resp = await fetch(`${API_BASE}/api/health`, { signal: controller.signal });
      const latency = Date.now() - startedAt;
      if (!aliveRef.current) return;
      setState({
        online: resp.ok,
        checking: false,
        lastCheckedAt: new Date().toISOString(),
        lastError: resp.ok ? '' : `HTTP ${resp.status}`,
        lastLatencyMs: latency,
      });
    } catch (error) {
      const latency = Date.now() - startedAt;
      if (!aliveRef.current) return;
      const message = error?.name === 'AbortError' ? 'Timeout' : (error?.message || 'Network error');
      setState({
        online: false,
        checking: false,
        lastCheckedAt: new Date().toISOString(),
        lastError: message,
        lastLatencyMs: latency,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    checkNow();
    const timer = setInterval(checkNow, API_HEALTH_INTERVAL_MS);
    return () => {
      aliveRef.current = false;
      clearInterval(timer);
    };
  }, [checkNow]);

  return { ...state, checkNow };
};

const buildKanbanIdRegex = (format) => {
  const escaped = String(format || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = escaped
    .replace(/{CATEGORY}/gi, '[A-Za-z0-9_-]+')
    .replace(/{SUPPLIER}/gi, '[A-Za-z0-9_-]+')
    .replace(/{MODEL}/gi, '[A-Za-z0-9_-]+')
    .replace(/{PART_NO}/gi, '[A-Za-z0-9_-]+')
    .replace(/{UNIQ}/gi, '(?<uniq>[A-Za-z0-9._-]+)')
    .replace(/{SEQ(?::\\d+)?}/gi, '\\d+')
    .replace(/{TOTAL(?::\\d+)?}/gi, '\\d+')
    .replace(/{YEAR}/gi, '\\d{4}')
    .replace(/{YY}/gi, '\\d{2}')
    .replace(/{MONTH}/gi, '\\d{2}')
    .replace(/{ROMAN_MONTH}/gi, '[IVX]+')
    .replace(/{COUNTER(?::\\d+)?}/gi, '\\d+');
  return new RegExp(`^${pattern}$`, 'i');
};

// ==========================================
// 1. KOMPONEN LOGIN PAGE
// ==========================================
const LoginPage = ({ onLogin, notice = '' }) => (
  <LoginScreen onLogin={onLogin} notice={notice} request={apiRequest} adminWhatsappLink={ADMIN_WHATSAPP_LINK} />
);

const publicFormatNumber0 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return value ?? '-';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(num);
};

const publicFormatDateID = (dateString) => {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return String(dateString);
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};

// ==========================================
// 2. KOMPONEN DASHBOARD (INTI APLIKASI)
// ==========================================
const Dashboard = ({ onLogout, token, user }) => {
  const initialRoute = useMemo(() => parseAppRouteFromLocation(), []);
  // --- STATE MANAGEMENT ---
  const [toast, setToast] = useState({
    open: false,
    message: '',
    actionLabel: '',
    onAction: null,
    tone: 'info',
  });
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchResults, setGlobalSearchResults] = useState({ query: '', groups: [] });
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);
  const [globalSearchError, setGlobalSearchError] = useState('');
  const globalSearchInputRef = useRef(null);
  const globalSearchRequestRef = useRef(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [activeInventoryHelpTab, setActiveInventoryHelpTab] = useState(initialRoute.inventoryTab || 'overview');
  const [activeQualityHelpTab, setActiveQualityHelpTab] = useState(initialRoute.qualityTab || 'incoming');
  const [activeLogisticsHelpTab, setActiveLogisticsHelpTab] = useState(user?.role === 'supplier' ? 'supplier' : 'planner');
  const [inventoryNav, setInventoryNav] = useState(() => (
    initialRoute.inventoryTab ? { tab: initialRoute.inventoryTab, nonce: Date.now() } : null
  ));
  const [qualityNav, setQualityNav] = useState(() => (
    initialRoute.qualityTab ? { tab: initialRoute.qualityTab, nonce: Date.now() } : null
  ));
  const [logisticsNav, setLogisticsNav] = useState(null);
  const [notificationRecords, setNotificationRecords] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [notificationTotal, setNotificationTotal] = useState(0);
  const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
  const [notificationModuleFilter, setNotificationModuleFilter] = useState('all');
  const toastTimerRef = useRef(null);
  const showToastMessage = useCallback((message, actionLabel = '', onAction = null, tone = 'auto') => {
    const raw = String(message || '');
    const lowered = raw.toLowerCase();
    const resolvedTone = tone === 'auto'
      ? (['gagal', 'error', 'failed', 'timeout', 'invalid', 'unauthorized', 'forbidden', 'melebihi', 'over', 'over-receive', 'over receive', 'exceed', 'sisa po'].some((key) => lowered.includes(key))
        ? 'error'
        : 'info')
      : tone;
    setToast({
      open: true,
      message: raw,
      actionLabel,
      onAction,
      tone: resolvedTone,
    });
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 4500);
  }, []);

  const apiFetch = useCallback(async (path, options = {}) => {
      const { suppressErrorToast = false, ...requestOptions } = options;
      try {
        return await apiRequest(path, requestOptions, token);
      } catch (error) {
        if (error?.status === 401 && typeof onLogout === 'function') {
          setTimeout(() => onLogout({ reasonMessage: error.message || 'Sesi berakhir. Silakan login ulang.' }), 0);
        }
        if (!suppressErrorToast && error?.name !== 'AbortError') {
          showToastMessage(error.message || 'Gagal memproses request.');
        }
        throw error;
      }
    }, [token, onLogout, showToastMessage]);
    const safeApiFetch = useCallback(async (path, fallback) => {
      try {
        return await apiFetch(path);
      } catch (error) {
        if (String(error?.message || '').includes('HTTP 404')) {
          return fallback;
        }
        throw error;
      }
    }, [apiFetch]);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    setNotificationLoading(true);
    setNotificationError('');
    try {
      const moduleQuery = notificationModuleFilter && notificationModuleFilter !== 'all'
        ? `&module=${encodeURIComponent(notificationModuleFilter)}`
        : '';
      const result = await apiFetch(`/api/notifications?limit=50&offset=0${moduleQuery}`);
      setNotificationRecords(Array.isArray(result?.rows) ? result.rows : []);
      setNotificationTotal(Number(result?.total || 0));
      setNotificationUnreadCount(Number(result?.unreadCount || 0));
    } catch (error) {
      setNotificationError(error?.message || 'Gagal memuat notifikasi.');
    } finally {
      setNotificationLoading(false);
    }
  }, [apiFetch, token, notificationModuleFilter]);

  const markNotificationAsRead = useCallback(async (notificationId) => {
    if (!notificationId) return;
    try {
      await apiFetch(`/api/notifications/${notificationId}/read`, { method: 'POST' });
      await fetchNotifications();
      showToastMessage('Notifikasi ditandai sudah dibaca.', '', null, 'success');
    } catch (error) {
      setNotificationError(error?.message || 'Gagal menandai notifikasi.');
    }
  }, [apiFetch, fetchNotifications, showToastMessage]);

  const markAllNotificationsAsRead = useCallback(async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await fetchNotifications();
      showToastMessage('Semua notifikasi ditandai sudah dibaca.', '', null, 'success');
    } catch (error) {
      setNotificationError(error?.message || 'Gagal menandai semua notifikasi.');
    }
  }, [apiFetch, fetchNotifications, showToastMessage]);

  useEffect(() => {
    if (!token) return;
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 60000);
    return () => clearInterval(interval);
  }, [token, fetchNotifications]);

  useEffect(() => {
    if (!notificationsOpen || !token) return;
    fetchNotifications();
  }, [notificationsOpen, token, fetchNotifications]);

  const xlsxRef = useRef(null);
  const loadXlsx = async () => {
    if (xlsxRef.current) return xlsxRef.current;
    const mod = await import('xlsx');
    xlsxRef.current = mod;
    return mod;
  };
  const ensureXlsx = async () => {
    try {
      return await loadXlsx();
    } catch (error) {
      console.error('XLSX load error:', error);
      alert("Library 'xlsx' belum aktif.");
      return null;
    }
  };

  const [showScorecard, setShowScorecard] = useState(false);
  const [reportRows, setReportRows] = useState([]);
  const [reportSummary, setReportSummary] = useState(null);
  const [reportStart, setReportStart] = useState('');
  const [reportEnd, setReportEnd] = useState('');
  const [reportSupplier, setReportSupplier] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [stockCoverageRows, setStockCoverageRows] = useState([]);
  const [stockCoverageDays, setStockCoverageDays] = useState(30);
  const [customerCategoryStockRows, setCustomerCategoryStockRows] = useState([]);
  const [customerCategoryStockDetailRows, setCustomerCategoryStockDetailRows] = useState([]);
  const [customerCategoryStockSummary, setCustomerCategoryStockSummary] = useState({
    totalGroups: 0,
    amanGroups: 0,
    awasGroups: 0,
    bahayaGroups: 0,
    totalStockQty: 0,
    totalSafetyStock: 0,
    totalDailyConsumption: 0,
  });
  const [customerCategoryStockDays, setCustomerCategoryStockDays] = useState(2);
  const [customerCategoryStockCategory, setCustomerCategoryStockCategory] = useState('all');
  const [customerCategoryStockCustomer, setCustomerCategoryStockCustomer] = useState('');
  const [customerCategoryStockRecoveryTarget, setCustomerCategoryStockRecoveryTarget] = useState('');
  const [slowMovingRows, setSlowMovingRows] = useState([]);
  const [itemSummaryReportRows, setItemSummaryReportRows] = useState([]);
  const [itemSummaryReportSummary, setItemSummaryReportSummary] = useState(null);
  const [inboundPerformanceRows, setInboundPerformanceRows] = useState([]);
  const [receiveNoteReportRows, setReceiveNoteReportRows] = useState([]);
  const [receiveNoteReportSummary, setReceiveNoteReportSummary] = useState(null);
  const [masterPoReportRows, setMasterPoReportRows] = useState([]);
  const [masterPoReportSummary, setMasterPoReportSummary] = useState(null);
  const [fifoViolationRows, setFifoViolationRows] = useState([]);
  const [inventoryValueRows, setInventoryValueRows] = useState([]);
  const [inventoryValueTotal, setInventoryValueTotal] = useState(0);
  const [rawMaterialLedgerPeriodType, setRawMaterialLedgerPeriodType] = useState('monthly');
  const [rawMaterialLedgerMonth, setRawMaterialLedgerMonth] = useState(() => formatMonthKeyLocal(new Date()));
  const [rawMaterialLedgerYear, setRawMaterialLedgerYear] = useState(() => String(new Date().getFullYear()));
  const [rawMaterialLedgerCategory, setRawMaterialLedgerCategory] = useState('raw');
  const [rawMaterialLedgerLocation, setRawMaterialLedgerLocation] = useState('');
  const [rawMaterialLedgerRows, setRawMaterialLedgerRows] = useState([]);
  const [rawMaterialLedgerLoading, setRawMaterialLedgerLoading] = useState(false);
  const [rawMaterialLedgerError, setRawMaterialLedgerError] = useState('');
  const [rawMaterialLedgerMeta, setRawMaterialLedgerMeta] = useState(null);
  const mutationDefaultRange = getCurrentMonthRange();
  const [allMutationStart, setAllMutationStart] = useState(mutationDefaultRange.start);
  const [allMutationEnd, setAllMutationEnd] = useState(mutationDefaultRange.end);
    const [allMutationCategory, setAllMutationCategory] = useState('');
  const [allMutationLocation, setAllMutationLocation] = useState('');
  const [allMutationRows, setAllMutationRows] = useState([]);
  const [allMutationLoading, setAllMutationLoading] = useState(false);
  const [allMutationError, setAllMutationError] = useState('');
  const [outstandingPrlRows, setOutstandingPrlRows] = useState([]);
  const [supplierShortageRows, setSupplierShortageRows] = useState([]);
  const [supplierShortageSummary, setSupplierShortageSummary] = useState({
    totalItems: 0,
    totalSuppliers: 0,
    urgentItems: 0,
    totalShortageQty: 0,
  });
  const [supplierShortageSupplier, setSupplierShortageSupplier] = useState('');
  const [qualityObjectivesMonth, setQualityObjectivesMonth] = useState(() => formatMonthKeyLocal(new Date()));
  const [qualityObjectivesSupplier, setQualityObjectivesSupplier] = useState('');
  const [qualityObjectivesMonthStart, setQualityObjectivesMonthStart] = useState('jan');
  const [qualityObjectivesMonthEnd, setQualityObjectivesMonthEnd] = useState('dec');
  const [qualityObjectivesYear, setQualityObjectivesYear] = useState(String(new Date().getFullYear()));
  const [qualityObjectivesData, setQualityObjectivesData] = useState({
    period: null,
    sps: null,
    inboundSchedule: [],
    dnVsRn: [],
    deliveryVsPrl: [],
  });
  const [supplierShortageMonth, setSupplierShortageMonth] = useState(
    ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][new Date().getMonth()],
  );
  const [supplierShortageYear, setSupplierShortageYear] = useState(String(new Date().getFullYear()));
  const [capacityPlanningMonth, setCapacityPlanningMonth] = useState(
    ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][new Date().getMonth()],
  );
  const [capacityPlanningYear, setCapacityPlanningYear] = useState(String(new Date().getFullYear()));
  const [capacityPlanningData, setCapacityPlanningData] = useState({
    period: null,
    summary: null,
    workCenters: [],
    dailyRows: [],
    workCenterDailyRows: [],
    rows: [],
  });
  const [outstandingPrlMonth, setOutstandingPrlMonth] = useState(
    ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][new Date().getMonth()],
  );
  const [outstandingPrlYear, setOutstandingPrlYear] = useState(String(new Date().getFullYear()));
  const [kpiSummary, setKpiSummary] = useState({ inventoryValue: 0, stockAlert: 0, pendingInbound: 0, outstandingPr: 0 });
  const [kpiLoading, setKpiLoading] = useState(false);

  const supplierShortageSupplierOptions = useMemo(() => {
    const seen = new Set();
    return supplierShortageRows
      .map((row) => {
        const supplierName = String(row?.supplierName || '').trim();
        const supplierId = String(row?.supplierId || '').trim();
        const value = supplierId || supplierName;
        if (!value || seen.has(value)) return null;
        seen.add(value);
        return {
          value,
          label: supplierId && supplierName ? `${supplierName} (${supplierId})` : supplierName || supplierId,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [supplierShortageRows]);

  const filteredSupplierShortageRows = useMemo(() => {
    if (!supplierShortageSupplier) return supplierShortageRows;
    return supplierShortageRows.filter((row) => {
      const supplierName = String(row?.supplierName || '').trim();
      const supplierId = String(row?.supplierId || '').trim();
      return supplierShortageSupplier === supplierId || supplierShortageSupplier === supplierName;
    });
  }, [supplierShortageRows, supplierShortageSupplier]);

  const filteredSupplierShortageSummary = useMemo(() => {
    const uniqueSuppliers = new Set();
    let urgentItems = 0;
    let totalShortageQty = 0;

    filteredSupplierShortageRows.forEach((row) => {
      const supplierKey = String(row?.supplierId || row?.supplierName || '').trim();
      if (supplierKey) uniqueSuppliers.add(supplierKey);
      if (String(row?.status || '').toUpperCase() === 'URGENT') urgentItems += 1;
      totalShortageQty += Number(row?.shortageQty || 0);
    });

    return {
      totalItems: filteredSupplierShortageRows.length,
      totalSuppliers: uniqueSuppliers.size,
      urgentItems,
      totalShortageQty: Math.round((totalShortageQty + Number.EPSILON) * 100) / 100,
    };
  }, [filteredSupplierShortageRows]);

  useEffect(() => {
    if (!supplierShortageSupplier) return;
    const stillExists = supplierShortageSupplierOptions.some((option) => option.value === supplierShortageSupplier);
    if (!stillExists) {
      setSupplierShortageSupplier('');
    }
  }, [supplierShortageSupplier, supplierShortageSupplierOptions]);

  const [showUserModal, setShowUserModal] = useState(false);
  const [showUserFormDrawer, setShowUserFormDrawer] = useState(false);
  const [userList, setUserList] = useState([]);
  const [userLoading, setUserLoading] = useState(false);
  const [userError, setUserError] = useState('');
  const [userResettingId, setUserResettingId] = useState(null);
  const [mainTab, setMainTab] = useState(initialRoute.mainTab || 'dashboard');
  const [tabReloadNonce, setTabReloadNonce] = useState(0);
  const handleTabRetry = useCallback(() => setTabReloadNonce((prev) => prev + 1), []);
  const [inboundNav, setInboundNav] = useState(null);
  const [masterVendorSearch, setMasterVendorSearch] = useState('');
  const [productionTab, setProductionTab] = useState('items');
  const [productionMenu, setProductionMenu] = useState(null);
  const [items, setItems] = useState([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [kanbanSettings, setKanbanSettings] = useState([]);
  const [kanbanRequests, setKanbanRequests] = useState([]);
  const [kanbanEmptyLogs, setKanbanEmptyLogs] = useState([]);
  const [deliveryNotes, setDeliveryNotes] = useState([]);
  const [receiveNotes, setReceiveNotes] = useState([]);
  const [kanbanLoading, setKanbanLoading] = useState(false);
  const [kanbanError, setKanbanError] = useState('');
  const [deliveryNotesLoading, setDeliveryNotesLoading] = useState(false);
  const [receiveNotesLoading, setReceiveNotesLoading] = useState(false);
  const [soOpenSession, setSoOpenSession] = useState(null);
  const isStockOpnameLocked = Boolean(soOpenSession);
  const rnDefaultRange = getCurrentMonthRange();
  const [rnSearch, setRnSearch] = useState('');
  const [rnDateStart, setRnDateStart] = useState(rnDefaultRange.start);
  const [rnDateEnd, setRnDateEnd] = useState(rnDefaultRange.end);
  const [rnStatus, setRnStatus] = useState('all');
  const [kanbanView, setKanbanView] = useState(initialRoute.kanbanView || 'master');
  const [kanbanRequestStatusFilter, setKanbanRequestStatusFilter] = useState('all');
  const [kanbanRequestQuickFilter, setKanbanRequestQuickFilter] = useState('all');
  const [kanbanRequestCategoryFilter, setKanbanRequestCategoryFilter] = useState('all');
  const [kanbanRequestFlowFilter, setKanbanRequestFlowFilter] = useState('all');
  const [kanbanRequestFilters, setKanbanRequestFilters] = useState({
    requestId: '',
    date: '',
    kanbanId: '',
    item: '',
    supplier: '',
    trigger: '',
    category: '',
    flow: '',
    onHand: '',
    suggested: '',
    status: '',
  });
  const [kanbanDnFilters, setKanbanDnFilters] = useState({
    search: '',
    supplier: 'all',
    status: 'all',
  });
  const [tablePagination, setTablePagination] = useState({
    kanbanRequests: { page: 1, perPage: 25 },
    prl: { page: 1, perPage: 25 },
    masterItems: { page: 1, perPage: 25 },
    kanbanDn: { page: 1, perPage: 25 },
    kanbanReceiving: { page: 1, perPage: 25 },
    kanbanEmpty: { page: 1, perPage: 25 },
  });
  const itemsByCode = useMemo(() => {
    const map = new Map();
    items.forEach((it) => map.set(it.code, it));
    return map;
  }, [items]);

  const kanbanSettingsByCode = useMemo(() => {
    const map = new Map();
    kanbanSettings.forEach((row) => map.set(row.item_code, row));
    return map;
  }, [kanbanSettings]);
  const [showKanbanEdit, setShowKanbanEdit] = useState(false);
  const [kanbanEditMode, setKanbanEditMode] = useState('edit');
  const [kanbanSubTab, setKanbanSubTab] = useState(initialRoute.kanbanSubTab || 'items');
  const [kanbanSearch, setKanbanSearch] = useState('');
  const [kanbanCategoryFilter, setKanbanCategoryFilter] = useState('all');
  const [kanbanDashboardCategoryFilter, setKanbanDashboardCategoryFilter] = useState('all');
  const [kanbanSettingsForm, setKanbanSettingsForm] = useState({
    itemCode: '',
    minQty: '',
    maxQty: '',
    lotQty: '',
    leadTimeDays: '',
    safetyFactor: '',
    regularKanban: '2',
    safetyHours: '48',
    workHours: '24',
    cycleX: '1',
    cycleY: '4',
    cycleZ: '4',
    dropZone: '',
    active: true,
  });
  const [kanbanCategory, setKanbanCategory] = useState('');
  const [selectedKanban, setSelectedKanban] = useState(null);
  const [showDnModal, setShowDnModal] = useState(false);
  const [showDnDetailModal, setShowDnDetailModal] = useState(false);
  const [dnDetailLoading, setDnDetailLoading] = useState(false);
  const [dnDetailRows, setDnDetailRows] = useState([]);
  const [dnDetailEdits, setDnDetailEdits] = useState({});
  const [dnHeaderEdits, setDnHeaderEdits] = useState({
    plannedDate: '',
    deliveryType: 'normal',
    remarks: '',
    scheduleIndex: '',
    cycle: '',
    rit: '',
    deliveryTime: '',
  });
  const [dnDetailEditable, setDnDetailEditable] = useState(false);
  const [selectedDnDetail, setSelectedDnDetail] = useState(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [showTriggerChoiceModal, setShowTriggerChoiceModal] = useState(false);
  const [showManualRequestModal, setShowManualRequestModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showKanbanCardModal, setShowKanbanCardModal] = useState(false);
  const [kanbanCardPreviewReady, setKanbanCardPreviewReady] = useState(false);
  const [kanbanCardPreviewPageIndex, setKanbanCardPreviewPageIndex] = useState(0);
  const [kanbanCardPrintReady, setKanbanCardPrintReady] = useState(false);
  const [kanbanCardLineFilter, setKanbanCardLineFilter] = useState('all');
  const [kanbanCardPrintMode, setKanbanCardPrintMode] = useState('current');
  const [kanbanCardPrintStartPage, setKanbanCardPrintStartPage] = useState(1);
  const [kanbanCardPrintEndPage, setKanbanCardPrintEndPage] = useState(1);
  const [showInboundCardModal, setShowInboundCardModal] = useState(false);
  const [showDnPrintModal, setShowDnPrintModal] = useState(false);
  const [dnPrintPayload, setDnPrintPayload] = useState(null);
  const [dnPrintLoading, setDnPrintLoading] = useState(false);
  const [dnPrintAuto, setDnPrintAuto] = useState(false);
  const [dnPrintMode, setDnPrintMode] = useState('dn');
  const [dnEmailPreview, setDnEmailPreview] = useState(null);
  const [dnEmailSendingId, setDnEmailSendingId] = useState(null);
  const [dnEmailResult, setDnEmailResult] = useState(null);
  const [dnEmailConfirm, setDnEmailConfirm] = useState(null);
  const [inboundCardPrintRows, setInboundCardPrintRows] = useState([]);
  const [inboundCardScanOpen, setInboundCardScanOpen] = useState(false);
  const [inboundCardScanValue, setInboundCardScanValue] = useState('');
  const [inboundCardScanLoading, setInboundCardScanLoading] = useState(false);
  const [inboundCardAdjustOpen, setInboundCardAdjustOpen] = useState(false);
  const [inboundCardAdjustTarget, setInboundCardAdjustTarget] = useState('');
  const [inboundCardAdjustSchedule, setInboundCardAdjustSchedule] = useState(null);
  const [inboundCardAdjustLoading, setInboundCardAdjustLoading] = useState(false);
  const [dnForm, setDnForm] = useState({
    dnNumber: '',
    supplier: '',
    plannedDate: '',
    deliveryType: 'normal',
    remarks: '',
    scheduleIndex: '',
    cycle: '',
    rit: '',
    deliveryTime: '',
  });
  const [scheduleForm, setScheduleForm] = useState({ poNumber: '', requestDate: '', deliveryTime: '' });
  const [receiveForm, setReceiveForm] = useState({ rnNumber: '', doNumber: '', arrivalDate: '', productionDate: '', expiredDate: '', receivedQty: '', docQty: '', qcStatus: 'ok' });
  const [manualRequestForm, setManualRequestForm] = useState({
    kanbanId: '',
    itemCode: '',
    triggerType: 'manual',
    onHand: '',
    requestQty: '',
  });
  const [manualRequestQueue, setManualRequestQueue] = useState([]);
  const [qrPayload, setQrPayload] = useState('');
  const [qrTitle, setQrTitle] = useState('');
  const [emptyKanbanForm, setEmptyKanbanForm] = useState({ area: '', kanbanId: '' });
  const [emptyKanbanConfirm, setEmptyKanbanConfirm] = useState(null);
  const [emptyKanbanConfirmLoading, setEmptyKanbanConfirmLoading] = useState(false);
  const [emptyKanbanConfirmSubmitting, setEmptyKanbanConfirmSubmitting] = useState(false);
  useEffect(() => {
    document.body.classList.toggle(
      'kanban-print-active',
      showKanbanCardModal || showInboundCardModal || showDnPrintModal,
    );
    return () => document.body.classList.remove('kanban-print-active');
  }, [showKanbanCardModal, showInboundCardModal, showDnPrintModal]);

  useEffect(() => {
    if (!showKanbanCardModal) {
      setKanbanCardPreviewReady(false);
      setKanbanCardPreviewPageIndex(0);
      setKanbanCardPrintReady(false);
      setKanbanCardLineFilter('all');
      setKanbanCardPrintMode('current');
      setKanbanCardPrintStartPage(1);
      setKanbanCardPrintEndPage(1);
      return undefined;
    }
    setKanbanCardPreviewReady(false);
    setKanbanCardPreviewPageIndex(0);
    setKanbanCardPrintReady(false);
    const rafId = window.requestAnimationFrame(() => {
      setKanbanCardPreviewReady(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [showKanbanCardModal]);

  useEffect(() => {
    if (!showKanbanCardModal) return;
    setKanbanCardPreviewPageIndex((prev) => Math.max(0, prev));
  }, [showKanbanCardModal]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setKanbanCardPrintReady(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const [selectedRequestIds, setSelectedRequestIds] = useState([]);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchForm, setBatchForm] = useState({ area: '', kanbanIds: '' });
  const [scanMode, setScanMode] = useState('manual');
  const [scanInput, setScanInput] = useState('');
  const [scanResults, setScanResults] = useState([]);
  const [scanActiveResult, setScanActiveResult] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [scanError, setScanError] = useState('');
  const [scanCameraStatus, setScanCameraStatus] = useState('');
  const [scanCameraEnabled, setScanCameraEnabled] = useState(false);
  const scanVideoRef = useRef(null);
  const scanInstanceRef = useRef(null);
  const scanStartPendingRef = useRef(false);
  const scanStartTokenRef = useRef(0);
  const lastScanRef = useRef({ value: '', time: 0 });
  const scanAutoProcessingRef = useRef(false);
  const fetchScanPreviewRef = useRef(null);
  const executeScanResultFlowRef = useRef(null);
  const getScanCameraErrorMessage = (error) => {
    const rawMessage = String(error?.message || error || '').trim();
    const lowered = rawMessage.toLowerCase();
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      return 'Kamera hanya bisa dipakai di HTTPS atau localhost.';
    }
    if (lowered.includes('notallowederror') || lowered.includes('permission') || lowered.includes('denied')) {
      return 'Akses kamera ditolak. Izinkan permission kamera di browser lalu coba lagi.';
    }
    if (lowered.includes('notfounderror') || lowered.includes('camera not found')) {
      return 'Kamera tidak ditemukan di perangkat ini.';
    }
    if (lowered.includes('notreadableerror') || lowered.includes('could not start video source')) {
      return 'Kamera sedang dipakai aplikasi lain atau gagal dibuka.';
    }
    return rawMessage ? `Gagal menyalakan kamera: ${rawMessage}` : 'Gagal menyalakan kamera.';
  };
    const [showConsumeModal, setShowConsumeModal] = useState(false);
    const [consumeQty, setConsumeQty] = useState('');

  const formatWarningRef = useRef(new Set());
  const requireConfigFormat = (value, label) => {
    const format = String(value || '').trim();
    if (format) return format;
    const key = String(label || 'format');
    if (!formatWarningRef.current.has(key)) {
      formatWarningRef.current.add(key);
      showToastMessage(`${label} belum diisi di Master Config.`);
    }
    return '';
  };
  const masterFetchedRef = useRef(false);
  const masterRefreshRef = useRef(0);
  const dataCacheRef = useRef({
    schedulesLoaded: false,
    kanbanSettingsLoaded: false,
    kanbanRequestsLoaded: false,
    deliveryNotesLoaded: false,
    receiveNotesLoaded: false,
    itemsLoaded: false,
    prlLoadedYear: null,
  });
  const masterTabKeys = useMemo(
    () => [
      'dashboard',
      'monitoring',
      'kanban',
      'fifo',
      'inventory',
      'prl',
      'dash-prl',
      'dash-kanban',
      'dash-inventory',
      'dash-schedule',
      'dash-masterref',
      'masterref',
    ],
    [],
  );
  const [isAutoTriggering, setIsAutoTriggering] = useState(false);
  const currentYear = new Date().getFullYear();
  const [prlRows, setPrlRows] = useState([]);
  const prlRowsRequestRef = useRef(0);
  const [prlLoading, setPrlLoading] = useState(false);
  const [prlImportSummary, setPrlImportSummary] = useState(null);
  const [prlReleaseSummary, setPrlReleaseSummary] = useState(null);
  const [prlReleaseLoading, setPrlReleaseLoading] = useState(false);
  const [prlImportHistoryRows, setPrlImportHistoryRows] = useState([]);
  const [prlImportHistoryLoading, setPrlImportHistoryLoading] = useState(false);
  const [prlImportHistoryError, setPrlImportHistoryError] = useState('');
  const [prlFilters, setPrlFilters] = useState({
    search: '',
    model: [],
    category: [],
    supplier: '',
    month: '',
    year: String(currentYear),
    shortage: false,
    autoDraft: false,
  });
  const [prlMenuOpen, setPrlMenuOpen] = useState(false);
  const [prlFlowOpen, setPrlFlowOpen] = useState(false);
  const prlImportRef = useRef(null);
  const [masterRefTab, setMasterRefTab] = useState(initialRoute.masterRefTab || 'org');
  const [masterLoading, setMasterLoading] = useState(false);
  const [masterError, setMasterError] = useState('');
  const [masterPlants, setMasterPlants] = useState([]);
  const [masterAreas, setMasterAreas] = useState([]);
  const [masterDeliveries, setMasterDeliveries] = useState([]);
  const [masterWarehouses, setMasterWarehouses] = useState([]);
  const [masterVendors, setMasterVendors] = useState([]);
  const [masterCustomers, setMasterCustomers] = useState([]);
  const [masterItems, setMasterItems] = useState([]);
  const [masterLocations, setMasterLocations] = useState([]);
  const [masterPackings, setMasterPackings] = useState([]);
  const [masterCategories, setMasterCategories] = useState([]);
  const [itemSupplierMap, setItemSupplierMap] = useState(new Map());
  const [itemCustomerMap, setItemCustomerMap] = useState(new Map());
  const [masterConfig, setMasterConfig] = useState({
    raw: 'FIFO by Lot/Batch + Received Date',
    indirect: 'FIFO by Received Date',
    consumable: 'FIFO by Received Date',
    subcon: 'FIFO by Received Date',
    dnFormat: '',
    rnFormat: '',
    sjSubFormat: '',
    prlFormat: '',
    dnStatusFlow: 'CREATED,SENT,RECEIVED,CLOSED',
    qrTextRule: standardKanbanQrRule,
    qcStatus: 'OK,HOLD,REJECT',
    holdLocation: 'QC-HOLD-AREA',
    workingDays: '',
    kanbanIdFormat: '',
    requestIdFormat: '',
    kanbanRequestSupplySource: 'po_master',
    locationPrefixWarehouse: 'LOC-WH',
    locationPrefixProduction: 'LOC-PR',
    locationPrefixWorkCenter: 'LOC-WC',
  });
  const [masterFormVisible, setMasterFormVisible] = useState({
    plant: false,
    area: false,
    delivery: false,
    warehouse: false,
    vendor: false,
    item: false,
    location: false,
    packing: false,
    category: false,
    customer: false,
  });
  const [modelFormVisible, setModelFormVisible] = useState(false);
  const [masterModels, setMasterModels] = useState([]);
  const masterModelsMap = useMemo(() => buildModelMap(masterModels), [masterModels]);
  const masterModelLookup = useMemo(() => {
    const lookup = new Map();
    (masterModels || []).forEach((model) => {
      const code = String(model?.code || '').trim();
      const name = String(model?.name || '').trim();
      if (!code) return;
      [
        code,
        name,
        name && `${code} - ${name}`,
        name && `${code}-${name}`,
        name && `${code} ${name}`,
        name && `${name} ${code}`,
      ]
        .filter(Boolean)
        .forEach((key) => lookup.set(String(key).trim().toLowerCase(), code));
    });
    return lookup;
  }, [masterModels]);
  const masterModelCodeSet = useMemo(
    () => new Set((masterModels || []).map((model) => String(model.code || '').trim()).filter(Boolean)),
    [masterModels],
  );
  const resolveModelCodesFromMaster = useCallback((value) => {
    const segments = parseModelCodes(value);
    const resolved = [];
    const addCode = (code) => {
      const cleanCode = String(code || '').trim();
      if (cleanCode && !resolved.includes(cleanCode)) resolved.push(cleanCode);
    };

    segments.forEach((segment) => {
      const cleanSegment = String(segment || '').trim();
      if (!cleanSegment) return;
      const directCode = masterModelLookup.get(cleanSegment.toLowerCase());
      if (directCode) {
        addCode(directCode);
        return;
      }

      const prefixCode = (masterModels || []).find((model) => {
        const code = String(model?.code || '').trim();
        if (!code) return false;
        return cleanSegment.toLowerCase().startsWith(`${code.toLowerCase()} `)
          || cleanSegment.toLowerCase().startsWith(`${code.toLowerCase()} -`)
          || cleanSegment.toLowerCase().startsWith(`${code.toLowerCase()}-`);
      })?.code;
      addCode(prefixCode || cleanSegment);
    });

    return resolved;
  }, [masterModelLookup, masterModels]);
  const [processFormVisible, setProcessFormVisible] = useState(false);
  const [masterProcesses, setMasterProcesses] = useState([]);
  const masterItemsWithModelCodes = useMemo(
    () => masterItems.map((item) => ({
      ...item,
      modelCodes: resolveModelCodesFromMaster(item.model),
    })),
    [masterItems, resolveModelCodesFromMaster],
  );
  const [itemImportDuplicateKeys, setItemImportDuplicateKeys] = useState({ code: [], partNo: [] });
  const itemDuplicateKeySets = useMemo(() => {
    const codeCounts = new Map();
    const partNoCounts = new Map();
    masterItems.forEach((item) => {
      const codeKey = normalizeDuplicateKey(item.code);
      if (codeKey) {
        codeCounts.set(codeKey, (codeCounts.get(codeKey) || 0) + 1);
      }
      const partKey = normalizeDuplicateKey(item.part_no || item.partNo);
      if (partKey) {
        partNoCounts.set(partKey, (partNoCounts.get(partKey) || 0) + 1);
      }
    });
    const code = new Set();
    const partNo = new Set();
    codeCounts.forEach((count, key) => {
      if (count > 1) code.add(key);
    });
    partNoCounts.forEach((count, key) => {
      if (count > 1) partNo.add(key);
    });
    (itemImportDuplicateKeys.code || []).forEach((key) => code.add(normalizeDuplicateKey(key)));
    (itemImportDuplicateKeys.partNo || []).forEach((key) => partNo.add(normalizeDuplicateKey(key)));
    return { code, partNo };
  }, [masterItems, itemImportDuplicateKeys]);
  const [modelCatalogForm, setModelCatalogForm] = useState({ code: '', name: '' });
  const [editingModelCode, setEditingModelCode] = useState(null);
  const getDefaultProcessCatalogForm = () => ({
    code: '',
    name: '',
    processType: '',
    appliesToLevel: 'All',
    workCenter: '',
    sequence: '',
    standardTime: '',
  });
  const [processCatalogForm, setProcessCatalogForm] = useState(() => getDefaultProcessCatalogForm());
  const [editingProcessCode, setEditingProcessCode] = useState(null);
  const [configModalKey, setConfigModalKey] = useState(null);
  const [configModalValue, setConfigModalValue] = useState('');
  const [configModalDraft, setConfigModalDraft] = useState('');
  const [plantForm, setPlantForm] = useState({ id: '', name: '', site: '' });
  const [areaForm, setAreaForm] = useState({ id: '', name: '', warehouseId: '' });
  const [deliveryForm, setDeliveryForm] = useState({ id: '', areaId: '', address: '' });
  const [warehouseForm, setWarehouseForm] = useState({ id: '', name: '', site: '', type: 'MAIN' });
  const [vendorForm, setVendorForm] = useState({
    id: '',
    name: '',
    type: 'Supplier',
    supplyCategory: '',
    sspCustomerId: '',
    role: 'Delivery Note',
    email: '',
    leadTimeDays: '',
    dailyCapacityQty: '',
    deliverySchedule: [],
  });
  const [itemMasterForm, setItemMasterForm] = useState({
    code: '',
    name: '',
    partNo: '',
    type: 'Raw Material',
    unit: 'PCS',
    typePack: '',
    packQty: '',
    orderLotSize: '',
    maxDeliveryPerRit: '',
    isSeasonal: false,
    suppliers: [],
    customers: [],
    modelCodes: [],
    weight: '',
    materialGrade: '',
    grade: '',
    materialForm: '',
    widthMm: '',
    thicknessMm: '',
    lengthMm: '',
    diameterMm: '',
    locationId: '',
    locationName: '',
    lineProduction: '',
    processRouting: [],
    itemStatus: 'active',
    inactiveRemarks: '',
    leadTimeDays: '',
    cycleTimeSeconds: '',
    imageUrl: '',
    imageThumbUrl: '',
    packingStandardPdfUrl: '',
    shelfLifeDays: '',
  });
  const [itemModelEntry, setItemModelEntry] = useState('');
  const [locationForm, setLocationForm] = useState({ id: '', lineDescription: '', areaId: '', warehouseId: '', category: 'Raw Material', fifoLane: '', machineNote: '' });
  const [packingForm, setPackingForm] = useState({ code: '', name: '' });
  const [categoryForm, setCategoryForm] = useState({ code: '', name: '' });
  const [customerForm, setCustomerForm] = useState({ id: '', name: '', email: '', leadTimeDays: '' });
  const [editingPlantId, setEditingPlantId] = useState(null);
  const [editingAreaId, setEditingAreaId] = useState(null);
  const [editingDeliveryId, setEditingDeliveryId] = useState(null);
  const [editingWarehouseId, setEditingWarehouseId] = useState(null);
  const [editingVendorId, setEditingVendorId] = useState(null);
  const [masterEditingItemCode, setMasterEditingItemCode] = useState(null);
  const [editingLocationId, setEditingLocationId] = useState(null);
  const [editingPackingCode, setEditingPackingCode] = useState(null);
  const [editingCategoryCode, setEditingCategoryCode] = useState(null);
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [selectedItemCodes, setSelectedItemCodes] = useState([]);
  const [itemBulkOpen, setItemBulkOpen] = useState(false);
  const [itemBulkCategory, setItemBulkCategory] = useState('');
  const [itemBulkTypePack, setItemBulkTypePack] = useState('');
  const [itemBulkSupplier, setItemBulkSupplier] = useState('');
  const [itemBulkCustomer, setItemBulkCustomer] = useState('');
  const [itemBulkShelfLife, setItemBulkShelfLife] = useState('');
  const [itemBulkSaving, setItemBulkSaving] = useState(false);
  const [itemBulkRoutingTemplateCode, setItemBulkRoutingTemplateCode] = useState('');
  const [itemBulkRoutingMode, setItemBulkRoutingMode] = useState('merge');
  const [itemBulkRoutingSaving, setItemBulkRoutingSaving] = useState(false);
  const [itemTableFilters, setItemTableFilters] = useState({
    code: '',
    name: '',
    partNo: '',
    category: '',
    unit: '',
    materialSpec: '',
    typePack: '',
    model: '',
    location: '',
    supplier: '',
    customer: '',
    status: '',
    duplicatesOnly: false,
  });
  const openNotificationTarget = useCallback((item) => {
    const target = resolveNotificationTarget(item);
    const itemCode = getNotificationItemCode(item);

    setNotificationsOpen(false);
    setMainTab(target.mainTab || 'dashboard');

    if (target.mainTab === 'inventory' && target.inventoryTab) {
      setActiveInventoryHelpTab(target.inventoryTab);
      setInventoryNav({ tab: target.inventoryTab, nonce: Date.now() });
    }

    if (target.mainTab === 'prl') {
      setPrlFilters((prev) => ({
        ...prev,
        search: target.prl?.search || itemCode || prev.search,
        month: target.prl?.month || prev.month,
        year: target.prl?.year || prev.year || String(currentYear),
      }));
      setTablePagination((prev) => ({
        ...prev,
        prl: { ...(prev.prl || {}), page: 1 },
      }));
    }

    if (target.mainTab === 'kanban') {
      if (target.kanbanView) setKanbanView(target.kanbanView);
      if (target.kanbanSubTab) setKanbanSubTab(target.kanbanSubTab);
      if (target.kanbanSearch || itemCode) setKanbanSearch(target.kanbanSearch || itemCode);
      if (target.rnSearch) {
        setRnSearch(target.rnSearch);
        setRnStatus('all');
        setRnDateStart('');
        setRnDateEnd('');
        setTablePagination((prev) => ({
          ...prev,
          kanbanReceiving: { ...(prev.kanbanReceiving || {}), page: 1 },
        }));
      }
      if (target.kanbanRequestFilters) {
        setKanbanRequestFilters((prev) => ({
          ...prev,
          ...Object.fromEntries(
            Object.entries(target.kanbanRequestFilters)
              .filter(([, value]) => String(value || '').trim()),
          ),
        }));
        setTablePagination((prev) => ({
          ...prev,
          kanbanRequests: { ...(prev.kanbanRequests || {}), page: 1 },
        }));
      }
    }

    if (target.mainTab === 'masterref') {
      setMasterRefTab('item');
      if (itemCode) {
        setItemTableFilters((prev) => ({
          ...prev,
          code: itemCode,
        }));
        setTablePagination((prev) => ({
          ...prev,
          masterItems: { ...(prev.masterItems || {}), page: 1 },
        }));
      }
    }

    if (item?.id && !item?.is_read) {
      apiFetch(`/api/notifications/${item.id}/read`, { method: 'POST' })
        .then(fetchNotifications)
        .catch((error) => setNotificationError(error?.message || 'Gagal menandai notifikasi.'));
    }
  }, [
    apiFetch,
    currentYear,
    fetchNotifications,
    setItemTableFilters,
    setKanbanRequestFilters,
    setKanbanSearch,
    setKanbanSubTab,
    setKanbanView,
    setMainTab,
    setMasterRefTab,
    setPrlFilters,
    setRnDateEnd,
    setRnDateStart,
    setRnSearch,
    setRnStatus,
    setTablePagination,
  ]);
  const handleNotificationCardKeyDown = useCallback((event, item) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openNotificationTarget(item);
  }, [openNotificationTarget]);
  const [inventoryFilterBucket, setInventoryFilterBucket] = useState('all');
  const [inventoryDetailOpen, setInventoryDetailOpen] = useState(false);
  const [inventoryDetailItem, setInventoryDetailItem] = useState(null);
  const [fifoSimActive, setFifoSimActive] = useState(false);
  const [fifoSimStep, setFifoSimStep] = useState(0);
  const fifoSimTimerRef = useRef(null);
  const [inventoryShowKanban, setInventoryShowKanban] = useState(true);
  const [itemForm, setItemForm] = useState({ code: '', name: '', type: '', unit: 'Unit', model: '', weight: '', cycle: '', safetyStock: '' });
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItemCode, setEditingItemCode] = useState(null);
  const [itemFilters, setItemFilters] = useState({
    code: '',
    name: '',
    type: '',
    unit: '',
    model: '',
    weight: '',
    cycle: '',
    stock: '',
    safety: '',
  });
  const [productionForm, setProductionForm] = useState({ productCode: '', qty: '' });
  const [productionSupplier, setProductionSupplier] = useState('');
  const [productionRequirements, setProductionRequirements] = useState([]);
  const [productionReqLoading, setProductionReqLoading] = useState(false);
  const [productionReqError, setProductionReqError] = useState('');
  const [productionBatches, setProductionBatches] = useState([]);
  const [productionBatchesLoading, setProductionBatchesLoading] = useState(false);
  const [productionResult, setProductionResult] = useState(null);
  const [productionReportStart, setProductionReportStart] = useState('');
  const [productionReportEnd, setProductionReportEnd] = useState('');
  const [productionReportRows, setProductionReportRows] = useState([]);
  const [productionReportLoading, setProductionReportLoading] = useState(false);
  const [productionOrders, setProductionOrders] = useState([]);
  const [productionOrdersLoading, setProductionOrdersLoading] = useState(false);
  const masterItemsByCode = useMemo(() => {
    const map = new Map();
    masterItems.forEach((item) => map.set(item.code, item));
    return map;
  }, [masterItems]);
  const resolveNspForItem = (itemCode) => {
    if (!itemCode) return 0;
    const item = itemsByCode.get(itemCode) || masterItemsByCode.get(itemCode);
    const packQty = Number(item?.pack_qty ?? item?.packQty ?? 0);
    if (Number.isFinite(packQty) && packQty > 0) return packQty;
    const setting = kanbanSettingsByCode.get(itemCode);
    const lotQty = Number(setting?.lot_qty ?? 0);
    return Number.isFinite(lotQty) && lotQty > 0 ? lotQty : 0;
  };
  const isWeightItemUnit = (unitValue) => {
    const normalized = String(unitValue || '').trim().toLowerCase();
    if (!normalized) return false;
    const tokens = normalized.replace(/[^a-z0-9]+/g, ' ').split(/\s+/).filter(Boolean);
    return tokens.includes('kg')
      || tokens.includes('kgs')
      || tokens.includes('kilogram')
      || tokens.includes('kilograms')
      || normalized.includes('berat');
  };
  const isPackingWithinTolerance = (actualQty, standardQty, tolerance = 0.15) => {
    const actual = Number(actualQty);
    const standard = Number(standardQty);
    const toleranceValue = Number(tolerance);
    if (!Number.isFinite(actual) || !Number.isFinite(standard) || actual <= 0 || standard <= 0) return false;
    const safeTolerance = Number.isFinite(toleranceValue) && toleranceValue > 0 ? toleranceValue : 0.15;
    return actual >= (standard * (1 - safeTolerance)) && actual <= (standard * (1 + safeTolerance));
  };
  const normalizeQtyByNsp = (qty, itemCode) => {
    const qtyValue = Number(qty);
    if (!Number.isFinite(qtyValue) || qtyValue <= 0) return qtyValue;
    const nsp = resolveNspForItem(itemCode);
    if (!Number.isFinite(nsp) || nsp <= 0) return qtyValue;
    return Math.ceil(qtyValue / nsp) * nsp;
  };
  const masterLocationsById = useMemo(() => {
    const map = new Map();
    masterLocations.forEach((loc) => map.set(loc.id, loc));
    return map;
  }, [masterLocations]);
  const masterWarehousesById = useMemo(() => {
    const map = new Map();
    masterWarehouses.forEach((warehouse) => map.set(String(warehouse.id || '').trim(), warehouse));
    return map;
  }, [masterWarehouses]);
  const masterProcessesByCode = useMemo(() => {
    const map = new Map();
    masterProcesses.forEach((process) => {
      const code = String(process.code || '').trim();
      if (code) map.set(code, process);
    });
    return map;
  }, [masterProcesses]);
  const getMasterWarehouseLabel = (warehouse) => {
    if (!warehouse) return '';
    const warehouseId = String(warehouse.id || '').trim();
    const warehouseName = String(warehouse.name || '').trim();
    return [warehouseId, warehouseName].filter(Boolean).join(' - ');
  };
  const getMasterCategoryLabel = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '-';
    const matched = masterCategories.find((category) => (
      String(category.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(category.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    if (matched) return [String(matched.code || '').trim(), String(matched.name || '').trim()].filter(Boolean).join(' - ');
    return getCategoryLabel(raw);
  };
  const getMasterPackingLabel = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '-';
    const matched = masterPackings.find((packing) => (
      String(packing.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(packing.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    return matched
      ? [String(matched.code || '').trim(), String(matched.name || '').trim()].filter(Boolean).join(' - ')
      : raw;
  };
  const resolveMasterWarehouseId = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const direct = masterWarehousesById.get(raw);
    if (direct) return String(direct.id || '').trim();
    const lowered = raw.toLowerCase();
    const match = masterWarehouses.find((warehouse) => {
      const candidates = [warehouse.id, warehouse.name, getMasterWarehouseLabel(warehouse)].filter(Boolean);
      return candidates.some((candidate) => String(candidate).trim().toLowerCase() === lowered);
    });
    return match ? String(match.id || '').trim() : raw;
  };
  const getMasterProcessLabel = (process) => {
    if (!process) return '';
    const code = String(process.code || '').trim();
    const name = String(process.name || '').trim();
    return [code, name].filter(Boolean).join(' - ');
  };
  const resolveMasterProcessCode = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const direct = masterProcessesByCode.get(raw);
    if (direct) return String(direct.code || '').trim();
    const lowered = raw.toLowerCase();
    const match = masterProcesses.find((process) => {
      const candidates = [process.code, process.name, getMasterProcessLabel(process)].filter(Boolean);
      return candidates.some((candidate) => String(candidate).trim().toLowerCase() === lowered);
    });
    return match ? String(match.code || '').trim() : raw;
  };
  const normalizeItemProcessRouting = (routingRows = [], fallbackLineProduction = '', fallbackCycleTimeSeconds = '') => {
    const normalizedRows = [];
    (Array.isArray(routingRows) ? routingRows : []).forEach((row, index) => {
      const rawProcessValue = String(row?.processCode || row?.code || row?.process || row?.processName || row?.name || '').trim();
      if (!rawProcessValue) return;
      const processCode = resolveMasterProcessCode(rawProcessValue);
      const masterProcess = masterProcessesByCode.get(String(processCode || '').trim()) || null;
      if (!masterProcess) return;
      const cycleTimeValue = Number(row?.cycleTimeSeconds ?? row?.cycle_time_seconds ?? row?.standardTime ?? row?.standard_time ?? masterProcess?.standard_time ?? 0);
      const workCenterValue = String(row?.workCenter || row?.work_center || masterProcess?.work_center || '').trim();
      const processNameValue = String(row?.processName || row?.name || masterProcess?.name || '').trim();
      const processTypeValue = String(row?.processType || row?.process_type || masterProcess?.process_type || '').trim();
      const appliesToLevelValue = String(row?.appliesToLevel || row?.applies_to_level || masterProcess?.applies_to_level || 'All').trim() || 'All';
      normalizedRows.push({
        code: processCode,
        name: processNameValue || processCode,
        processType: processTypeValue,
        appliesToLevel: appliesToLevelValue,
        workCenter: workCenterValue || 'UNASSIGNED',
        sequence: Number.parseInt(String(row?.sequence ?? index + 1), 10) || index + 1,
        standardTime: Number.isFinite(cycleTimeValue) ? Math.max(0, cycleTimeValue) : 0,
      });
    });
    if (normalizedRows.length > 0) return normalizedRows;
    const fallbackProcessCode = resolveMasterProcessCode(fallbackLineProduction);
    const fallbackProcess = masterProcessesByCode.get(String(fallbackProcessCode || '').trim()) || null;
    if (!fallbackProcess) return [];
    const fallbackCycleTime = Number(fallbackCycleTimeSeconds || 0);
    return [{
      code: fallbackProcess.code,
      name: fallbackProcess.name || fallbackProcess.code,
      processType: fallbackProcess?.process_type || '',
      appliesToLevel: fallbackProcess?.applies_to_level || 'All',
      workCenter: fallbackProcess?.work_center || 'UNASSIGNED',
      sequence: 1,
      standardTime: Number.isFinite(fallbackCycleTime) ? Math.max(0, fallbackCycleTime) : 0,
    }];
  };
  const getMasterLocationLabel = formatMasterLocationLabel;
  const resolveMasterLocationId = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const direct = masterLocationsById.get(raw);
    if (direct) return direct.id;
    const lowered = raw.toLowerCase();
    const match = masterLocations.find((location) => {
      const candidates = [
        location.id,
        location.warehouse_id,
        location.line_description,
        location.lineDescription,
        location.category,
        location.type,
        location.fifo_lane,
        location.fifoLane,
        getMasterLocationLabel(location),
      ].filter(Boolean);
      return candidates.some((candidate) => String(candidate).trim().toLowerCase() === lowered);
    });
    return match ? String(match.id || '').trim() : raw;
  };
  const resolveMasterWorkCenterId = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const lowered = raw.toLowerCase();
    const match = masterLocations.find((location) => {
      const locationId = String(location.id || '').trim();
      const locationType = String(location.line_description || location.lineDescription || '').trim();
      const fifoLane = String(location.fifo_lane || location.fifoLane || '').trim();
      const aliases = [
        locationId,
        locationType,
        fifoLane,
        formatMasterLocationLabel(location),
        `${locationId} - ${locationType}`,
        `${locationId} - ${locationType}${fifoLane ? ` - ${fifoLane}` : ''}`,
      ].filter(Boolean);
      return aliases.some((alias) => String(alias).trim().toLowerCase() === lowered);
    });
    return match ? String(match.id || '').trim() : raw;
  };
  const masterVendorsById = useMemo(() => {
    const map = new Map();
    masterVendors.forEach((vendor) => map.set(vendor.id, vendor));
    return map;
  }, [masterVendors]);
  const masterVendorsLookup = useMemo(() => {
    const map = new Map();
    masterVendors.forEach((vendor) => {
      if (!vendor) return;
      const id = String(vendor.id || '').trim().toLowerCase();
      const name = String(vendor.name || '').trim().toLowerCase();
      if (id) map.set(id, vendor);
      if (name) map.set(name, vendor);
    });
    return map;
  }, [masterVendors]);
  const masterVendorNameMap = useMemo(() => {
    const map = new Map();
    masterVendors.forEach((vendor) => {
      if (!vendor) return;
      const id = String(vendor.id || '').trim();
      const name = String(vendor.name || '').trim();
      if (id) map.set(id.toLowerCase(), name || id);
      if (name) map.set(name.toLowerCase(), name);
    });
    return map;
  }, [masterVendors]);
  const resolveSupplierLabel = useCallback((rowOrValue) => {
    if (!rowOrValue) return '-';
    const candidates = [];
    if (typeof rowOrValue === 'object') {
      candidates.push(
        rowOrValue.supplier_id,
        rowOrValue.supplierId,
        rowOrValue.po_supplier_id,
        rowOrValue.poSupplierId,
        rowOrValue.supplier,
        rowOrValue.supplier_code,
        rowOrValue.supplierCode,
        rowOrValue.vendor_id,
        rowOrValue.vendorId,
        rowOrValue.default_supplier,
        rowOrValue.supplierName,
        rowOrValue.supplier_name,
        rowOrValue.supplierLabel,
      );
    } else {
      candidates.push(rowOrValue);
    }
    let fallback = '';
    for (const candidate of candidates) {
      const trimmed = String(candidate || '').trim();
      if (!trimmed) continue;
      if (!fallback) fallback = trimmed;
      const masterName = masterVendorNameMap.get(trimmed.toLowerCase());
      if (masterName) return masterName;
    }
    return fallback || '-';
  }, [masterVendorNameMap]);
  const resolveScorecardSupplierMeta = useCallback((rowOrValue) => {
    const candidates = [];
    if (rowOrValue && typeof rowOrValue === 'object') {
      candidates.push(
        rowOrValue.supplier_id,
        rowOrValue.supplierId,
        rowOrValue.po_supplier_id,
        rowOrValue.poSupplierId,
        rowOrValue.vendor_id,
        rowOrValue.vendorId,
        rowOrValue.supplier,
        rowOrValue.supplier_name,
        rowOrValue.supplierName,
      );
    } else {
      candidates.push(rowOrValue);
    }

    let fallback = '';
    for (const candidate of candidates) {
      const trimmed = String(candidate || '').trim();
      if (!trimmed) continue;
      if (!fallback) fallback = trimmed;
      const vendor = masterVendorsLookup.get(trimmed.toLowerCase());
      if (vendor) {
        const id = String(vendor.id || trimmed).trim();
        const name = String(vendor.name || vendor.id || trimmed).trim();
        return { key: id || trimmed, name: name || id || trimmed };
      }
    }

    if (!fallback) return { key: '', name: '' };
    return { key: fallback, name: fallback };
  }, [masterVendorsLookup]);
  const qcStatusOptions = useMemo(() => (
    String(masterConfig.qcStatus || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  ), [masterConfig.qcStatus]);
  const dnStatusFlowList = useMemo(() => (
    String(masterConfig.dnStatusFlow || '')
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean)
  ), [masterConfig.dnStatusFlow]);
    const isPrimaryTab = ['dashboard', 'monitoring', 'kanban', 'fifo', 'inventory', 'prl', 'subcon', 'supplier', 'andon'].includes(mainTab);
  const isDashboardTab = ['dashboard', 'dash-prl', 'dash-kanban', 'dash-inventory', 'dash-masterref', 'dash-schedule'].includes(mainTab);
  const hasPrimaryCache = Boolean(
    dataCacheRef.current.itemsLoaded ||
    dataCacheRef.current.kanbanSettingsLoaded ||
    dataCacheRef.current.kanbanRequestsLoaded ||
    dataCacheRef.current.deliveryNotesLoaded ||
    dataCacheRef.current.receiveNotesLoaded ||
    dataCacheRef.current.schedulesLoaded ||
    dataCacheRef.current.prlLoadedYear,
  );
  const isPrimaryLoading = isPrimaryTab && !hasPrimaryCache && (
    masterLoading ||
    kanbanLoading ||
    itemsLoading ||
    prlLoading ||
    deliveryNotesLoading ||
    receiveNotesLoading
  );
  const isMasterEmpty = useMemo(() => {
    if (!masterFetchedRef.current || masterLoading) return false;
    return (
      masterPlants.length === 0 &&
      masterAreas.length === 0 &&
      masterDeliveries.length === 0 &&
      masterWarehouses.length === 0 &&
      masterVendors.length === 0 &&
      masterItems.length === 0 &&
      masterLocations.length === 0
    );
  }, [
    masterLoading,
    masterPlants.length,
    masterAreas.length,
    masterDeliveries.length,
    masterWarehouses.length,
    masterVendors.length,
    masterItems.length,
    masterLocations.length,
  ]);
  const [editingProductionId, setEditingProductionId] = useState(null);
  const [editingProductionQty, setEditingProductionQty] = useState('');
  const [reportTab, setReportTab] = useState(initialRoute.reportTab || 'rekap');
  const [reportCategory, setReportCategory] = useState('supplier');
  const [reportMenuCategory, setReportMenuCategory] = useState('supplier');
  const [reportMenuOpen, setReportMenuOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [incomingMenuOpen, setIncomingMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [incomingQuickAction, setIncomingQuickAction] = useState(() => (
    initialRoute.fieldQuickAction === 'pcd'
      ? { type: 'dn', nonce: Date.now(), source: 'field-shortcut' }
      : null
  ));
  const [productionQuickAction, setProductionQuickAction] = useState(() => (
    initialRoute.fieldQuickAction === 'production'
      ? { type: 'production', nonce: Date.now(), source: 'field-shortcut' }
      : null
  ));
  const isAdmin = user?.role === 'admin';
  const isSupplier = user?.role === 'supplier';
  const isProductionUser = user?.role === 'production';
  const isPpicUser = String(user?.role || '').trim().toLowerCase() === 'ppic';
  const ppicFullKanbanPermissions = new Set([
    'viewReport',
    'viewScorecard',
    'viewMaster',
    'manageMaster',
    'manageItems',
    'viewPrl',
    'prlImport',
    'editSchedules',
    'production',
    'importExport',
    'useAI',
  ]);
  const can = (perm) => user?.role === 'admin' || (isPpicUser && ppicFullKanbanPermissions.has(perm)) || user?.permissions?.[perm];
  const canViewReport = can('viewReport');
  const canViewScorecard = can('viewScorecard');
  const canViewMaster = can('viewMaster');
  const canManageMaster = can('manageMaster');
  const canManageVendors = can('manageVendors');
  const canManageItems = can('manageItems');
  const canViewPrl = can('viewPrl');
  const canPrlProcess = can('prlProcess');
  const canPrlImport = can('prlImport');
  const canEditSchedules = can('editSchedules');
  const canDeleteRecords = can('deleteRecords');
  const canImportExport = can('importExport');
  const canImportSchedules = canImportExport || canEditSchedules;
  const canUseAI = can('useAI');
  const canManageUsers = can('manageUsers');
  const canResetAll = can('resetAll');
  const canSubcon = canEditSchedules || canViewReport;
  const canProduction = can('production') || isProductionUser;
  const canQuality = can('quality');
  const canOpenReportMenu = canViewReport || canViewScorecard;
  useEffect(() => {
    if (initialRoute.fieldQuickAction === 'pcd' && !canEditSchedules) {
      setIncomingQuickAction(null);
      setMainTab(isProductionUser ? 'kanban' : 'dashboard');
      if (isProductionUser) setKanbanSubTab('production');
      showToastMessage('Shortcut PCD hanya tersedia untuk akun dengan akses Receiving.', '', null, 'error');
      return;
    }
    if (initialRoute.fieldQuickAction === 'production' && !canProduction) {
      setProductionQuickAction(null);
      setMainTab('dashboard');
      showToastMessage('Shortcut Produksi hanya tersedia untuk akun dengan akses produksi.', '', null, 'error');
    }
  }, [
    canEditSchedules,
    canProduction,
    initialRoute.fieldQuickAction,
    isProductionUser,
    setKanbanSubTab,
    setMainTab,
    showToastMessage,
  ]);
  const applyRouteFromLocation = useCallback(() => {
    const route = parseAppRouteFromLocation();
    setMainTab(route.mainTab || 'dashboard');
    if (route.inventoryTab) {
      setActiveInventoryHelpTab(route.inventoryTab);
      setInventoryNav({ tab: route.inventoryTab, nonce: Date.now() });
    }
    if (route.qualityTab) {
      setActiveQualityHelpTab(route.qualityTab);
      setQualityNav({ tab: route.qualityTab, nonce: Date.now() });
    }
    if (route.kanbanView) setKanbanView(route.kanbanView);
    if (route.kanbanSubTab) setKanbanSubTab(route.kanbanSubTab);
    if (route.masterRefTab) setMasterRefTab(route.masterRefTab);
    if (route.reportTab) setReportTab(route.reportTab);
  }, [
    setActiveInventoryHelpTab,
    setActiveQualityHelpTab,
    setKanbanSubTab,
    setKanbanView,
    setMainTab,
    setMasterRefTab,
    setReportTab,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('popstate', applyRouteFromLocation);
    return () => window.removeEventListener('popstate', applyRouteFromLocation);
  }, [applyRouteFromLocation]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextPath = buildAppPathFromState({
      mainTab,
      activeInventoryHelpTab,
      activeQualityHelpTab,
      kanbanView,
      kanbanSubTab,
      masterRefTab,
      reportTab,
    });
    const currentPath = String(window.location.pathname || '/').replace(/\/+/g, '/').replace(/\/$/, '') || '/';
    if (currentPath !== nextPath || window.location.pathname !== nextPath) {
      window.history.replaceState({}, '', nextPath);
    }
  }, [
    activeInventoryHelpTab,
    activeQualityHelpTab,
    kanbanSubTab,
    kanbanView,
    mainTab,
    masterRefTab,
    reportTab,
  ]);

  const activeHelpContent = useMemo(() => {
    let base = HELP_CONTENT[mainTab] || HELP_CONTENT.dashboard;
    if (mainTab === 'inventory') {
      base = HELP_INVENTORY_TAB_CONTENT[activeInventoryHelpTab] || HELP_CONTENT.inventory;
    }
    if (mainTab === 'quality') {
      base = HELP_QUALITY_TAB_CONTENT[activeQualityHelpTab] || HELP_CONTENT.quality;
    }
    if (mainTab === 'logistics') {
      base = HELP_LOGISTICS_TAB_CONTENT[activeLogisticsHelpTab] || HELP_CONTENT.logistics;
    }
    let detailLabel = '';
    if (mainTab === 'reports') detailLabel = HELP_REPORT_LABELS[reportTab] || '';
    if (mainTab === 'masterref') detailLabel = HELP_MASTER_REF_LABELS[masterRefTab] || '';
    if (mainTab === 'kanban') {
      detailLabel = kanbanView === 'master'
        ? HELP_KANBAN_LABELS.master
        : HELP_KANBAN_LABELS[kanbanSubTab] || '';
    }
    const supplierLogisticsViews = ['supplier', 'trucking', 'schedule', 'kpi'];
    const links = (base.links || []).filter((link) => {
      if (link?.mainTab === 'inventory' && link?.inventoryTab === 'opname' && !canManageItems) return false;
      if (isSupplier && link?.mainTab === 'logistics' && link?.logisticsView && !supplierLogisticsViews.includes(link.logisticsView)) return false;
      return true;
    });
    return {
      ...base,
      links,
      detailLabel,
      title: detailLabel ? `${base.title} - ${detailLabel}` : base.title,
      subtitle: mainTab === 'reports'
        ? (REPORT_DESCRIPTIONS[reportTab] || base.subtitle)
        : base.subtitle,
    };
  }, [activeInventoryHelpTab, activeLogisticsHelpTab, activeQualityHelpTab, canManageItems, isSupplier, kanbanSubTab, kanbanView, mainTab, masterRefTab, reportTab]);
  const reportMenuGroups = useMemo(() => {
    const groups = [
      {
        key: 'supplier',
        label: 'Supplier',
        icon: Trophy,
        reports: [
          { key: 'rekap', label: 'Report Rekap Supplier/PO', icon: FileText, access: canViewReport },
          { key: 'scorecard', label: 'Rapor Kinerja Supplier', icon: Trophy, access: canViewScorecard },
          { key: 'sasaran-mutu', label: 'Sasaran Mutu', icon: CheckCircle, access: canViewReport },
          { key: 'supplier-shortage', label: 'Report Shortage Supplier', icon: AlertTriangle, access: canViewReport },
        ],
      },
      {
        key: 'inventory',
        label: 'Inventory',
        icon: Package,
        reports: [
          { key: 'stock-coverage', label: 'Stock Coverage', icon: BarChart3, access: canViewReport },
          { key: 'daily-stock-summary', label: 'Daily Stock Summary', icon: BarChart3, access: canViewReport },
          { key: 'stock-by-customer', label: 'Stok per Customer', icon: BarChart3, access: canViewReport },
          { key: 'slow-moving', label: 'Slow & Dead Stock', icon: TrendingDown, access: canViewReport },
          { key: 'item-summary', label: 'Laporan per Barang', icon: Package, access: canViewReport },
          { key: 'fifo-violations', label: 'FIFO Violation Log', icon: AlertTriangle, access: canViewReport },
          { key: 'inventory-value', label: 'Inventory Value', icon: Coins, access: canViewReport },
          { key: 'all-mutations', label: 'All Laporan Mutasi', icon: FileText, access: canViewReport },
        ],
      },
      {
        key: 'inbound',
        label: 'Inbound',
        icon: Truck,
        reports: [
          { key: 'rn-report', label: 'Laporan per RN', icon: FileText, access: canViewReport },
          { key: 'master-po-report', label: 'Master PO', icon: FileText, access: canViewReport },
          { key: 'inbound-performance', label: 'Inbound Performance', icon: ArrowDownUp, access: canViewReport },
          { key: 'inbound-matrix', label: 'Delivery Matrix Inbound', icon: FileSpreadsheet, access: canViewReport },
        ],
      },
      {
        key: 'quality',
        label: 'Quality',
        icon: CheckCircle,
        reports: [
          { key: 'qc-report', label: 'Laporan QC', icon: ShieldCheck, access: canViewReport },
        ],
      },
      {
        key: 'prl',
        label: 'PRL',
        icon: ListChecks,
        reports: [
          { key: 'outstanding-prl', label: 'Outstanding PRL', icon: ListChecks, access: canViewReport },
        ],
      },
      {
        key: 'production',
        label: 'Produksi',
        icon: BarChart3,
        reports: [
          { key: 'capacity-planning', label: 'Capacity Planning', icon: BarChart3, access: canViewReport },
        ],
      },
    ];
    return groups
      .map((group) => ({
        ...group,
        description: REPORT_GROUP_DESCRIPTIONS[group.key] || '',
        reports: group.reports
          .filter((report) => report.access)
          .map((report) => ({ ...report, description: REPORT_DESCRIPTIONS[report.key] || '' })),
      }))
      .filter((group) => group.reports.length > 0);
  }, [canViewReport, canViewScorecard]);
  const activeReportMenuGroup = reportMenuGroups.find((group) => group.key === reportMenuCategory) || reportMenuGroups[0] || null;
  const openReportFromTree = useCallback((categoryKey, tabKey) => {
    setMainTab('reports');
    setReportCategory(categoryKey || REPORT_CATEGORY_BY_TAB[tabKey] || 'supplier');
    setReportMenuCategory(categoryKey || REPORT_CATEGORY_BY_TAB[tabKey] || 'supplier');
    setReportTab(tabKey);
    setReportMenuOpen(false);
    setSettingsMenuOpen(false);
  }, [setMainTab]);
  useEffect(() => {
    const nextCategory = REPORT_CATEGORY_BY_TAB[reportTab] || 'supplier';
    setReportCategory(nextCategory);
    setReportMenuCategory(nextCategory);
  }, [reportTab]);
  const [fifoLots, setFifoLots] = useState([]);
  const [selectedFifoKanban, setSelectedFifoKanban] = useState('');
  const [inventoryItems, setInventoryItems] = useState([]);
  const fifoKanbanItems = useMemo(() => {
    return inventoryItems.map((item) => ({
      id: item.kanbanId,
      kanbanId: item.kanbanId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      category: item.category,
      locationFIFO: item.location,
    }));
  }, [inventoryItems]);
  const fifoTotalsByItemCode = useMemo(() => {
    const totals = new Map();
    fifoLots.forEach((lot) => {
      const rawId = String(lot.kanbanId || '').trim();
      const itemCode = resolveKanbanItemCode(rawId);
      if (!itemCode) return;
      totals.set(itemCode, (totals.get(itemCode) || 0) + Number(lot.remainingQty || 0));
    });
    return totals;
  }, [fifoLots]);
  const criticalStockRows = useMemo(() => {
    return masterItems
      .map((item) => {
        const stock = Number(fifoTotalsByItemCode.get(item.code) ?? 0);
        const min = Number(item.safety_stock ?? 0);
        const lineCode = String(item.line_production || item.lineProduction || '').trim();
        const lineMaster = lineCode ? masterProcessesByCode.get(lineCode) : null;
        const lineLabel = String(lineMaster?.name || item.line_production_name || lineCode || item.location_name || item.locationName || '-').trim();
        return {
          code: item.code,
          name: item.name,
          stock,
          min,
          shortage: Math.max(0, min - stock),
          coverage: min > 0 ? Math.max(0, (stock / min) * 100) : 100,
          unit: item.unit || item.uom || 'PCS',
          line: lineLabel || '-',
          supplier: item.supplier_name || item.supplierName || item.vendor_name || item.vendorName || '-',
        };
      })
      .filter((row) => row.min > 0 && row.stock < row.min)
      .sort((a, b) => (a.stock - a.min) - (b.stock - b.min));
  }, [masterItems, fifoTotalsByItemCode, masterProcessesByCode]);
  const expiringSoonRows = useMemo(() => {
    const now = new Date();
    const thresholdDays = 14;
    return fifoLots
      .map((lot) => {
        if (!lot.expiryDate) return null;
        const expiry = new Date(lot.expiryDate);
        if (Number.isNaN(expiry.getTime())) return null;
        const daysLeft = Math.ceil((expiry.getTime() - now.getTime()) / 86400000);
        if (daysLeft < 0 || daysLeft > thresholdDays) return null;
        const rawId = String(lot.kanbanId || '').trim();
        const itemCode = resolveKanbanItemCode(rawId);
        const item = masterItemsByCode.get(itemCode);
        return {
          id: lot.id,
          kanbanId: lot.kanbanId,
          itemCode,
          itemName: item?.name || itemCode,
          expiryDate: lot.expiryDate,
          daysLeft,
          qty: lot.remainingQty,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [fifoLots, masterItemsByCode]);
  const rolePermissionPresets = {
    admin: {
      viewReport: true,
      viewScorecard: true,
      viewMaster: true,
      manageMaster: true,
      manageVendors: true,
      manageItems: true,
      viewPrl: true,
      prlProcess: true,
      prlImport: true,
      editSchedules: true,
      production: true,
      manageUsers: true,
      useAI: true,
      importExport: true,
      deleteRecords: true,
      resetAll: true,
      quality: true,
    },
    ppic: {
      viewReport: true,
      viewScorecard: true,
      viewMaster: true,
      manageMaster: true,
      manageVendors: false,
      manageItems: true,
      viewPrl: true,
      prlProcess: false,
      prlImport: true,
      editSchedules: true,
      production: true,
      manageUsers: false,
      useAI: true,
      importExport: true,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
    warehouse: {
      viewReport: true,
      viewScorecard: false,
      viewMaster: true,
      manageMaster: false,
      manageVendors: false,
      manageItems: false,
      viewPrl: false,
      prlProcess: false,
      prlImport: false,
      editSchedules: true,
      production: true,
      manageUsers: false,
      useAI: true,
      importExport: true,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
    production: {
      viewReport: false,
      viewScorecard: false,
      viewMaster: false,
      manageMaster: false,
      manageVendors: false,
      manageItems: false,
      viewPrl: false,
      prlProcess: false,
      prlImport: false,
      editSchedules: false,
      production: true,
      manageUsers: false,
      useAI: false,
      importExport: false,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
    qc: {
      viewReport: true,
      viewScorecard: false,
      viewMaster: true,
      manageMaster: false,
      manageVendors: false,
      manageItems: false,
      viewPrl: false,
      prlProcess: false,
      prlImport: false,
      editSchedules: false,
      production: false,
      manageUsers: false,
      useAI: false,
      importExport: false,
      deleteRecords: false,
      resetAll: false,
      quality: true,
    },
    purchasing: {
      viewReport: true,
      viewScorecard: true,
      viewMaster: true,
      manageMaster: false,
      manageVendors: true,
      manageItems: false,
      viewPrl: true,
      prlProcess: true,
      prlImport: false,
      editSchedules: true,
      production: false,
      manageUsers: false,
      useAI: true,
      importExport: true,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
    management: {
      viewReport: true,
      viewScorecard: true,
      viewMaster: true,
      manageMaster: false,
      manageVendors: false,
      manageItems: false,
      viewPrl: true,
      prlProcess: false,
      prlImport: false,
      editSchedules: false,
      production: false,
      manageUsers: false,
      useAI: false,
      importExport: false,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
    user: {
      viewReport: true,
      viewScorecard: true,
      viewMaster: true,
      manageMaster: false,
      manageVendors: false,
      manageItems: false,
      viewPrl: true,
      prlProcess: false,
      prlImport: false,
      editSchedules: false,
      production: false,
      manageUsers: false,
      useAI: false,
      importExport: false,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
    supplier: {
      viewReport: false,
      viewScorecard: true,
      viewMaster: false,
      manageMaster: false,
      manageVendors: false,
      manageItems: false,
      viewPrl: false,
      prlProcess: false,
      prlImport: false,
      editSchedules: false,
      production: false,
      manageUsers: false,
      useAI: true,
      importExport: false,
      deleteRecords: false,
      resetAll: false,
      quality: false,
    },
  };
  const defaultUserPermissions = {
    viewReport: false,
    viewScorecard: false,
    viewMaster: false,
    manageMaster: false,
    manageVendors: false,
    manageItems: false,
    managePackingAssets: false,
    viewPrl: false,
    prlProcess: false,
    prlImport: false,
    editSchedules: false,
    production: false,
    manageUsers: false,
    useAI: false,
    importExport: false,
    deleteRecords: false,
    resetAll: false,
    quality: false,
  };
  const userRoleOptions = ['user', 'ppic', 'warehouse', 'production', 'qc', 'purchasing', 'management', 'supplier', 'admin'];
  const userRoleDescriptions = {
    user: 'Akses dasar untuk user umum.',
    ppic: 'Fokus planning, PRL, dan monitoring.',
    warehouse: 'Fokus stok, schedule, dan operasi gudang.',
    production: 'Fokus scan QR dan kanban kosong di lapangan.',
    qc: 'Fokus inspeksi RN, NG produksi, dan return delivery.',
    purchasing: 'Fokus pembelian, PRL, dan supplier.',
    management: 'Fokus dashboard, report, dan review.',
    supplier: 'Akses terbatas ke data supplier sendiri.',
    admin: 'Kontrol penuh seluruh modul dan pengaturan.',
  };
  const permissionGroups = [
    {
      title: 'Laporan & Dashboard',
      keys: ['viewReport', 'viewScorecard'],
    },
    {
      title: 'Master Data',
      keys: ['viewMaster', 'manageMaster', 'manageVendors', 'manageItems'],
    },
    {
      title: 'Transaksi & PR',
      keys: ['viewPrl', 'prlProcess', 'prlImport', 'editSchedules', 'production', 'quality', 'managePackingAssets'],
    },
    {
      title: 'Sistem & Admin',
      keys: ['manageUsers', 'useAI', 'importExport', 'deleteRecords', 'resetAll'],
    },
  ];
  const permissionLabels = {
    viewReport: 'View Report',
    viewScorecard: 'View Scorecard',
    viewMaster: 'View Master',
    manageMaster: 'Manage Master',
    manageVendors: 'Manage Vendor',
    manageItems: 'Manage Item',
    managePackingAssets: 'Kelola Aset Packing',
    viewPrl: 'View PRL',
    prlProcess: 'PRL Process',
    prlImport: 'PRL Import',
    editSchedules: 'Edit Schedule',
    production: 'Production',
    quality: 'Quality Control',
    manageUsers: 'Manage User',
    useAI: 'Use AI',
    importExport: 'Import / Export',
    deleteRecords: 'Delete Records',
    resetAll: 'Reset All',
  };
  const buildRolePresetPermissions = (roleValue) => {
    const role = String(roleValue || 'user').toLowerCase();
    const preset = rolePermissionPresets[role] || rolePermissionPresets.user;
    return { ...preset };
  };
  const [newUserForm, setNewUserForm] = useState({
    username: '',
    password: '',
    role: 'user',
    supplierId: '',
    permissions: buildRolePresetPermissions('user'),
  });
  const [editingUserId, setEditingUserId] = useState(null);
  
  const filteredItems = useMemo(() => {
    const filters = {
      code: itemFilters.code.trim().toLowerCase(),
      name: itemFilters.name.trim().toLowerCase(),
      type: itemFilters.type.trim().toLowerCase(),
      unit: itemFilters.unit.trim().toLowerCase(),
      model: itemFilters.model.trim().toLowerCase(),
      weight: itemFilters.weight.trim().toLowerCase(),
      cycle: itemFilters.cycle.trim().toLowerCase(),
      stock: itemFilters.stock.trim().toLowerCase(),
      safety: itemFilters.safety.trim().toLowerCase(),
    };
    return items.filter((it) => {
      const code = String(it.code || '').toLowerCase();
      const name = String(it.name || '').toLowerCase();
      const type = String(it.type || '').toLowerCase();
      const unit = String(it.unit || '').toLowerCase();
      const model = String(it.model || '').toLowerCase();
      const weight = String(it.weight ?? '').toLowerCase();
      const cycle = String(it.cycle || '').toLowerCase();
      const stock = String(it.stock_qty ?? '').toLowerCase();
      const safety = String(it.safety_stock ?? '').toLowerCase();
      return (
        (!filters.code || code.includes(filters.code)) &&
        (!filters.name || name.includes(filters.name)) &&
        (!filters.type || type.includes(filters.type)) &&
        (!filters.unit || unit.includes(filters.unit)) &&
        (!filters.model || model.includes(filters.model)) &&
        (!filters.weight || weight.includes(filters.weight)) &&
        (!filters.cycle || cycle.includes(filters.cycle)) &&
        (!filters.stock || stock.includes(filters.stock)) &&
        (!filters.safety || safety.includes(filters.safety))
      );
    });
  }, [items, itemFilters]);

  const filteredFifoLots = useMemo(() => {
    return selectedFifoKanban
      ? fifoLots.filter((lot) => lot.kanbanId === selectedFifoKanban)
      : fifoLots;
  }, [selectedFifoKanban, fifoLots]);

  const fifoTotalStock = useMemo(() => {
    return filteredFifoLots
      .filter((lot) => lot.status === 'Active')
      .reduce((sum, lot) => sum + Number(lot.remainingQty || 0), 0);
  }, [filteredFifoLots]);

  const fifoTotalLots = filteredFifoLots.length;
  const fifoActiveLots = filteredFifoLots.filter((lot) => lot.status === 'Active').length;
  const fifoDepletedLots = filteredFifoLots.filter((lot) => lot.status === 'Depleted').length;

  // Filter States Scorecard
  const [scorecardFilterSupplier, setScorecardFilterSupplier] = useState('All');
  const [scorecardFilterMonthStart, setScorecardFilterMonthStart] = useState('');
  const [scorecardFilterMonthEnd, setScorecardFilterMonthEnd] = useState('');
  const [scorecardSchedules, setScorecardSchedules] = useState([]);
  const [scorecardSchedulesLoading, setScorecardSchedulesLoading] = useState(false);

  const [dashboardSchedules, setDashboardSchedules] = useState([]);
  const [dashboardSchedulesLoading, setDashboardSchedulesLoading] = useState(false);
  const [dashboardStats, setDashboardStats] = useState({
    totalPO: 0,
    totalSchedules: 0,
    totalScheduleDates: 0,
    onTime: 0,
    late: 0,
    pending: 0,
    tooEarly: 0,
  });
  const [dashboardStatsLoading, setDashboardStatsLoading] = useState(false);
  const [scheduleReadinessData, setScheduleReadinessData] = useState([]);
  const [scheduleReadinessMeta, setScheduleReadinessMeta] = useState(null);
  const [scheduleReadinessLoading, setScheduleReadinessLoading] = useState(false);
  const [scheduleReceivedSummary, setScheduleReceivedSummary] = useState({
    currentMonth: '',
    prevMonth: '',
    currentReceived: 0,
    prevReceived: 0,
  });
  const [todayScheduleSummary, setTodayScheduleSummary] = useState({
    date: '',
    target: 0,
    ready: 0,
  });

  // AI Modal States
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiResponse, setAiResponse] = useState(null); 
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiActionTitle, setAiActionTitle] = useState('');

  // Chatbot States
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([
    { role: 'ai', text: 'Halo, saya Asisten Logistik. Buka menu yang ingin dianalisis, lalu tanyakan masalahnya di sini.' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  // Parse Modal States
  const [parseModalOpen, setParseModalOpen] = useState(false);
  const [rawInputText, setRawInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState(null); 
  const [imagePreview, setImagePreview] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [aiStatusLoading, setAiStatusLoading] = useState(false);
  
  const [activeMenu, setActiveMenu] = useState(null);
  const [itemMenuOpen, setItemMenuOpen] = useState(false);

  const fileInputRef = useRef(null);
  const excelInputRef = useRef(null); 
  const itemsImportRef = useRef(null);
  const productionImportRef = useRef(null);

  const DELIVERY_CYCLES = [
    { label: 'Cycle 1 (08:00)', value: '08:00 (Cycle 1)' },
    { label: 'Cycle 2 (13:30)', value: '13:30 (Cycle 2)' },
    { label: 'Cycle 3 (20:30)', value: '20:30 (Cycle 3)' },
    { label: 'Cycle 4 (01:30)', value: '01:30 (Cycle 4)' },
  ];

  const getMainNavAccessMessage = (target) => {
    const normalized = String(target || '').trim();
    if (normalized === 'kanban') return 'Anda tidak memiliki akses Kanban Board.';
    if (normalized === 'subcon') return 'Anda tidak memiliki akses Subcon.';
    if (normalized === 'quality') return 'Anda tidak memiliki akses Quality Control.';
    if (normalized === 'production') return 'Anda tidak memiliki akses Produksi / Andon TV.';
    if (normalized === 'prl') return 'Anda tidak memiliki akses PRL.';
    if (normalized === 'masterref') return 'Anda tidak memiliki akses Master Referensi.';
    if (normalized === 'reports') return 'Anda tidak memiliki akses Laporan.';
    return 'Anda tidak memiliki akses ke menu ini.';
  };
  const getMainNavButtonClassName = (baseClassName, disabled) => (
    `${baseClassName}${disabled ? ' opacity-60 cursor-not-allowed shadow-none hover:bg-white/80' : ''}`
  );
  const handleHelpLinkClick = useCallback((link) => {
    const targetTab = link?.mainTab || 'dashboard';
    const blocked = (
      (targetTab === 'kanban' && !canEditSchedules && !isProductionUser)
      || (targetTab === 'quality' && !canQuality)
      || (targetTab === 'subcon' && !canSubcon)
      || (targetTab === 'inventory' && link?.inventoryTab === 'opname' && !canManageItems)
      || (targetTab === 'prl' && !canViewPrl)
      || (targetTab === 'masterref' && !canViewMaster)
      || (targetTab === 'reports' && !canOpenReportMenu)
      || (targetTab === 'audit' && !isAdmin)
    );
    if (blocked) {
      showToastMessage(getMainNavAccessMessage(targetTab), '', null, 'error');
      return;
    }

    setHelpOpen(false);
    setActiveMenu(null);
    setSettingsMenuOpen(false);
    setReportMenuOpen(false);
    setShowForm(false);
    setMainTab(targetTab);
    if (link?.inventoryTab) {
      setActiveInventoryHelpTab(link.inventoryTab);
      setInventoryNav({ tab: link.inventoryTab, nonce: Date.now() });
    }
    if (link?.qualityTab) {
      setActiveQualityHelpTab(link.qualityTab);
      setQualityNav({ tab: link.qualityTab, nonce: Date.now() });
    }
    if (link?.logisticsView) {
      setActiveLogisticsHelpTab(link.logisticsView);
      setLogisticsNav({ view: link.logisticsView, nonce: Date.now() });
    }
    if (link?.reportTab) setReportTab(link.reportTab);
    if (link?.masterRefTab) setMasterRefTab(link.masterRefTab);
    if (link?.kanbanView) setKanbanView(link.kanbanView);
    if (link?.kanbanSubTab) setKanbanSubTab(link.kanbanSubTab);
  }, [
    canEditSchedules,
    canManageItems,
    canOpenReportMenu,
    canQuality,
    canSubcon,
    canViewMaster,
    canViewPrl,
    getMainNavAccessMessage,
    isAdmin,
    isProductionUser,
    setActiveQualityHelpTab,
    showToastMessage,
  ]);

  const openIncomingQuickAction = useCallback((type) => {
    const isCustomerMaterialReceipt = type === 'ssp';
    if (isCustomerMaterialReceipt ? !canProduction : !canEditSchedules) {
      showToastMessage(getMainNavAccessMessage('kanban'), '', null, 'error');
      return;
    }
    setActiveMenu(null);
    setSettingsMenuOpen(false);
    setReportMenuOpen(false);
    setIncomingMenuOpen(false);
    setShowForm(false);
    if (isCustomerMaterialReceipt) {
      setProductionQuickAction({ type: 'ssp', nonce: Date.now() });
      setMainTab('kanban');
      setKanbanView(isProductionUser ? 'board' : 'planning');
      setKanbanSubTab('production');
      return;
    }
    const nextAction = { type, nonce: Date.now() };
    setIncomingQuickAction(nextAction);
    if (type === 'schedule') {
      setMainTab('monitoring');
      return;
    }
    setMainTab('kanban');
    setKanbanView('board');
    setKanbanSubTab('receiving');
  }, [
    canEditSchedules,
    canProduction,
    getMainNavAccessMessage,
    isProductionUser,
    setKanbanSubTab,
    setKanbanView,
    setMainTab,
    showToastMessage,
  ]);

  const openProductionQuickAction = useCallback(() => {
    if (!canProduction) {
      showToastMessage('Anda tidak memiliki akses input produksi.', '', null, 'error');
      return;
    }
    setActiveMenu(null);
    setSettingsMenuOpen(false);
    setReportMenuOpen(false);
    setIncomingMenuOpen(false);
    setShowForm(false);
    setProductionQuickAction({ type: 'production', nonce: Date.now() });
    setMainTab('kanban');
    setKanbanView(isProductionUser ? 'board' : 'planning');
    setKanbanSubTab('production');
  }, [canProduction, isProductionUser, setKanbanSubTab, setKanbanView, setMainTab, showToastMessage]);

  const refreshAiConfigStatus = useCallback(async ({ silent = false } = {}) => {
    if (!canUseAI) {
      if (!silent) setAiConfigured(false);
      return false;
    }
    if (!silent) setAiStatusLoading(true);
    try {
      const data = await apiFetch('/api/settings/ai/status');
      const configured = Boolean(data?.configured);
      setAiConfigured(configured);
      return configured;
    } catch (error) {
      if (!silent) setAiConfigured(false);
      return false;
    } finally {
      if (!silent) setAiStatusLoading(false);
    }
  }, [apiFetch, canUseAI]);

  useEffect(() => {
    refreshAiConfigStatus({ silent: true });
  }, [refreshAiConfigStatus]);

  const ensureAiConfigured = useCallback(async () => {
    if (!canUseAI) {
      alert('Anda tidak punya akses AI.');
      return false;
    }
    if (aiConfigured) return true;
    const configured = await refreshAiConfigStatus();
    if (configured) return true;
    alert('API Key AI belum dikonfigurasi. Hubungi Admin untuk mengaktifkan fitur ini.');
    if (isAdmin) {
      setMainTab('settings');
    }
    return false;
  }, [aiConfigured, canUseAI, isAdmin, refreshAiConfigStatus, setMainTab]);

  const createSchedule = (payload, { suppressErrorToast = false } = {}) => apiFetch('/api/schedules', {
    method: 'POST',
    suppressErrorToast,
    body: JSON.stringify(payload),
  });

  const createSchedulesBulk = (items, { suppressErrorToast = false, includeOutcome = false } = {}) => apiFetch('/api/schedules/bulk', {
    method: 'POST',
    suppressErrorToast,
    body: JSON.stringify({ items, includeOutcome }),
  });

  const updateSchedule = (id, payload) => apiFetch(`/api/schedules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

  const deleteSchedule = (id) => apiFetch(`/api/schedules/${id}`, {
    method: 'DELETE',
  });

  const deleteAllSchedules = () => apiFetch('/api/schedules', {
    method: 'DELETE',
  });

  const unlockSchedule = (id) => apiFetch(`/api/schedules/${id}/unlock`, {
    method: 'POST',
  });

  const formatDateKey = (value) => formatDateKeyLocal(value);

  const resolveMonthRange = (monthInput) => {
    if (!monthInput) return { start: '', end: '' };
    const [yearStr, monthStr] = String(monthInput).split('-');
    const yearNum = Number(yearStr || 0);
    const monthNum = Number(monthStr || 0);
    if (!yearNum || !monthNum) return { start: '', end: '' };
    const start = new Date(yearNum, monthNum - 1, 1);
    const end = new Date(yearNum, monthNum, 0);
    return {
      start: formatDateKey(start),
      end: formatDateKey(end),
    };
  };
  const normalizeMonthRange = (startMonth, endMonth) => {
    const startValue = String(startMonth || '').trim();
    const endValue = String(endMonth || '').trim();
    if (startValue && endValue) {
      return startValue <= endValue
        ? { startMonth: startValue, endMonth: endValue }
        : { startMonth: endValue, endMonth: startValue };
    }
    return {
      startMonth: startValue || endValue,
      endMonth: endValue || startValue,
    };
  };
  const resolveMonthPeriodRange = (startMonth, endMonth) => {
    const normalized = normalizeMonthRange(startMonth, endMonth);
    const startRange = resolveMonthRange(normalized.startMonth);
    const endRange = resolveMonthRange(normalized.endMonth);
    return {
      startMonth: normalized.startMonth,
      endMonth: normalized.endMonth,
      start: startRange.start,
      end: endRange.end,
    };
  };
  const isMonthWithinRange = (dateValue, startMonth, endMonth) => {
    const monthKey = String(dateValue || '').slice(0, 7);
    if (!monthKey) return false;
    const normalized = normalizeMonthRange(startMonth, endMonth);
    if (normalized.startMonth && monthKey < normalized.startMonth) return false;
    if (normalized.endMonth && monthKey > normalized.endMonth) return false;
    return true;
  };

  const fetchDashboardStats = async ({ start, end } = {}) => {
    setDashboardStatsLoading(true);
    try {
      const params = new URLSearchParams();
      if (start) params.set('start', start);
      if (end) params.set('end', end);
      const query = params.toString();
      const data = await apiFetch(`/api/schedules/stats${query ? `?${query}` : ''}`);
      setDashboardStats({
        totalPO: Number(data?.totalPO || 0),
        totalSchedules: Number(data?.totalSchedules || 0),
        totalScheduleDates: Number(data?.totalScheduleDates || 0),
        onTime: Number(data?.onTime || 0),
        late: Number(data?.late || 0),
        pending: Number(data?.pending || 0),
        tooEarly: Number(data?.tooEarly || 0),
      });
    } catch (error) {
      console.error('Gagal memuat dashboard stats:', error);
    } finally {
      setDashboardStatsLoading(false);
    }
  };

  const fetchScheduleReadiness = async ({ month, start, end } = {}) => {
    setScheduleReadinessLoading(true);
    try {
      const params = new URLSearchParams();
      if (month) params.set('month', month);
      if (start) params.set('start', start);
      if (end) params.set('end', end);
      const query = params.toString();
      const data = await apiFetch(`/api/schedules/readiness${query ? `?${query}` : ''}`);
      setScheduleReadinessData(Array.isArray(data?.rows) ? data.rows : []);
      setScheduleReadinessMeta({
        month: data?.month || month || '',
        start: data?.start || start || '',
        end: data?.end || end || '',
      });
    } catch (error) {
      console.error('Gagal memuat schedule readiness:', error);
      setScheduleReadinessData([]);
      setScheduleReadinessMeta(null);
    } finally {
      setScheduleReadinessLoading(false);
    }
  };

  const fetchScheduleReceivedSummary = async ({ month } = {}) => {
    try {
      const params = new URLSearchParams();
      if (month) params.set('month', month);
      const query = params.toString();
      const data = await apiFetch(`/api/schedules/received-summary${query ? `?${query}` : ''}`);
      setScheduleReceivedSummary({
        currentMonth: data?.currentMonth || month || '',
        prevMonth: data?.prevMonth || '',
        currentReceived: Number(data?.currentReceived || 0),
        prevReceived: Number(data?.prevReceived || 0),
      });
    } catch (error) {
      console.error('Gagal memuat schedule received summary:', error);
      setScheduleReceivedSummary({
        currentMonth: month || '',
        prevMonth: '',
        currentReceived: 0,
        prevReceived: 0,
      });
    }
  };

  const fetchTodayScheduleSummary = async ({ date } = {}) => {
    try {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      const query = params.toString();
      const data = await apiFetch(`/api/schedules/today-summary${query ? `?${query}` : ''}`);
      setTodayScheduleSummary({
        date: data?.date || date || '',
        target: Number(data?.target || 0),
        ready: Number(data?.ready || 0),
      });
    } catch (error) {
      console.error('Gagal memuat summary hari ini:', error);
      setTodayScheduleSummary({ date: date || '', target: 0, ready: 0 });
    }
  };

  const fetchDashboardSchedules = async ({ silent = false } = {}) => {
    if (!silent) setDashboardSchedulesLoading(true);
    try {
      const today = new Date();
      const startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 7);
      const endDate = new Date(today);
      endDate.setDate(endDate.getDate() + 2);
      const params = new URLSearchParams({
        start: formatDateKey(startDate),
        end: formatDateKey(endDate),
        order: 'asc',
        limit: '1000',
      });
      const data = await apiFetch(`/api/schedules?${params.toString()}`);
      const rows = Array.isArray(data) ? data : (data?.rows || []);
      setDashboardSchedules(rows);
    } catch (error) {
      console.error('Gagal memuat dashboard schedule:', error);
      setDashboardSchedules([]);
    } finally {
      if (!silent) setDashboardSchedulesLoading(false);
    }
  };

  const fetchScorecardSchedules = async ({ startMonth, endMonth, supplier } = {}) => {
    const period = resolveMonthPeriodRange(startMonth, endMonth);
    if (!period.startMonth || !period.endMonth) {
      setScorecardSchedules([]);
      return;
    }
    setScorecardSchedulesLoading(true);
    setReportLoading(true);
    try {
      const params = new URLSearchParams();
      if (period.start) params.set('start', period.start);
      if (period.end) params.set('end', period.end);
      if (supplier && supplier !== 'All') params.set('supplier', supplier);
      params.set('order', 'asc');
      params.set('limit', '5000');
      const data = await apiFetch(`/api/schedules?${params.toString()}`);
      const rows = Array.isArray(data) ? data : (data?.rows || []);
      setScorecardSchedules(rows);
    } catch (error) {
      console.error('Gagal memuat data scorecard:', error);
      setScorecardSchedules([]);
    } finally {
      setReportLoading(false);
      setScorecardSchedulesLoading(false);
    }
  };

  const fetchUsers = async () => {
    setUserLoading(true);
    setUserError('');
    try {
      const data = await apiFetch('/api/users');
      setUserList(data);
    } catch (error) {
      setUserError('Gagal memuat user.');
    } finally {
      setUserLoading(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      if (editingUserId) {
        const updated = await apiFetch(`/api/users/${editingUserId}`, {
          method: 'PUT',
          body: JSON.stringify({
            role: newUserForm.role,
            supplierId: newUserForm.supplierId,
            permissions: newUserForm.permissions,
          }),
        });
        setUserList((prev) => prev.map((u) => (u.id === editingUserId ? updated : u)));
      } else {
        if (!newUserForm.username || !newUserForm.password) {
          alert('Username dan password wajib diisi.');
          return;
        }
        const created = await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify(newUserForm),
        });
        setUserList((prev) => [...prev, created]);
      }
      setNewUserForm({ username: '', password: '', role: 'user', supplierId: '', permissions: buildRolePresetPermissions('user') });
      setEditingUserId(null);
      setShowUserFormDrawer(false);
    } catch (error) {
      alert(`Gagal menyimpan user: ${error.message || 'Unknown error'}`);
    }
  };

  const handleResetUserPassword = async (userRow) => {
    const username = String(userRow?.username || '').trim();
    if (!userRow?.id || !username) return;
    const confirmed = window.confirm(`Reset password user "${username}"? Password sementara yang unik akan dibuat dan ditampilkan setelah reset.`);
    if (!confirmed) return;
    setUserResettingId(userRow.id);
    try {
      const result = await apiFetch(`/api/users/${userRow.id}/reset-password`, {
        method: 'POST',
      });
      if (!result?.temporaryPassword) {
        throw new Error('Server tidak mengembalikan password sementara. Hubungi administrator sebelum mencoba reset lagi.');
      }
      showToastMessage(result?.message || `Password ${username} berhasil direset.`, '', null, 'success');
      alert(`Password sementara user "${username}":\n\n${result.temporaryPassword}\n\nBagikan melalui kanal aman dan minta user segera menggantinya.`);
    } catch (error) {
      alert(`Gagal reset password user "${username}": ${error.message || 'Unknown error'}`);
    } finally {
      setUserResettingId(null);
    }
  };

  const fetchItems = async ({ silent = false } = {}) => {
    if (!silent && !items.length) setItemsLoading(true);
    try {
      const data = await fetchPagedCollection(isProductionUser ? '/api/master/items' : '/api/items', { pageSize: 250 });
      setItems(data);
      dataCacheRef.current.itemsLoaded = true;
    } catch (error) {
      alert(`Gagal memuat items: ${error.message || 'Unknown error'}`);
    } finally {
      if (!silent && !items.length) setItemsLoading(false);
    }
  };

  const fetchPagedCollection = async (path, { pageSize = 250, query = {}, timeoutMs = API_TIMEOUT_MS } = {}) => {
    const normalizedPageSize = Math.max(1, Math.min(Number(pageSize) || 250, 1000));
    const allRows = [];
    let offset = 0;
    while (true) {
      const params = new URLSearchParams();
      Object.entries(query || {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        params.set(key, String(value));
      });
      params.set('limit', String(normalizedPageSize));
      params.set('offset', String(offset));
      const page = await apiFetch(`${path}?${params.toString()}`, { timeoutMs });
      if (!Array.isArray(page) || page.length === 0) break;
      allRows.push(...page);
      if (page.length < normalizedPageSize) break;
      offset += normalizedPageSize;
    }
    return allRows;
  };

  const fetchKanbanSettings = async ({ silent = false } = {}) => {
    if (!silent && !kanbanSettings.length) setKanbanLoading(true);
    setKanbanError('');
    try {
      const data = await fetchPagedCollection('/api/kanban/settings', { pageSize: 250 });
      setKanbanSettings(data);
      dataCacheRef.current.kanbanSettingsLoaded = true;
    } catch (error) {
      setKanbanError(error.message || 'Gagal memuat kanban settings.');
    } finally {
      if (!silent && !kanbanSettings.length) setKanbanLoading(false);
    }
  };

  const fetchKanbanRequests = async ({ silent = false } = {}) => {
    if (!silent && !kanbanRequests.length) setKanbanLoading(true);
    setKanbanError('');
    try {
      const data = await fetchPagedCollection('/api/kanban/requests', { pageSize: 250 });
      setKanbanRequests(data);
      dataCacheRef.current.kanbanRequestsLoaded = true;
    } catch (error) {
      setKanbanError(error.message || 'Gagal memuat kanban requests.');
    } finally {
      if (!silent && !kanbanRequests.length) setKanbanLoading(false);
    }
  };

  const fetchKanbanEmptyLogs = async ({ silent = false } = {}) => {
    if (!silent && !kanbanEmptyLogs.length) setKanbanLoading(true);
    setKanbanError('');
    try {
      const data = await apiFetch('/api/kanban/empty-log?limit=1000');
      setKanbanEmptyLogs(Array.isArray(data) ? data : []);
      dataCacheRef.current.kanbanEmptyLogsLoaded = true;
    } catch (error) {
      setKanbanError(error.message || 'Gagal memuat log kanban kosong.');
    } finally {
      if (!silent && !kanbanEmptyLogs.length) setKanbanLoading(false);
    }
  };

  const fetchDeliveryNotes = async ({ silent = false } = {}) => {
    if (!silent && !deliveryNotes.length) setDeliveryNotesLoading(true);
    try {
      const data = await apiFetch('/api/delivery-notes');
      setDeliveryNotes(data);
      dataCacheRef.current.deliveryNotesLoaded = true;
    } catch (error) {
      setKanbanError(error.message || 'Gagal memuat delivery notes.');
    } finally {
      if (!silent && !deliveryNotes.length) setDeliveryNotesLoading(false);
    }
  };

  const buildFifoLotsFromReceiveNotes = (notes) => {
    const sequenceMap = new Map();
    return (notes || []).map((note) => {
      const itemCode = note.item_code || '';
      if (!itemCode) return null;
      const masterItem = masterItemsByCode.get(itemCode);
      const masterLocation = masterLocationsById.get(masterItem?.location_id);
      const receivedAt = note.received_at || note.arrival_date || null;
      const receivedDate = receivedAt ? new Date(receivedAt).toISOString().slice(0, 10) : '';
      const shelfLifeDays = Number(masterItem?.shelf_life_days ?? 0);
      const shelfLifeMonths = Number(masterItem?.shelf_life_months ?? 0);
      const productionDateValue = note.production_date ? new Date(note.production_date).toISOString().slice(0, 10) : '';
      const expiredDateValue = note.expired_date ? new Date(note.expired_date).toISOString().slice(0, 10) : '';
      let computedExpiry = '';
      if (!expiredDateValue && productionDateValue && shelfLifeMonths > 0) {
        const base = new Date(`${productionDateValue}T00:00:00.000Z`);
        base.setUTCMonth(base.getUTCMonth() + Math.round(shelfLifeMonths));
        computedExpiry = base.toISOString().slice(0, 10);
      }
      const fallbackExpiry = receivedDate && shelfLifeDays > 0
        ? new Date(new Date(receivedDate).getTime() + shelfLifeDays * 86400000).toISOString().slice(0, 10)
        : '';
      const expiryDate = expiredDateValue || computedExpiry || fallbackExpiry;
      const daysInStock = receivedAt
        ? Math.max(0, Math.floor((Date.now() - new Date(receivedAt).getTime()) / 86400000))
        : 0;
      const nextSeq = (sequenceMap.get(itemCode) || 0) + 1;
      sequenceMap.set(itemCode, nextSeq);
      const qty = Number(note.received_qty || 0);
      const kanbanId = buildKanbanId(itemCode, masterItem?.type || '');
      return {
        id: String(note.id || `${kanbanId}-${nextSeq}`),
        kanbanId,
        lotNumber: `LOT-${receivedDate || 'NA'}-${String(nextSeq).padStart(3, '0')}`,
        batchNumber: masterItem?.type === 'Raw Material' ? `BATCH-${String(nextSeq).padStart(3, '0')}` : '',
        receivedDate,
        expiryDate,
        fifoSequence: nextSeq,
        location: masterLocation?.id || masterLocation?.name || '',
        initialQty: qty,
        remainingQty: qty,
        status: qty > 0 ? 'Active' : 'Depleted',
        daysInStock,
        qualityStatus: note.qc_status ? String(note.qc_status).toUpperCase() : 'OK',
        supplier: note.supplier || '',
        dnNumber: note.dn_number || '',
        rnNumber: note.rn_number || '',
      };
    }).filter(Boolean);
  };

  const resolveItemPrimarySupplier = (itemCode, masterItem = null) => {
    const supplierRows = itemSupplierMap.get(itemCode) || [];
    const primaryRelation = [...supplierRows].sort((left, right) => Number(right.sharePercent || 0) - Number(left.sharePercent || 0))[0] || null;
    const supplierCodeRaw = primaryRelation?.vendorId || masterItem?.vendor_id || '';
    const vendor = masterVendorsById.get(supplierCodeRaw)
      || masterVendors.find((row) => String(row.name || '').trim().toLowerCase() === String(supplierCodeRaw || '').trim().toLowerCase())
      || null;
    const supplierCode = String(vendor?.id || primaryRelation?.vendorId || supplierCodeRaw || '').trim();
    const supplierName = String(vendor?.name || primaryRelation?.vendorName || masterItem?.supplier_name || '').trim();
    return {
      supplierCode,
      supplierName,
      supplier: supplierCode || supplierName || '',
    };
  };

  const buildInventoryFromSources = (notes) => {
    const receivedTotals = new Map();
    (notes || []).forEach((note) => {
      const itemCode = note.item_code || '';
      if (!itemCode) return;
      const prev = receivedTotals.get(itemCode) || 0;
      receivedTotals.set(itemCode, prev + Number(note.received_qty || 0));
    });
    const reservedStatuses = new Set(['triggered', 'requested', 'approved', 'production_ready', 'dn_created', 'scheduled', 'in_transit']);
    const terminalDnStatuses = new Set(['closed', 'received', 'cancelled', 'canceled', 'rejected']);
    const reservedTotals = new Map();
    (kanbanRequests || []).forEach((row) => {
      const itemCode = row.item_code || '';
      const status = String(row.status || '').toLowerCase();
      const dnStatus = String(row.dn_status || '').toLowerCase();
      if (!itemCode || !reservedStatuses.has(status)) return;
      if (row.dn_id && terminalDnStatuses.has(dnStatus)) return;
      const prev = reservedTotals.get(itemCode) || 0;
      reservedTotals.set(itemCode, prev + Number(row.request_qty || 0));
    });
    const allCodes = new Set([
      ...kanbanSettings.map((row) => row.item_code).filter(Boolean),
      ...receivedTotals.keys(),
      ...reservedTotals.keys(),
    ]);
    const rows = [];
    allCodes.forEach((itemCode) => {
      const setting = kanbanSettingsByCode.get(itemCode);
      const masterItem = masterItemsByCode.get(itemCode);
      const masterLocation = masterLocationsById.get(masterItem?.location_id);
      const supplierMeta = resolveItemPrimarySupplier(itemCode, masterItem);
      const locationCode = String(masterLocation?.id || masterItem?.location_id || setting?.drop_zone || '').trim();
      const locationName = String(masterLocation?.name || masterItem?.location_name || '').trim();
      const minQty = Number(setting?.min_qty || 0);
      const maxQty = Number(setting?.effective_max_qty ?? setting?.max_qty ?? 0);
      const kanbanQty = Number(setting?.lot_qty || 0);
      const onHand = Number(masterItem?.stock_qty ?? receivedTotals.get(itemCode) ?? 0);
      const reserved = Number(reservedTotals.get(itemCode) || 0);
      const available = onHand - reserved;
      const noOfCards = kanbanQty ? Math.ceil(maxQty / kanbanQty) : 0;
      const category = masterItem?.type || setting?.item_type || '';
      const kanbanId = buildKanbanId(itemCode, category);
      let status = 'Active';
      if (available < 0) {
        status = 'Minus';
      } else if (minQty > 0 && available <= minQty) {
        status = 'Critical';
      } else if (reserved > 0) {
        status = 'Reserved';
      }
      rows.push({
        id: kanbanId,
        kanbanId,
        itemCode,
        itemName: masterItem?.name || setting?.item_name || '',
        category,
        categoryCode: String(masterItem?.type || setting?.item_type || '').trim(),
        categoryLabel: getCategoryLabel(masterItem?.type || setting?.item_type || ''),
        locationCode,
        locationName,
        location: locationCode || locationName || '',
        onHand,
        reserved,
        available,
        minQty,
        maxQty,
        noOfCards,
        kanbanQty,
        supplierCode: supplierMeta.supplierCode,
        supplierName: supplierMeta.supplierName,
        supplier: supplierMeta.supplier,
        leadTime: Number(setting?.lead_time_days || 0),
        uom: masterItem?.unit || '',
        status,
      });
    });
    return rows;
  };

  const fetchReceiveNotes = async ({ silent = false } = {}) => {
    if (!silent && !receiveNotes.length) setReceiveNotesLoading(true);
    try {
      const data = await apiFetch('/api/receive-notes');
      setReceiveNotes(data);
      dataCacheRef.current.receiveNotesLoaded = true;
    } catch (error) {
      setKanbanError(error.message || 'Gagal memuat receiving notes.');
    } finally {
      if (!silent && !receiveNotes.length) setReceiveNotesLoading(false);
    }
  };

  const fetchSoOpenSession = async () => {
    try {
      const data = await apiFetch('/api/so-sessions/open');
      setSoOpenSession(data || null);
    } catch (error) {
      setSoOpenSession(null);
    }
  };

  const handleSaveKanbanSetting = async (e) => {
    e.preventDefault();
    if (!kanbanSettingsForm.itemCode) {
      alert('Item wajib dipilih.');
      return;
    }
    if (kanbanSettingsForm.active && Number(kanbanSettingsForm.lotQty || 0) <= 0) {
      alert('Kanban Qty wajib lebih dari 0 untuk setting aktif.');
      return;
    }
    try {
      const payload = {
        ...kanbanSettingsForm,
        category: kanbanCategory,
        minQty: Number(kanbanSettingsForm.minQty) || 0,
        maxQty: Number(kanbanSettingsForm.maxQty) || 0,
        lotQty: Number(kanbanSettingsForm.lotQty) || 0,
        leadTimeDays: Number(kanbanSettingsForm.leadTimeDays) || 0,
        safetyFactor: Number(kanbanSettingsForm.safetyFactor) || 0,
        regularKanban: Number(kanbanSettingsForm.regularKanban) || 0,
        safetyHours: Number(kanbanSettingsForm.safetyHours) || 0,
        workHours: Number(kanbanSettingsForm.workHours) || 24,
        cycleX: Number(kanbanSettingsForm.cycleX) || 1,
        cycleY: Number(kanbanSettingsForm.cycleY) || 4,
        cycleZ: Number(kanbanSettingsForm.cycleZ) || 4,
      };
      await apiFetch('/api/kanban/settings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setKanbanSettingsForm({
        itemCode: '',
        minQty: '',
        maxQty: '',
        lotQty: '',
        leadTimeDays: '',
        safetyFactor: '',
        regularKanban: '2',
        safetyHours: '48',
        workHours: '24',
        cycleX: '1',
        cycleY: '4',
        cycleZ: '4',
        dropZone: '',
        active: true,
      });
      await fetchKanbanSettings();
      await fetchKanbanRequests();
    } catch (error) {
      alert(`Gagal menyimpan kanban settings: ${error.message || 'Unknown error'}`);
    }
  };

  const buildAutoKanbanSettingPayload = (item) => {
    const lotQty = Math.max(1, Number(item?.pack_qty ?? item?.order_lot_size ?? item?.packQty ?? item?.orderLotSize ?? 0) || 1);
    const minQty = Math.max(0, Number(item?.safety_stock ?? item?.safetyStock ?? 0) || 0);
    const maxQty = Math.max(minQty, lotQty * 4);
    return {
      itemCode: item?.code || '',
      minQty,
      maxQty,
      lotQty,
      leadTimeDays: Number(item?.lead_time_days ?? item?.leadTimeDays ?? 0) || 0,
      dropZone: item?.line_production || item?.location_name || item?.location_id || '',
      active: true,
    };
  };

  const handleGenerateKanbanFromMasterItems = async ({ itemCodes } = {}) => {
    const requestedCodes = Array.isArray(itemCodes)
      ? Array.from(new Set(itemCodes.map((code) => String(code || '').trim()).filter(Boolean)))
      : [];
    const existingKanbanCodes = new Set(kanbanSettings.map((row) => String(row.item_code || '').trim()).filter(Boolean));
    const fallbackCodes = requestedCodes.length > 0
      ? requestedCodes
      : items
          .map((item) => String(item?.code || '').trim())
          .filter(Boolean)
          .filter((code) => !existingKanbanCodes.has(code));
    if (fallbackCodes.length === 0) {
      alert('Tidak ada item master yang belum punya kanban.');
      return;
    }
    try {
      const result = await apiRequest('/api/kanban/settings/generate-from-items', {
        method: 'POST',
        body: JSON.stringify({
          onlyMissing: requestedCodes.length === 0,
          itemCodes: fallbackCodes,
        }),
      }, token);
      const createdCount = Number(result?.created_count || 0);
      const candidateCount = Number(result?.candidate_count || 0);
      if (candidateCount > 0) {
        await fetchKanbanSettings();
        const requestedCount = Number(result?.requested_count || 0);
        const scopeLabel = requestedCount > 0 ? `dari ${requestedCount} item terpilih` : 'dari semua item master';
        alert(`Sinkron kanban selesai. ${createdCount} item baru ditambahkan ${scopeLabel}.`);
        return;
      }
    } catch (bulkError) {
      try {
        let createdCount = 0;
        for (const itemCode of fallbackCodes) {
          const item = itemsByCode.get(itemCode);
          if (!item) continue;
          if (existingKanbanCodes.has(itemCode)) continue;
          await apiRequest('/api/kanban/settings', {
            method: 'POST',
            body: JSON.stringify(buildAutoKanbanSettingPayload(item)),
          }, token);
          createdCount += 1;
        }
        await fetchKanbanSettings();
        alert(`Sinkron kanban selesai. ${createdCount} item baru ditambahkan.`);
        return;
      } catch (fallbackError) {
        alert(`Gagal generate kanban dari master item: ${fallbackError.message || bulkError.message || 'Unknown error'}`);
      }
    }
  };

  const scheduleStore = useScheduleStore({
    apiFetch,
    onLogout,
    user,
    canEditSchedules,
    canImportSchedules,
    canImportExport,
    canResetAll,
    isStockOpnameLocked,
    parseDateOnly,
    formatDateID,
    getNextBusinessDay,
    formatExcelDate,
    ensureXlsx,
    showToastMessage,
    createSchedule,
    createSchedulesBulk,
    updateSchedule,
    deleteSchedule,
    deleteAllSchedules,
    unlockSchedule,
    normalizeQtyByNsp,
    resolveNspForItem,
    prefetchAllSchedules: false,
    isInboundActive: mainTab === 'monitoring',
  });

  const {
    schedulesLoaded,
    schedules,
    selectedScheduleIds,
    setSelectedScheduleIds,
    showForm,
    setShowForm,
    isEditing,
    inputMode,
    setInputMode,
    newPlan,
    setNewPlan,
    searchQuery,
    setSearchQuery,
    filterStart,
    setFilterStart,
    filterEnd,
    setFilterEnd,
    filterStatus,
    setFilterStatus,
    filterSupplier,
    setFilterSupplier,
    scheduleSupplierOptions,
    filteredSchedules,
    schedulePage,
    schedulePerPage,
    scheduleTotal,
    scheduleTotalPages,
    scheduleLoading,
    handleSchedulePageChange,
    handleSchedulePerPageChange,
    stats: inboundStats,
    schedulesByDate,
    printSupplierGroups,
    showInboundPrint,
    setShowInboundPrint,
    inboundPrintOrientation,
    setInboundPrintOrientation,
    inboundEmailNotice,
    setInboundEmailNotice,
    inboundFullEmailReport,
    setInboundFullEmailReport,
    scheduleEditOpen,
    scheduleEditForm,
    setScheduleEditForm,
    scheduleEditSaving,
    scheduleEditError,
    closeScheduleEdit,
    handleScheduleEditSave,
    refreshSchedules,
    refreshAllSchedules,
    ensureSchedulesLoaded,
    getDisplayOrderQty,
    getTotalOrderQty,
    getRemainingQty,
    getPoLineRemainingAfterSchedule,
    getKpiStatus,
    getTimingFlag,
    getPrintStatusClass,
    handleAddPlan,
    scheduleSaveResult,
    scheduleSaving,
    handleCancelEdit,
    handleEdit,
    handleUpdateActual,
    handleSaveActual,
    handleUnlockActual,
    handleDelete,
    handleResetData,
    handlePrintPDF,
    handleDownloadTemplate,
    handleImportExcel,
    handleExportExcel,
    handleSendEmail,
    handleSendFullScheduleEmail,
    handleSendEmailReminder,
  } = scheduleStore;

  useEffect(() => {
    if (schedulesLoaded) {
      dataCacheRef.current.schedulesLoaded = true;
    }
  }, [schedulesLoaded]);

  useEffect(() => {
    if (!showInboundPrint || typeof window === 'undefined') return;
    const orientationStyle = document.createElement('style');
    orientationStyle.setAttribute('data-print-orientation', 'inbound');
    orientationStyle.innerHTML = `
      @page {
        size: A4 ${inboundPrintOrientation};
        margin: 8mm;
      }
    `;
    document.head.appendChild(orientationStyle);
    const disableInboundPrint = () => {
      document.body.classList.remove('inbound-print-active');
      setShowInboundPrint(false);
      window.removeEventListener('afterprint', disableInboundPrint);
      orientationStyle.remove();
    };
    document.body.classList.add('inbound-print-active');
    window.addEventListener('afterprint', disableInboundPrint);
    const timeoutId = setTimeout(() => {
      window.print();
    }, 80);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('afterprint', disableInboundPrint);
      document.body.classList.remove('inbound-print-active');
      orientationStyle.remove();
    };
  }, [showInboundPrint, inboundPrintOrientation]);

  const getCriticalSnapshot = () => {
    const activeSet = new Set(
      kanbanRequests
        .filter((row) => !['closed', 'rejected'].includes(row.status))
        .map((row) => row.item_code),
    );
    let criticalCount = 0;
    let pendingCount = 0;
    kanbanSettings.forEach((row) => {
      const stock = Number(fifoTotalsByItemCode.get(row.item_code) ?? 0);
      const min = Number(masterItemsByCode.get(row.item_code)?.safety_stock ?? 0);
      if (stock < min) {
        criticalCount += 1;
        if (activeSet.has(row.item_code)) {
          pendingCount += 1;
        }
      }
    });
    return { criticalCount, pendingCount };
  };

  const handleAutoTriggerKanban = async () => {
    if (isAutoTriggering) return;
    setIsAutoTriggering(true);
    try {
      const snapshot = getCriticalSnapshot();
      const result = await apiFetch('/api/kanban/requests/auto-trigger', { method: 'POST' });
      await fetchKanbanRequests();
      const created = Number(result?.created || 0);
      const pendingAfter = Math.max(0, snapshot.criticalCount - created);
      if (created > 0) {
        showToastMessage(
          `Auto-trigger: ${snapshot.criticalCount} critical, ${created} request dibuat, ${pendingAfter} sudah pending.`,
          'Lihat',
          () => setKanbanSubTab('requests'),
        );
      } else {
        showToastMessage(
          `Auto-trigger: ${snapshot.criticalCount} critical, 0 request dibuat, ${snapshot.pendingCount} sudah pending.`,
        );
      }
    } catch (error) {
      alert(`Gagal auto-trigger: ${error.message || 'Unknown error'}`);
    } finally {
      setIsAutoTriggering(false);
    }
  };

  const formatNumber0 = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return value ?? '';
    return num.toLocaleString('id-ID', { maximumFractionDigits: 0 });
  };

  const buildLotSummaryText = (rows, { label = 'Lot', limit = 3 } = {}) => {
    const list = Array.isArray(rows) ? rows : [];
    const parts = list
      .map((row) => {
        const lotCode = String(
          row?.batchNo
          || row?.batch_no
          || row?.lotNumber
          || row?.lot_no
          || row?.batchId
          || row?.batch_id
          || '',
        ).trim();
        if (!lotCode) return '';
        const qtyValue = Number(row?.qty ?? row?.consumedQty ?? row?.remainingQty ?? row?.receivedQty ?? 0);
        const qtyText = Number.isFinite(qtyValue) && qtyValue > 0 ? ` x ${formatNumber0(qtyValue)}` : '';
        return `${lotCode}${qtyText}`;
      })
      .filter(Boolean);
    if (!parts.length) return '';
    const visible = parts.slice(0, limit).join(', ');
    const extra = parts.length > limit ? ` +${parts.length - limit} lainnya` : '';
    return `${label}: ${visible}${extra}`;
  };

  const formatNumber2 = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return value ?? '';
    return num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const formatQuantity = (value, fallback = '-') => {
    if (value === null || value === undefined || value === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    const isWhole = Math.abs(num - Math.round(num)) < 1e-9;
    return num.toLocaleString('id-ID', {
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: isWhole ? 0 : 2,
    });
  };

  const formatSignedQuantity = (value, fallback = '-') => {
    if (value === null || value === undefined || value === '') return fallback;
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    if (Math.abs(num) < 1e-9) return '-';
    return num > 0 ? `+${formatQuantity(num, fallback)}` : formatQuantity(num, fallback);
  };

  const formatRupiah = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return value ?? '';
    return `Rp ${num.toLocaleString('id-ID', { maximumFractionDigits: 0 })}`;
  };

  const handleGlobalSearch = () => {
    setGlobalSearchOpen(true);
  };

  const handleNotifications = () => {
    setNotificationsOpen(true);
  };

  const globalSearchGroupMeta = useMemo(() => ({
    rn: { label: 'Receiving Notes', icon: '[RN]' },
    dn: { label: 'Delivery Notes', icon: '[DN]' },
    po: { label: 'Master PO', icon: '[PO]' },
    vendors: { label: 'Master Vendor', icon: '[VENDOR]' },
    items: { label: 'Master Item', icon: '[ITEM]' },
    schedules: { label: 'Jadwal Inbound', icon: '[SCHEDULE]' },
  }), []);

  const clearInboundNav = useCallback(() => setInboundNav(null), []);

  const openInboundScheduleFromToast = useCallback((query = '') => {
    setMainTab('monitoring');
    setInboundNav({
      tab: 'schedule',
      scheduleQuery: String(query || '').trim(),
    });
  }, [setMainTab]);

  const handleGlobalSearchResultClick = useCallback((groupKey, item) => {
    if (groupKey === 'rn') {
      const rnNumber = item?.rn_number || item?.rnNumber || '';
      setMainTab('kanban');
      setKanbanView('board');
      setKanbanSubTab('receiving');
      setRnSearch(rnNumber);
      setRnStatus('all');
      setRnDateStart('');
      setRnDateEnd('');
      setTablePagination((prev) => ({
        ...prev,
        kanbanReceiving: { ...(prev.kanbanReceiving || {}), page: 1 },
      }));
    } else if (groupKey === 'dn') {
      const dnNumber = item?.dn_number || item?.dnNumber || '';
      setMainTab('kanban');
      setKanbanView('board');
      setKanbanSubTab('dn');
      setKanbanDnFilters((prev) => ({
        ...prev,
        search: dnNumber,
        supplier: 'all',
        status: 'all',
      }));
      setTablePagination((prev) => ({
        ...prev,
        kanbanDn: { ...(prev.kanbanDn || {}), page: 1 },
      }));
    } else if (groupKey === 'po') {
      const poNumber = item?.po_number || item?.poNumber || '';
      setMainTab('monitoring');
      setInboundNav({ tab: 'master-po', poSearch: poNumber, expandPo: poNumber });
    } else if (groupKey === 'schedules') {
      const query = item?.po_number || item?.poNumber || item?.item || item?.supplier || '';
      openInboundScheduleFromToast(query);
    } else if (groupKey === 'vendors') {
      const vendorQuery = item?.id || item?.name || '';
      setMainTab('masterref');
      setMasterRefTab('vendor');
      if (vendorQuery) setMasterVendorSearch(vendorQuery);
    } else if (groupKey === 'items') {
      const code = item?.code || '';
      setMainTab('masterref');
      setMasterRefTab('item');
      if (code) {
        setItemTableFilters((prev) => ({ ...prev, code }));
      }
    }
    setGlobalSearchOpen(false);
  }, [
    openInboundScheduleFromToast,
    setItemTableFilters,
    setKanbanDnFilters,
    setKanbanSubTab,
    setKanbanView,
    setMainTab,
    setMasterRefTab,
    setMasterVendorSearch,
    setRnDateEnd,
    setRnDateStart,
    setRnSearch,
    setRnStatus,
    setTablePagination,
  ]);

  useEffect(() => {
    if (!globalSearchOpen) return;
    const query = String(globalSearchQuery || '').trim();
    if (!query) {
      setGlobalSearchResults({ query: '', groups: [] });
      setGlobalSearchError('');
      return;
    }
    const requestId = ++globalSearchRequestRef.current;
    const handle = setTimeout(async () => {
      setGlobalSearchLoading(true);
      setGlobalSearchError('');
      try {
        const params = new URLSearchParams({ q: query, limit: '8' });
        const result = await apiFetch(`/api/search?${params.toString()}`);
        if (globalSearchRequestRef.current !== requestId) return;
        setGlobalSearchResults(result || { query, groups: [] });
      } catch (error) {
        if (globalSearchRequestRef.current !== requestId) return;
        setGlobalSearchError(error?.message || 'Gagal mencari data.');
        setGlobalSearchResults({ query, groups: [] });
      } finally {
        if (globalSearchRequestRef.current === requestId) {
          setGlobalSearchLoading(false);
        }
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [apiFetch, globalSearchOpen, globalSearchQuery]);

  const unreadNotificationItems = useMemo(
    () => notificationRecords.filter((item) => !item.is_read),
    [notificationRecords],
  );
  const readNotificationItems = useMemo(
    () => notificationRecords.filter((item) => item.is_read),
    [notificationRecords],
  );
  const notificationCount = notificationUnreadCount;

  useEffect(() => {
    if (!globalSearchOpen) return;
    const handle = setTimeout(() => {
      globalSearchInputRef.current?.focus();
    }, 80);
    return () => clearTimeout(handle);
  }, [globalSearchOpen]);

  useEffect(() => {
    if (!globalSearchOpen && !notificationsOpen && !helpOpen) return;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setGlobalSearchOpen(false);
        setNotificationsOpen(false);
        setHelpOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [globalSearchOpen, helpOpen, notificationsOpen]);

  const kanbanIdCounterMap = useMemo(() => {
    const codes = new Set([
      ...kanbanSettings.map((row) => row.item_code).filter(Boolean),
      ...masterItems.map((row) => row.code).filter(Boolean),
    ]);
    const sorted = Array.from(codes).sort();
    const map = new Map();
    sorted.forEach((code, index) => {
      map.set(code, index + 1);
    });
    return map;
  }, [kanbanSettings, masterItems]);

  const sanitizeKanbanToken = (value) => {
    if (!value) return '';
    return String(value)
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^A-Za-z0-9_-]/g, '');
  };

  const buildKanbanId = (itemCode, categoryOverride = '') => {
    const format = requireConfigFormat(masterConfig.kanbanIdFormat || standardKanbanIdFormat, 'Kanban ID format');
    if (!itemCode) return '';
    if (!format) return '';
    const now = new Date();
    const yearFull = String(now.getFullYear());
    const yearShort = yearFull.slice(-2);
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const romanMonth = romanMonths[now.getMonth()];
    const counterRaw = kanbanIdCounterMap.get(itemCode) || 1;
    const masterItem = masterItemsByCode.get(itemCode);
    const categoryCodeRaw = masterItem?.type || categoryOverride || '';
    const categoryCode = resolveMasterCategoryCode(categoryCodeRaw);
    const supplierRow = (itemSupplierMap.get(itemCode) || [])[0];
    const supplierId = supplierRow?.vendorId || masterItem?.vendor_id || '';
    const modelValue = masterItem?.model || '';
    const partNoValue = masterItem?.part_no || masterItem?.partNo || masterItem?.code || itemCode;

    let result = format
      .replaceAll('{CATEGORY}', sanitizeKanbanToken(categoryCode))
      .replaceAll('{SUPPLIER}', sanitizeKanbanToken(supplierId))
      .replaceAll('{MODEL}', sanitizeKanbanToken(modelValue))
      .replaceAll('{PART_NO}', sanitizeKanbanToken(partNoValue))
      .replaceAll('{UNIQ}', sanitizeKanbanToken(itemCode))
      .replaceAll('{YEAR}', yearFull)
      .replaceAll('{YY}', yearShort)
      .replaceAll('{MONTH}', month)
      .replaceAll('{ROMAN_MONTH}', romanMonth);

    result = result.replace(/{COUNTER(?::(\d+))?}/gi, (_match, pad) => {
      const padValue = Number(pad || 3);
      return String(counterRaw).padStart(padValue, '0');
    });

    return result;
  };

  const buildKanbanCardId = (itemCode, categoryOverride = '', seq = 1, totalCards = 1) => {
    const format = requireConfigFormat(masterConfig.kanbanIdFormat || standardKanbanCardIdFormat, 'Kanban ID format');
    if (!itemCode) return '';
    if (!format) return '';
    const now = new Date();
    const yearFull = String(now.getFullYear());
    const yearShort = yearFull.slice(-2);
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const romanMonth = romanMonths[now.getMonth()];
    const masterItem = masterItemsByCode.get(itemCode);
    const categoryCodeRaw = masterItem?.type || categoryOverride || '';
    const categoryCode = resolveMasterCategoryCode(categoryCodeRaw);
    const supplierRow = (itemSupplierMap.get(itemCode) || [])[0];
    const supplierId = supplierRow?.vendorId || masterItem?.vendor_id || '';
    const modelValue = masterItem?.model || '';
    const partNoValue = masterItem?.part_no || masterItem?.partNo || masterItem?.code || itemCode;
    const seqValue = Number(seq || 1);
    const totalValue = Number(totalCards || seqValue || 1);

    let result = format
      .replaceAll('{CATEGORY}', sanitizeKanbanToken(categoryCode))
      .replaceAll('{SUPPLIER}', sanitizeKanbanToken(supplierId))
      .replaceAll('{MODEL}', sanitizeKanbanToken(modelValue))
      .replaceAll('{PART_NO}', sanitizeKanbanToken(partNoValue))
      .replaceAll('{UNIQ}', sanitizeKanbanToken(itemCode))
      .replaceAll('{YEAR}', yearFull)
      .replaceAll('{YY}', yearShort)
      .replaceAll('{MONTH}', month)
      .replaceAll('{ROMAN_MONTH}', romanMonth)
      .replaceAll('{SEQ}', String(seqValue))
      .replaceAll('{TOTAL}', String(totalValue))
      .replaceAll('{COUNTER}', String(seqValue));

    result = result.replace(/{SEQ(?::(\d+))?}/gi, (_match, pad) => {
      const padValue = Number(pad || 2);
      return String(seqValue).padStart(padValue, '0');
    });

    result = result.replace(/{TOTAL(?::(\d+))?}/gi, (_match, pad) => {
      const padValue = Number(pad || 2);
      return String(totalValue).padStart(padValue, '0');
    });

    result = result.replace(/{COUNTER(?::(\d+))?}/gi, (_match, pad) => {
      const padValue = Number(pad || 2);
      return String(seqValue).padStart(padValue, '0');
    });

    const hasCardSequenceToken = /{(?:SEQ|TOTAL|COUNTER)(?::\d+)?}/i.test(format);
    if (!hasCardSequenceToken) {
      result = `${result}-${String(totalValue).padStart(2, '0')}-${String(seqValue).padStart(2, '0')}`;
    }

    return result;
  };

  const resolveKanbanCardTotal = (itemCode) => {
    const setting = kanbanSettingsByCode.get(itemCode);
    if (!setting) return 1;
    const lotQty = Number(setting.lot_qty || 0);
    const effectiveCardCount = Number(setting.effective_card_count ?? setting.calculated_card_count ?? 0);
    const prlQtyValue = setting.effective_prl_qty ?? setting.prl_month_qty;
    if (effectiveCardCount > 0) return effectiveCardCount;
    if (effectiveCardCount === 0 && prlQtyValue !== null && prlQtyValue !== undefined && prlQtyValue !== '') return 0;
    const hasPrlQty = prlQtyValue !== null && prlQtyValue !== undefined && prlQtyValue !== '';
    const maxQty = Number(hasPrlQty ? setting.effective_max_qty ?? prlQtyValue : setting.max_qty || 0);
    if (!lotQty || !maxQty) {
      if (hasPrlQty && lotQty > 0 && maxQty === 0) return 0;
      return Number(setting.no_of_cards || setting.noOfCards || 1) || 1;
    }
    return hasPrlQty ? Math.ceil(maxQty / lotQty) : Math.max(1, Math.ceil(maxQty / lotQty));
  };

  const buildKanbanDisplayId = (itemCode, categoryOverride = '', row = null) => {
    const code = String(itemCode || '').trim();
    if (!code) return '-';
    const category = String(categoryOverride || row?.item_type || row?.type || '').trim();
    const seqValue = Number(row?.card_seq || row?.cardSeq || row?.seq || 0);
    const totalValue = Number(row?.total_cards || row?.totalCards || row?.noOfCards || row?.no_of_cards || 0) || resolveKanbanCardTotal(code);
    if (seqValue > 0 && totalValue > 0) {
      return buildKanbanCardId(code, category, seqValue, totalValue);
    }
    return buildKanbanCardId(code, category, 1, totalValue);
  };

  function extractKanbanIdToken(value) {
    const trimmed = String(value || '').trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const payload = JSON.parse(trimmed);
        return extractKanbanIdToken(payload?.kanbanId || payload?.kanban_id || payload?.cardUid || payload?.card_uid || payload?.itemCode || payload?.item_code || payload?.uniq || trimmed);
      } catch (_error) {
        return trimmed;
      }
    }
    for (let len = 1; len <= Math.floor(trimmed.length / 2); len += 1) {
      if (trimmed.length % len !== 0) continue;
      const prefix = trimmed.slice(0, len);
      if (prefix.repeat(trimmed.length / len) === trimmed) return prefix;
    }
    return trimmed;
  }

  function extractKanbanItemCodeCandidates(value) {
    const trimmed = extractKanbanIdToken(value);
    if (!trimmed) return [];
    const candidates = [];
    const seen = new Set();
    const pushCandidate = (candidate) => {
      const text = String(candidate || '').trim();
      if (!text || seen.has(text)) return;
      seen.add(text);
      candidates.push(text);
    };

    pushCandidate(trimmed);
    const directMatch = trimmed.match(/^KB-([A-Za-z0-9_]+)-(.+)$/i);
    if (directMatch) {
      const parts = String(directMatch[2] || '')
        .split('-')
        .map((part) => part.trim())
        .filter(Boolean);
      for (let endIndex = parts.length; endIndex >= 1; endIndex -= 1) {
        pushCandidate(parts.slice(0, endIndex).join('-'));
      }
      for (let startIndex = 0; startIndex < parts.length; startIndex += 1) {
        pushCandidate(parts.slice(startIndex).join('-'));
      }
    }

    const genericParts = trimmed
      .split(/[-_/]+/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (genericParts.length >= 2) {
      for (let endIndex = genericParts.length - 1; endIndex >= 1; endIndex -= 1) {
        pushCandidate(genericParts.slice(0, endIndex).join('-'));
      }
      for (let startIndex = 1; startIndex < genericParts.length; startIndex += 1) {
        pushCandidate(genericParts.slice(startIndex).join('-'));
      }
    }

    return candidates;
  }

  function resolveKanbanTransactionQty(itemCode) {
    const code = String(itemCode || '').trim();
    if (!code) return 0;
    const setting = kanbanSettingsByCode.get(code);
    const item = itemsByCode.get(code) || masterItemsByCode.get(code);
    const candidates = [
      setting?.lot_qty,
      setting?.min_qty,
      item?.pack_qty,
      item?.packQty,
      item?.order_lot_size,
      item?.orderLotSize,
      resolveNspForItem(code),
    ];
    for (const candidate of candidates) {
      const qty = Number(candidate);
      if (Number.isFinite(qty) && qty > 0) return qty;
    }
    return 0;
  }

  const buildKanbanQrPayload = (row = {}) => {
    const code = String(row?.item_code || row?.itemCode || '').trim();
    const category = String(row?.item_type || row?.type || '').trim();
    const lotQty = Number(row?.lot_qty || row?.lotQty || row?.qty_kbn || row?.qtyKbn || 0);
    const maxQty = Number(row?.max_qty || row?.maxQty || row?.order_qty || row?.orderQty || 0);
    const totalCards = lotQty > 0 ? Math.max(1, Math.ceil(maxQty / lotQty)) : 1;
    return buildKanbanCardId(code, category, 1, totalCards);
  };

  const getRequestIdLabel = (row) => {
    const groupCode = row?.request_group || row?.requestGroup || '';
    const splitTotal = Number(row?.split_total ?? row?.splitTotal);
    const splitIndex = Number(row?.split_index ?? row?.splitIndex);
    if (groupCode && Number.isFinite(splitTotal) && splitTotal > 1 && Number.isFinite(splitIndex)) {
      return `${groupCode} (${splitIndex}/${splitTotal})`;
    }
    if (row?.request_code) return row.request_code;
    if (Number.isFinite(Number(row?.id))) return `KR-${row.id}`;
    return '-';
  };

  const formatRelationList = (rows = [], idKey = 'vendorId', nameKey = 'vendorName') => {
    if (!Array.isArray(rows) || rows.length === 0) return '-';
    return rows
      .map((row) => {
        const name = row[nameKey] || row[idKey];
        const share = Number(row.sharePercent || 0);
        return share ? `${name} (${share}%)` : String(name);
      })
      .join(', ');
  };

  const resolvePrlSupplierInfo = (row) => {
    const suppliers = Array.isArray(row?.suppliers) ? row.suppliers : [];
    const primarySupplier = suppliers[0] || null;
    const item = masterItemsByCode.get(row.uniq);
    const vendorId = primarySupplier?.vendorId || item?.vendor_id || '';
    const vendor = (vendorId && masterVendorsById.get(vendorId)) || masterVendors.find((v) => (
      String(v.id).toLowerCase() === String(vendorId).toLowerCase()
      || String(v.name || '').toLowerCase() === String(primarySupplier?.vendorName || row.supplierName || item?.supplier_name || '').toLowerCase()
    ));
    const supplierName = vendor?.name || primarySupplier?.vendorName || row.supplierName || item?.supplier_name || vendorId || 'UNASSIGNED';
    const supplierCode = String(vendor?.id || vendorId || supplierName)
      .replace(/\s+/g, '')
      .replace(/[^A-Za-z0-9-]/g, '')
      .toUpperCase() || 'UNASSIGNED';
    return {
      name: supplierName,
      code: supplierCode,
      vendorId: vendor?.id || vendorId,
      attention: vendor?.email || '-',
    };
  };

  const parseWorkingDaysInput = (value) => {
    if (!value) return {};
    try {
      return JSON.parse(value);
    } catch (error) {
      const cleaned = String(value).replace(/[{}]/g, '');
      const pairs = cleaned.split(/[n,]+/).map((item) => item.trim()).filter(Boolean);
      const result = {};
      for (const pair of pairs) {
        const [rawKey, rawValue] = pair.split(/[:=]/);
        if (!rawKey || !rawValue) return null;
        const key = rawKey.trim().toUpperCase();
        const num = Number(rawValue.trim());
        if (!Number.isFinite(num)) return null;
        result[key] = num;
      }
      return result;
    }
  };

  const prlColumns = [
    'NO',
    'UNIQ',
    'PART NO',
    'DESKRIPSI',
    'MODEL',
    'Qty/KBN',
    'UOM',
    'TYPE PACK',
    'VOL/DAY',
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ];

  const prlMonthKeys = [
    { key: 'jan', label: 'JAN' },
    { key: 'feb', label: 'FEB' },
    { key: 'mar', label: 'MAR' },
    { key: 'apr', label: 'APR' },
    { key: 'may', label: 'MAY' },
    { key: 'jun', label: 'JUN' },
    { key: 'jul', label: 'JUL' },
    { key: 'aug', label: 'AUG' },
    { key: 'sep', label: 'SEP' },
    { key: 'oct', label: 'OCT' },
    { key: 'nov', label: 'NOV' },
    { key: 'dec', label: 'DEC' },
  ];
  const monthKeyByIndex = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const monthLabelByIndex = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const prlCategoryOptions = useMemo(() => {
    if (masterCategories.length > 0) {
      return masterCategories.map((category) => category.code);
    }
    return ['Raw Material', 'Indirect Material', 'Consumable', 'Subcon'];
  }, [masterCategories]);

  const getPrlTypePack = (row) => {
    const item = masterItemsByCode.get(row.uniq);
    return row.typePack || row.item_type_pack || item?.type_pack || '';
  };
  const workingDaysConfig = useMemo(() => {
    if (!masterConfig.workingDays) return {};
    try {
      return JSON.parse(masterConfig.workingDays);
    } catch (error) {
      return {};
    }
  }, [masterConfig.workingDays]);

  const getWorkingDays = (monthKey, yearValue) => {
    if (!monthKey) return null;
    const yearKey = String(yearValue || currentYear);
    const monthLabel = monthKey.toUpperCase();
    const yearConfig = workingDaysConfig[yearKey] || workingDaysConfig;
    if (!yearConfig || typeof yearConfig !== 'object') return null;
    const value = yearConfig[monthLabel] ?? yearConfig[monthLabel.toLowerCase()] ?? yearConfig[monthKey];
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : null;
  };

  const getPrlVolPerDay = (row) => {
    const monthKey = prlFilters.month || monthKeyByIndex[new Date().getMonth()];
    const workDays = getWorkingDays(monthKey, prlFilters.year || currentYear);
    if (!workDays) return '';
    const qty = Number(row.months?.[monthKey] || 0);
    if (!qty) return '';
    return qty / workDays;
  };

  const isAutoDraftPrlRow = (row) => Number(row?.suggestedQty || 0) > 0;
  const prlActiveMonthKey = prlFilters.month || monthKeyByIndex[new Date().getMonth()];
  const prlForecastSlots = [1, 2, 3].map((offset) => {
    const date = new Date(Number(prlFilters.year || currentYear), monthKeyByIndex.indexOf(prlActiveMonthKey) + offset, 1);
    return { offset, year: date.getFullYear(), key: monthKeyByIndex[date.getMonth()], label: monthLabelByIndex[date.getMonth()] };
  });
  const getPrlPeriodQty = (row, slot) => {
    const yearOffset = slot.year - Number(row.year);
    const months = yearOffset === 0 ? row.months : row.adjacentYearMonths?.[yearOffset];
    return months?.[slot.key];
  };
  const prlActiveMonthLabel = prlMonthLabel(prlActiveMonthKey) || monthLabelByIndex[new Date().getMonth()];
  const sanitizePrlDownloadPart = (value, fallback = 'all') => {
    const clean = String(value || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    return clean || fallback;
  };
  const buildPrlDownloadBaseName = (yearValue = prlFilters.year || currentYear, monthKeyValue = prlActiveMonthKey) => {
    const monthIndex = monthKeyByIndex.indexOf(monthKeyValue);
    const monthSlug = sanitizePrlDownloadPart(
      monthIndex >= 0 ? monthLabelByIndex[monthIndex] : monthKeyValue,
      'all',
    );
    const yearSlug = String(yearValue || currentYear).slice(-2);
    const supplierRaw = String(prlFilters.supplier || '').trim();
    const supplierVendor = masterVendors.find((vendor) => (
      String(vendor.id || '').trim().toLowerCase() === supplierRaw.toLowerCase()
      || String(vendor.name || '').trim().toLowerCase() === supplierRaw.toLowerCase()
    ));
    const supplierSlug = sanitizePrlDownloadPart(supplierVendor?.id || supplierRaw, 'all');
    return `prl-${monthSlug}-${yearSlug}-${supplierSlug}`;
  };

  const filteredPrlRows = useMemo(() => {
    const search = prlFilters.search.trim().toLowerCase();
    const supplierFilter = String(prlFilters.supplier || '').trim().toLowerCase();
    return prlRows.map((row) => ({
      ...row,
      modelCodes: resolveModelCodesFromMaster(row.modelCodes?.length ? row.modelCodes.join(', ') : row.model),
    })).filter((row) => {
      const modelLabel = formatModelCodes(masterModelsMap, row.modelCodes);
      const hay = [
        row.uniq,
        row.partNo,
        row.description,
        row.model,
        modelLabel,
        row.category,
        row.categoryName,
        row.uom,
        row.typePack,
        row.typePackName,
        row.locationName,
        ...(row.suppliers || []).flatMap((supplier) => [supplier.vendorId, supplier.vendorName]),
        ...(row.customers || []).flatMap((customer) => [customer.customerId, customer.customerName]),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (search && !hay.includes(search)) return false;
      const rowModelCodes = row.modelCodes || [];
      if (prlFilters.model?.length && !prlFilters.model.some((code) => rowModelCodes.includes(code))) return false;
      if ((prlFilters.category || []).length && !(prlFilters.category || []).includes(row.category)) return false;
      if (supplierFilter) {
        const suppliers = Array.isArray(row.suppliers) ? row.suppliers : [];
        const relationMatch = suppliers.some((supplier) => (
          supplierFilter === String(supplier.vendorId || '').toLowerCase()
          || supplierFilter === String(supplier.vendorName || '').toLowerCase()
        ));
        const item = masterItemsByCode.get(row.uniq);
        const fallbackMatch = suppliers.length === 0 && (
          supplierFilter === String(item?.vendor_id || '').toLowerCase()
          || supplierFilter === String(item?.supplier_name || row.supplierName || '').toLowerCase()
        );
        if (!relationMatch && !fallbackMatch) return false;
      }
      if (prlFilters.year && String(row.year || '') !== String(prlFilters.year)) return false;
      if (prlFilters.month) {
        const monthValue = Number(row.months?.[prlFilters.month] || 0);
        const hasForecast = prlForecastSlots.some((slot) => Number(getPrlPeriodQty(row, slot) || 0) > 0);
        if (!monthValue && !hasForecast && !supplierFilter) return false;
      }
      if (prlFilters.shortage && prlFilters.month) {
        const need = Number(row.months?.[prlFilters.month] || 0);
        const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
        if (need <= stock) return false;
      }
      if (prlFilters.autoDraft && !isAutoDraftPrlRow(row)) return false;
      return true;
    });
  }, [prlRows, prlFilters, resolveModelCodesFromMaster, masterModelsMap]);

  const prlAutoDraftSummary = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let rows = 0;
    let suggestedQty = 0;
    let urgent = 0;
    let focusMonthQty = 0;
    filteredPrlRows.forEach((row) => {
      if (!isAutoDraftPrlRow(row)) return;
      rows += 1;
      suggestedQty += Number(row.suggestedQty || 0);
      focusMonthQty += Number(row.months?.[prlActiveMonthKey] || 0);
      if (row.dueDate) {
        const dueDate = new Date(row.dueDate);
        dueDate.setHours(0, 0, 0, 0);
        if (!Number.isNaN(dueDate.getTime()) && dueDate <= today) urgent += 1;
      }
    });
    return {
      rows,
      suggestedQty,
      urgent,
      focusMonthQty,
      focusMonthKey: prlActiveMonthKey,
      focusMonthLabel: prlActiveMonthLabel,
    };
  }, [filteredPrlRows, prlActiveMonthKey, prlActiveMonthLabel]);

  const filteredMasterItems = useMemo(() => {
    const codeFilter = itemTableFilters.code.trim().toLowerCase();
    const nameFilter = itemTableFilters.name.trim().toLowerCase();
    const partNoFilter = itemTableFilters.partNo.trim().toLowerCase();
    const modelFilter = itemTableFilters.model.trim().toLowerCase();
    const unitFilter = itemTableFilters.unit.trim().toLowerCase();
    const materialSpecFilter = itemTableFilters.materialSpec.trim().toLowerCase();
    const typePackFilter = itemTableFilters.typePack.trim().toLowerCase();
    const locationFilter = itemTableFilters.location.trim();
    const supplierFilter = itemTableFilters.supplier.trim();
    const customerFilter = itemTableFilters.customer.trim();
    const statusFilter = normalizeItemActiveStatus(itemTableFilters.status || '');
    const resolveItemCategoryCode = (value) => {
      const raw = String(value || '').trim();
      if (!raw) return '';
      const lowered = raw.toLowerCase();
      const directMaster = masterCategories.find((category) => (
        String(category.code || '').trim().toLowerCase() === lowered
        || String(category.name || '').trim().toLowerCase() === lowered
      ));
      if (directMaster?.code) return String(directMaster.code || '').trim();
      const keywordMatch = masterCategories.find((category) => {
        const code = String(category.code || '').trim().toLowerCase();
        const name = String(category.name || '').trim().toLowerCase();
        return (
          (lowered.includes('raw') && (code.includes('raw') || name.includes('raw'))) ||
          (lowered.includes('indirect') && (code.includes('indirect') || name.includes('indirect'))) ||
          (lowered.includes('consum') && (code.includes('consum') || name.includes('consum'))) ||
          (lowered.includes('subcon') && (code.includes('subcon') || name.includes('subcon'))) ||
          (lowered.includes('child') && (code.includes('child') || name.includes('child'))) ||
          (lowered.includes('sub assy') && (code.includes('sub') || name.includes('sub'))) ||
          (lowered.includes('subassy') && (code.includes('sub') || name.includes('sub'))) ||
          (lowered.includes('fin') && (code.includes('fg') || name.includes('finish') || name.includes('fg')))
        );
      });
      return keywordMatch?.code ? String(keywordMatch.code || '').trim() : raw;
    };
    return masterItemsWithModelCodes.filter((item) => {
      if (codeFilter && !String(item.code || '').toLowerCase().includes(codeFilter)) return false;
      if (partNoFilter) {
        const partValue = String(item.part_no || item.partNo || '').toLowerCase();
        if (!partValue.includes(partNoFilter)) return false;
      }
      if (nameFilter && !String(item.name || '').toLowerCase().includes(nameFilter)) return false;
      if (modelFilter) {
        const normalizedModel = formatModelCodes(masterModelsMap, item.modelCodes || resolveModelCodesFromMaster(item.model));
        const modelHay = [item.model, normalizedModel].filter(Boolean).join(' ').toLowerCase();
        if (!modelHay.includes(modelFilter)) return false;
      }
      if (unitFilter && !String(item.unit || '').toLowerCase().includes(unitFilter)) return false;
      if (materialSpecFilter && !formatMaterialSpecification(item, masterCategories).toLowerCase().includes(materialSpecFilter)) return false;
      if (typePackFilter && !String(item.type_pack || '').toLowerCase().includes(typePackFilter)) return false;
      if (itemTableFilters.category && resolveItemCategoryCode(item.type) !== itemTableFilters.category) return false;
      if (locationFilter && String(item.location_id || '').trim() !== locationFilter) return false;
      if (itemTableFilters.status && normalizeItemActiveStatus(item.item_status || item.itemStatus) !== statusFilter) return false;
      if (itemTableFilters.duplicatesOnly) {
        const codeKey = normalizeDuplicateKey(item.code);
        const partKey = normalizeDuplicateKey(item.part_no || item.partNo);
        const isDuplicate = itemDuplicateKeySets.code.has(codeKey) || itemDuplicateKeySets.partNo.has(partKey);
        if (!isDuplicate) return false;
      }
      if (supplierFilter) {
        const suppliers = itemSupplierMap.get(item.code) || [];
        if (!suppliers.some((row) => String(row.vendorId) === supplierFilter)) return false;
      }
      if (customerFilter) {
        const customers = itemCustomerMap.get(item.code) || [];
        if (!customers.some((row) => String(row.customerId) === customerFilter)) return false;
      }
      return true;
    });
  }, [masterItemsWithModelCodes, itemTableFilters, itemSupplierMap, itemCustomerMap, itemDuplicateKeySets, masterModelsMap, resolveModelCodesFromMaster, masterCategories]);

  const fetchPrlRows = async (yearValue, { silent = false } = {}) => {
    if (!canViewPrl) {
      if (!silent) setPrlLoading(false);
      return;
    }
    const requestId = ++prlRowsRequestRef.current;
    if (!silent && !prlRows.length) setPrlLoading(true);
    try {
      const yearParam = yearValue || prlFilters.year || currentYear;
      const data = await fetchPagedCollection('/api/prl', {
        pageSize: 100,
        timeoutMs: 60000,
        query: {
          year: yearParam,
          supplier: prlFilters.supplier,
          focusMonth: prlActiveMonthKey,
        },
      });
      const selectedSupplier = String(prlFilters.supplier || '').trim();
      const supplierKey = selectedSupplier.toLowerCase();
      const normalizeSharePercent = (value) => {
        const numeric = Number(value || 0);
        return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
      };
      const computeSupplierShare = (suppliers = []) => {
        const list = Array.isArray(suppliers) ? suppliers : [];
        if (supplierKey) {
          const matched = list.filter((supplier) => (
            supplierKey === String(supplier.vendorId || '').trim().toLowerCase()
            || supplierKey === String(supplier.vendorName || '').trim().toLowerCase()
          ));
          if (matched.length === 0) {
            return { sharePercent: 0, shareRatio: 0 };
          }
          const totalShare = list.reduce((sum, supplier) => sum + normalizeSharePercent(supplier.sharePercent), 0);
          const matchedShare = matched.reduce((sum, supplier) => sum + normalizeSharePercent(supplier.sharePercent), 0);
          if (totalShare > 0) {
            return { sharePercent: matchedShare, shareRatio: matchedShare / totalShare };
          }
          return { sharePercent: matched.length ? 100 / Math.max(list.length, 1) : 0, shareRatio: matched.length / Math.max(list.length, 1) };
        }
        return { sharePercent: 100, shareRatio: 1 };
      };
      const filterSupplierRelations = (relations = []) => {
        const supplierRows = Array.isArray(relations) ? relations : [];
        if (!supplierKey) return supplierRows;
        const matched = supplierRows.filter((supplier) => (
          supplierKey === String(supplier.vendorId || '').trim().toLowerCase()
          || supplierKey === String(supplier.vendorName || '').trim().toLowerCase()
        ));
        return matched.length > 0 ? matched : supplierRows;
      };
        let normalized = (data || []).map((row) => {
          const rowModelSource = row.item_model || row.model || '';
          const rowModelCodes = resolveModelCodesFromMaster(rowModelSource);
          const supplierRows = Array.isArray(row.suppliers) ? row.suppliers : [];
          const supplierAllocation = computeSupplierShare(supplierRows);
          const allocateMonths = (months) => Object.fromEntries(
            Object.entries(months || {}).map(([monthKey, monthValue]) => [
              monthKey,
              Number((Number(monthValue || 0) * supplierAllocation.shareRatio).toFixed(2)),
            ]),
          );
          return {
            id: row.id,
            uniq: row.item_code,
            partNo: row.part_no || row.item_code,
            description: row.description || '',
            model: rowModelSource,
            modelCodes: rowModelCodes,
            qtyPerKanban: row.qty_per_kanban ?? '',
            uom: row.uom || '',
            typePack: row.type_pack || row.item_type_pack || '',
            typePackName: row.type_pack_name || '',
            volume: row.volume || '',
            months: allocateMonths(row.months),
            adjacentYearMonths: {
              [-1]: allocateMonths(row.previous_year_months),
              [1]: allocateMonths(row.next_year_months),
            },
            status: row.status || {},
            category: row.category || '',
            categoryName: row.category_name || '',
            suppliers: filterSupplierRelations(supplierRows),
            supplierSharePercent: supplierAllocation.sharePercent,
            supplierShareRatio: supplierAllocation.shareRatio,
            customers: Array.isArray(row.customers) ? row.customers : [],
            locationId: row.location_id || '',
            locationName: row.location_name || '',
            locationCategory: row.location_category || '',
            fifoLane: row.fifo_lane || '',
            itemPackQty: row.item_pack_qty ?? '',
            kanbanLotQty: row.kanban_lot_qty ?? '',
            masterSupplier: row.master_supplier || '',
            supplierName: row.supplier_name || '',
            year: row.year,
            sourceType: row.id ? row.source_type || '' : 'master_item',
            sourceRef: row.source_ref || '',
            suggestedQty: Number(row.suggested_qty || 0),
            supplierSuggestedQty: Number((Number(row.suggested_qty || 0) * supplierAllocation.shareRatio).toFixed(2)),
            dueDate: row.due_date || '',
            priorityScore: Number(row.priority_score || 0),
            approvedQty: Number(row.approved_qty || 0),
            approvedBy: row.approved_by || null,
            approvedByName: row.approved_by_name || '',
            approvedAt: row.approved_at || '',
          };
        });
      if (selectedSupplier) {
        const existingCodes = new Set(normalized.map((row) => String(row.uniq || '').trim()).filter(Boolean));
        const extraRows = masterItems
          .filter((item) => {
            const relations = itemSupplierMap.get(item.code) || [];
            const relationMatch = relations.some((relation) => (
              String(relation.vendorId || '').trim().toLowerCase() === supplierKey
              || String(relation.vendorName || '').trim().toLowerCase() === supplierKey
            ));
            const defaultMatch = String(item.vendor_id || '').trim().toLowerCase() === supplierKey
              || String(item.supplier_name || '').trim().toLowerCase() === supplierKey;
            return (relationMatch || (relations.length === 0 && defaultMatch)) && !existingCodes.has(String(item.code || '').trim());
          })
          .map((item) => {
            const relations = itemSupplierMap.get(item.code) || [];
            const customers = itemCustomerMap.get(item.code) || [];
            const vendor = masterVendorsById.get(item.vendor_id);
            const suppliers = relations.length > 0
              ? relations
              : item.vendor_id
                ? [{ vendorId: item.vendor_id, vendorName: vendor?.name || item.supplier_name || item.vendor_id, sharePercent: 100 }]
                : [];
            return {
              id: null,
              uniq: item.code,
              partNo: item.part_no || item.partNo || item.code,
              description: item.name || '',
              model: item.model || '',
              modelCodes: resolveModelCodesFromMaster(item.model),
              qtyPerKanban: item.pack_qty ?? '',
              uom: item.unit || '',
              typePack: item.type_pack || '',
              typePackName: packingNameByCode.get(item.type_pack) || '',
              volume: '',
              months: {},
              status: {},
              category: item.type || '',
              categoryName: categoryNameByCode.get(item.type) || '',
              suppliers: filterSupplierRelations(suppliers),
              customers,
              locationId: item.location_id || '',
              locationName: item.location_name || '',
              locationCategory: '',
              fifoLane: '',
              itemPackQty: item.pack_qty ?? '',
              kanbanLotQty: '',
              masterSupplier: item.vendor_id || '',
              supplierName: item.supplier_name || '',
              year: Number(yearParam),
              sourceType: 'master_item',
              sourceRef: '',
              suggestedQty: 0,
              dueDate: '',
              priorityScore: 0,
              approvedQty: 0,
              approvedBy: null,
              approvedByName: '',
              approvedAt: '',
            };
          });
        normalized = [...normalized, ...extraRows].sort((left, right) => String(left.uniq || '').localeCompare(String(right.uniq || '')));
      }
      if (requestId !== prlRowsRequestRef.current) return;
      setPrlRows(normalized);
      dataCacheRef.current.prlLoadedYear = `${yearParam}:${prlFilters.supplier || 'all'}:${prlActiveMonthKey}`;
    } catch (error) {
      if (requestId !== prlRowsRequestRef.current) return;
      if (!canViewPrl && /forbidden|unauthorized|403|401/i.test(String(error?.message || ''))) return;
      showToastMessage(`Gagal memuat PRL: ${error.message || 'Unknown error'}`);
    } finally {
      if (requestId === prlRowsRequestRef.current) setPrlLoading(false);
    }
  };

  useEffect(() => {
    if (mainTab !== 'prl') return;
    if (!canViewPrl) return;
    const yearParam = prlFilters.year || currentYear;
    const cacheKey = `${yearParam}:${prlFilters.supplier || 'all'}:${prlActiveMonthKey}`;
    const supplierScopedMasterReady = !prlFilters.supplier || (masterItems.length > 0 && itemSupplierMap.size > 0);
    const silent = dataCacheRef.current.prlLoadedYear === cacheKey && supplierScopedMasterReady;
    fetchPrlRows(yearParam, { silent });
  }, [mainTab, canViewPrl, prlFilters.year, prlFilters.supplier, prlActiveMonthKey, masterItems.length, itemSupplierMap.size, masterModels.length]);

  const buildPrlTemplateRows = () => ([
    {
      Uniq: '',
      JAN: '',
      FEB: '',
      MAR: '',
      APR: '',
      MAY: '',
      JUN: '',
      JUL: '',
      AUG: '',
      SEP: '',
      OCT: '',
      NOV: '',
      DEC: '',
    },
  ]);

  const handlePrlTemplateDownload = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = buildPrlTemplateRows();
    const ws = XLSX.utils.json_to_sheet(rows, { header: Object.keys(rows[0]) });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PRL_Template');
    XLSX.writeFile(wb, `PRL_Template_${prlFilters.year || currentYear}.xlsx`);
  };

  const handlePrlExport = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const exportRows = filteredPrlRows;
    const rows = exportRows.map((row, idx) => ({
      NO: idx + 1,
      UNIQ: row.uniq || '',
      'PART NO': row.partNo || '',
      DESKRIPSI: row.description || '',
      MODEL: formatModelCodes(masterModelsMap, row.modelCodes) || row.model || '',
      'Qty/KBN': row.qtyPerKanban ?? '',
      UOM: row.uom || '',
      'TYPE PACK': row.typePackName || packingNameByCode.get(getPrlTypePack(row)) || getPrlTypePack(row) || '',
      'VOL/DAY': getPrlVolPerDay(row) || '',
      JAN: row.months?.jan ?? '',
      FEB: row.months?.feb ?? '',
      MAR: row.months?.mar ?? '',
      APR: row.months?.apr ?? '',
      MAY: row.months?.may ?? '',
      JUN: row.months?.jun ?? '',
      JUL: row.months?.jul ?? '',
      AUG: row.months?.aug ?? '',
      SEP: row.months?.sep ?? '',
      OCT: row.months?.oct ?? '',
      NOV: row.months?.nov ?? '',
      DEC: row.months?.dec ?? '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows, { header: prlColumns });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PRL');
    XLSX.writeFile(wb, `${buildPrlDownloadBaseName()}.xlsx`);
    showToastMessage(`Export PRL selesai: ${exportRows.length} baris.`);
  };

  const handlePrlPrintPdf = async () => {
    if (!filteredPrlRows.length) {
      showToastMessage('Tidak ada data PRL untuk dicetak.');
      return;
    }
    const year = Number(prlFilters.year) || currentYear;
    const month = prlActiveMonthKey;
    const focusIndex = monthKeyByIndex.indexOf(month);
    const monthSlots = [-1, 0, 1, 2, 3].map((offset) => {
      const date = new Date(year, focusIndex + offset, 1);
      const slotYear = date.getFullYear();
      const key = monthKeyByIndex[date.getMonth()];
      const label = monthLabelByIndex[date.getMonth()];
      return {
        key,
        year: slotYear,
        monthLabel: `${label.charAt(0)}${label.slice(1).toLowerCase()}-${String(slotYear).slice(-2)}`,
        workingDays: getWorkingDays(key, slotYear),
      };
    });
    const selected = String(prlFilters.supplier || '').trim();
    const selectedVendor = selected && masterVendors.find((vendor) => (
      String(vendor.id || '').toLowerCase() === selected.toLowerCase()
      || String(vendor.name || '').toLowerCase() === selected.toLowerCase()
    ));
    const groups = new Map();
    for (const row of filteredPrlRows) {
      const info = selected
        ? { code: selectedVendor?.id || selected, name: selectedVendor?.name || selected }
        : resolvePrlSupplierInfo(row);
      const key = String(info.vendorId || info.code || 'UNASSIGNED').trim().toUpperCase();
      if (!groups.has(key)) groups.set(key, { supplier: { ...info, code: key }, rows: [] });
      const quantities = monthSlots.map((slot) => Number(getPrlPeriodQty(row, slot) || 0));
      const [nMinus1, n, nPlus1, nPlus2, nPlus3] = quantities;
      const item = masterItemsByCode.get(row.uniq);
      const snp = Number(row.qtyPerKanban ?? item?.pack_qty ?? 0);
      const dailyQty = (qty, slot) => {
        if (qty <= 0 || !Number(slot.workingDays)) return 0;
        const average = qty / slot.workingDays;
        return snp > 0 ? Math.ceil(average / snp) * snp : Math.ceil(average);
      };
      const weekBase = Math.floor(n / 4);
      const weekRemainder = n - weekBase * 4;
      const [weekI, weekII, weekIII, weekIV] = [0, 1, 2, 3].map((index) => (
        weekBase + Math.min(1, Math.max(0, weekRemainder - index))
      ));
      groups.get(key).rows.push({
        itemCode: row.uniq,
        partNo: row.partNo,
        description: row.description,
        model: String(formatModelCodes(masterModelsMap, row.modelCodes) || row.model || '').split(' - ')[0],
        snp,
        qtyDayMinusOne: dailyQty(nMinus1, monthSlots[0]),
        qtyDayCurrent: dailyQty(n, monthSlots[1]),
        uom: row.uom || item?.unit || item?.uom,
        typePack: row.typePackName || packingNameByCode.get(getPrlTypePack(row)) || getPrlTypePack(row),
        weekI, weekII, weekIII, weekIV,
        months: { nMinus1, n, nPlus1, nPlus2, nPlus3 },
      });
    }
    try {
      const reports = [...groups.values()].sort((left, right) => left.supplier.code.localeCompare(right.supplier.code));
      const documents = await apiFetch('/api/prl/documents', {
        method: 'POST',
        body: { year, month, suppliers: reports.map(({ supplier }) => supplier) },
        suppressErrorToast: true,
      });
      const pdf = await buildPrlPdf(reports.map((report) => ({
        ...report,
        ...documents[report.supplier.code],
        monthSlots,
        monthLabel: monthSlots[1].monthLabel,
        workingDays: monthSlots[1].workingDays,
        printDate: new Date().toISOString(),
      })), { logoUrl: logoPrl || logoMatra });
      pdf.save(`${buildPrlDownloadBaseName(year, month)}.pdf`);
    } catch (error) {
      showToastMessage(`Gagal menyiapkan PDF PRL: ${error.message}`);
    }
  };

  const fetchPrlImportHistory = useCallback(async () => {
    setPrlImportHistoryLoading(true);
    setPrlImportHistoryError('');
    try {
      let data;
      try {
        data = await apiFetch('/api/prl/history?limit=100', { suppressErrorToast: true });
      } catch (error) {
        if (error?.status !== 404) throw error;
        data = await apiFetch('/api/prl/imports?limit=100', { suppressErrorToast: true });
        setPrlImportHistoryError('Server ini masih menampilkan riwayat upload saja. Riwayat rilis dan forecast tersedia setelah server diperbarui.');
      }
      setPrlImportHistoryRows(Array.isArray(data) ? data : []);
    } catch (error) {
      setPrlImportHistoryRows([]);
      setPrlImportHistoryError(error?.message || 'Gagal memuat riwayat PRL.');
    } finally {
      setPrlImportHistoryLoading(false);
    }
  }, [apiFetch]);

  const parsePrlSheet = (sheet, XLSX) => {
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true });
    if (!rows.length) return [];
    const headerRowIndex = rows.findIndex((row) =>
      row.some((cell) => String(cell || '').toLowerCase().includes('uniq')),
    );
    const headerRow = headerRowIndex >= 0 ? rows[headerRowIndex] : rows[0];
    const headerMap = headerRow.reduce((acc, cell, idx) => {
      const label = String(cell || '').trim().toLowerCase();
      acc[label] = idx;
      return acc;
    }, {});

    const getIndex = (name) => headerMap[name] ?? headerMap[name.toLowerCase()];
    const uniqIndex = getIndex('uniq') ?? 0;

    const monthIndexMap = {
      jan: getIndex('jan'),
      feb: getIndex('feb'),
      mar: getIndex('mar'),
      apr: getIndex('apr'),
      may: getIndex('may'),
      jun: getIndex('jun'),
      jul: getIndex('jul'),
      aug: getIndex('aug'),
      sep: getIndex('sep'),
      oct: getIndex('oct'),
      nov: getIndex('nov'),
      dec: getIndex('dec'),
    };

    const dataRows = rows.slice(headerRowIndex >= 0 ? headerRowIndex + 1 : 1);
    return dataRows
      .map((row) => {
        const uniq = String(row[uniqIndex] || '').trim();
        if (!uniq) return null;
        return {
          uniq,
          months: {
            jan: row[monthIndexMap.jan] ?? '',
            feb: row[monthIndexMap.feb] ?? '',
            mar: row[monthIndexMap.mar] ?? '',
            apr: row[monthIndexMap.apr] ?? '',
            may: row[monthIndexMap.may] ?? '',
            jun: row[monthIndexMap.jun] ?? '',
            jul: row[monthIndexMap.jul] ?? '',
            aug: row[monthIndexMap.aug] ?? '',
            sep: row[monthIndexMap.sep] ?? '',
            oct: row[monthIndexMap.oct] ?? '',
            nov: row[monthIndexMap.nov] ?? '',
            dec: row[monthIndexMap.dec] ?? '',
          },
        };
      })
      .filter(Boolean);
  };

  const handlePrlImport = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = parsePrlSheet(sheet, XLSX);
    if (rows.length === 0) {
      showToastMessage('Import PRL gagal: tidak ada data yang valid.');
      return;
    }
    try {
      const payload = {
        year: Number(prlFilters.year) || currentYear,
        rows,
        fileName: file.name,
      };
      const result = await apiFetch('/api/prl/import', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await fetchPrlRows(prlFilters.year);
      await fetchMasterReferences();
      await fetchPrlImportHistory();
      const summary = {
        open: true,
        fileName: result.fileName || file.name,
        totalRows: result.totalRows || rows.length,
        inserted: result.inserted ?? result.saved ?? 0,
        updated: result.updated ?? 0,
        duplicate: result.duplicate ?? 0,
        skipped: result.skipped ?? 0,
        status: (Number(result.inserted || 0) + Number(result.updated || 0)) > 0 ? 'success' : 'failed',
        message: result.message || `Inserted: ${result.inserted ?? result.saved ?? 0}, Updated: ${result.updated ?? 0}, Duplicate: ${result.duplicate ?? 0}, Skipped: ${result.skipped ?? 0}.`,
      };
      if (Number(result.seasonalActivated || 0) > 0) {
        summary.message = `${summary.message} Master Item aktif seasonal: ${result.seasonalActivated}.`;
      }
      setPrlImportSummary({
        ...summary,
        detailRows: [
          ...(Array.isArray(result.duplicateRows) ? result.duplicateRows.map((row) => ({ ...row, type: 'duplicate' })) : []),
          ...(Array.isArray(result.skippedRows) ? result.skippedRows.map((row) => ({ ...row, type: 'skipped' })) : []),
        ],
      });
      showToastMessage(summary.message);
    } catch (error) {
      showToastMessage(`Import PRL gagal: ${error.message || 'Unknown error'}`);
      void fetchPrlImportHistory();
    }
    event.target.value = '';
  };

  function prlMonthLabel(monthKey) {
    const month = prlMonthKeys.find((entry) => entry.key === monthKey);
    return month ? month.label : '';
  }

    const handlePrlPeriodChange = (value) => {
      if (!value) {
        setPrlFilters({ ...prlFilters, month: '', year: String(currentYear), shortage: false });
        return;
      }
      const [yearPart, monthPart] = value.split('-');
      const monthIndex = Number(monthPart);
      const monthKey = monthKeyByIndex[monthIndex - 1] || '';
      setPrlFilters({ ...prlFilters, month: monthKey, year: yearPart });
    };

    const handlePrlModelSelection = (event) => {
      const selected = Array.from(event.target.selectedOptions).map((option) => option.value);
      setPrlFilters({ ...prlFilters, model: selected });
    };

  const handlePrlRelease = async () => {
    if (!prlFilters.month) {
      showToastMessage('Pilih bulan terlebih dahulu.');
      return;
    }
    if (prlReleaseLoading) return;
    setPrlReleaseLoading(true);
    setPrlReleaseSummary(null);
    const releaseStartedAt = Date.now();
    const releaseYear = Number(prlFilters.year) || currentYear;
    const releaseMonth = prlFilters.month;
    const releasePeriod = `${prlMonthLabel(releaseMonth)} ${releaseYear}`;
    const buildConfirmedReleaseSummary = (result) => {
      const failedRows = Array.isArray(result?.failedRows) ? result.failedRows : [];
      const released = Number(result?.newlyReleased ?? result?.updated ?? 0);
      const replaced = Number(result?.replaced || 0);
      const summaryParts = [
        `${released} item baru dirilis`,
        `${replaced} rilis lama diganti`,
        `${failedRows.length} gagal`,
      ];
      if (Number(result?.zeroQtyReleased || 0) > 0) summaryParts.push(`${result.zeroQtyReleased} qty 0`);
      const kanbanWarnings = Array.isArray(result?.kanbanWarnings) ? result.kanbanWarnings : [];
      return {
        summary: {
          open: true,
          confirmed: true,
          processing: false,
          period: releasePeriod,
          total: Number(result?.eligible || 0),
          released,
          replaced,
          failed: failedRows.length,
          zeroQtyReleased: Number(result?.zeroQtyReleased || 0),
          releasedAt: result?.releasedAt || null,
          failedRows,
          kanbanError: result?.kanbanError || '',
          kanbanWarnings,
          message: `Rilis PRL selesai: ${summaryParts.join(', ')}.`,
        },
        summaryParts,
        kanbanWarnings,
      };
    };
    const refreshAfterConfirmedRelease = async () => {
      await fetchPrlRows(releaseYear);
      await fetchMasterReferences();
      await fetchKanbanSettings({ silent: true });
    };
    try {
      const payload = {
        year: releaseYear,
        month: releaseMonth,
      };
      const result = await apiFetch('/api/prl/release', {
        method: 'POST',
        body: JSON.stringify(payload),
        suppressErrorToast: true,
        timeoutMs: 180000,
      });
      const { summary, summaryParts, kanbanWarnings } = buildConfirmedReleaseSummary(result);
      setPrlReleaseSummary(summary);
      try {
        await refreshAfterConfirmedRelease();
      } catch (refreshError) {
        showToastMessage(`Rilis berhasil, tetapi refresh data belum selesai: ${refreshError.message || 'coba muat ulang halaman'}.`);
      }
      const parts = [...summaryParts];
      if (Number(result.autoDraftReleased || 0) > 0) parts.push(`${result.autoDraftReleased} auto draft diproses`);
      if (Number(result.kanbanCalculated || 0) > 0) parts.push(`${result.kanbanCalculated} kanban dihitung ulang`);
      if (Number(result.seasonalActivated || 0) > 0) parts.push(`${result.seasonalActivated} master item aktif seasonal`);
      if (Number(result.workingDays || 0) > 0) parts.push(`${result.workingDays} hari kerja`);
      if (result.kanbanError) parts.push('sebagian kalkulasi Kanban gagal, lihat ringkasan');
      if (kanbanWarnings.length > 0) parts.push(`${kanbanWarnings.length} siklus BOM dilewati saat kalkulasi Kanban`);
      showToastMessage(
        `Rilis Kanban ${releasePeriod}: ${parts.join(', ')}.`,
      );
    } catch (error) {
      const errorMessage = error.message || 'Unknown error';
      if (error?.code === 'API_TIMEOUT') {
        let matchingHistory = null;
        try {
          const historyRows = await apiFetch('/api/prl/history?limit=20', {
            suppressErrorToast: true,
            timeoutMs: 30000,
          });
          matchingHistory = (Array.isArray(historyRows) ? historyRows : []).find((row) => {
            const createdAt = new Date(row?.created_at || row?.createdAt || 0).getTime();
            return row?.operation === 'release'
              && Number(row?.period_year ?? row?.periodYear) === releaseYear
              && String((row?.period_month ?? row?.periodMonth) || '').toLowerCase() === releaseMonth
              && Number.isFinite(createdAt)
              && createdAt >= releaseStartedAt - 5000;
          }) || null;
        } catch {
          matchingHistory = null;
        }
        const historyResult = matchingHistory?.result_summary || matchingHistory?.resultSummary || null;
        if (historyResult && ['success', 'partial'].includes(String(matchingHistory?.status || historyResult?.status || '').toLowerCase())) {
          const { summary } = buildConfirmedReleaseSummary(historyResult);
          setPrlReleaseSummary({
            ...summary,
            message: `${summary.message} Hasil dikonfirmasi dari histori server setelah koneksi menunggu terlalu lama.`,
          });
          try {
            await refreshAfterConfirmedRelease();
          } catch {
            // Status rilis sudah dikonfirmasi oleh server; kegagalan refresh tidak boleh mengubahnya menjadi gagal.
          }
          showToastMessage(`Rilis PRL ${releasePeriod} berhasil dan telah dikonfirmasi dari histori server.`);
          return;
        }
        if (matchingHistory?.status === 'failed') {
          const confirmedError = matchingHistory?.error_message || matchingHistory?.errorMessage || 'Proses rilis gagal di server.';
          setPrlReleaseSummary({
            open: true,
            confirmed: false,
            processing: false,
            period: releasePeriod,
            total: null,
            released: null,
            replaced: null,
            failed: null,
            zeroQtyReleased: 0,
            releasedAt: null,
            failedRows: [{ itemCode: 'Proses rilis', reason: confirmedError }],
            kanbanError: '',
            kanbanWarnings: [],
            message: 'Server mengonfirmasi bahwa proses rilis gagal.',
          });
          showToastMessage(`Rilis PRL gagal: ${confirmedError}.`);
          return;
        }
        setPrlReleaseSummary({
          open: true,
          confirmed: false,
          processing: true,
          period: releasePeriod,
          total: null,
          released: null,
          replaced: null,
          failed: null,
          zeroQtyReleased: 0,
          releasedAt: null,
          failedRows: [],
          kanbanError: '',
          kanbanWarnings: [],
          message: 'Waktu tunggu koneksi habis, tetapi server belum mengonfirmasi gagal. Proses mungkin masih berjalan; periksa Histori PRL sebelum mencoba ulang.',
        });
        showToastMessage(`Rilis PRL ${releasePeriod} masih menunggu konfirmasi server. Jangan ulangi rilis sebelum memeriksa histori.`);
        return;
      }
      setPrlReleaseSummary({
        open: true,
        confirmed: false,
        processing: false,
        period: releasePeriod,
        total: null,
        released: null,
        replaced: null,
        failed: null,
        zeroQtyReleased: 0,
        releasedAt: null,
        failedRows: [{ itemCode: 'Proses rilis', reason: errorMessage }],
        kanbanError: '',
        kanbanWarnings: [],
        downloadError: {
          message: errorMessage,
          status: error.status || null,
          response: error.response || null,
        },
        message: 'Server gagal mengonfirmasi proses rilis. Lihat detail penyebab di bawah.',
      });
      showToastMessage(`Gagal rilis kanban: ${errorMessage}.`);
    } finally {
      setPrlReleaseLoading(false);
      void fetchPrlImportHistory();
    }
  };

  const openKanbanShortageInPrl = (row) => {
    if (!canViewPrl) {
      showToastMessage('Anda tidak memiliki akses ke PRL.');
      return;
    }
    const today = new Date();
    const monthKey = monthKeyByIndex[today.getMonth()] || '';
    const yearValue = String(today.getFullYear());
    const itemCode = String(row?.item_code || row?.itemCode || '').trim();
    setPrlFilters((prev) => ({
      ...prev,
      search: itemCode,
      model: [],
      category: [],
      supplier: '',
      month: monthKey,
      year: yearValue,
      shortage: false,
      autoDraft: true,
    }));
    setTablePagination((prev) => ({
      ...prev,
      prl: { ...(prev.prl || defaultPagination), page: 1 },
    }));
    setMainTab('prl');
  };

  const prlCoverageData = useMemo(() => {
    const targetYear = String(prlFilters.year || currentYear);
    const months = ['jan', 'feb', 'mar'];
    return months.map((monthKey) => {
      let covered = 0;
      let shortage = 0;
      prlRows.forEach((row) => {
        if (String(row.year || '') !== targetYear) return;
        const need = Number(row.months?.[monthKey] || 0);
        if (!need) return;
        const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
        const used = Math.min(stock, need);
        covered += used;
        shortage += Math.max(0, need - stock);
      });
      return {
        period: prlMonthLabel(monthKey),
        covered,
        shortage,
      };
    });
  }, [prlRows, prlFilters.year, itemsByCode]);

  const prlShortageSummary = useMemo(() => {
    const now = new Date();
    const monthKey = monthKeyByIndex[now.getMonth()];
    const monthLabel = monthLabelByIndex[now.getMonth()];
    const targetYear = String(prlFilters.year || currentYear);
    let shortageCount = 0;
    const spark = [];
    ['jan', 'feb', 'mar'].forEach((key) => {
      let shortage = 0;
      prlRows.forEach((row) => {
        if (String(row.year || '') !== targetYear) return;
        const need = Number(row.months?.[key] || 0);
        if (!need) return;
        const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
        shortage += Math.max(0, need - stock);
      });
      spark.push({ key, value: shortage });
    });
    prlRows.forEach((row) => {
      if (String(row.year || '') !== targetYear) return;
      const need = Number(row.months?.[monthKey] || 0);
      if (!need) return;
      const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
      if (need > stock) shortageCount += 1;
    });
    return { shortageCount, monthKey, monthLabel, spark };
  }, [prlRows, prlFilters.year, itemsByCode]);

  const kanbanPipelineSummary = useMemo(() => {
    let total = kanbanRequests.length;
    let completed = 0;
    let inTransit = 0;
    kanbanRequests.forEach((row) => {
      if (['receiving', 'fifo', 'closed'].includes(row.status)) completed += 1;
      if (row.status === 'in_transit') inTransit += 1;
    });
    const percent = total ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inTransit, percent };
  }, [kanbanRequests]);

  const inventoryValueSummary = useMemo(() => {
    const totalStock = items.reduce((acc, item) => acc + Number(item.stock_qty || 0), 0);
    const currentReceived = Number(scheduleReceivedSummary.currentReceived || 0);
    const prevReceived = Number(scheduleReceivedSummary.prevReceived || 0);
    const diff = currentReceived - prevReceived;
    return { totalStock, diff };
  }, [items, scheduleReceivedSummary.currentReceived, scheduleReceivedSummary.prevReceived]);

  const productionTodaySummary = useMemo(() => {
    const target = Number(todayScheduleSummary.target || 0);
    const ready = Number(todayScheduleSummary.ready || 0);
    if (target <= 0) return { label: 'No Schedule', status: 'idle' };
    if (ready >= target) return { label: 'Schedule: Safe', status: 'safe' };
    return { label: 'Schedule: Risk', status: 'risk' };
  }, [todayScheduleSummary.target, todayScheduleSummary.ready]);

  const kanbanStatusData = useMemo(() => {
    const totals = {
      open: 0,
      ordered: 0,
      transit: 0,
      received: 0,
    };
    kanbanRequests.forEach((row) => {
      const status = row.status || 'requested';
      if (['triggered', 'requested'].includes(status)) totals.open += 1;
      else if (['approved', 'dn_created', 'scheduled'].includes(status)) totals.ordered += 1;
      else if (status === 'in_transit') totals.transit += 1;
      else if (['receiving', 'fifo', 'closed'].includes(status)) totals.received += 1;
    });
    return [
      { name: 'Open', value: totals.open, color: '#f59e0b' },
      { name: 'Ordered', value: totals.ordered, color: '#6366f1' },
      { name: 'In-Transit', value: totals.transit, color: '#0ea5e9' },
      { name: 'Received', value: totals.received, color: '#10b981' },
    ];
  }, [kanbanRequests]);

  const inventoryAgingData = useMemo(() => {
    const buckets = [
      { label: '< 30 Hari', min: 0, max: 29, color: '#22c55e' },
      { label: '30-60 Hari', min: 30, max: 59, color: '#f59e0b' },
      { label: '60-90 Hari', min: 60, max: 89, color: '#fb7185' },
      { label: '> 90 Hari', min: 90, max: 100000, color: '#ef4444' },
    ];
    const counts = buckets.map((b) => ({ label: b.label, value: 0, color: b.color }));
    fifoLots.forEach((lot) => {
      const days = Number(lot.daysInStock || 0);
      const idx = buckets.findIndex((b) => days >= b.min && days <= b.max);
      if (idx >= 0) counts[idx].value += 1;
    });
    return counts;
  }, [fifoLots]);

  const inventoryCategoryAgingData = useMemo(() => {
    const categoryMap = new Map();
    inventoryItems.forEach((item) => {
      categoryMap.set(item.kanbanId, item.category);
    });
    const categories = ['Raw Material', 'Indirect Material', 'Consumable', 'Subcon'];
    const initial = categories.map((label) => ({
      category: label,
      fresh: 0,
      slow: 0,
      dead: 0,
    }));
    const byCategory = new Map(initial.map((row) => [row.category, row]));
    fifoLots.forEach((lot) => {
      const category = categoryMap.get(lot.kanbanId) || 'Raw Material';
      const row = byCategory.get(category);
      if (!row) return;
      const days = Number(lot.daysInStock || 0);
      const qty = Number(lot.remainingQty || 0);
      if (days < 30) row.fresh += qty;
      else if (days <= 90) row.slow += qty;
      else row.dead += qty;
    });
    return Array.from(byCategory.values());
  }, [fifoLots, inventoryItems]);

  const inventoryHeatmapData = useMemo(() => {
    return fifoLots.map((lot) => {
      const stock = Number(lot.remainingQty || 0);
      const usage = Math.max(0, Number(lot.initialQty || 0) - Number(lot.remainingQty || 0));
      return { name: lot.lotNumber, stock, usage };
    });
  }, [fifoLots]);

  const inventoryHealthSummary = useMemo(() => {
    const totalStock = inventoryItems.reduce((acc, item) => acc + Number(item.onHand || 0), 0);
    const deadStock = fifoLots.reduce((acc, lot) => {
      const days = Number(lot.daysInStock || 0);
      if (days > 90) return acc + Number(lot.remainingQty || 0);
      return acc;
    }, 0);
    const receivedThis = Number(scheduleReceivedSummary.currentReceived || 0);
    const avgStock = totalStock || 1;
    const turnoverRate = Number(((receivedThis / avgStock) * 12).toFixed(1));
    return { totalStock, deadStock, turnoverRate };
  }, [inventoryItems, fifoLots, scheduleReceivedSummary.currentReceived]);

  const inventoryDetailLots = useMemo(() => {
    if (!inventoryDetailItem) return [];
    return fifoLots
      .filter((lot) => lot.kanbanId === inventoryDetailItem.kanbanId)
      .sort((a, b) => Number(a.fifoSequence || 0) - Number(b.fifoSequence || 0));
  }, [inventoryDetailItem, fifoLots]);

  const masterDataHealth = useMemo(() => {
    const total = masterItems.length || 1;
    const priceInfo = masterItems.filter((item) => Number(item.price || 0) > 0).length;
    const dimension = masterItems.filter((item) => Number(item.weight || 0) > 0 || item.model).length;
    const location = masterItems.filter((item) => item.location_id).length;
    const supplier = masterItems.filter((item) => item.vendor_id).length;
    const image = masterItems.filter((item) => item.image_url).length;
    const axes = [
      { axis: 'Price Info', value: Math.round((priceInfo / total) * 100) },
      { axis: 'Dimension/Weight', value: Math.round((dimension / total) * 100) },
      { axis: 'Location/Bin', value: Math.round((location / total) * 100) },
      { axis: 'Supplier Link', value: Math.round((supplier / total) * 100) },
      { axis: 'Image', value: Math.round((image / total) * 100) },
    ];
    const overallRaw = axes.reduce((acc, row) => acc + row.value, 0) / axes.length;
    const overall = Number(overallRaw.toFixed(1));
    const incompleteCount = masterItems.filter((item) => (
      !(Number(item.price || 0) > 0) ||
      !(Number(item.weight || 0) > 0 || item.model) ||
      !item.location_id ||
      !item.vendor_id ||
      !item.image_url
    )).length;
    return { axes, overall, incompleteCount, total };
  }, [masterItems]);

  const supplierPerformanceData = useMemo(() => {
    return [...masterVendors]
      .filter((vendor) => String(vendor.type || '').trim().toLowerCase() === 'supplier')
      .sort((a, b) => Number(a.lead_time_days || 0) - Number(b.lead_time_days || 0))
      .slice(0, 10)
      .map((vendor) => ({
        name: vendor.name,
        leadTime: Number(vendor.lead_time_days || 0),
      }));
  }, [masterVendors]);

  const prlScatterData = useMemo(() => {
    const targetYear = String(prlFilters.year || currentYear);
    return prlRows
      .filter((row) => String(row.year || '') === targetYear)
      .map((row) => {
        const need = Object.values(row.months || {}).reduce((acc, val) => acc + Number(val || 0), 0);
        const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
        return { name: row.uniq, need, stock };
      });
  }, [prlRows, prlFilters.year, itemsByCode]);

  const prlParetoData = useMemo(() => {
    if (!prlFilters.month) return [];
    const targetYear = String(prlFilters.year || currentYear);
    const monthKey = prlFilters.month;
    const shortages = prlRows
      .filter((row) => String(row.year || '') === targetYear)
      .map((row) => {
        const need = Number(row.months?.[monthKey] || 0);
        const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
        return { name: row.uniq, shortage: Math.max(0, need - stock) };
      })
      .filter((row) => row.shortage > 0)
      .sort((a, b) => b.shortage - a.shortage)
      .slice(0, 8);
    const total = shortages.reduce((acc, row) => acc + row.shortage, 0) || 1;
    let cumulative = 0;
    return shortages.map((row) => {
      cumulative += row.shortage;
      return { ...row, cumulative: Math.round((cumulative / total) * 100) };
    });
  }, [prlRows, prlFilters.month, prlFilters.year, itemsByCode]);

  const prlClusteredData = useMemo(() => {
    if (!prlFilters.month) return [];
    const targetYear = String(prlFilters.year || currentYear);
    const monthKey = prlFilters.month;
    const categories = ['Raw Material', 'Indirect Material', 'Consumable', 'Subcon'];
    return categories.map((category) => {
      let covered = 0;
      let shortage = 0;
      prlRows.forEach((row) => {
        if (String(row.year || '') !== targetYear) return;
        if (row.category !== category) return;
        const need = Number(row.months?.[monthKey] || 0);
        if (!need) return;
        const stock = Number(itemsByCode.get(row.uniq)?.stock_qty ?? 0);
        covered += Math.min(stock, need);
        shortage += Math.max(0, need - stock);
      });
      return { category, covered, shortage };
    });
  }, [prlRows, prlFilters.month, prlFilters.year, itemsByCode]);

  const fifoMethodOptions = [
    'FIFO by Lot/Batch + Received Date',
    'FIFO by Received Date',
  ];
  const qrRuleTokens = ['KANBAN_ID', 'ITEM', 'CATEGORY', 'QTY', 'AREA', 'CYCLE', 'RIT', 'TIME'];
  const dnFormatTokens = ['{PREFIX}', '{SUPPLIER_CODE}', '{SUPPLIER}', '{YY}', '{YEAR}', '{COUNTER}', '{ROMAN_MONTH}', '{MONTH}'];
  const sjSubFormatTokens = ['{YEAR}', '{YY}', '{MONTH}', '{ROMAN_MONTH}', '{COUNTER}'];
  const prlFormatTokens = ['{SUPPLIER_CODE}', '{SUPPLIER}', '{YY}', '{YEAR}', '{COUNTER}', '{ROMAN_MONTH}', '{MONTH}'];
  const kanbanRequestSupplySourceOptions = ['po_master', 'prl'];
  const configModalMeta = {
    dnFormat: { label: 'DN Format', type: 'text', helper: dnFormatTokens },
    rnFormat: { label: 'RN Format', type: 'text' },
    sjSubFormat: { label: 'SJ Subcon Format', type: 'text', helper: sjSubFormatTokens },
    prlFormat: { label: 'PRL Format', type: 'text', helper: prlFormatTokens },
    dnStatusFlow: { label: 'DN Status Flow', type: 'tags' },
    qrTextRule: { label: 'QR Text Rule', type: 'text', helper: qrRuleTokens },
    qcStatus: { label: 'QC Status', type: 'tags' },
    holdLocation: { label: 'Hold Location', type: 'text' },
    kanbanIdFormat: { label: 'Kanban ID Format', type: 'text', helper: ['{CATEGORY}', '{SUPPLIER}', '{MODEL}', '{PART_NO}', '{UNIQ}', '{SEQ}', '{TOTAL}', '{COUNTER}', '{YEAR}', '{YY}', '{MONTH}', '{ROMAN_MONTH}'] },
    requestIdFormat: { label: 'Request ID Format', type: 'text', helper: ['{ITEM_ID}', '{COUNTER}'] },
    kanbanRequestSupplySource: { label: 'Kanban Request Supply Source', type: 'select', options: kanbanRequestSupplySourceOptions },
    locationPrefixWarehouse: { label: 'Location Prefix - Warehouse', type: 'text' },
    locationPrefixProduction: { label: 'Location Prefix - Production Line', type: 'text' },
    locationPrefixWorkCenter: { label: 'Location Prefix - Work Center', type: 'text' },
    workingDays: { label: 'Working Days (JSON)', type: 'textarea' },
    raw: { label: 'FIFO Raw Material', type: 'select', options: fifoMethodOptions },
    indirect: { label: 'FIFO Indirect Material', type: 'select', options: fifoMethodOptions },
    consumable: { label: 'FIFO Consumable', type: 'select', options: fifoMethodOptions },
    subcon: { label: 'FIFO Subcon', type: 'select', options: fifoMethodOptions },
  };
  const activeConfigModal = configModalKey ? configModalMeta[configModalKey] : null;

  const masterCategoryOptions = useMemo(() => {
    if (masterCategories.length > 0) {
      return masterCategories.map((category) => category.code);
    }
    return ['Raw Material', 'Indirect Material', 'Consumable', 'Subcon'];
  }, [masterCategories]);
  const categoryNameByCode = useMemo(() => {
    const map = new Map();
    masterCategories.forEach((category) => {
      map.set(category.code, category.name);
    });
    return map;
  }, [masterCategories]);
  const categoryCodeByName = useMemo(() => {
    const map = new Map();
    masterCategories.forEach((category) => {
      const name = String(category.name || '').trim();
      if (name) map.set(name.toLowerCase(), category.code);
    });
    return map;
  }, [masterCategories]);
  const resolveMasterCategoryCode = (value, fallbackValue = '') => {
    const raw = String(value || '').trim();
    const fallback = String(fallbackValue || '').trim();
    const firstMasterCode = String(masterCategories?.[0]?.code || '').trim();
    if (!raw) return fallback || firstMasterCode || '';
    if (categoryNameByCode.has(raw)) return raw;
    const byName = categoryCodeByName.get(raw.toLowerCase());
    if (byName) return byName;
    return fallback || firstMasterCode || '';
  };
  const packingNameByCode = useMemo(() => {
    const map = new Map();
    masterPackings.forEach((packing) => {
      map.set(packing.code, packing.name);
    });
    return map;
  }, [masterPackings]);
  const vendorTypeOptions = ['Supplier', 'Subcon'];
  const warehouseTypeOptions = ['MAIN', 'VENDOR_LOCATION'];

  const bomProcessOptions = useMemo(() => {
    const set = new Set();
    [...(masterProcesses || [])]
      .sort((left, right) => {
        const leftSequence = Number(left?.sequence || 0);
        const rightSequence = Number(right?.sequence || 0);
        if (leftSequence !== rightSequence) return leftSequence - rightSequence;
        return String(left?.code || '').localeCompare(String(right?.code || ''));
      })
      .forEach((proc) => {
      const nameValue = String(proc?.name || '').trim();
      if (nameValue) set.add(nameValue);
    });
    if (set.size === 0) {
      masterItems.forEach((item) => {
        (item.processes || []).forEach((proc) => {
          const trimmed = String(proc || '').trim();
          if (trimmed) set.add(trimmed);
        });
      });
    }
    return Array.from(set);
  }, [masterItems, masterProcesses]);

  const resetMasterForms = () => {
    setPlantForm({ id: '', name: '', site: '' });
    setAreaForm({ id: '', name: '', warehouseId: '' });
    setDeliveryForm({ id: '', areaId: '', address: '' });
    setWarehouseForm({ id: '', name: '', site: '', type: 'MAIN' });
    setVendorForm({
      id: '',
      name: '',
      type: 'Supplier',
      supplyCategory: '',
      sspCustomerId: '',
      role: 'Delivery Note',
      email: '',
      leadTimeDays: '',
      dailyCapacityQty: '',
      deliverySchedule: [],
    });
    setItemMasterForm({ code: '', name: '', partNo: '', type: 'Raw Material', unit: 'PCS', typePack: '', packQty: '', orderLotSize: '', maxDeliveryPerRit: '', isSeasonal: false, suppliers: [], customers: [], modelCodes: [], weight: '', materialGrade: '', grade: '', materialForm: '', widthMm: '', thicknessMm: '', lengthMm: '', diameterMm: '', locationId: '', locationName: '', lineProduction: '', processRouting: [], itemStatus: 'active', inactiveRemarks: '', leadTimeDays: '', cycleTimeSeconds: '', imageUrl: '', imageThumbUrl: '', packingStandardPdfUrl: '', shelfLifeDays: '' });
      setItemModelEntry('');
    setLocationForm({ id: '', lineDescription: '', areaId: '', warehouseId: '', category: 'Raw Material', fifoLane: '', machineNote: '' });
    setPackingForm({ code: '', name: '' });
    setCategoryForm({ code: '', name: '' });
    setCustomerForm({ id: '', name: '', email: '', leadTimeDays: '' });
    setEditingPlantId(null);
    setEditingAreaId(null);
    setEditingDeliveryId(null);
    setEditingWarehouseId(null);
    setEditingVendorId(null);
    setMasterEditingItemCode(null);
    setEditingLocationId(null);
    setEditingPackingCode(null);
    setEditingCategoryCode(null);
    setEditingCustomerId(null);
    setModelCatalogForm({ code: '', name: '' });
    setEditingModelCode(null);
    setModelFormVisible(false);
    setProcessCatalogForm(getDefaultProcessCatalogForm());
    setEditingProcessCode(null);
    setProcessFormVisible(false);
  };

  const fetchMasterReferences = async ({ silent = false } = {}) => {
    if (!silent) setMasterLoading(true);
    setMasterError('');
    try {
      const [
        plants,
        areas,
        deliveries,
        warehouses,
        vendors,
        customers,
        categories,
        locations,
        packings,
        models,
        processes,
        relations,
        config,
      ] = await Promise.all([
        apiFetch('/api/master/plants'),
        apiFetch('/api/master/areas'),
        apiFetch('/api/master/deliveries'),
        apiFetch('/api/master/warehouses'),
        apiFetch('/api/master/vendors'),
        apiFetch('/api/master/customers'),
        apiFetch('/api/master/categories'),
        apiFetch('/api/master/locations'),
        apiFetch('/api/master/packings'),
        safeApiFetch('/api/master/models', []),
        safeApiFetch('/api/master/processes', []),
        safeApiFetch('/api/master/item-relations', { suppliers: [], customers: [] }),
        apiFetch('/api/master/config'),
      ]);
      const itemsMaster = await fetchPagedCollection('/api/master/items', { pageSize: 250 });
      setMasterPlants(plants || []);
      setMasterAreas(areas || []);
      setMasterDeliveries(deliveries || []);
      setMasterWarehouses(warehouses || []);
      setMasterVendors(vendors || []);
      setMasterCustomers(customers || []);
      setMasterItems(itemsMaster || []);
      setMasterLocations(locations || []);
     setMasterPackings(packings || []);
     setMasterCategories(categories || []);
      setMasterModels(models || []);
      setMasterProcesses(processes || []);
      const supplierMap = new Map();
      const customerMap = new Map();
      (relations?.suppliers || []).forEach((row) => {
        if (!supplierMap.has(row.item_code)) supplierMap.set(row.item_code, []);
        supplierMap.get(row.item_code).push({
          vendorId: row.vendor_id,
          vendorName: row.vendor_name || row.vendor_id,
          sharePercent: row.share_percent,
        });
      });
      (relations?.customers || []).forEach((row) => {
        if (!customerMap.has(row.item_code)) customerMap.set(row.item_code, []);
        customerMap.get(row.item_code).push({
          customerId: row.customer_id,
          customerName: row.customer_name || row.customer_id,
          sharePercent: row.share_percent,
        });
      });
      setItemSupplierMap(supplierMap);
      setItemCustomerMap(customerMap);
      const fifoMethod = config?.fifo_method || {};
      const docNumbering = config?.document_numbering || {};
      const qcStatus = Array.isArray(config?.qc_status) ? config.qc_status : [];
      setMasterConfig({
        raw: fifoMethod['Raw Material'] || masterConfig.raw,
        indirect: fifoMethod['Indirect Material'] || masterConfig.indirect,
        consumable: fifoMethod.Consumable || masterConfig.consumable,
        subcon: fifoMethod.Subcon || masterConfig.subcon,
        dnFormat: docNumbering.dnFormat || '',
        rnFormat: docNumbering.rnFormat || '',
        sjSubFormat: docNumbering.sjSubFormat || '',
        prlFormat: docNumbering.prlFormat || '',
        dnStatusFlow: Array.isArray(docNumbering.dnStatusFlow)
          ? docNumbering.dnStatusFlow.join(',')
          : masterConfig.dnStatusFlow,
        qrTextRule: docNumbering.qrTextRule || masterConfig.qrTextRule,
        qcStatus: qcStatus.length ? qcStatus.join(',') : masterConfig.qcStatus,
        holdLocation: config?.hold_location || masterConfig.holdLocation,
        workingDays: config?.working_days ? JSON.stringify(config.working_days, null, 2) : masterConfig.workingDays,
        kanbanIdFormat: config?.kanban_id_format || '',
        requestIdFormat: config?.request_id_format || '',
        kanbanRequestSupplySource: config?.kanban_request_supply_source || 'po_master',
        locationPrefixWarehouse: docNumbering.locationPrefixWarehouse || masterConfig.locationPrefixWarehouse,
        locationPrefixProduction: docNumbering.locationPrefixProduction || masterConfig.locationPrefixProduction,
        locationPrefixWorkCenter: docNumbering.locationPrefixWorkCenter || masterConfig.locationPrefixWorkCenter,
      });
      masterFetchedRef.current = true;
      masterRefreshRef.current = Date.now();
      return true;
    } catch (error) {
      masterFetchedRef.current = false;
      setMasterError(error.message || 'Gagal memuat master referensi.');
      return false;
    } finally {
      if (!silent) setMasterLoading(false);
    }
  };

  const fetchProductionAreas = useCallback(async () => {
    try {
      const areas = await apiFetch('/api/master/areas');
      setMasterAreas(Array.isArray(areas) ? areas : []);
      return true;
    } catch (error) {
      setMasterError(error.message || 'Gagal memuat area produksi.');
      return false;
    }
  }, [apiFetch]);

  const finalizeMasterSave = async (successMessage) => {
    const refreshed = await fetchMasterReferences();
    if (refreshed) {
      showToastMessage(successMessage, '', null, 'success');
      setTablePagination((prev) => ({
        ...prev,
        masterItems: { ...(prev.masterItems || { page: 1, perPage: 25 }), page: 1 },
      }));
      return true;
    }
    showToastMessage('Data tersimpan, tapi tabel master gagal dimuat ulang.', '', null, 'error');
    return false;
  };

  useEffect(() => {
    if (!canViewMaster) return;
    if (masterFetchedRef.current) return;
    fetchMasterReferences({ silent: true });
  }, [canViewMaster]);

  useEffect(() => {
    if (!canViewMaster) return;
    if (!masterTabKeys.includes(mainTab)) return;
    if (masterFetchedRef.current) return;
    fetchMasterReferences();
  }, [mainTab, masterTabKeys, canViewMaster]);

  const handleSavePlant = async () => {
    if (!plantForm.id || !plantForm.name || !plantForm.site) {
      alert('Plant ID, Name, Site wajib diisi.');
      return;
    }
    const payload = { ...plantForm };
    if (editingPlantId) {
      await apiFetch(`/api/master/plants/${editingPlantId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/plants', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, plant: false }));
    await finalizeMasterSave('Plant berhasil disimpan.');
  };

  const handleSaveArea = async () => {
    if (!areaForm.id || !areaForm.name || !areaForm.warehouseId) {
      alert('Area ID, Name, Warehouse wajib diisi.');
      return;
    }
    const payload = { ...areaForm };
    if (editingAreaId) {
      await apiFetch(`/api/master/areas/${editingAreaId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/areas', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, area: false }));
    await finalizeMasterSave('Area berhasil disimpan.');
  };

  const handleSaveDelivery = async () => {
    if (!deliveryForm.id || !deliveryForm.areaId || !deliveryForm.address) {
      alert('Delivery ID, Area, Address wajib diisi.');
      return;
    }
    const payload = { ...deliveryForm };
    if (editingDeliveryId) {
      await apiFetch(`/api/master/deliveries/${editingDeliveryId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/deliveries', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, delivery: false }));
    await finalizeMasterSave('Delivery berhasil disimpan.');
  };

  const handleSaveWarehouse = async () => {
    if (!warehouseForm.id || !warehouseForm.name || !warehouseForm.site || !warehouseForm.type) {
      alert('Warehouse ID, Name, Site, Type wajib diisi.');
      return;
    }
    const payload = { ...warehouseForm };
    if (editingWarehouseId) {
      await apiFetch(`/api/master/warehouses/${editingWarehouseId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/warehouses', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, warehouse: false }));
    await finalizeMasterSave('Warehouse berhasil disimpan.');
  };

  const parseEmailRecipientsText = (value) => {
    const seen = new Set();
    return String(value || '')
      .split(/[;,\n]+/)
      .map((email) => email.trim())
      .filter(Boolean)
      .filter((email) => {
        const key = email.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  };

  const isValidEmailRecipient = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

  const normalizeEmailRecipientsText = (value) => parseEmailRecipientsText(value).join(', ');

  const handleSaveVendor = async () => {
    if (!vendorForm.id || !vendorForm.name || !vendorForm.type || !vendorForm.role) {
      alert('Vendor ID, Name, Type wajib diisi.');
      return;
    }
    if (vendorForm.supplyCategory === 'SSP' && !vendorForm.sspCustomerId) {
      showToastMessage('Customer wajib dipilih untuk kategori SSP.', '', null, 'error');
      return;
    }
    const invalidEmails = parseEmailRecipientsText(vendorForm.email).filter((email) => !isValidEmailRecipient(email));
    if (invalidEmails.length > 0) {
      showToastMessage(`Format email supplier tidak valid: ${invalidEmails.join(', ')}`, '', null, 'warning');
      return;
    }
    const leadTimeValue = parseFloat(String(vendorForm.leadTimeDays || '').replace(',', '.'));
    const dailyCapacityValue = parseFloat(String(vendorForm.dailyCapacityQty || '').replace(',', '.'));
    const scheduleRows = normalizeDeliveryScheduleRows(vendorForm.deliverySchedule || []);
    const firstSchedule = scheduleRows[0] || {};
    const cycleValue = String(firstSchedule.cycle || '').trim() || null;
    const ritValue = String(firstSchedule.rit || '').trim() || null;
    const deliveryTimeValue = String(firstSchedule.time || '').trim() || null;
    const payload = {
      ...vendorForm,
      email: normalizeEmailRecipientsText(vendorForm.email),
      leadTimeDays: Number.isFinite(leadTimeValue) ? Math.max(0, Math.round(leadTimeValue)) : 0,
      dailyCapacityQty: Number.isFinite(dailyCapacityValue) ? Math.max(0, dailyCapacityValue) : 0,
      deliverySchedule: scheduleRows,
      cycle: cycleValue,
      rit: ritValue,
      deliveryTime: deliveryTimeValue,
    };
    if (editingVendorId) {
      await apiFetch(`/api/master/vendors/${encodeURIComponent(editingVendorId)}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/vendors', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, vendor: false }));
    await finalizeMasterSave('Vendor berhasil disimpan.');
  };

  const isProductionOutputItemCategory = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return false;
    const matched = (masterCategories || []).find((category) => (
      String(category.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(category.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    const text = [raw, matched?.code || '', matched?.name || ''].join(' ').toLowerCase();
    const compact = text.replace(/[^a-z0-9]+/g, '');
    return (
      compact === 'fg'
      || compact === 'sa'
      || compact === 'cp'
      || compact.includes('finishedgood')
      || compact.includes('finishgood')
      || compact.includes('finishgoods')
      || compact.includes('childpart')
      || compact.includes('assembly')
      || compact.includes('assy')
      || compact.includes('subassy')
      || compact.includes('subassembly')
    );
  };

  const isCustomerSuppliedItemCategory = (value) => {
    const compact = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    return ['ssp', 'issp', 'suppliedsupplypart', 'indirectssp', 'customersuppliedmaterial'].includes(compact);
  };

  const isMaterialSpecificationCategory = (value) => {
    const raw = String(value || '').trim();
    const matched = (masterCategories || []).find((category) => (
      String(category.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(category.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    return [raw, matched?.code, matched?.name].some((candidate) => {
      const compact = String(candidate || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
      return ['rm', 'raw', 'rawmaterial', 'indirect', 'indirectmaterial', 'im', 'ssp', 'issp', 'suppliedsupplypart', 'indirectssp', 'customersuppliedmaterial'].includes(compact);
    });
  };

  const handleSaveItemMaster = async () => {
    if (!itemMasterForm.code || !itemMasterForm.name || !itemMasterForm.type || !itemMasterForm.unit) {
      alert('UNIQ, Nama, Category, Unit wajib diisi.');
      return;
    }
    const isProductionOutputItem = isProductionOutputItemCategory(itemMasterForm.type);
    const isCustomerSuppliedItem = isCustomerSuppliedItemCategory(itemMasterForm.type);
    const usesMaterialSpecification = isMaterialSpecificationCategory(itemMasterForm.type);
    const materialFormValue = usesMaterialSpecification ? String(itemMasterForm.materialForm || '').trim() : '';
    const materialFormKey = materialFormValue.toLowerCase();
    const isCustomerOwnedItem = isProductionOutputItem || isCustomerSuppliedItem;
    const normalizedSuppliers = isCustomerOwnedItem ? [] : (itemMasterForm.suppliers || []);
    const normalizedCustomers = isCustomerOwnedItem ? (itemMasterForm.customers || []) : [];
    const supplierShareTotal = normalizedSuppliers.reduce((acc, row) => acc + Number(row.sharePercent || 0), 0);
    const customerShareTotal = normalizedCustomers.reduce((acc, row) => acc + Number(row.sharePercent || 0), 0);
    if (supplierShareTotal > 100) {
      alert('Total share supplier melebihi 100%.');
      return;
    }
    if (customerShareTotal > 100) {
      alert('Total share customer melebihi 100%.');
      return;
    }
    const shelfLifeValue = parseFloat(String(itemMasterForm.shelfLifeDays || '').replace(',', '.'));
    const packQtyValue = parseFloat(String(itemMasterForm.packQty || '').replace(',', '.'));
    const orderLotValue = parseFloat(String(itemMasterForm.orderLotSize || '').replace(',', '.'));
    const maxDeliveryValue = parseFloat(String(itemMasterForm.maxDeliveryPerRit || '').replace(',', '.'));
    const isMultipleOfPack = (value, pack) => {
      if (!Number.isFinite(value) || !Number.isFinite(pack) || pack <= 0) return false;
      const ratio = value / pack;
      return Math.abs(ratio - Math.round(ratio)) < 1e-6;
    };
    if (!isCustomerSuppliedItem && (!Number.isFinite(orderLotValue) || orderLotValue <= 0)) {
      alert('Order Lot Size wajib diisi dan > 0.');
      return;
    }
    if (!isCustomerSuppliedItem && (!Number.isFinite(maxDeliveryValue) || maxDeliveryValue <= 0)) {
      alert('Max Delivery / RIT wajib diisi dan > 0.');
      return;
    }
    if (!Number.isFinite(packQtyValue) || packQtyValue <= 0) {
      alert('SNP / Pack Qty wajib diisi untuk Order Lot Size dan Max Delivery / RIT.');
      return;
    }
    if (!isCustomerSuppliedItem && !isMultipleOfPack(orderLotValue, packQtyValue)) {
      alert('Order Lot Size harus kelipatan SNP / Pack Qty.');
      return;
    }
    if (!isCustomerSuppliedItem && !isMultipleOfPack(maxDeliveryValue, packQtyValue)) {
      alert('Max Delivery / RIT harus kelipatan SNP / Pack Qty.');
      return;
    }
    const selectedWarehouse = masterWarehousesById.get(String(itemMasterForm.locationId || '').trim()) || null;
    const locationNameValue = String(itemMasterForm.locationName || '').trim()
      || getMasterWarehouseLabel(selectedWarehouse)
      || String(selectedWarehouse?.id || '').trim();
    const normalizedProcessRouting = normalizeItemProcessRouting(
      itemMasterForm.processRouting || [],
      itemMasterForm.lineProduction || '',
      itemMasterForm.cycleTimeSeconds || '',
    );
    const processFlowValue = normalizedProcessRouting.map((step) => String(step.code || '').trim()).filter(Boolean);
    const derivedCycleTimeSeconds = normalizedProcessRouting.reduce((sum, step) => sum + Number(step.standardTime || 0), 0);
    const lineProductionValue = String(itemMasterForm.lineProduction || '').trim()
      || String(normalizedProcessRouting[0]?.workCenter || '').trim()
      || String(normalizedProcessRouting[0]?.code || '').trim();
    const cycleTimeSecondsValue = normalizedProcessRouting.length > 0
      ? derivedCycleTimeSeconds
      : Number(itemMasterForm.cycleTimeSeconds || 0);
    const itemStatusValue = normalizeItemActiveStatus(itemMasterForm.itemStatus ?? itemMasterForm.item_status);
    const { vendorId, ...itemMasterPayload } = itemMasterForm;
    const payload = {
      ...itemMasterPayload,
      model: joinModelCodes(itemMasterForm.modelCodes || []),
      locationName: locationNameValue,
      lineProduction: lineProductionValue || null,
      shelfLifeDays: Number.isFinite(shelfLifeValue) ? Math.max(0, Math.round(shelfLifeValue)) : 0,
      shelfLifeMonths: null,
      isSeasonal: !!itemMasterForm.isSeasonal,
      packQty: Number.isFinite(packQtyValue) ? Math.max(0, packQtyValue) : 0,
      orderLotSize: isCustomerSuppliedItem ? 0 : (Number.isFinite(orderLotValue) ? Math.max(0, orderLotValue) : 0),
      maxDeliveryPerRit: isCustomerSuppliedItem ? 0 : (Number.isFinite(maxDeliveryValue) ? Math.max(0, maxDeliveryValue) : 0),
      cycleTimeSeconds: Number.isFinite(cycleTimeSecondsValue) ? Math.max(0, cycleTimeSecondsValue) : 0,
      processFlow: processFlowValue,
      processRouting: normalizedProcessRouting,
      itemStatus: itemStatusValue,
      inactiveRemarks: itemStatusValue === 'inactive' ? String(itemMasterForm.inactiveRemarks || itemMasterForm.inactive_remarks || '').trim() : '',
      materialGrade: usesMaterialSpecification ? String(itemMasterForm.materialGrade || '').trim() : '',
      grade: usesMaterialSpecification ? String(itemMasterForm.grade || '').trim() : '',
      materialForm: materialFormValue,
      widthMm: usesMaterialSpecification && ['plate', 'coil'].includes(materialFormKey) ? itemMasterForm.widthMm : null,
      thicknessMm: usesMaterialSpecification && ['plate', 'coil', 'pipe'].includes(materialFormKey) ? itemMasterForm.thicknessMm : null,
      lengthMm: usesMaterialSpecification && ['pipe', 'wire'].includes(materialFormKey) ? itemMasterForm.lengthMm : null,
      diameterMm: usesMaterialSpecification && ['pipe', 'wire'].includes(materialFormKey) ? itemMasterForm.diameterMm : null,
      suppliers: normalizedSuppliers,
      customers: normalizedCustomers,
    };
    if (masterEditingItemCode) {
      await apiFetch(`/api/master/items/${masterEditingItemCode}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/items', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, item: false }));
      await finalizeMasterSave('Item master berhasil disimpan.');
    };

    const addModelCodeToItemForm = (value) => {
      const trimmed = String(value || '').trim();
      if (!trimmed) return;
      if (!masterModelCodeSet.has(trimmed)) {
        showToastMessage('Model harus dipilih dari master ref model.', '', null, 'error');
        return;
      }
      setItemMasterForm((prev) => {
        const existing = prev.modelCodes || [];
        if (existing.includes(trimmed)) return prev;
        return { ...prev, modelCodes: [...existing, trimmed] };
      });
      setItemModelEntry('');
    };

    const removeModelCodeFromItemForm = (code) => {
      setItemMasterForm((prev) => ({
        ...prev,
        modelCodes: (prev.modelCodes || []).filter((value) => value !== code),
      }));
    };

  const handleSaveLocation = async () => {
    if (!locationForm.id || !locationForm.lineDescription || (!locationForm.areaId && !locationForm.warehouseId)) {
      alert('Kode Lokasi, Tipe Lokasi, dan Area wajib diisi.');
      return;
    }
    const isProcessType = /production\s*line|work\s*center/i.test(String(locationForm.lineDescription || ''));
    if (isProcessType && !String(locationForm.fifoLane || '').trim()) {
      alert('Process Name wajib diisi untuk Production Line / Work Center.');
      return;
    }
    const resolvedCategory = locationForm.category
      || masterCategories?.[0]?.code
      || masterCategoryOptions?.[0]
      || 'Raw Material';
    const payload = {
      ...locationForm,
      category: resolvedCategory,
      machineNote: isProcessType ? locationForm.machineNote : '',
    };
    if (editingLocationId) {
      await apiFetch(`/api/master/locations/${editingLocationId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/locations', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, location: false }));
    await finalizeMasterSave('Location berhasil disimpan.');
  };

  const handleSavePacking = async () => {
    if (!packingForm.code || !packingForm.name) {
      alert('Code dan Name wajib diisi.');
      return;
    }
    const path = editingPackingCode ? `/api/master/packings/${encodeURIComponent(editingPackingCode)}` : '/api/master/packings';
    try {
      await apiFetch(path, {
        method: editingPackingCode ? 'PUT' : 'POST',
        body: JSON.stringify(packingForm),
      });
    } catch (error) {
      showToastMessage(error.message || 'Packing gagal disimpan.', '', null, 'error');
      return;
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, packing: false }));
    await finalizeMasterSave('Packing berhasil disimpan.');
  };

  const handleSaveCategory = async () => {
    if (!categoryForm.code || !categoryForm.name) {
      alert('Code dan Name wajib diisi.');
      return;
    }
    const payload = { ...categoryForm };
    if (editingCategoryCode) {
      await apiFetch(`/api/master/categories/${editingCategoryCode}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/categories', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, category: false }));
    await finalizeMasterSave('Category berhasil disimpan.');
  };

  const handleSaveModel = async () => {
    if (!modelCatalogForm.code || !modelCatalogForm.name) {
      alert('Code dan Name model wajib diisi.');
      return;
    }
    const payload = { code: modelCatalogForm.code.trim(), name: modelCatalogForm.name.trim() };
    if (editingModelCode) {
      await apiFetch(`/api/master/models/${editingModelCode}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/models', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setModelFormVisible(false);
    const refreshed = await finalizeMasterSave('Model berhasil disimpan.');
    if (!refreshed) return null;
    return payload;
  };

  const handleEditModel = (model) => {
    setModelCatalogForm({ code: model.code, name: model.name });
    setEditingModelCode(model.code);
    setModelFormVisible(true);
  };

  const handleDeleteModel = async (code) => {
    if (!confirm('Hapus model ini?')) return;
    await apiFetch(`/api/master/models/${code}`, { method: 'DELETE' });
    await fetchMasterReferences();
  };

  const handleSaveProcess = async () => {
    if (!processCatalogForm.code || !processCatalogForm.name || !processCatalogForm.processType) {
      alert('Code, Name, dan Process Type wajib diisi.');
      return;
    }
    const normalizeProcessType = (value) => {
      const raw = String(value || '').trim();
      if (!raw) return '';
      if (raw.toLowerCase() === 'subcon') return 'Subcon';
      return raw;
    };
    const standardTimeValue = parseFloat(String(processCatalogForm.standardTime || '').replace(',', '.'));
    const normalizeProcessWorkCenter = (value) => {
      const raw = String(value || '').trim();
      if (!raw) return '';
      const lowered = raw.toLowerCase();
      const match = (masterLocations || []).find((location) => {
        const locationId = String(location.id || '').trim();
        const locationType = String(location.line_description || location.lineDescription || '').trim();
        const fifoLane = String(location.fifo_lane || location.fifoLane || '').trim();
        const aliases = [
          locationId,
          locationType,
          fifoLane,
          `${locationId} - ${locationType}`,
          `${locationId} ? ${locationType}`,
          `${locationId} ? ${locationType}${fifoLane ? ` ? ${fifoLane}` : ''}`,
        ].filter(Boolean);
        return aliases.some((alias) => String(alias).trim().toLowerCase() === lowered);
      });
      return match ? String(match.id || '').trim() : '';
    };
    const normalizedWorkCenter = normalizeProcessWorkCenter(processCatalogForm.workCenter);
    if (!normalizedWorkCenter) {
      alert('Work Center / Production Line harus dipilih dari master ref.');
      return;
    }
    const payload = {
      code: processCatalogForm.code.trim(),
      name: processCatalogForm.name.trim(),
      processType: normalizeProcessType(processCatalogForm.processType),
      appliesToLevel: processCatalogForm.appliesToLevel || 'All',
      workCenter: normalizedWorkCenter,
      sequence: Number.parseInt(String(processCatalogForm.sequence || '').trim(), 10) || 0,
      standardTime: Number.isFinite(standardTimeValue) ? Math.max(0, standardTimeValue) : 0,
    };
    try {
      let savedProcess = null;
      if (editingProcessCode) {
        savedProcess = await apiFetch(`/api/master/processes/${editingProcessCode}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        savedProcess = await apiFetch('/api/master/processes', { method: 'POST', body: JSON.stringify(payload) });
      }
      const nextProcess = savedProcess || {
        code: payload.code,
        name: payload.name,
        process_type: payload.processType,
        applies_to_level: payload.appliesToLevel,
        work_center: payload.workCenter,
        sequence: payload.sequence,
        standard_time: payload.standardTime,
      };
      setMasterProcesses((prev) => {
        const referenceCode = String(editingProcessCode || payload.code || '').trim();
        const resultCode = String(nextProcess.code || payload.code || referenceCode || '').trim();
        const next = (prev || []).filter((process) => {
          const processCode = String(process.code || '').trim();
          return processCode !== referenceCode && processCode !== resultCode;
        });
        return [...next, nextProcess];
      });
      resetMasterForms();
      setProcessFormVisible(false);
      await finalizeMasterSave('Process berhasil disimpan.');
    } catch (error) {
      showToastMessage(error.message || 'Gagal menyimpan process.', '', null, 'error');
    }
  };

  const handleEditProcess = (process) => {
    const resolveProcessWorkCenterValue = (value) => {
      const raw = String(value || '').trim();
      if (!raw) return '';
      const lowered = raw.toLowerCase();
      const match = (masterLocations || []).find((location) => {
        const locationId = String(location.id || '').trim();
        const locationType = String(location.line_description || location.lineDescription || '').trim();
        const fifoLane = String(location.fifo_lane || location.fifoLane || '').trim();
        const aliases = [
          locationId,
          locationType,
          fifoLane,
          `${locationId} - ${locationType}`,
          `${locationId} ? ${locationType}`,
          `${locationId} ? ${locationType}${fifoLane ? ` ? ${fifoLane}` : ''}`,
        ].filter(Boolean);
        return aliases.some((alias) => String(alias).trim().toLowerCase() === lowered);
      });
      return match ? String(match.id || '').trim() : raw;
    };
    setProcessCatalogForm({
      code: process.code || '',
      name: process.name || '',
      processType: process.process_type || process.processType || process.name || '',
      appliesToLevel: process.applies_to_level || process.appliesToLevel || 'All',
      workCenter: resolveProcessWorkCenterValue(process.work_center || process.workCenter || ''),
      sequence: String(process.sequence ?? ''),
      standardTime: String(process.standard_time ?? process.standardTime ?? ''),
    });
    setEditingProcessCode(process.code);
    setProcessFormVisible(true);
  };

  const handleDeleteProcess = async (code) => {
    if (!confirm('Hapus process ini?')) return;
    await apiFetch(`/api/master/processes/${code}`, { method: 'DELETE' });
    await fetchMasterReferences();
  };

  const handleSaveCustomer = async () => {
    if (!customerForm.id || !customerForm.name) {
      alert('Customer ID dan Name wajib diisi.');
      return;
    }
    const leadTimeValue = parseFloat(String(customerForm.leadTimeDays || '').replace(',', '.'));
    const payload = {
      ...customerForm,
      leadTimeDays: Number.isFinite(leadTimeValue) ? Math.max(0, Math.round(leadTimeValue)) : 0,
    };
    if (editingCustomerId) {
      await apiFetch(`/api/master/customers/${editingCustomerId}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await apiFetch('/api/master/customers', { method: 'POST', body: JSON.stringify(payload) });
    }
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, customer: false }));
    await finalizeMasterSave('Customer berhasil disimpan.');
  };

  const handleSaveConfig = async (override = null) => {
    const nextConfig = override ? { ...masterConfig, ...override } : masterConfig;
    if (override) {
      setMasterConfig(nextConfig);
    }
    let workingDaysPayload = {};
    if (nextConfig.workingDays) {
      const parsedWorkingDays = parseWorkingDaysInput(nextConfig.workingDays);
      if (!parsedWorkingDays) {
        alert('Format Working Days harus JSON atau list sederhana (contoh: JAN=22, FEB=20).');
        return;
      }
      workingDaysPayload = parsedWorkingDays;
    }
    const payload = {
      fifoMethod: {
        'Raw Material': nextConfig.raw,
        'Indirect Material': nextConfig.indirect,
        Consumable: nextConfig.consumable,
        Subcon: nextConfig.subcon,
      },
      documentNumbering: {
        dnFormat: nextConfig.dnFormat,
        rnFormat: nextConfig.rnFormat,
        sjSubFormat: nextConfig.sjSubFormat,
        prlFormat: nextConfig.prlFormat,
        dnStatusFlow: nextConfig.dnStatusFlow.split(',').map((val) => val.trim()).filter(Boolean),
        qrTextRule: standardKanbanQrRule,
        locationPrefixWarehouse: String(nextConfig.locationPrefixWarehouse || '').trim(),
        locationPrefixProduction: String(nextConfig.locationPrefixProduction || '').trim(),
        locationPrefixWorkCenter: String(nextConfig.locationPrefixWorkCenter || '').trim(),
      },
      qcStatus: nextConfig.qcStatus.split(',').map((val) => val.trim()).filter(Boolean),
      holdLocation: nextConfig.holdLocation,
      workingDays: workingDaysPayload,
      kanbanIdFormat: nextConfig.kanbanIdFormat,
      requestIdFormat: nextConfig.requestIdFormat,
      kanbanRequestSupplySource: nextConfig.kanbanRequestSupplySource || 'po_master',
    };
    await apiFetch('/api/master/config', { method: 'PUT', body: JSON.stringify(payload) });
    await finalizeMasterSave('Konfigurasi master berhasil disimpan.');
  };

  const openConfigModal = (key) => {
    const baseValue = key === 'qrTextRule'
      ? standardKanbanQrRule
      : masterConfig[key] ?? '';
    if (key === 'qcStatus' || key === 'dnStatusFlow') {
      setConfigModalValue(
        String(baseValue)
          .split(',')
          .map((val) => val.trim())
          .filter(Boolean)
      );
    } else {
      setConfigModalValue(baseValue);
    }
    setConfigModalDraft('');
    setConfigModalKey(key);
  };

  const closeConfigModal = () => {
    setConfigModalKey(null);
    setConfigModalValue('');
    setConfigModalDraft('');
  };

  const appendConfigToken = (token) => {
    const base = String(configModalValue || '');
    if (configModalKey === 'qrTextRule') {
      const separator = base.includes(',') ? ',' : '|';
      const next = base ? `${base}${separator}${token}` : token;
      setConfigModalValue(next);
      return;
    }
    const next = base ? `${base}${token}` : token;
    setConfigModalValue(next);
  };

  const handleDeleteMaster = async (path) => {
    if (!window.confirm('Hapus data ini?')) return;
    try {
      await apiFetch(path, { method: 'DELETE' });
      await fetchMasterReferences();
      showToastMessage('Data berhasil dihapus.', '', null, 'success');
    } catch (error) {
      showToastMessage(error.message || 'Data tidak bisa dihapus.', '', null, 'error');
    }
  };

  const handleApproveKanban = async (row) => {
    try {
      const approved = await apiFetch(`/api/kanban/requests/${row.id}/approve`, { method: 'POST' });
      showToastMessage(`Request ${getRequestIdLabel(row)} di-approve.`, '', null, 'success');
      await fetchKanbanRequests();
      return {
        ok: true,
        action: 'approve',
        result: { approved: [approved || row], skipped: [] },
        selectedRows: [row],
      };
    } catch (error) {
      return {
        ok: false,
        action: 'approve',
        error: error.message || 'Gagal approve.',
        result: {
          skipped: [{
            id: row?.id,
            itemCode: row?.item_code,
            requestQty: Number(row?.request_qty || 0),
            reason: error.response?.code || error.code || 'approve_failed',
            error: error.message || 'Gagal approve.',
            details: error.response?.details || error.details || null,
          }],
        },
        selectedRows: [row],
        status: error.status || null,
      };
    }
  };

  const handleBatchApproveKanban = async () => {
    if (selectedRequestIds.length === 0) {
      showToastMessage('Pilih minimal 1 request.', '', null, 'warning');
      return { ok: false, action: 'approve', error: 'Pilih minimal 1 request.' };
    }
    const selectedRows = selectedRequestIds
      .map((id) => kanbanRequests.find((reqRow) => reqRow.id === id))
      .filter(Boolean);
    const eligibleIds = selectedRequestIds.filter((id) => {
      const row = kanbanRequests.find((reqRow) => reqRow.id === id);
      if (!row) return false;
      const statusKey = String(row?.status || '').trim().toLowerCase();
      return ['triggered', 'requested'].includes(statusKey) && !row?.dn_id;
    });
    const localSkipped = selectedRows
      .filter((row) => !eligibleIds.includes(row.id))
      .map((row) => ({
        id: row.id,
        itemCode: row.item_code,
        requestQty: Number(row.request_qty || 0),
        reason: row?.dn_id ? 'dn_linked' : 'status',
        status: row.status,
        dnId: row.dn_id || null,
      }));
    if (eligibleIds.length === 0) {
      const message = `Tidak ada request yang valid untuk di-approve.
Kemungkinan status masih ${getKanbanRequestStatusLabel(selectedRows[0]) || 'Pending'}, sudah punya DN, atau belum masuk antrian approve.
${describeKanbanSelectionIssues(selectedRows, { mode: 'approve' })}`;
      showToastMessage(message, '', null, 'warning');
      return { ok: false, action: 'approve', error: message, result: { skipped: localSkipped }, selectedRows };
    }
    if (eligibleIds.length !== selectedRequestIds.length) {
      showToastMessage(`Sebagian request di-skip karena status tidak valid atau sudah punya DN.
${describeKanbanSelectionIssues(selectedRows, { mode: 'approve' })}`);
    }
    try {
      const result = await apiFetch('/api/kanban/requests/batch-approve', {
        method: 'POST',
        body: JSON.stringify({ requestIds: eligibleIds }),
      });
      const resultPayload = result || {};
      resultPayload.skipped = [...localSkipped, ...(Array.isArray(resultPayload?.skipped) ? resultPayload.skipped : [])];
      setSelectedRequestIds([]);
      const approvedCount = Array.isArray(resultPayload?.approved) ? resultPayload.approved.length : eligibleIds.length;
      const skippedCount = Array.isArray(resultPayload?.skipped) ? resultPayload.skipped.length : 0;
      showToastMessage(`Batch approve selesai untuk ${approvedCount} request.${skippedCount ? ` (${skippedCount} di-skip)` : ''}`);
      await fetchKanbanRequests();
      return { ok: true, action: 'approve', result: resultPayload, selectedRows };
    } catch (error) {
      const errorResult = error.response ? { ...error.response } : {};
      errorResult.skipped = [...localSkipped, ...(Array.isArray(errorResult.skipped) ? errorResult.skipped : [])];
      return {
        ok: false,
        action: 'approve',
        error: error.message || 'Gagal batch approve.',
        result: errorResult,
        selectedRows,
        status: error.status || null,
      };
    }
  };

  const handleApproveAndCreateDn = async (row) => {
    const masterItem = masterItemsByCode.get(row.item_code);
    const supplierMeta = resolveItemPrimarySupplier(row.item_code, masterItem);
    const supplier = supplierMeta.supplierCode || supplierMeta.supplierName || '';
    if (!supplier) {
      showToastMessage('Supplier belum ada di Master Item. Silakan isi supplier di Master Referensi.', '', null, 'warning');
      openDnModal(row);
      return {
        ok: false,
        action: 'approve-dn',
        error: 'Supplier belum ada di Master Item.',
        result: { skipped: [{ id: row?.id, itemCode: row?.item_code, requestQty: Number(row?.request_qty || 0), reason: 'missing_supplier' }] },
        selectedRows: [row],
      };
    }
    const vendorMatch = masterVendors.find(
      (vendor) => String(vendor.id).toLowerCase() === String(supplier).toLowerCase()
        || String(vendor.name).toLowerCase() === String(supplier).toLowerCase()
    );
    if (vendorMatch && vendorMatch.role && vendorMatch.role !== 'Delivery Note') {
      const message = `Vendor ${vendorMatch.name} tidak berperan sebagai Delivery Note.`;
      showToastMessage(message, '', null, 'warning');
      return {
        ok: false,
        action: 'approve-dn',
        error: message,
        result: { skipped: [{ id: row?.id, itemCode: row?.item_code, requestQty: Number(row?.request_qty || 0), reason: 'invalid_role' }] },
        selectedRows: [row],
      };
    }
    const plannedDate = new Date().toISOString().slice(0, 10);
    const ok = window.confirm(`Approve ${getRequestIdLabel(row)} dan buat DN untuk supplier ${supplier}?`);
    if (!ok) return { ok: false, action: 'approve-dn', error: 'Dibatalkan.', selectedRows: [row] };
    try {
      const dn = await apiFetch(`/api/kanban/requests/${row.id}/approve-dn`, {
        method: 'POST',
        body: JSON.stringify({
          dnNumber: null,
          supplier,
          plannedDate,
        }),
      });
      showToastMessage(`Approved & DN dibuat untuk ${supplier}.`);
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
      return {
        ok: true,
        action: 'approve-dn',
        result: {
          dns: dn ? [dn] : [],
          dnRequestLinks: [{
            dnId: dn?.id || null,
            dnNumber: dn?.dn_number || null,
            supplier,
            requestIds: [row.id],
            itemCodes: [row.item_code],
            requestCount: 1,
          }],
          skipped: [],
          approvedIds: ['triggered', 'requested'].includes(String(row?.status || '').trim().toLowerCase()) ? [row.id] : [],
        },
        selectedRows: [row],
      };
    } catch (error) {
      return {
        ok: false,
        action: 'approve-dn',
        error: error.message || 'Gagal approve/DN.',
        result: {
          skipped: [{
            id: row?.id,
            itemCode: row?.item_code,
            requestQty: Number(row?.request_qty || 0),
            supplier,
            reason: error.response?.code || error.code || 'approve_dn_failed',
            error: error.message || 'Gagal approve/DN.',
            details: error.response?.details || error.details || null,
          }],
        },
        selectedRows: [row],
        status: error.status || null,
      };
    }
  };

  const handleRejectKanban = async (row) => {
    try {
      await apiFetch(`/api/kanban/requests/${row.id}/reject`, { method: 'POST' });
      await fetchKanbanRequests();
    } catch (error) {
      alert(`Gagal reject: ${error.message || 'Unknown error'}`);
    }
  };

  const handleDeleteKanbanRequest = async (row) => {
    if (!window.confirm(`Hapus request ${getRequestIdLabel(row)}?`)) return;
    try {
      await apiFetch(`/api/kanban/requests/${row.id}`, { method: 'DELETE' });
      await fetchKanbanRequests();
    } catch (error) {
      alert(`Gagal hapus request: ${error.message || 'Unknown error'}`);
    }
  };

  const buildManualRequestRow = (source = manualRequestForm) => {
    const triggerType = String(source?.triggerType || 'manual').trim() || 'manual';
    const kanbanId = String(source?.kanbanId || '').trim();
    const itemCode = String(source?.itemCode || resolveKanbanItemCode(kanbanId) || '').trim();
    const onHandValue = Number(String(source?.onHand ?? '').replace(',', '.'));
    const rawQty = Number(String(source?.requestQty ?? '').replace(',', '.'));
    if (!itemCode || !Number.isFinite(onHandValue) || onHandValue < 0 || !Number.isFinite(rawQty) || rawQty <= 0) {
      return null;
    }
    const normalizedQty = normalizeQtyByNsp(rawQty, itemCode);
    return {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      kanbanId,
      itemCode,
      itemName: masterItemsByCode.get(itemCode)?.name || '',
      triggerType,
      onHand: String(Math.max(0, onHandValue)),
      requestQty: String(source?.requestQty ?? rawQty),
      normalizedQty,
    };
  };

  const getManualRequestDraft = (source = manualRequestForm) => buildManualRequestRow(source);

  const clearManualRequestDraft = () => {
    setManualRequestForm({
      kanbanId: '',
      itemCode: '',
      triggerType: 'manual',
      onHand: '',
      requestQty: '',
    });
  };

  const closeManualRequestModal = () => {
    setShowManualRequestModal(false);
    setManualRequestQueue([]);
    clearManualRequestDraft();
  };

  const queueManualRequestFromForm = () => {
    const draft = getManualRequestDraft();
    if (!draft) {
      alert('Item, on hand, dan quantity wajib diisi dan quantity harus lebih dari 0.');
      return;
    }
    setManualRequestQueue((prev) => {
      if (prev.some((row) => row.itemCode === draft.itemCode && row.kanbanId === draft.kanbanId && row.triggerType === draft.triggerType)) {
        alert(`Item ${draft.itemCode} sudah ada di daftar.`);
        return prev;
      }
      return [...prev, draft];
    });
    clearManualRequestDraft();
  };

  const updateManualRequestQueueRow = (rowId, patch = {}) => {
    setManualRequestQueue((prev) => prev.map((row) => {
      if (row.id !== rowId) return row;
      const next = { ...row, ...patch };
      const rebuilt = buildManualRequestRow(next);
      if (!rebuilt) {
        return next;
      }
      return {
        ...next,
        itemCode: rebuilt.itemCode,
        itemName: rebuilt.itemName,
        normalizedQty: rebuilt.normalizedQty,
      };
    }));
  };

  const handleManualRequest = async (e) => {
    e.preventDefault();
    const queuedRows = [];
    const invalidQueueRows = [];
    manualRequestQueue.forEach((row) => {
      const normalized = buildManualRequestRow(row);
      if (normalized) {
        queuedRows.push(normalized);
      } else {
        invalidQueueRows.push(row);
      }
    });
    if (invalidQueueRows.length > 0) {
      alert('Ada item di daftar dengan qty kosong atau tidak valid. Perbaiki dulu sebelum simpan.');
      return;
    }
    const draft = getManualRequestDraft();
    const requestRows = draft ? [...queuedRows, draft] : queuedRows;
    if (requestRows.length === 0) {
      alert('Tambahkan minimal 1 item request.');
      return;
    }

    const failures = [];
    let successCount = 0;
    const totalRows = requestRows.length;

    try {
      for (const row of requestRows) {
        try {
          await apiFetch('/api/kanban/requests', {
            method: 'POST',
            body: JSON.stringify({
              itemCode: row.itemCode,
              requestQty: row.normalizedQty,
              triggerType: row.triggerType || 'manual',
              kanbanId: row.kanbanId || null,
              notes: [row.kanbanId ? `kanban: ${row.kanbanId}` : '', `onHand:${row.onHand}`].filter(Boolean).join(' | '),
            }),
          });
          successCount += 1;
        } catch (error) {
          failures.push({
            ...row,
            errorMessage: error.message || 'Unknown error',
          });
        }
      }

      if (failures.length > 0) {
        setManualRequestQueue(failures);
        setManualRequestForm({
          kanbanId: '',
          itemCode: '',
          triggerType: 'manual',
          onHand: '',
          requestQty: '',
        });
        showToastMessage(
          `${successCount} dari ${totalRows} request berhasil disimpan.`,
          '',
          null,
          successCount > 0 ? 'warning' : 'error',
        );
        alert(
          [
            'Sebagian request gagal disimpan:',
            ...failures.map((row) => `- ${row.itemCode}: ${row.errorMessage}`),
          ].join('\n'),
        );
        return;
      }

      setManualRequestQueue([]);
      clearManualRequestDraft();
      setShowManualRequestModal(false);
      showToastMessage(
        totalRows > 1
          ? `${successCount} request manual berhasil dibuat.`
          : `Request manual dibuat untuk ${requestRows[0].itemCode} (qty ${requestRows[0].normalizedQty}).`,
        '',
        null,
        'success',
      );
      await fetchKanbanRequests();
    } catch (error) {
      alert(`Gagal membuat request: ${error.message || 'Unknown error'}`);
    }
  };

  const handleCreateDn = async (e) => {
    e.preventDefault();
    if (!selectedKanban) return;
    if (!dnForm.supplier || !dnForm.plannedDate) {
      alert('Supplier dan planned date wajib diisi.');
      return;
    }
    const vendor = resolveVendorFromSupplier(dnForm.supplier);
    const scheduleRows = getVendorScheduleRows(vendor);
    if (scheduleRows.length > 0 && !String(dnForm.scheduleIndex || '').trim()) {
      alert('Pilih Rit/Jam terlebih dahulu.');
      return;
    }
    const today = getTodayDateInput();
    const deliveryType = resolveDnDeliveryType({
      plannedDate: dnForm.plannedDate,
      createdAt: today,
      deliveryType: dnForm.deliveryType,
      remarks: dnForm.remarks,
    });
    if (!validateDnDateRules({
      plannedDate: dnForm.plannedDate,
      createdAt: today,
      deliveryType,
      remarks: dnForm.remarks,
    })) {
      return;
    }
    const vendorMatch = masterVendors.find(
      (vendor) => String(vendor.id).toLowerCase() === String(dnForm.supplier).toLowerCase()
        || String(vendor.name).toLowerCase() === String(dnForm.supplier).toLowerCase()
    );
    if (vendorMatch && vendorMatch.role && vendorMatch.role !== 'Delivery Note') {
      alert(`Vendor ${vendorMatch.name} tidak berperan sebagai Delivery Note.`);
      return;
    }
    try {
      await apiFetch(`/api/kanban/requests/${selectedKanban.id}/create-dn`, {
        method: 'POST',
        body: JSON.stringify({
          ...dnForm,
          dnNumber: dnForm.dnNumber?.trim() || null,
          deliveryType,
          remarks: dnForm.remarks?.trim() || null,
          deliveryScheduleIndex: dnForm.scheduleIndex,
        }),
      });
      setShowDnModal(false);
      setSelectedKanban(null);
      setDnForm({ dnNumber: '', supplier: '', plannedDate: '', deliveryType: 'normal', remarks: '', scheduleIndex: '', cycle: '', rit: '', deliveryTime: '' });
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
    } catch (error) {
      alert(`Gagal membuat DN: ${error.message || 'Unknown error'}`);
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    const dnId = selectedKanban?.dn_id ?? selectedKanban?.id;
    if (!dnId) return;
    const scheduleVendor = resolveRequestVendor(selectedKanban);
    if (!isScheduleVendorRole(scheduleVendor?.role)) {
      alert('Create Schedule hanya untuk supplier dengan role Schedule.');
      return;
    }
    try {
      await apiFetch(`/api/dn/${dnId}/create-schedule`, {
        method: 'POST',
        body: JSON.stringify({
          ...scheduleForm,
          requestId: selectedKanban?.request_id ?? (selectedKanban?.item_code ? selectedKanban.id : undefined),
        }),
      });
      setShowScheduleModal(false);
      setSelectedKanban(null);
      setScheduleForm({ poNumber: '', requestDate: '', deliveryTime: '' });
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
    } catch (error) {
      alert(`Gagal membuat schedule: ${error.message || 'Unknown error'}`);
    }
  };

  const handleReceive = async (e) => {
    e.preventDefault();
    if (isStockOpnameLocked) {
      alert('Selesaikan dulu Stock Opname!');
      return;
    }
    if (!selectedKanban?.schedule_id) return;
    if (!receiveForm.receivedQty || !receiveForm.arrivalDate || !receiveForm.docQty) {
      alert('Qty dokumen, qty fisik, dan tanggal tiba wajib diisi.');
      return;
    }
    const itemCode = selectedKanban?.item_code || selectedKanban?.item || '';
    const masterItem = masterItemsByCode.get(itemCode);
    const shelfLifeMonths = Number(masterItem?.shelf_life_months ?? 0);
    if (shelfLifeMonths > 0 && !receiveForm.productionDate) {
      alert('Production Date wajib diisi untuk item dengan Shelf Life.');
      return;
    }
    const rawReceived = Number(receiveForm.receivedQty) || 0;
    const rawDoc = Number(receiveForm.docQty) || 0;
    const nsp = resolveNspForItem(itemCode);
    if (nsp > 0 && rawReceived > 0 && rawReceived % nsp !== 0) {
      const ok = window.confirm(`Qty yang diterima (${rawReceived}) tidak sesuai Standar Packing (${nsp}). Apakah Anda yakin melanjutkan penerimaan Loose Item?`);
      if (!ok) return;
    }
    try {
      await apiFetch(`/api/schedules/${selectedKanban.schedule_id}/receive`, {
        method: 'POST',
        body: JSON.stringify({
          rnNumber: receiveForm.rnNumber?.trim() || null,
          doNumber: receiveForm.doNumber || null,
          arrivalDate: receiveForm.arrivalDate,
          productionDate: receiveForm.productionDate || null,
          expiredDate: receiveForm.expiredDate || null,
          receivedQty: rawReceived,
          docQty: rawDoc,
          qcStatus: receiveForm.qcStatus,
        }),
      });
      setShowReceiveModal(false);
      setSelectedKanban(null);
      setReceiveForm({ rnNumber: '', doNumber: '', arrivalDate: '', productionDate: '', expiredDate: '', receivedQty: '', docQty: '', qcStatus: 'ok' });
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
      await fetchReceiveNotes();
      await fetchItems();
    } catch (error) {
      alert(`Gagal receive: ${error.message || 'Unknown error'}`);
    }
  };

  const handleUpdateKanbanStatus = async (row, nextStatus) => {
    try {
      await apiFetch(`/api/kanban/requests/${row.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      await fetchKanbanRequests();
    } catch (error) {
      alert(`Gagal update status: ${error.message || 'Unknown error'}`);
    }
  };

  const handleDropKanban = async (row, targetStatus) => {
    if (!row || row.status === targetStatus) return;
    if (targetStatus === 'approved') {
      await handleApproveKanban(row);
      return;
    }
    if (targetStatus === 'rejected') {
      await handleRejectKanban(row);
      return;
    }
    if (targetStatus === 'dn_created') {
      if (!row.dn_id) {
        openDnModal(row);
        return;
      }
    }
    if (targetStatus === 'scheduled') {
      if (!row.schedule_id) {
        openScheduleModal(row);
        return;
      }
    }
    if (targetStatus === 'receiving') {
      if (row.schedule_id) {
        openReceiveModal(row);
        return;
      }
    }
    if (targetStatus === 'closed') {
      await apiFetch(`/api/kanban/requests/${row.id}/close`, { method: 'POST' });
      await fetchKanbanRequests();
      return;
    }
    await handleUpdateKanbanStatus(row, targetStatus);
  };

  const openDnModal = (row) => {
    const today = getTodayDateInput();
    const masterItem = masterItemsByCode.get(row.item_code);
    const supplierMeta = resolveItemPrimarySupplier(row.item_code, masterItem);
    const supplierValue = supplierMeta.supplierCode || supplierMeta.supplierName || '';
    const vendor = resolveVendorFromSupplier(supplierValue);
    const scheduleRows = getVendorScheduleRows(vendor);
    const firstSchedule = scheduleRows[0] || {};
    setSelectedKanban(row);
    setDnForm({
      dnNumber: '',
      supplier: supplierValue,
      plannedDate: today,
      deliveryType: 'additional',
      remarks: '',
      scheduleIndex: scheduleRows.length > 0 ? '0' : '',
      cycle: firstSchedule.cycle || '',
      rit: firstSchedule.rit || '',
      deliveryTime: firstSchedule.time || '',
    });
    setShowDnModal(true);
  };

  const openScheduleModal = (row) => {
    const scheduleVendor = resolveRequestVendor(row);
    if (!isScheduleVendorRole(scheduleVendor?.role)) {
      alert('Create Schedule hanya untuk supplier dengan role Schedule.');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const planned = row?.planned_date || row?.plannedDate || today;
    setSelectedKanban(row);
    setScheduleForm({
      poNumber: row?.po_number || row?.poNumber || '',
      requestDate: planned,
      deliveryTime: '',
    });
    setShowScheduleModal(true);
  };

  const openReceiveModal = (row) => {
    const today = new Date().toISOString().slice(0, 10);
    setSelectedKanban(row);
    setReceiveForm({
      rnNumber: '',
      doNumber: '',
      arrivalDate: today,
      productionDate: '',
      expiredDate: '',
      receivedQty: row.request_qty || '',
      docQty: row.request_qty || '',
      qcStatus: 'ok',
    });
    setShowReceiveModal(true);
  };

  const resolveVendorFromSupplier = (supplierValue) => {
    if (!supplierValue) return null;
    const direct = masterVendorsById.get(supplierValue);
    if (direct) return direct;
    return masterVendorsLookup.get(String(supplierValue).trim().toLowerCase()) || null;
  };

  function isScheduleVendorRole(role) {
    return String(role || '').trim().toLowerCase() === 'schedule';
  }

  function resolveRequestVendor(row = {}) {
    const directSupplier = row?.supplier_id
      || row?.supplier
      || row?.supplier_name
      || row?.supplierName
      || row?.default_supplier
      || '';
    const directVendor = resolveVendorFromSupplier(directSupplier);
    if (directVendor) return directVendor;
    const itemCode = row?.item_code || row?.itemCode || row?.item || '';
    const masterItem = masterItemsByCode.get(itemCode);
    const supplierMeta = resolveItemPrimarySupplier(itemCode, masterItem);
    return resolveVendorFromSupplier(supplierMeta.supplierCode || supplierMeta.supplierName || supplierMeta.supplier);
  }

  function normalizeDeliveryScheduleRows(input) {
    let rows = input;
    if (typeof rows === 'string') {
      try {
        rows = JSON.parse(rows);
      } catch (error) {
        return [];
      }
    }
    if (typeof rows === 'string') {
      try {
        rows = JSON.parse(rows);
      } catch (error) {
        return [];
      }
    }
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row) => {
        const ritRaw = row?.rit ?? row?.RIT ?? row?.rit_no ?? row?.ritNo ?? '';
        const ritValue = ritRaw !== null && ritRaw !== undefined ? String(ritRaw).trim() : '';
        const timeValue = String(row?.time ?? row?.delivery_time ?? row?.deliveryTime ?? '').trim();
        const cycleValue = String(row?.cycle ?? '').trim();
        return {
          rit: ritValue,
          time: timeValue,
          cycle: cycleValue,
        };
      })
      .filter((row) => row.rit || row.time || row.cycle);
  }

  function getVendorScheduleRows(vendor) {
    if (!vendor) return [];
    const schedule = normalizeDeliveryScheduleRows(vendor.delivery_schedule || vendor.deliverySchedule);
    if (schedule.length > 0) return schedule;
    const legacy = {
      rit: String(vendor.rit ?? '').trim(),
      time: String(vendor.delivery_time ?? vendor.deliveryTime ?? '').trim(),
      cycle: String(vendor.cycle ?? '').trim(),
    };
    return normalizeDeliveryScheduleRows([legacy]);
  }

  const openVendorDetail = (vendor) => {
    if (!vendor) return;
    setMainTab('masterref');
    setMasterRefTab('vendor');
    const scheduleRows = getVendorScheduleRows(vendor);
    setVendorForm({
      id: vendor.id,
      name: vendor.name,
      type: vendor.type || 'Supplier',
      supplyCategory: vendor.supply_category || '',
      sspCustomerId: vendor.ssp_customer_id || '',
      role: vendor.role || 'Delivery Note',
      email: vendor.email || '',
      leadTimeDays: String(vendor.lead_time_days ?? ''),
      dailyCapacityQty: String(vendor.daily_capacity_qty ?? ''),
      deliverySchedule: scheduleRows,
    });
    setEditingVendorId(vendor.id);
    setMasterFormVisible((prev) => ({ ...prev, vendor: true }));
  };

  const openDnDetailModal = async (dn, editable = false) => {
    if (!dn?.id) return;
    setSelectedDnDetail(dn);
    setDnDetailEditable(Boolean(editable));
    const vendor = resolveVendorFromSupplier(dn.supplier);
    const scheduleRows = getVendorScheduleRows(vendor);
    const matchedScheduleIndex = scheduleRows.findIndex((row) => (
      String(row?.rit || '').trim() === String(dn?.rit || '').trim()
      && String(row?.time || '').trim() === String(dn?.delivery_time || dn?.deliveryTime || '').trim()
      && String(row?.cycle || '').trim() === String(dn?.cycle || '').trim()
    ));
    const fallbackScheduleIndex = scheduleRows.findIndex((row) => (
      String(row?.rit || '').trim() === String(dn?.rit || '').trim()
      || String(row?.time || '').trim() === String(dn?.delivery_time || dn?.deliveryTime || '').trim()
    ));
    setDnHeaderEdits({
      plannedDate: String(dn.planned_date || dn.plannedDate || '').slice(0, 10),
      deliveryType: resolveDnDeliveryType({
        plannedDate: dn.planned_date || dn.plannedDate,
        createdAt: dn.created_at || dn.createdAt,
        deliveryType: dn.delivery_type || dn.deliveryType,
        remarks: dn.remarks,
      }),
      remarks: dn.remarks || '',
      scheduleIndex: matchedScheduleIndex >= 0
        ? String(matchedScheduleIndex)
        : fallbackScheduleIndex >= 0
          ? String(fallbackScheduleIndex)
          : '',
      cycle: dn.cycle || '',
      rit: dn.rit || '',
      deliveryTime: dn.delivery_time || dn.deliveryTime || '',
    });
    setShowDnDetailModal(true);
    setDnDetailLoading(true);
    try {
      const rows = await apiFetch(`/api/kanban/requests?dnId=${dn.id}`);
      setDnDetailRows(rows);
      const nextEdits = {};
      rows.forEach((row) => {
        nextEdits[row.id] = row.request_qty;
      });
      setDnDetailEdits(nextEdits);
    } catch (error) {
      alert(error.message || 'Gagal memuat detail DN.');
    } finally {
      setDnDetailLoading(false);
    }
  };

  const handleDnDetailSave = async () => {
    if (!selectedDnDetail?.id) return;
    const updates = dnDetailRows.filter((row) => {
      const nextValue = Number(dnDetailEdits[row.id]);
      return Number.isFinite(nextValue) && Number(nextValue) !== Number(row.request_qty);
    });
    const headerChanged = (
      String(dnHeaderEdits.plannedDate || '') !== String(selectedDnDetail.planned_date || selectedDnDetail.plannedDate || '').slice(0, 10)
      || normalizeDnDeliveryType(dnHeaderEdits.deliveryType) !== normalizeDnDeliveryType(selectedDnDetail.delivery_type || selectedDnDetail.deliveryType)
      || String(dnHeaderEdits.remarks || '') !== String(selectedDnDetail.remarks || '')
      || String(dnHeaderEdits.cycle || '') !== String(selectedDnDetail.cycle || '')
      || String(dnHeaderEdits.rit || '') !== String(selectedDnDetail.rit || '')
      || String(dnHeaderEdits.deliveryTime || '') !== String(selectedDnDetail.delivery_time || selectedDnDetail.deliveryTime || '')
    );
    if (updates.length === 0 && !headerChanged) {
      closeDnDetailModal();
      return;
    }
    const deliveryType = resolveDnDeliveryType({
      plannedDate: dnHeaderEdits.plannedDate,
      createdAt: selectedDnDetail.created_at || selectedDnDetail.createdAt,
      deliveryType: dnHeaderEdits.deliveryType,
      remarks: dnHeaderEdits.remarks,
    });
    if (!validateDnDateRules({
      plannedDate: dnHeaderEdits.plannedDate,
      createdAt: selectedDnDetail.created_at || selectedDnDetail.createdAt,
      deliveryType,
      remarks: dnHeaderEdits.remarks,
    })) {
      return;
    }
    try {
      if (headerChanged) {
        const updatedDn = await apiFetch(`/api/dn/${selectedDnDetail.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            plannedDate: dnHeaderEdits.plannedDate,
            deliveryType,
            remarks: dnHeaderEdits.remarks?.trim() || null,
            deliveryScheduleIndex: dnHeaderEdits.scheduleIndex,
            cycle: dnHeaderEdits.cycle,
            rit: dnHeaderEdits.rit,
            deliveryTime: dnHeaderEdits.deliveryTime,
          }),
        });
        setSelectedDnDetail((prev) => (prev && prev.id === selectedDnDetail.id ? { ...prev, ...updatedDn } : prev));
      }
      for (const row of updates) {
        await apiFetch(`/api/kanban/requests/${row.id}/qty`, {
          method: 'PUT',
          body: JSON.stringify({ requestQty: Number(dnDetailEdits[row.id]) }),
        });
      }
      closeDnDetailModal();
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
    } catch (error) {
      alert(error.message || 'Failed to save DN changes.');
    }
  };

  const handleForceCloseDn = async (dn) => {
    if (!dn?.id) return false;
    const label = dn.dn_number || dn.id;
    const ok = window.confirm(`Force close DN ${label}?`);
    if (!ok) return false;
    try {
      const updated = await apiFetch(`/api/delivery-notes/${dn.id}/force-close`, { method: 'POST' });
      setSelectedDnDetail((prev) => (
        prev && prev.id === dn.id ? { ...prev, ...updated } : prev
      ));
      await fetchDeliveryNotes();
      alert('DN berhasil ditutup.');
      return true;
    } catch (error) {
      alert(error.message || 'Gagal force close DN.');
      return false;
    }
  };

  const closeDnDetailModal = () => {
    setShowDnDetailModal(false);
    setSelectedDnDetail(null);
    setDnDetailRows([]);
    setDnDetailEdits({});
    setDnHeaderEdits({
      plannedDate: '',
      deliveryType: 'normal',
      remarks: '',
      scheduleIndex: '',
      cycle: '',
      rit: '',
      deliveryTime: '',
    });
  };

  const handleDeleteDn = async (dn) => {
    if (!dn?.id) return;
    if (!window.confirm(`Hapus DN ${dn.dn_number}?`)) return;
    try {
      await apiFetch(`/api/dn/${dn.id}`, { method: 'DELETE' });
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
    } catch (error) {
      alert(error.message || 'Gagal menghapus DN.');
    }
  };

  const closeDnPrintModal = () => {
    setShowDnPrintModal(false);
    setDnPrintPayload(null);
    setDnPrintAuto(false);
    setDnPrintLoading(false);
  };

  const publishDnIfDraft = async (dn) => {
    if (!dn?.id) return dn;
    const statusValue = String(dn.status || '').toLowerCase();
    if (statusValue !== 'draft') return dn;
    const updated = await apiFetch(`/api/dn/${dn.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'open' }),
    });
    await fetchDeliveryNotes();
    return updated || dn;
  };

  const buildDnPrintPayload = (dn, itemRows = [], requestRows = [], cardRows = []) => {
    const vendor = resolveVendorFromSupplier(dn?.supplier);
    const supplierName = vendor?.name || dn?.supplier || '-';
    const supplierEmail = vendor?.email || '';
    const supplierCode = vendor?.id || '';

    const primaryDelivery = masterDeliveries[0] || null;
    const deliveryArea = masterAreas.find((area) => area.id === primaryDelivery?.area_id) || null;
    const deliveryPlant = masterPlants.find((plant) => plant.id === deliveryArea?.plant_id) || masterPlants[0] || null;

    const formatDateLabel = (value) => {
      if (!value) return '-';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '-';
      return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    };

    const requestLabels = Array.from(new Set(requestRows.map((row) => getRequestIdLabel(row)).filter(Boolean)));
    const referenceLabel = requestLabels.length <= 2
      ? requestLabels.join(', ')
      : `${requestLabels[0]} +${requestLabels.length - 1} lainnya`;

    const dnCycle = String(dn?.cycle || '').trim();
    const dnRit = String(dn?.rit || '').trim();
    const dnTime = String(dn?.delivery_time || dn?.deliveryTime || '').trim();
    const vendorSchedule = getVendorScheduleRows(vendor);
    const fallbackSchedule = vendorSchedule[0] || {};
    const cycleLabel = dnCycle || fallbackSchedule.cycle || '-';
    const ritLabel = dnRit || fallbackSchedule.rit || '-';
    const timeLabel = dnTime || fallbackSchedule.time || '-';

    const requestCodeByItem = new Map();
    requestRows.forEach((row) => {
      const code = row.item_code || '';
      if (!code) return;
      if (!requestCodeByItem.has(code)) {
        requestCodeByItem.set(code, row.request_code || row.requestCode || '');
      }
    });

    const sourceItems = itemRows.length > 0 ? itemRows : requestRows;
    const items = sourceItems.map((row, index) => {
      const itemCode = row.item_code || '';
      const masterItem = masterItemsByCode.get(itemCode);
      const partNo = row.part_no || masterItem?.part_no || masterItem?.partNo || '-';
      const partName = row.item_name || masterItem?.name || '-';
      const packQtyRaw = row.pack_qty ?? resolveNspForItem(itemCode);
      const packQty = Number.isFinite(Number(packQtyRaw)) ? Number(packQtyRaw) : 0;
      const unit = row.unit || row.item_unit || masterItem?.unit || '-';
      const typePack = row.type_pack || masterItem?.type_pack || '-';
      const packing = row.packing_name || packingNameByCode.get(typePack) || typePack || '-';
      const orderUnit = Number(row.request_qty || 0);
      const orderKbn = packQty > 0 ? orderUnit / packQty : 0;
      const dropZoneRaw = row.drop_zone || kanbanSettingsByCode.get(itemCode)?.drop_zone || '';
      return {
        no: index + 1,
        uniq: itemCode || '-',
        partNo,
        partName,
        packing,
        qtyKbn: packQty > 0 ? packQty : null,
        unit,
        orderUnit,
        orderKbn,
        dropZone: String(dropZoneRaw || '').trim() || '-',
        requestCode: row.request_code || requestCodeByItem.get(itemCode) || '',
      };
    });

    const totals = items.reduce(
      (acc, row) => {
        acc.orderUnit += Number(row.orderUnit || 0);
        acc.orderKbn += Number(row.orderKbn || 0);
        return acc;
      },
      { orderUnit: 0, orderKbn: 0 },
    );

    const primaryDropZone = items.find((item) => item.dropZone && item.dropZone !== '-')?.dropZone || '-';
    const areaLabel = primaryDropZone;
    const deliveryAddress = primaryDelivery?.address || deliveryPlant?.site || masterPlants[0]?.site || '-';
    const companyName = deliveryPlant?.name || masterPlants[0]?.name || '-';
    const recipientLabel = 'PPIC / Receiving Warehouse';

    return {
      sourceDn: dn,
      dnNumber: dn?.dn_number || '-',
      referenceLabel,
      supplierName,
      supplierCode,
      supplierEmail,
      dateLabel: formatDateLabel(dn?.created_at || dn?.planned_date),
      deliveryDateLabel: formatDateLabel(dn?.planned_date),
      deliveryType: resolveDnDeliveryType({
        plannedDate: dn?.planned_date || dn?.plannedDate,
        createdAt: dn?.created_at || dn?.createdAt,
        deliveryType: dn?.delivery_type || dn?.deliveryType,
        remarks: dn?.remarks,
      }),
      deliveryAddress,
      recipientLabel,
      areaLabel,
      cycleLabel,
      timeLabel,
      ritLabel,
      companyName,
      qrValue: dn?.dn_number || '',
      remarksText: dn?.remarks || '',
      items,
      cards: Array.isArray(cardRows) ? cardRows : [],
      totals,
    };
  };

  const openDnPrintPreview = async (dn, { autoPrint = false, mode = 'dn' } = {}) => {
    if (!dn?.id) return;
    setDnPrintLoading(true);
    setShowDnPrintModal(true);
    setDnPrintAuto(Boolean(autoPrint));
    setDnPrintMode(mode);
    try {
      const resolvedDn = autoPrint ? await publishDnIfDraft(dn) : dn;
      let itemRows = [];
      try {
        itemRows = await apiFetch(`/api/delivery-notes/${dn.id}/items`);
      } catch (error) {
        itemRows = [];
      }
      const requestRows = await apiFetch(`/api/kanban/requests?dnId=${dn.id}`);
      let cardRows = [];
      try {
        cardRows = await apiFetch(`/api/delivery-notes/${dn.id}/kanban-cards`);
      } catch (error) {
        cardRows = [];
      }
      const payload = buildDnPrintPayload(resolvedDn || dn, itemRows || [], requestRows || [], cardRows || []);
      setDnPrintPayload(payload);
    } catch (error) {
      alert(error.message || 'Gagal memuat detail DN.');
      closeDnPrintModal();
    } finally {
      setDnPrintLoading(false);
    }
  };

  const handleDnPreview = async (dn) => {
    await openDnPrintPreview(dn, { autoPrint: false, mode: 'dn' });
  };

  const handleDnPrintPdf = async (dn) => {
    await openDnPrintPreview(dn, { autoPrint: true, mode: 'dn' });
  };

  const handleDnPrintKanban = async (dn) => {
    await openDnPrintPreview(dn, { autoPrint: false, mode: 'cards' });
  };

  const formatPrintDateCode = (dateValue = new Date()) => {
    const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
    const day = String(date.getDate()).padStart(2, '0');
    const month = date.toLocaleString('en-US', { month: 'short' });
    return `${day}${month}`;
  };

  const buildPrintFileName = (prefix, refValue) => {
    const ref = String(refValue || '')
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, '')
      .replace(/-+/g, '-')
      .trim();
    const dateCode = formatPrintDateCode();
    return `${prefix}-${ref || 'DOC'}-${dateCode}`;
  };

  const normalizeMailtoRecipients = (value) => (
    String(value || '')
      .split(/[;,\n]+/)
      .map((email) => email.trim())
      .filter(Boolean)
      .join(',')
  );

  const getDnNumberLabel = (dn) => (
    dn?.dn_number || dn?.dnNumber || (dn?.id ? `DN-${dn.id}` : '')
  );

  const buildPublicDnLink = (dnNumber, mode = 'dn-label') => {
    const appOrigin = PUBLIC_APP_URL || (
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : ''
    );
    if (!appOrigin) return '';
    const params = new URLSearchParams({
      public: mode,
      dn: String(dnNumber || '').trim(),
    });
    return `${appOrigin}/?${params.toString()}`;
  };

  const buildSupplierPortalDnLink = (dnNumber, options = {}) => (
    buildPublicDnLink(dnNumber, options.preview ? 'dn-preview' : 'dn-label')
  );

  const isDnEmailSent = (dn) => {
    if (!dn) return false;
    if (dn.email_sent_at || dn.emailSentAt) return true;
    const sendCount = Number(dn.email_send_count ?? dn.emailSendCount ?? 0);
    if (Number.isFinite(sendCount) && sendCount > 0) return true;
    return String(dn.status || '').trim().toLowerCase() === 'sent';
  };

  const isDnEmailLocked = (dn) => (
    ['closed', 'received', 'cancelled', 'canceled'].includes(String(dn?.status || '').trim().toLowerCase())
  );

  const getDnEmailMeta = (dn) => {
    const dnNumber = getDnNumberLabel(dn);
    const sentAtRaw = dn?.email_sent_at || dn?.emailSentAt || '';
    const sentAt = sentAtRaw ? new Date(sentAtRaw) : null;
    const sendCount = Number(dn?.email_send_count ?? dn?.emailSendCount ?? 0);
    return {
      dnNumber,
      subject: dn?.email_last_subject || dn?.emailLastSubject || (dnNumber ? `Supplier Order ${dnNumber}` : ''),
      to: dn?.email_sent_to || dn?.emailSentTo || '',
      sentAtLabel: sentAt && !Number.isNaN(sentAt.getTime()) ? sentAt.toLocaleString('id-ID') : '',
      sendCount: Number.isFinite(sendCount) ? sendCount : 0,
      smtpStatus: dn?.email_smtp_status || dn?.emailSmtpStatus || '',
      messageId: dn?.email_message_id || dn?.emailMessageId || '',
      rejectedTo: dn?.email_rejected_to || dn?.emailRejectedTo || '',
      lastError: dn?.email_last_error || dn?.emailLastError || '',
      previewUrl: buildPublicDnLink(dnNumber, 'dn-preview'),
      labelUrl: buildPublicDnLink(dnNumber, 'dn-label'),
    };
  };

  const calculateDnLabelCount = (items = []) => (
    items.reduce((sum, item) => {
      const qty = Number(item.orderUnit || 0);
      const snp = Number(item.qtyKbn || 0);
      if (!Number.isFinite(qty) || qty <= 0) return sum;
      if (!Number.isFinite(snp) || snp <= 0) return sum + 1;
      return sum + Math.ceil(qty / snp);
    }, 0)
  );

  const handleDnEmail = async (dn, options = {}) => {
    if (!dn?.id) return;
    if (dnEmailSendingId) return;
    if (isDnEmailLocked(dn)) {
      showToastMessage(`Email DN ${getDnNumberLabel(dn)} terkunci karena status sudah ${String(dn.status || '').toUpperCase()}.`, '', null, 'warning');
      return;
    }
    const forceResend = Boolean(options.resend);
    const dnNumberLabel = getDnNumberLabel(dn);
    if (isDnEmailSent(dn) && !forceResend) {
      setDnEmailConfirm({ dn, meta: getDnEmailMeta(dn) });
      return;
    }
    setDnEmailConfirm(null);
    setDnEmailSendingId(dn.id);
    setDnEmailResult(null);
    showToastMessage(`${forceResend ? 'Resend' : 'Mengirim'} email ${dnNumberLabel}...`, '', null, 'info');
    try {
      const resolvedDn = await publishDnIfDraft(dn);
      const result = await apiFetch(`/api/delivery-notes/${resolvedDn?.id || dn.id}/email`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (result?.sent) {
        const message = `Email ${result.subject || dnNumberLabel} terkirim ke ${result.to || 'supplier'}.`;
        setDnEmailResult({
          sent: true,
          title: 'Email DN terkirim',
          message,
          subject: result.subject || '',
          to: result.to || '',
          portalUrl: result.portalUrl || '',
          previewUrl: result.previewUrl || '',
          labelUrl: result.labelUrl || result.portalUrl || '',
          emailSentAt: result.emailSentAt || '',
          emailSendCount: result.emailSendCount || 0,
          smtpStatus: result.smtpStatus || '',
          messageId: result.messageId || '',
          rejectedTo: result.rejectedTo || '',
          emailLastError: result.emailLastError || '',
        });
        showToastMessage(message, '', null, 'success');
        await fetchDeliveryNotes();
        return;
      }
      const notice = result?.notice || 'Email belum terkirim. Template ditampilkan sebagai preview.';
      setDnEmailPreview({
        subject: result?.subject || `Supplier Order ${resolvedDn?.dn_number || dn.dn_number || ''}`,
        html: result?.html || '',
        to: result?.to || '',
        notice,
        portalUrl: result?.portalUrl || '',
      });
      setDnEmailResult({
        sent: false,
        title: 'Email DN belum terkirim',
        message: notice,
        subject: result?.subject || '',
        to: result?.to || '',
        portalUrl: result?.portalUrl || '',
        previewUrl: result?.previewUrl || '',
        labelUrl: result?.labelUrl || result?.portalUrl || '',
      });
      showToastMessage(notice, '', null, 'warning');
    } catch (error) {
      const message = error.message || 'Gagal mengirim email DN.';
      setDnEmailResult({
        sent: false,
        title: 'Email DN gagal',
        message,
        subject: '',
        to: '',
        portalUrl: '',
        previewUrl: '',
        labelUrl: '',
      });
      showToastMessage(message, '', null, 'error');
    } finally {
      setDnEmailSendingId(null);
    }
  };

  useEffect(() => {
    if (!showDnPrintModal || !dnPrintAuto || dnPrintLoading || !dnPrintPayload) return;
    const hasItems = Array.isArray(dnPrintPayload.items) ? dnPrintPayload.items.length > 0 : true;
    if (!hasItems) return;
    setDnPrintAuto(false);
    let timer;
    const raf = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        const originalTitle = document.title;
        const filename = buildPrintFileName('DN', dnPrintPayload?.dnNumber);
        document.title = filename;
        const cleanup = () => {
          document.title = originalTitle;
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.print();
      }, 600);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [showDnPrintModal, dnPrintAuto, dnPrintLoading, dnPrintPayload]);

  const openQrModal = (row) => {
    const code = row?.item_code || row?.itemCode || '';
    const name = row?.item_name || row?.itemName || code;
    const payload = buildKanbanQrPayload(row);
    setQrPayload(payload);
    setQrTitle(name || 'Kanban Item');
    setShowQrModal(true);
  };

  function resolveKanbanItemCode(kanbanId) {
    const trimmed = extractKanbanIdToken(kanbanId);
    if (!trimmed) return '';
    if (/[:|,;]/.test(trimmed)) return '';
    if (masterItemsByCode.has(trimmed)) return trimmed;
    const caseInsensitiveItem = masterItems.find((item) => String(item?.code || '').trim().toLowerCase() === trimmed.toLowerCase());
    if (caseInsensitiveItem?.code) return caseInsensitiveItem.code;
    const format = requireConfigFormat(masterConfig.kanbanIdFormat || standardKanbanCardIdFormat, 'Kanban ID format');
    if (!format) return trimmed;
    const regex = buildKanbanIdRegex(format);
    const match = trimmed.match(regex);
    if (match?.groups?.uniq) {
      return match.groups.uniq;
    }
    for (const candidate of extractKanbanItemCodeCandidates(trimmed)) {
      if (masterItemsByCode.has(candidate)) return candidate;
      const normalizedCandidate = candidate.toUpperCase();
      if (masterItemsByCode.has(normalizedCandidate)) return normalizedCandidate;
      const matchedItem = masterItems.find((item) => String(item?.code || '').trim().toLowerCase() === candidate.toLowerCase());
      if (matchedItem?.code) return matchedItem.code;
    }
    return trimmed;
  }

  function isLikelyKanbanCardInput(value) {
    const trimmed = extractKanbanIdToken(value);
    if (!trimmed) return false;
    if (/[:|,;]/.test(String(value || ''))) return true;
    const format = requireConfigFormat(masterConfig.kanbanIdFormat || standardKanbanCardIdFormat, 'Kanban ID format');
    const regex = format ? buildKanbanIdRegex(format) : null;
    if (regex && trimmed.match(regex)) return true;
    const resolvedCode = resolveKanbanItemCode(trimmed);
    if (!resolvedCode) return false;
    return trimmed.toLowerCase() !== String(resolvedCode || '').trim().toLowerCase();
  }

  function isManualUniqKanbanInput(value) {
    const trimmed = extractKanbanIdToken(value);
    if (!trimmed || isLikelyKanbanCardInput(value)) return false;
    const resolvedCode = resolveKanbanItemCode(trimmed);
    if (!resolvedCode) return false;
    return masterItemsByCode.has(resolvedCode)
      && trimmed.toLowerCase() === String(resolvedCode || '').trim().toLowerCase();
  }

  const extractAreaNote = (notes) => {
    if (!notes) return '-';
    const match = String(notes).match(/area:\s*([^|]+)/i);
    return match ? match[1].trim() : '-';
  };

  const extractKanbanIdNote = (notes) => {
    if (!notes) return '';
    const match = String(notes).match(/kanban:\s*([^|]+)/i);
    return match ? match[1].trim() : '';
  };

  const parseScanLine = (line) => {
    if (!line) return null;
    const trimmed = String(line || '').trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const payload = JSON.parse(trimmed);
        const kanbanId = String(payload?.kanbanId || payload?.kanban_id || payload?.cardUid || payload?.card_uid || trimmed).trim();
        const item = String(payload?.itemCode || payload?.item_code || payload?.uniq || '').trim();
        return {
          kanbanId,
          item,
          category: String(payload?.category || payload?.itemCategory || payload?.item_category || '').trim(),
          qty: payload?.qty ?? payload?.requestQty ?? payload?.request_qty ?? '',
          area: String(payload?.area || '').trim(),
          cycle: String(payload?.cycle || '').trim(),
          rit: String(payload?.rit || '').trim(),
          time: String(payload?.time || '').trim(),
        };
      } catch (_error) {
        return null;
      }
    }
    return {
      kanbanId: trimmed,
      item: '',
      category: '',
      qty: '',
      area: '',
      cycle: '',
      rit: '',
      time: '',
    };
  };

  const buildScanResult = (payload, index = 0) => {
    const code = resolveKanbanItemCode(payload.kanbanId);
    if (!code) {
      return {
        id: index + 1,
        kanbanId: payload.kanbanId,
        itemCode: '',
        itemName: '-',
        qty: payload.qty || '-',
        stock: 0,
        min: 0,
        max: 0,
        status: 'Invalid',
        itemCategoryCode: '',
        itemCategoryLabel: '',
        actionType: '',
        actionLabel: '',
        actionHint: '',
        nextDestination: '',
        scannedAt: new Date().toISOString(),
        category: '-',
        location: '-',
        scanPreviewError: 'Kanban ID tidak valid.',
      };
    }
    const setting = kanbanSettingsByCode.get(code);
    const item = itemsByCode.get(code);
    const masterItem = masterItemsByCode.get(code);
    const masterLocation = masterLocationsById.get(masterItem?.location_id);
    const actionMeta = resolveKanbanActionMeta(masterItem?.type || setting?.item_type || item?.type || payload.category || '');
    const stock = Number(fifoTotalsByItemCode.get(code) ?? 0);
    const min = Number(masterItem?.safety_stock ?? 0);
    const max = Number(setting?.max_qty ?? 0);
    const resolvedQty = resolveKanbanTransactionQty(code);
    const status = stock < min ? 'Critical' : 'Normal';
    return {
      id: index + 1,
      kanbanId: payload.kanbanId,
      itemCode: code,
      itemName: masterItem?.name || item?.name || payload.item || '-',
      qty: payload.qty || resolvedQty || '-',
      stock,
      min,
      max,
      status,
      itemCategoryCode: actionMeta.categoryCode,
      itemCategoryLabel: actionMeta.categoryLabel,
      actionType: actionMeta.actionType,
      actionLabel: actionMeta.actionLabel,
      actionHint: actionMeta.actionHint,
      nextDestination: actionMeta.nextDestination,
      scannedAt: new Date().toISOString(),
      category: getCategoryLabel(setting?.item_type || ''),
      location: masterLocation?.id || masterLocation?.name || '-',
    };
  };

  const fetchScanPreview = async (payload, index = 0) => {
    const fallback = buildScanResult(payload, index);
    try {
      const data = await apiFetch('/api/kanban/scan-preview', {
        method: 'POST',
        body: JSON.stringify({
          kanbanId: payload.kanbanId || '',
          itemCode: payload.item || fallback.itemCode || '',
          qty: payload.qty || '',
          area: payload.area || '',
        }),
      });
      return {
        ...fallback,
        ...data,
        currentPosition: data.currentPosition || fallback.currentPosition,
        nextProcess: data.nextProcess || fallback.nextProcess,
        routingSteps: Array.isArray(data.routingSteps) ? data.routingSteps : [],
      };
    } catch (error) {
      return {
        ...fallback,
        scanPreviewError: error.message || 'Gagal mengambil preview routing.',
      };
    }
  };

  const refreshScanPreviewResult = async (result) => {
    if (!result?.kanbanId) return result;
    const refreshed = await fetchScanPreview({
      kanbanId: result.kanbanId,
      item: result.itemCode || '',
      qty: result.qty || '',
      area: result.area || '',
    }, Number(result.id || 1) - 1);
    setScanActiveResult(refreshed);
    setScanResults((prev) => prev.map((row) => (row.id === result.id ? refreshed : row)));
    return refreshed;
  };

  const handleKanbanProcessStart = async (result) => {
    if (!result?.kanbanId) {
      return { ok: false, reason: 'Kanban ID tidak valid.' };
    }
    try {
      const response = await apiFetch('/api/kanban/process/start', {
        method: 'POST',
        body: JSON.stringify({
          kanbanId: result.kanbanId,
          itemCode: result.itemCode || '',
          qty: result.qty || '',
          area: result.area || '',
        }),
      });
      await refreshScanPreviewResult(result);
      return { ok: true, productionTransaction: response?.productionTransaction || null };
    } catch (error) {
      return { ok: false, reason: error.message || 'Gagal start proses.' };
    }
  };

  const handleKanbanProcessFinish = async (result) => {
    if (!result?.kanbanId) {
      return { ok: false, reason: 'Kanban ID tidak valid.' };
    }
    try {
      const response = await apiFetch('/api/kanban/process/finish', {
        method: 'POST',
        body: JSON.stringify({
          kanbanId: result.kanbanId,
          itemCode: result.itemCode || '',
          qty: result.qty || '',
          area: result.area || '',
        }),
      });
      await refreshScanPreviewResult(result);
      return { ok: true, productionTransaction: response?.productionTransaction || null };
    } catch (error) {
      return { ok: false, reason: error.message || 'Gagal finish proses.' };
    }
  };

  const createRequestFromScan = async (result) => {
    if (!result?.itemCode) {
      return { ok: false, reason: 'ID kanban tidak valid.' };
    }
    const qty = resolveKanbanTransactionQty(result.itemCode);
    if (!qty) {
      return { ok: false, reason: 'Kanban qty belum diatur di master item/kanban.' };
    }
    try {
      await apiFetch('/api/kanban/requests', {
        method: 'POST',
        body: JSON.stringify({
          itemCode: result.itemCode,
          requestQty: qty,
          triggerType: 'scan',
          notes: 'scan',
        }),
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: error.message || 'Gagal membuat request.' };
    }
  };

  const consumeStockFromScan = async (result, qtyOverride) => {
    if (isStockOpnameLocked) {
      return { ok: false, reason: 'Selesaikan dulu Stock Opname!' };
    }
    const itemCode = result?.itemCode;
    if (!itemCode) {
      return { ok: false, reason: 'Item belum terdeteksi.' };
    }
    const qtyValue = Number((qtyOverride ?? result?.qty) || 0) || resolveKanbanTransactionQty(itemCode);
    if (!qtyValue) {
      return { ok: false, reason: 'Qty belum valid di master item/kanban.' };
    }
    try {
      const resultPayload = await apiFetch('/api/kanban/empty', {
        method: 'POST',
        body: JSON.stringify({
          itemCode,
          requestQty: qtyValue,
          kanbanId: result?.kanbanId || null,
          area: result?.area || null,
        }),
      });
      await fetchItems();
      await fetchKanbanRequests();
      await fetchKanbanEmptyLogs({ silent: true });
      const consumedQty = Number(resultPayload?.consumedQty ?? qtyValue);
      const consumedBatches = Number(resultPayload?.consumedBatches ?? resultPayload?.updatedLots ?? 0);
      const stockNote = `Stok terpotong ${formatNumber0(consumedQty)}${consumedBatches ? ` (${consumedBatches} lot)` : ''}.`;
      const lotSummary = buildLotSummaryText(resultPayload?.consumed, { label: 'Lot terpakai' });
      const notice = resultPayload?.notice || resultPayload?.prlPlan?.notice || '';
      const requestNote = resultPayload?.requestCreated ? 'Request dibuat.' : (notice || 'Request sudah ada / tidak perlu reorder.');
      showToastMessage(`${stockNote}${lotSummary ? ` ${lotSummary}.` : ''} ${requestNote}`);
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: error.message || 'Gagal keluarkan material.' };
    }
  };

  const processEmptyKanbanValue = async (rawValue, options = {}) => {
    const selectedArea = options.area ?? emptyKanbanForm.area;
    if (isStockOpnameLocked) {
      const reason = 'Selesaikan dulu Stock Opname!';
      showToastMessage(reason, '', null, 'warning');
      return { ok: false, reason };
    }
    const kanbanInput = extractKanbanIdToken(rawValue);
    const code = resolveKanbanItemCode(kanbanInput);
    if (!code) {
      const reason = 'Kanban ID wajib diisi.';
      showToastMessage(reason, '', null, 'warning');
      return { ok: false, reason };
    }
    if (selectedArea && !masterAreas.some((area) => area.id === selectedArea)) {
      const reason = 'Area tidak valid. Pilih dari Master Referensi.';
      showToastMessage(reason, '', null, 'warning');
      return { ok: false, reason };
    }
    const knownItemCode = masterItemsByCode.has(code) || kanbanSettingsByCode.has(code);
    const requestedQty = Number(options.requestQty);
    const qty = Number.isFinite(requestedQty) && requestedQty > 0
      ? requestedQty
      : (knownItemCode ? resolveKanbanTransactionQty(code) : 0);
    if (knownItemCode && !qty) {
      const reason = 'Kanban qty belum diatur di master item/kanban.';
      showToastMessage(reason, '', null, 'warning');
      return { ok: false, reason };
    }
    try {
      const result = await apiFetch('/api/kanban/empty', {
        method: 'POST',
        body: JSON.stringify({
          itemCode: knownItemCode ? code : '',
          requestQty: qty || undefined,
          area: selectedArea || null,
          kanbanId: kanbanInput || null,
          supplier: options.supplier || null,
          source: options.source || null,
          manualInput: options.source === 'manual_confirm',
        }),
      });
      if (result?.duplicateIgnored) {
        const message = result?.notice || 'Scan duplikat diabaikan agar transaksi tidak dobel.';
        showToastMessage(message);
        await fetchKanbanEmptyLogs({ silent: true });
        return { ok: true, message, duplicateIgnored: true };
      }
      const consumedQty = Number(result?.consumedQty ?? qty);
      const consumedBatches = Number(result?.consumedBatches ?? result?.updatedLots ?? 0);
      const isDeliveryPosting = result?.actionType === 'delivery';
      const isReplenishmentOnly = ['replenishment_signal', 'replenishment_request'].includes(result?.actionType)
        || (!isDeliveryPosting && consumedQty === 0);
      const stockNote = isDeliveryPosting
        ? (result?.deliveryPosted
          ? `Barang keluar ${formatNumber0(consumedQty)}${consumedBatches ? ` (${consumedBatches} lot)` : ''} berhasil diposting.`
          : 'Delivery masuk Draft Review; stok belum dipotong.')
        : isReplenishmentOnly
          ? 'Sinyal replenishment tercatat tanpa konsumsi stok ulang.'
          : `Stok terpotong ${formatNumber0(consumedQty)}${consumedBatches ? ` (${consumedBatches} lot)` : ''}.`;
      const lotSummary = buildLotSummaryText(result?.consumed, { label: 'Lot terpakai' });
      const prlNotice = result?.prlPlan?.notice || result?.notice || '';
      const scanWarning = Array.isArray(result?.warnings) && result.warnings.length ? ` ${result.warnings.join(' ')}` : '';
      let message = '';
      if (result?.notice) {
        message = `${stockNote}${lotSummary ? ` ${lotSummary}.` : ''} ${result.notice}${scanWarning}`;
      } else if (result?.requestCreated) {
        const prlLabel = result?.prlPlan?.monthLabel ? ` PRL ${result.prlPlan.monthLabel} tersisa ${formatNumber0(result.prlPlan.remainingQty || 0)}.` : '';
        message = `Kanban kosong diproses. ${stockNote}${lotSummary ? ` ${lotSummary}.` : ''} Request dibuat.${prlLabel}${scanWarning}`;
      } else if (prlNotice) {
        message = `Kanban kosong diproses. ${stockNote}${lotSummary ? ` ${lotSummary}.` : ''} ${prlNotice}${scanWarning}`;
      } else {
        message = `Kanban kosong diproses. ${stockNote}${lotSummary ? ` ${lotSummary}.` : ''} Request sudah ada.${scanWarning}`;
      }
      showToastMessage(message);
      await fetchKanbanRequests();
      await fetchItems();
      await fetchKanbanEmptyLogs({ silent: true });
      return { ok: true, message };
    } catch (error) {
      const reason = error.message || 'Unknown error';
      showToastMessage(`Gagal catat kanban kosong: ${reason}`, '', null, 'error');
      return { ok: false, reason };
    }
  };

  const openEmptyKanbanManualConfirm = async (rawValue, selectedArea = emptyKanbanForm.area, options = {}) => {
    const kanbanInput = extractKanbanIdToken(rawValue);
    const previewFromOptions = options.preview || null;
    const code = previewFromOptions?.itemCode || resolveKanbanItemCode(kanbanInput);
    if (!code) {
      showToastMessage('Kanban ID wajib diisi.', '', null, 'warning');
      return { ok: false };
    }
    if (selectedArea && !masterAreas.some((area) => area.id === selectedArea)) {
      showToastMessage('Area tidak valid. Pilih dari Master Referensi.', '', null, 'warning');
      return { ok: false };
    }
    setEmptyKanbanConfirmLoading(true);
    try {
      const preview = previewFromOptions || await apiFetch('/api/kanban/scan-preview', {
        method: 'POST',
        body: JSON.stringify({
          kanbanId: kanbanInput || null,
          itemCode: code || '',
          area: selectedArea || null,
        }),
      });
      const item = masterItemsByCode.get(preview?.itemCode || code) || {};
      const localSupplierOptions = (itemSupplierMap.get(preview?.itemCode || code) || []).map((row) => {
        const vendor = masterVendorsById.get(row.vendorId) || masterVendors.find((vendorRow) => String(vendorRow.name || '').trim().toLowerCase() === String(row.vendorName || row.vendorId || '').trim().toLowerCase());
        const codeValue = String(vendor?.id || row.vendorId || '').trim();
        const nameValue = String(vendor?.name || row.vendorName || '').trim();
        return {
          supplier: codeValue || nameValue,
          supplierCode: codeValue,
          supplierName: nameValue,
          label: nameValue && codeValue && nameValue !== codeValue ? `${codeValue} - ${nameValue}` : codeValue || nameValue || '-',
          sharePercent: Number(row.sharePercent || 0),
        };
      }).filter((row) => row.supplier);
      const supplierOptions = Array.isArray(preview?.supplierOptions) && preview.supplierOptions.length > 0
        ? preview.supplierOptions
        : localSupplierOptions;
      const supplier = supplierOptions.length > 1
        ? ''
        : (preview?.supplier || supplierOptions[0]?.supplier || item.vendor_id || item.vendorId || item.supplier_name || item.supplierName || '');
      const typePackCode = preview?.typePack || item.type_pack || item.typePack || '';
      const typePackName = preview?.typePackName || packingNameByCode.get(typePackCode) || item.type_pack_name || item.typePackName || '';
      const displayKanbanId = (preview?.isManualUniqInput || preview?.inputMode === 'manual_uniq')
        ? (preview?.itemCode || code)
        : (preview?.kanbanId || kanbanInput || code);
      setEmptyKanbanConfirm({
        ...preview,
        area: selectedArea || '',
        areaLabel: selectedArea
          ? `${selectedArea}${masterAreas.find((area) => area.id === selectedArea)?.name ? ` - ${masterAreas.find((area) => area.id === selectedArea).name}` : ''}`
          : '-',
        kanbanId: displayKanbanId,
        qty: String(preview?.qty || resolveKanbanTransactionQty(code) || ''),
        qtyMaster: Number(preview?.qty || resolveKanbanTransactionQty(code) || 0),
        supplier,
        supplierOptions,
        typePack: typePackCode,
        typePackName,
        typePacking: preview?.typePacking || typePackName || typePackCode || '',
        unit: item.unit || item.uom || preview?.unit || '',
      });
      return { ok: true };
    } catch (error) {
      showToastMessage(`Gagal preview kanban kosong: ${error.message || 'Unknown error'}`, '', null, 'error');
      return { ok: false, reason: error.message || 'Unknown error' };
    } finally {
      setEmptyKanbanConfirmLoading(false);
    }
  };

  const handleEmptyKanbanSubmit = async (e) => {
    e.preventDefault();
    await openEmptyKanbanManualConfirm(emptyKanbanForm.kanbanId, emptyKanbanForm.area);
  };

  const closeEmptyKanbanConfirm = () => {
    if (emptyKanbanConfirmSubmitting) return;
    setEmptyKanbanConfirm(null);
  };

  const updateEmptyKanbanConfirm = (patch) => {
    setEmptyKanbanConfirm((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const confirmEmptyKanbanManualPost = async () => {
    if (!emptyKanbanConfirm) return;
    const qtyValue = Number(emptyKanbanConfirm.qty);
    if (!Number.isFinite(qtyValue) || qtyValue <= 0) {
      showToastMessage('Qty aktual wajib lebih dari 0.', '', null, 'warning');
      return;
    }
    if (Array.isArray(emptyKanbanConfirm.supplierOptions) && emptyKanbanConfirm.supplierOptions.length > 0 && !emptyKanbanConfirm.supplier) {
      showToastMessage('Pilih supplier dari Master Item.', '', null, 'warning');
      return;
    }
    setEmptyKanbanConfirmSubmitting(true);
    const outcome = await processEmptyKanbanValue(emptyKanbanConfirm.kanbanId || emptyKanbanForm.kanbanId, {
      area: emptyKanbanConfirm.area || emptyKanbanForm.area,
      requestQty: qtyValue,
      supplier: emptyKanbanConfirm.supplier || '',
      source: 'manual_confirm',
    });
    setEmptyKanbanConfirmSubmitting(false);
    if (outcome?.ok) {
      setEmptyKanbanConfirm(null);
      setEmptyKanbanForm({ area: '', kanbanId: '' });
    }
  };

  const handleEmptyKanbanScanValue = async (value) => {
    const selectedArea = emptyKanbanForm.area;
    if (selectedArea && !masterAreas.some((area) => area.id === selectedArea)) {
      const reason = 'Area tidak valid. Pilih dari Master Referensi.';
      showToastMessage(reason, '', null, 'warning');
      return { ok: false, reason };
    }
    const kanbanInput = extractKanbanIdToken(value);
    const code = resolveKanbanItemCode(kanbanInput);
    setEmptyKanbanConfirmLoading(true);
    try {
      const preview = await apiFetch('/api/kanban/scan-preview', {
        method: 'POST',
        body: JSON.stringify({
          kanbanId: kanbanInput || null,
          itemCode: code || '',
          area: selectedArea || null,
        }),
      });
      if (preview?.isManualUniqInput || preview?.inputMode === 'manual_uniq' || isManualUniqKanbanInput(value)) {
        const message = `Part ${preview?.itemCode || code || value} terverifikasi. Scan QR Kanban ID untuk transaksi Kanban Kosong.`;
        showToastMessage(message);
        return { ok: true, verificationOnly: true, message };
      }
    } catch (_error) {
      if (isManualUniqKanbanInput(value)) {
        const message = `Part ${code || value} terverifikasi. Scan QR Kanban ID untuk transaksi Kanban Kosong.`;
        showToastMessage(message);
        return { ok: true, verificationOnly: true, message };
      }
    } finally {
      setEmptyKanbanConfirmLoading(false);
    }
    const outcome = await processEmptyKanbanValue(value, { area: selectedArea, source: 'scanner' });
    if (outcome?.ok) {
      setEmptyKanbanForm((prev) => ({ ...prev, kanbanId: '' }));
    }
    return outcome;
  };

  const handleBatchSubmit = async (e) => {
    e.preventDefault();
    if (isStockOpnameLocked) {
      alert('Selesaikan dulu Stock Opname!');
      return;
    }
    if (batchForm.area && !masterAreas.some((area) => area.id === batchForm.area)) {
      alert('Area tidak valid. Pilih dari Master Referensi.');
      return;
    }
    const ids = batchForm.kanbanIds
      .split(/\r?\n|,/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (ids.length === 0) {
      alert('Masukkan minimal 1 ID kanban.');
      return;
    }
    const failed = [];
    const notices = [];
    for (const id of ids) {
      const kanbanInput = extractKanbanIdToken(id);
      const code = resolveKanbanItemCode(kanbanInput);
      const setting = kanbanSettingsByCode.get(code);
      const knownItemCode = masterItemsByCode.has(code) || Boolean(setting);
      const qty = knownItemCode ? Number(setting?.lot_qty || setting?.min_qty || 0) : 0;
      if (knownItemCode && (!setting || !qty)) {
        failed.push(id);
        continue;
      }
      try {
        const result = await apiFetch('/api/kanban/empty', {
          method: 'POST',
          body: JSON.stringify({
            itemCode: knownItemCode ? code : '',
            requestQty: qty || undefined,
            area: batchForm.area || null,
            kanbanId: kanbanInput,
          }),
        });
        if (result?.notice) {
          const consumedQty = Number(result?.consumedQty ?? qty);
          const consumedBatches = Number(result?.consumedBatches ?? result?.updatedLots ?? 0);
          const stockNote = result?.actionType === 'delivery'
            ? (result?.deliveryPosted
              ? `Barang keluar ${formatNumber0(consumedQty)}${consumedBatches ? ` (${consumedBatches} lot)` : ''} berhasil diposting.`
              : 'Delivery masuk Draft Review; stok belum dipotong.')
            : consumedQty === 0
              ? 'Sinyal replenishment tercatat tanpa konsumsi stok ulang.'
              : `Stok terpotong ${formatNumber0(consumedQty)}${consumedBatches ? ` (${consumedBatches} lot)` : ''}.`;
          const lotSummary = buildLotSummaryText(result?.consumed, { label: 'Lot terpakai' });
          const scanWarning = Array.isArray(result?.warnings) && result.warnings.length ? ` ${result.warnings.join(' ')}` : '';
          notices.push(`${id}: ${stockNote}${lotSummary ? ` ${lotSummary}.` : ''} ${result.notice}${scanWarning}`);
        } else if (Array.isArray(result?.warnings) && result.warnings.length) {
          notices.push(`${id}: ${result.warnings.join(' ')}`);
        }
      } catch (_error) {
        failed.push(id);
      }
    }
    setShowBatchModal(false);
    setBatchForm({ area: '', kanbanIds: '' });
    await fetchKanbanRequests();
    await fetchItems();
    if (failed.length > 0) {
      alert(`Sebagian gagal diproses: ${failed.join(', ')}`);
    }
    if (notices.length > 0) {
      showToastMessage(notices.join('\n'));
    }
  };

  const handlePrintInboundCards = async (scheduleIds) => {
    const ids = Array.isArray(scheduleIds) ? scheduleIds : [];
    if (ids.length === 0) {
      alert('Pilih jadwal terlebih dahulu.');
      return;
    }
    try {
      const params = new URLSearchParams();
      params.set('scheduleIds', ids.join(','));
      const rows = await apiFetch(`/api/inbound-cards?${params.toString()}`);
      if (!rows || rows.length === 0) {
        alert('Belum ada kartu inbound untuk jadwal ini.');
        return;
      }
      setInboundCardPrintRows(rows);
      setShowInboundCardModal(true);
    } catch (error) {
      alert(`Gagal memuat kartu inbound: ${error.message || 'Unknown error'}`);
    }
  };

  const handleInboundCardScanSubmit = async () => {
    const value = inboundCardScanValue.trim();
    if (!value) {
      showToastMessage('Masukkan ID kartu inbound.');
      return;
    }
    setInboundCardScanLoading(true);
    try {
      const result = await apiFetch('/api/inbound-cards/scan', {
        method: 'POST',
        body: JSON.stringify({ cardUid: value }),
      });
      const qty = Number(result?.card?.card_qty || 0);
      const rn = result?.receiveNote?.rn_number || '';
      showToastMessage(`Inbound diterima. RN ${rn} dibuat. +${formatNumber0(qty)}.`);
      setInboundCardScanValue('');
      await refreshSchedules();
      await refreshAllSchedules();
      await fetchReceiveNotes();
      await fetchItems();
    } catch (error) {
      const message = error.message || 'Gagal scan inbound card.';
      const lowered = String(message).toLowerCase();
      const tone = ['melebihi', 'over', 'sisa po', 'over-receive', 'over receive', 'exceed'].some((key) => lowered.includes(key))
        ? 'error'
        : 'auto';
      showToastMessage(message, '', null, tone);
    } finally {
      setInboundCardScanLoading(false);
    }
  };

  const openInboundCardAdjustModal = (schedule) => {
    if (!schedule) return;
    setInboundCardAdjustSchedule(schedule);
    setInboundCardAdjustTarget(String(schedule.requestQty || ''));
    setInboundCardAdjustOpen(true);
  };

  const handleInboundCardAdjustSubmit = async () => {
    if (!inboundCardAdjustSchedule) return;
    const qtyValue = Number(inboundCardAdjustTarget);
    if (!Number.isFinite(qtyValue) || qtyValue <= 0) {
      showToastMessage('Target qty tidak valid.');
      return;
    }
    setInboundCardAdjustLoading(true);
    try {
      await apiFetch('/api/inbound-cards/adjust', {
        method: 'POST',
        body: JSON.stringify({ scheduleId: inboundCardAdjustSchedule.id, targetQty: qtyValue }),
      });
      showToastMessage('Kartu inbound disesuaikan.');
      setInboundCardAdjustOpen(false);
      setInboundCardAdjustSchedule(null);
      setInboundCardAdjustTarget('');
    } catch (error) {
      showToastMessage(error.message || 'Gagal menyesuaikan kartu.');
    } finally {
      setInboundCardAdjustLoading(false);
    }
  };

  const pushScanHistory = useCallback((entry = {}) => {
    const timestamp = new Date().toISOString();
    setScanHistory((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        scannedAt: timestamp,
        status: entry.status || 'error',
        kanbanId: entry.kanbanId || '-',
        itemCode: entry.itemCode || '',
        itemName: entry.itemName || '',
        actionLabel: entry.actionLabel || '',
        message: entry.message || '',
      },
      ...prev,
    ].slice(0, 50));
  }, []);

  const buildScanHistoryMessage = (result, outcome) => {
    const warnings = Array.isArray(result?.scanWarnings) ? result.scanWarnings.filter(Boolean) : [];
    const baseMessage = outcome?.message || 'Scan berhasil diproses.';
    return warnings.length ? `${warnings.join(' ')} ${baseMessage}` : baseMessage;
  };

  const handleProcessScan = async (options = {}) => {
    const autoExecute = Boolean(options?.autoExecute);
    const clearInputAfterSuccess = Boolean(options?.clearInput);
    const sourceInput = options?.inputValue ?? scanInput;
    const lines = sourceInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setScanError('Masukkan data QR terlebih dahulu.');
      showToastMessage('Masukkan data QR terlebih dahulu.', '', null, 'warning');
      return;
    }
    if (lines.length === 1 && /^(?:MSKS\|LBL\||INB-)/i.test(lines[0])) {
      if (!canEditSchedules) {
        setScanError('Anda tidak memiliki akses Penerimaan Aktual.');
        showToastMessage('Anda tidak memiliki akses Penerimaan Aktual.', '', null, 'error');
        return;
      }
      setScanError('');
      setScanInput('');
      setScanResults([]);
      setScanActiveResult(null);
      setIncomingQuickAction({
        type: 'schedule',
        nonce: Date.now(),
        source: 'unified-scan',
        scanValue: lines[0],
      });
      setMainTab('monitoring');
      return;
    }
    setScanError('');
    const parsed = lines.map((line) => parseScanLine(line)).filter(Boolean);
    if (parsed.length === 0) {
      setScanError('Format QR tidak terbaca.');
      showToastMessage('Format QR tidak terbaca.', '', null, 'warning');
      return;
    }
    const results = await Promise.all(parsed.map((payload, idx) => fetchScanPreview(payload, idx)));
    if (!autoExecute) {
      setScanResults(results);
      setScanActiveResult(results[0] || null);
    }
    const failures = results
      .filter((result) => result.scanPreviewError)
      .map((result) => `${result.kanbanId}: ${result.scanPreviewError}`);
    if (failures.length > 0) {
      const message = failures.join('\n');
      setScanError(message);
      results
        .filter((result) => result.scanPreviewError)
        .forEach((result) => pushScanHistory({
          status: 'error',
          kanbanId: result.kanbanId,
          itemCode: result.itemCode,
          itemName: result.itemName,
          actionLabel: result.actionLabel,
          message: result.scanPreviewError,
        }));
      if (autoExecute) {
        setScanResults([]);
        setScanActiveResult(null);
        if (clearInputAfterSuccess) setScanInput('');
      }
      return;
    }
    if (autoExecute && results.length === 1) {
      const outcome = await executeScanResultFlowRef.current?.(results[0], { source: 'manual' });
      if (outcome?.ok) {
        setScanError('');
        pushScanHistory({
          status: 'success',
          kanbanId: results[0].kanbanId,
          itemCode: results[0].itemCode,
          itemName: results[0].itemName,
          actionLabel: results[0].actionLabel,
          message: buildScanHistoryMessage(results[0], outcome),
        });
        setScanResults([]);
        setScanActiveResult(null);
        if (clearInputAfterSuccess) setScanInput('');
      } else {
        const reason = outcome?.reason || 'Gagal eksekusi scan.';
        setScanError(reason);
        pushScanHistory({
          status: 'error',
          kanbanId: results[0].kanbanId,
          itemCode: results[0].itemCode,
          itemName: results[0].itemName,
          actionLabel: results[0].actionLabel,
          message: reason,
        });
        setScanResults([]);
        setScanActiveResult(null);
        if (clearInputAfterSuccess) setScanInput('');
      }
    }
  };

  const handleCreateItem = async (e) => {
    e.preventDefault();
    if (!itemForm.code || !itemForm.name || !itemForm.type || !itemForm.unit) {
      alert('Kode, nama, tipe, satuan wajib diisi.');
      return;
    }
    try {
      const payload = {
        ...itemForm,
        weight: itemForm.weight ? Number(itemForm.weight) : null,
        safetyStock: itemForm.safetyStock ? Number(itemForm.safetyStock) : 0,
      };
      await apiFetch('/api/items', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await fetchItems();
      setItemForm({ code: '', name: '', type: masterCategoryOptions?.[0] || '', unit: 'Unit', model: '', weight: '', cycle: '', safetyStock: '' });
      setEditingItemCode(null);
      setShowItemForm(false);
    } catch (error) {
      alert(`Gagal membuat item: ${error.message || 'Unknown error'}`);
    }
  };

  const handleEditItem = (item) => {
    setItemForm({
      code: item.code || '',
      name: item.name || '',
      type: resolveMasterCategoryCode(item.type, masterCategoryOptions?.[0] || ''),
      unit: item.unit || 'Unit',
      model: item.model || '',
      weight: item.weight ?? '',
      cycle: item.cycle || '',
      safetyStock: item.safety_stock ?? '',
    });
    setEditingItemCode(item.code);
    setShowItemForm(true);
  };

  const handleDeleteItem = async (code) => {
    if (!code) return;
    if (!window.confirm(`Hapus item ${code}?`)) return;
    try {
      await apiFetch(`/api/items/${encodeURIComponent(code)}`, { method: 'DELETE' });
      await fetchItems();
    } catch (error) {
      alert(`Gagal menghapus item: ${error.message || 'Unknown error'}`);
    }
  };

  const handleConsumeProduction = async (e) => {
    e.preventDefault();
    if (isStockOpnameLocked) {
      alert('Selesaikan dulu Stock Opname!');
      return;
    }
    if (!productionForm.productCode || !productionForm.qty) {
      alert('Product dan qty wajib diisi.');
      return;
    }
    try {
      const result = await apiFetch('/api/production/consume', {
        method: 'POST',
        body: JSON.stringify({
          productCode: productionForm.productCode,
          qty: Number(productionForm.qty),
          supplier: productionSupplier || null,
        }),
      });
      setProductionResult(result);
      setProductionForm({ ...productionForm, qty: '' });
      await fetchItems();
      await fetchProductionOrders();
    } catch (error) {
      alert(`Gagal input produksi: ${error.message || 'Unknown error'}`);
    }
  };

  const handleEditProduction = (order) => {
    setEditingProductionId(order.id);
    setEditingProductionQty(order.qty);
  };

  const handleSaveProduction = async (orderId) => {
    if (isStockOpnameLocked) {
      alert('Selesaikan dulu Stock Opname!');
      return;
    }
    const qtyNumber = Number(editingProductionQty);
    if (!Number.isFinite(qtyNumber) || qtyNumber <= 0) {
      alert('Qty wajib diisi.');
      return;
    }
    try {
      await apiFetch(`/api/production/orders/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify({ qty: qtyNumber }),
      });
      setEditingProductionId(null);
      setEditingProductionQty('');
      await fetchItems();
      await fetchProductionOrders();
    } catch (error) {
      alert(`Gagal update produksi: ${error.message || 'Unknown error'}`);
    }
  };

  const handleDeleteProduction = async (orderId) => {
    if (isStockOpnameLocked) {
      alert('Selesaikan dulu Stock Opname!');
      return;
    }
    if (!window.confirm(`Hapus produksi #${orderId}?`)) return;
    try {
      await apiFetch(`/api/production/orders/${orderId}`, { method: 'DELETE' });
      await fetchItems();
      await fetchProductionOrders();
    } catch (error) {
      alert(`Gagal menghapus produksi: ${error.message || 'Unknown error'}`);
    }
  };

  const fetchProductionBatches = async (itemCodes, supplier) => {
    if (!itemCodes.length) {
      setProductionBatches([]);
      return;
    }
    setProductionBatchesLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('itemCodes', itemCodes.join(','));
      if (supplier) params.set('supplier', supplier);
      const data = await apiFetch(`/api/stock/batches?${params.toString()}`);
      setProductionBatches(data);
    } catch (error) {
      alert(`Gagal memuat batch stok: ${error.message || 'Unknown error'}`);
    } finally {
      setProductionBatchesLoading(false);
    }
  };

  const fetchProductionReport = async () => {
    setProductionReportLoading(true);
    try {
      const params = new URLSearchParams();
      if (productionReportStart) params.set('start', productionReportStart);
      if (productionReportEnd) params.set('end', productionReportEnd);
      const query = params.toString();
      const data = await apiFetch(`/api/production/report${query ? `?${query}` : ''}`);
      setProductionReportRows(data);
    } catch (error) {
      alert(`Gagal memuat laporan: ${error.message || 'Unknown error'}`);
    } finally {
      setProductionReportLoading(false);
    }
  };

  const fetchProductionOrders = async () => {
    setProductionOrdersLoading(true);
    try {
      const data = await apiFetch('/api/production/orders');
      setProductionOrders(data);
    } catch (error) {
      alert(`Gagal memuat produksi: ${error.message || 'Unknown error'}`);
    } finally {
      setProductionOrdersLoading(false);
    }
  };

  const handleImportItemsXls = async (e) => {
    const input = e.target;
    const file = input.files[0];
    if (!file) return;
    const importModeInput = window.prompt(
      'Mode import items:\n- MERGE = isi data yang kosong tanpa menghapus data lama\n- REPLACE = timpa data lama dengan data file\n\nKetik MERGE atau REPLACE:',
      'MERGE',
    );
    if (importModeInput === null) {
      if (itemsImportRef.current) itemsImportRef.current.value = '';
      return;
    }
    const importMode = String(importModeInput || 'MERGE').trim().toUpperCase() === 'REPLACE' ? 'REPLACE' : 'MERGE';
    const isReplaceMode = importMode === 'REPLACE';
    try {
      const rows = await readItemImportRows(file);
      if (!rows.length) { showToastMessage('File kosong.'); return; }
      setItemImportDuplicateKeys({ code: [], partNo: [] });
      const existingCodes = new Set(masterItems.map((item) => String(item.code || '').trim()).filter(Boolean));
      const existingPartNos = new Set(masterItems.map((item) => String(item.part_no || item.partNo || '').trim()).filter(Boolean));
        let inserted = 0;
        let updated = 0;
        let skipped = 0;
        let duplicates = 0;
        const payloads = [];
        const skippedReasons = [];
        const duplicateReasons = [];
        const duplicateCodeKeys = new Set();
        const duplicatePartNoKeys = new Set();
        const seenCodesInFile = new Set();
        const seenPartNosInFile = new Set();
        const hasImportValue = (value) => String(value ?? '').trim() !== '';
        const pickTextValue = (importedValue, existingValue = '') => {
          if (isReplaceMode) return hasImportValue(importedValue) ? String(importedValue).trim() : '';
          return hasImportValue(importedValue) ? String(importedValue).trim() : String(existingValue || '').trim();
        };
        const pickNumberValue = (importedValue, existingValue = 0) => {
          if (hasImportValue(importedValue)) {
            const parsed = Number(String(importedValue).trim().replace(',', '.'));
            return Number.isFinite(parsed) ? parsed : Number(existingValue || 0);
          }
          if (isReplaceMode) return 0;
          const parsedExisting = Number(existingValue || 0);
          return Number.isFinite(parsedExisting) ? parsedExisting : 0;
        };
        const pickOptionalNumberValue = (importedValue, existingValue = null) => {
          if (hasImportValue(importedValue)) {
            const parsed = Number(String(importedValue).trim().replace(',', '.'));
            return Number.isFinite(parsed) ? parsed : (isReplaceMode ? null : existingValue);
          }
          if (isReplaceMode) return null;
          if (!hasImportValue(existingValue)) return null;
          const parsedExisting = Number(String(existingValue ?? '').trim().replace(',', '.'));
          return Number.isFinite(parsedExisting) ? parsedExisting : null;
        };
        const pickBooleanValue = (importedValue, existingValue = false) => (
          hasImportValue(importedValue)
            ? /^(1|true|yes|y|seasonal)$/i.test(String(importedValue).trim())
            : (isReplaceMode ? false : Boolean(existingValue))
        );
        rows.forEach((row, index) => {
          const rowNumber = index + 2;
          const sheetName = String(row.__sheetName || '').trim();
          const code = getImportValue(row, ['Kode Item', 'UNIQ', 'Uniq', 'UNIQ NO', 'Code', 'code', 'Kode Material']);
          const name = getImportValue(row, ['Nama Item', 'Part Name', 'PART NAME', 'PartName', 'Name', 'name']);
          const partNo = getImportValue(row, ['Part No', 'PART NO', 'PartNo', 'partNo', 'Part Number', 'part number']);
          const typeRaw = getImportValue(row, ['Type', 'type', 'Category', 'category', 'Kategori', 'kategori']);
          const unit = getImportValue(row, ['Satuan', 'Unit', 'unit', 'UOM', 'uom', 'OUM', 'oum']);
          const typePack = getImportValue(row, ['Type Pack', 'TypePack', 'typePack', 'type_pack']);
          const model = getImportValue(row, ['Model', 'model']);
          const weight = getImportValue(row, ['Berat', 'Weight', 'weight', 'Kgs', 'kgs']);
          const materialGrade = getImportValue(row, ['Material Grade', 'materialGrade', 'material_grade']);
          const grade = getImportValue(row, ['Grade', 'grade']);
          const materialForm = getImportValue(row, ['Form', 'Material Form', 'materialForm', 'material_form']);
          const widthMm = getImportValue(row, ['Width (mm)', 'Width_mm', 'widthMm', 'width_mm']);
          const thicknessMm = getImportValue(row, ['Thickness (mm)', 'Thickness_mm', 'thicknessMm', 'thickness_mm']);
          const lengthMm = getImportValue(row, ['Length (mm)', 'Length_mm', 'lengthMm', 'length_mm']);
          const diameterMm = getImportValue(row, ['Diameter (mm)', 'Diameter_mm', 'diameterMm', 'diameter_mm']);
          const price = getImportValue(row, ['Price', 'Harga', 'price']);
          const leadTimeDays = getImportValue(row, ['Lead Time (Days)', 'Lead Time', 'leadTimeDays', 'lead_time_days']);
          const cycle = getImportValue(row, ['Cycle', 'cycle']);
          const cycleTimeSeconds = getImportValue(row, ['Cycle Time (s)', 'Cycle Time', 'Cycle Time Seconds', 'cycleTimeSeconds', 'cycle_time_seconds']);
          const shelfLifeDays = getImportValue(row, ['Shelf Life (hari)', 'Shelf Life Days', 'shelfLifeDays', 'shelf_life_days']);
          const shelfLifeMonths = getImportValue(row, ['Shelf Life (bulan)', 'Shelf Life Months', 'shelfLifeMonths', 'shelf_life_months']);
          const movingStatus = getImportValue(row, ['Moving Status', 'movingStatus', 'moving_status']);
          const seasonalValue = getImportValue(row, ['Seasonal', 'Is Seasonal', 'isSeasonal', 'is_seasonal']);
          const itemStatus = getImportValue(row, ['Status Item', 'Item Status', 'Status', 'itemStatus', 'item_status']);
          const inactiveRemarks = getImportValue(row, ['Remarks Non Aktif', 'Non Aktif Remarks', 'Inactive Remarks', 'Remarks', 'inactiveRemarks', 'inactive_remarks']);
          const locationInput = getImportValue(row, ['Master Ord Warehouse', 'Nama Master Ord Warehouse', 'Warehouse / Lokasi', 'Warehouse', 'Warehouse ID', 'Location', 'Location Name', 'Lokasi', 'Storage Location', 'locationId', 'location_id', 'location_name']);
          const supplierInput = getImportValue(row, ['Supplier / Vendor', 'Supplier', 'Vendor', 'Supplier Code', 'Vendor Code', 'Kode Supplier', 'Kode Vendor', 'supplier', 'vendor', 'vendor_id', 'supplier_id', 'default_supplier']);
          const lineProductionInput = getImportValue(row, ['Line Produksi / Work Center', 'Line Produksi', 'Master Proses', 'Process', 'Process Code', 'Process Name', 'Line Production', 'Production Line', 'Line', 'Work Center', 'lineProduction', 'line_production']);
          const processRoutingInput = getImportValue(row, ['Process Routing', 'Routing Proses', 'Process Flow', 'Routing', 'processRouting', 'process_routing']);
          const orderLotSize = getImportValue(row, ['Order Lot Size', 'Order Lot Size / Qty per Lot Order', 'Order Lot', 'orderLotSize', 'order_lot_size']);
          const maxDeliveryPerRit = getImportValue(row, ['Max Delivery / Rit', 'Max Delivery', 'maxDeliveryPerRit', 'max_delivery_per_rit']);
          const safetyStock = getImportValue(row, ['Safety Stock', 'Safety', 'safetyStock']);
          const packQty = getImportValue(row, ['SNP', 'SNP / Pack Qty', 'Pack Qty', 'PackQty', 'packQty', 'QTY / KBN RM', 'QTY / KBN FG']);
          const type = inferImportType(typeRaw, sheetName, file.name);
          if (!code || !name || !type || !unit) {
            skipped += 1;
            skippedReasons.push(
              `Baris ${rowNumber}${sheetName ? ` [${sheetName}]` : ''}: field wajib kurang (${!code ? 'UNIQ/Kode Item, ' : ''}${!name ? 'Part Name/Nama Item, ' : ''}${!type ? `Type/Kategori "${String(typeRaw || '').trim() || '-'}", ` : ''}${!unit ? 'Unit/UOM, ' : ''})`
                .replace(/, $/, ''),
            );
            return;
          }
          const locationIdResolved = resolveMasterWarehouseId(locationInput);
          const lineProductionResolved = resolveMasterWorkCenterId(lineProductionInput);
          const selectedWarehouse = masterWarehousesById.get(locationIdResolved);
          const supplierTokens = String(supplierInput || '')
            .split(/[,;|]/)
            .map((value) => String(value || '').trim())
            .filter(Boolean);
          const resolvedSupplier = supplierTokens
            .map((value) => resolveVendorFromSupplier(value))
            .find((vendor) => Boolean(vendor))
            || resolveVendorFromSupplier(supplierInput);
          const shelfLifeDaysValue = shelfLifeDays
            ? Number(shelfLifeDays)
            : (shelfLifeMonths ? Number(shelfLifeMonths) * 30 : 0);
          const routingSourceRows = [];
          for (let stepIndex = 1; stepIndex <= 5; stepIndex += 1) {
            const stepProcess = getImportValue(row, [
              `Process ${stepIndex}`,
              `Process Code ${stepIndex}`,
              `Process Name ${stepIndex}`,
              `Routing ${stepIndex}`,
              `Routing Process ${stepIndex}`,
              `Work Center ${stepIndex}`,
              `Line ${stepIndex}`,
            ]);
            const stepCycleTime = getImportValue(row, [
              `Cycle Time ${stepIndex} (s)`,
              `Cycle Time ${stepIndex}`,
              `Cycle ${stepIndex}`,
              `Standard Time ${stepIndex}`,
              `Std Time ${stepIndex}`,
            ]);
            if (!stepProcess && !stepCycleTime) continue;
            routingSourceRows.push({
              processCode: stepProcess ? String(stepProcess).trim() : '',
              cycleTimeSeconds: stepCycleTime ? Number(stepCycleTime) : '',
            });
          }
          if (!routingSourceRows.length && (processRoutingInput || lineProductionInput || cycleTimeSeconds)) {
            routingSourceRows.push({
              processCode: processRoutingInput ? String(processRoutingInput).trim() : String(lineProductionInput || '').trim(),
              cycleTimeSeconds: cycleTimeSeconds ? Number(cycleTimeSeconds) : '',
            });
          }
          const normalizedProcessRouting = normalizeItemProcessRouting(
            routingSourceRows,
            lineProductionInput,
            cycleTimeSeconds ? Number(cycleTimeSeconds) : 0,
          );
          const processFlowValue = normalizedProcessRouting.map((step) => String(step.code || '').trim()).filter(Boolean);
          const derivedCycleTimeSeconds = normalizedProcessRouting.reduce((sum, step) => sum + Number(step.standardTime || 0), 0);
          const normalizedCode = String(code).trim();
          const existingItem = masterItems.find((item) => String(item.code || '').trim() === normalizedCode) || null;
          const materialFormValue = isMaterialSpecificationCategory(type)
            ? pickTextValue(materialForm, existingItem?.material_form || existingItem?.materialForm || '')
            : '';
          const materialFormKey = materialFormValue.toLowerCase();
          const itemStatusValue = hasImportValue(itemStatus)
            ? normalizeItemActiveStatus(itemStatus)
            : normalizeItemActiveStatus(existingItem?.item_status || existingItem?.itemStatus || 'active');
          const existingSupplierRows = itemSupplierMap.get(normalizedCode) || [];
          const existingCustomerRows = itemCustomerMap.get(normalizedCode) || [];
          const mergedSuppliers = isReplaceMode
            ? (resolvedSupplier?.id
              ? [{ vendorId: String(resolvedSupplier.id).trim(), vendorName: String(resolvedSupplier.name || resolvedSupplier.id || '').trim(), sharePercent: 100 }]
              : [])
            : (existingSupplierRows.length > 0
              ? existingSupplierRows.map((supplier) => ({
                  vendorId: String(supplier.vendorId || '').trim(),
                  vendorName: String(supplier.vendorName || supplier.vendorId || '').trim(),
                  sharePercent: Number(supplier.sharePercent || 0),
                }))
              : (resolvedSupplier?.id ? [{ vendorId: String(resolvedSupplier.id).trim(), vendorName: String(resolvedSupplier.name || resolvedSupplier.id || '').trim(), sharePercent: 100 }] : []));
          const mergedCustomers = isReplaceMode
            ? []
            : (existingCustomerRows.length > 0
              ? existingCustomerRows.map((customer) => ({
                  customerId: String(customer.customerId || '').trim(),
                  customerName: String(customer.customerName || customer.customerId || '').trim(),
                  sharePercent: Number(customer.sharePercent || 0),
                }))
              : []);
          payloads.push({
            code: normalizedCode,
            name: String(name).trim(),
            partNo: pickTextValue(partNo, existingItem?.part_no || existingItem?.partNo || ''),
            type,
            unit: pickTextValue(unit, existingItem?.unit || ''),
            model: pickTextValue(model, existingItem?.model || ''),
            weight: pickNumberValue(weight, existingItem?.weight ?? null),
            materialGrade: isMaterialSpecificationCategory(type) ? pickTextValue(materialGrade, existingItem?.material_grade || existingItem?.materialGrade || '') : '',
            grade: isMaterialSpecificationCategory(type) ? pickTextValue(grade, existingItem?.grade || '') : '',
            materialForm: materialFormValue,
            widthMm: isMaterialSpecificationCategory(type) && ['plate', 'coil'].includes(materialFormKey) ? pickOptionalNumberValue(widthMm, existingItem?.width_mm ?? existingItem?.widthMm ?? null) : null,
            thicknessMm: isMaterialSpecificationCategory(type) && ['plate', 'coil', 'pipe'].includes(materialFormKey) ? pickOptionalNumberValue(thicknessMm, existingItem?.thickness_mm ?? existingItem?.thicknessMm ?? null) : null,
            lengthMm: isMaterialSpecificationCategory(type) && ['pipe', 'wire'].includes(materialFormKey) ? pickOptionalNumberValue(lengthMm, existingItem?.length_mm ?? existingItem?.lengthMm ?? null) : null,
            diameterMm: isMaterialSpecificationCategory(type) && ['pipe', 'wire'].includes(materialFormKey) ? pickOptionalNumberValue(diameterMm, existingItem?.diameter_mm ?? existingItem?.diameterMm ?? null) : null,
            price: pickNumberValue(price, existingItem?.price ?? null),
            locationId: pickTextValue(locationIdResolved, existingItem?.location_id || existingItem?.locationId || ''),
            locationName: pickTextValue(
              getMasterWarehouseLabel(selectedWarehouse) || String(locationInput || '').trim(),
              existingItem?.location_name || existingItem?.locationName || '',
            ),
            vendorId: pickTextValue(
              resolvedSupplier?.id || '',
              existingItem?.vendor_id || existingItem?.vendorId || mergedSuppliers[0]?.vendorId || '',
            ),
            supplierName: pickTextValue(
              resolvedSupplier?.name || '',
              existingItem?.supplier_name || existingItem?.supplierName || mergedSuppliers[0]?.vendorName || '',
            ),
            lineProduction: pickTextValue(lineProductionResolved, existingItem?.line_production || existingItem?.lineProduction || ''),
            leadTimeDays: pickNumberValue(leadTimeDays, existingItem?.lead_time_days || existingItem?.leadTimeDays || 0),
            cycle: pickTextValue(cycle, existingItem?.cycle || ''),
            cycleTimeSeconds: normalizedProcessRouting.length > 0
              ? derivedCycleTimeSeconds
              : pickNumberValue(cycleTimeSeconds, existingItem?.cycle_time_seconds || existingItem?.cycleTimeSeconds || 0),
            processFlow: processFlowValue,
            processRouting: normalizedProcessRouting,
            shelfLifeDays: pickNumberValue(shelfLifeDaysValue, existingItem?.shelf_life_days || existingItem?.shelfLifeDays || 0),
            shelfLifeMonths: isReplaceMode
              ? (hasImportValue(shelfLifeMonths) ? Number(shelfLifeMonths) : null)
              : (existingItem?.shelf_life_months ?? existingItem?.shelfLifeMonths ?? null),
            movingStatus: pickTextValue(movingStatus, existingItem?.moving_status || existingItem?.movingStatus || ''),
            isSeasonal: pickBooleanValue(seasonalValue, existingItem?.is_seasonal || existingItem?.isSeasonal || false),
            itemStatus: itemStatusValue,
            inactiveRemarks: itemStatusValue === 'inactive'
              ? pickTextValue(inactiveRemarks, existingItem?.inactive_remarks || existingItem?.inactiveRemarks || '')
              : '',
            typePack: pickTextValue(typePack, existingItem?.type_pack || existingItem?.typePack || ''),
            orderLotSize: pickNumberValue(orderLotSize, existingItem?.order_lot_size || existingItem?.orderLotSize || 0),
            maxDeliveryPerRit: pickNumberValue(maxDeliveryPerRit, existingItem?.max_delivery_per_rit || existingItem?.maxDeliveryPerRit || 0),
            safetyStock: pickNumberValue(safetyStock, existingItem?.safety_stock || existingItem?.safetyStock || 0),
            packQty: pickNumberValue(packQty, existingItem?.pack_qty || existingItem?.packQty || 0),
            imageUrl: existingItem?.image_url || existingItem?.imageUrl || '',
            imageThumbUrl: existingItem?.image_thumb_url || existingItem?.imageThumbUrl || '',
            suppliers: mergedSuppliers,
            customers: mergedCustomers,
          });
          const normalizedPartNo = String(partNo || '').trim();
          const duplicateCode = existingCodes.has(normalizedCode) || seenCodesInFile.has(normalizedCode);
          const duplicatePartNo = normalizedPartNo && (existingPartNos.has(normalizedPartNo) || seenPartNosInFile.has(normalizedPartNo));
          if (duplicateCode || duplicatePartNo) {
            duplicates += 1;
            if (duplicateCode) duplicateCodeKeys.add(normalizedCode);
            if (duplicatePartNo) duplicatePartNoKeys.add(normalizedPartNo);
            duplicateReasons.push(
              `Baris ${rowNumber}${sheetName ? ` [${sheetName}]` : ''}: ${duplicateCode ? `UNIQ ${normalizedCode}` : ''}${duplicateCode && duplicatePartNo ? ' / ' : ''}${duplicatePartNo ? `Part No ${normalizedPartNo}` : ''} duplicate, tetap diproses.`,
            );
          }
          seenCodesInFile.add(normalizedCode);
          if (normalizedPartNo) seenPartNosInFile.add(normalizedPartNo);
        });
        for (const payload of payloads) {
          try {
            await apiFetch('/api/items', { method: 'POST', body: JSON.stringify(payload) });
            if (existingCodes.has(payload.code)) {
              updated += 1;
            } else {
              inserted += 1;
              existingCodes.add(payload.code);
            }
          } catch (error) {
            skipped += 1;
            skippedReasons.push(`${payload.code}: ${error.message || 'gagal simpan'}`);
          }
        }
        setItemImportDuplicateKeys({
          code: Array.from(duplicateCodeKeys),
          partNo: Array.from(duplicatePartNoKeys),
        });
        await fetchItems();
        const summaryMessage = `Import items selesai (${importMode}). Inserted: ${inserted}, Updated: ${updated}, Duplicate: ${duplicates}, Skipped: ${skipped}.`;
        showToastMessage(summaryMessage);
        const detailSections = [];
        if (duplicateReasons.length > 0) {
          detailSections.push(`Detail duplicate:\n- ${duplicateReasons.slice(0, 12).join('\n- ')}${duplicateReasons.length > 12 ? `\n- ... dan ${duplicateReasons.length - 12} lainnya` : ''}`);
        }
        if (skippedReasons.length > 0) {
          detailSections.push(`Detail skip:\n- ${skippedReasons.slice(0, 12).join('\n- ')}${skippedReasons.length > 12 ? `\n- ... dan ${skippedReasons.length - 12} lainnya` : ''}`);
        }
        if (detailSections.length > 0) {
          alert(`${summaryMessage}\n\n${detailSections.join('\n\n')}`);
        }
    } catch (error) {
      showToastMessage(`Import items gagal: ${error.message || 'Unknown error'}`);
    } finally {
      if (itemsImportRef.current) itemsImportRef.current.value = '';
      if (input) input.value = '';
    }
  };

  const handleImportProductionXls = (e) => {
    if (isStockOpnameLocked) {
      alert('Selesaikan dulu Stock Opname!');
      if (productionImportRef.current) productionImportRef.current.value = '';
      return;
    }
    const file = e.target.files[0];
    if (!file) return;
    readXlsRows(file, async (rows) => {
      if (!rows.length) { alert('File kosong.'); return; }
      try {
        const itemCodes = new Set(items.map((it) => it.code));
        const payloads = rows.map((row) => {
          const productCode = row['Product Item'] || row['Product'] || row['ProductCode'] || row['productCode'];
          const qty = row['Qty'] || row['qty'];
          if (!productCode || !qty) {
            throw new Error(`Data produksi tidak lengkap: ${productCode || '(tanpa produk)'}`);
          }
          if (!itemCodes.has(String(productCode).trim())) {
            throw new Error(`Kode produk belum ada: ${productCode}`);
          }
          if (Number(qty) <= 0) {
            throw new Error(`Qty harus > 0 untuk ${productCode}`);
          }
          return { productCode: String(productCode).trim(), qty: Number(qty) };
        });
        await postSequential(payloads, (payload) => apiFetch('/api/production/consume', { method: 'POST', body: JSON.stringify(payload) }));
        alert('Import produksi selesai.');
      } catch (error) {
        alert(`Import produksi gagal: ${error.message || 'Unknown error'}`);
      }
    });
    if (productionImportRef.current) productionImportRef.current.value = '';
  };

  const handleDownloadItemsTemplate = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const sampleWarehouse = masterWarehouses.find(Boolean) || null;
    const sampleSupplier = masterVendors.find((vendor) => String(vendor?.type || '').trim().toLowerCase() === 'supplier') || masterVendors.find(Boolean) || null;
    const samplePacking = masterPackings.find(Boolean) || null;
    const sampleCategory = masterCategories.find((category) => (
      String(category?.code || '').trim().toLowerCase() === 'fg'
      || String(category?.name || '').trim().toLowerCase().includes('finish')
    )) || masterCategories.find(Boolean) || null;
    const sampleWarehouseCode = String(sampleWarehouse?.id || 'WH-MRP1').trim();
    const sampleWarehouseName = String(sampleWarehouse?.name || 'MRP PLANT 1').trim();
    const sampleSupplierCode = String(sampleSupplier?.id || 'SUP-001').trim();
    const sampleSupplierName = String(sampleSupplier?.name || 'Sample Supplier').trim();
    const samplePackingCode = String(samplePacking?.code || 'BOX').trim();
    const sampleCategoryCode = String(sampleCategory?.code || 'FG').trim();
    const rows = [
      {
        "Kode Item": "FG-ASM-001",
        "Nama Item": "Seat Complete Assembly",
        "Part No": "CH-ASM-001",
        "Type": sampleCategoryCode,
        "Satuan": "PCS",
        "Type Pack": samplePackingCode,
        "SNP / Pack Qty": 10,
        "Order Lot Size / Qty per Lot Order": 100,
        "Max Delivery / Rit": 100,
        "Model": "SEAT-BASE-A",
        "Berat Part (Kg)": 12.5,
        "Material Grade": "",
        "Grade": "",
        "Form": "",
        "Width (mm)": "",
        "Thickness (mm)": "",
        "Length (mm)": "",
        "Diameter (mm)": "",
        "Kode Lokasi": sampleWarehouseCode,
        "Nama Lokasi": sampleWarehouseName,
        "Master Ord Warehouse": sampleWarehouseCode,
        "Nama Master Ord Warehouse": sampleWarehouseName,
        "Supplier / Vendor": sampleSupplierCode,
        "Nama Supplier / Vendor": sampleSupplierName,
        "Line Produksi / Work Center": "LOC-PR-003",
        "Process 1": "ACB",
        "Cycle Time 1 (s)": 60,
        "Process 2": "FIN",
        "Cycle Time 2 (s)": 15,
        "Process 3": "PKG",
        "Cycle Time 3 (s)": 10,
        "Lead Time (hari)": 2,
        "Shelf Life (hari)": 180,
        "Status Item": "Active",
        "Remarks Non Aktif": "",
        "Safety Stock": 5,
      },
      {
        "Kode Item": "RM-TUBE-001",
        "Nama Item": "Steel Tube 1.2mm",
        "Part No": "ST-TUBE-120",
        "Type": "RM",
        "Satuan": "MTR",
        "Type Pack": samplePackingCode,
        "SNP / Pack Qty": 50,
        "Order Lot Size / Qty per Lot Order": 500,
        "Max Delivery / Rit": 500,
        "Model": "STEEL-GRADE-A",
        "Berat Part (Kg)": 1.8,
        "Material Grade": "C31",
        "Grade": "STKM370G",
        "Form": "Pipe",
        "Width (mm)": "",
        "Thickness (mm)": 1.6,
        "Length (mm)": 886,
        "Diameter (mm)": 31.8,
        "Kode Lokasi": sampleWarehouseCode,
        "Nama Lokasi": sampleWarehouseName,
        "Master Ord Warehouse": sampleWarehouseCode,
        "Nama Master Ord Warehouse": sampleWarehouseName,
        "Supplier / Vendor": sampleSupplierCode,
        "Nama Supplier / Vendor": sampleSupplierName,
        "Line Produksi / Work Center": "LOC-PR-001",
        "Process 1": "BDG",
        "Cycle Time 1 (s)": 45,
        "Process 2": "FLW",
        "Cycle Time 2 (s)": 25,
        "Process 3": "BDP",
        "Cycle Time 3 (s)": 20,
        "Lead Time (hari)": 1,
        "Shelf Life (hari)": 365,
        "Status Item": "Active",
        "Remarks Non Aktif": "",
        "Safety Stock": 100,
      },
      {
        "Kode Item": "SA-ARM-001",
        "Nama Item": "Armrest Sub Assembly",
        "Part No": "AR-ASM-001",
        "Type": "SA",
        "Satuan": "PCS",
        "Type Pack": samplePackingCode,
        "SNP / Pack Qty": 20,
        "Order Lot Size / Qty per Lot Order": 40,
        "Max Delivery / Rit": 40,
        "Model": "SEAT-BASE-A",
        "Berat Part (Kg)": 2.15,
        "Material Grade": "",
        "Grade": "",
        "Form": "",
        "Width (mm)": "",
        "Thickness (mm)": "",
        "Length (mm)": "",
        "Diameter (mm)": "",
        "Kode Lokasi": sampleWarehouseCode,
        "Nama Lokasi": sampleWarehouseName,
        "Master Ord Warehouse": sampleWarehouseCode,
        "Nama Master Ord Warehouse": sampleWarehouseName,
        "Supplier / Vendor": sampleSupplierCode,
        "Nama Supplier / Vendor": sampleSupplierName,
        "Line Produksi / Work Center": "LOC-PR-004",
        "Process 1": "ADJ",
        "Cycle Time 1 (s)": 35,
        "Process 2": "ASP",
        "Cycle Time 2 (s)": 40,
        "Process 3": "PKG",
        "Cycle Time 3 (s)": 12,
        "Lead Time (hari)": 3,
        "Shelf Life (hari)": 90,
        "Status Item": "Active",
        "Remarks Non Aktif": "",
        "Safety Stock": 20,
      },
      {
        "Kode Item": "IM-BOLT-001",
        "Nama Item": "Bolt M8 x 20",
        "Part No": "BL-M8-20",
        "Type": "IM",
        "Satuan": "PCS",
        "Type Pack": samplePackingCode,
        "SNP / Pack Qty": 100,
        "Order Lot Size / Qty per Lot Order": 1000,
        "Max Delivery / Rit": 1000,
        "Model": "MRO-STANDARD",
        "Berat Part (Kg)": 0.01,
        "Material Grade": "",
        "Grade": "",
        "Form": "",
        "Width (mm)": "",
        "Thickness (mm)": "",
        "Length (mm)": "",
        "Diameter (mm)": "",
        "Kode Lokasi": sampleWarehouseCode,
        "Nama Lokasi": sampleWarehouseName,
        "Master Ord Warehouse": sampleWarehouseCode,
        "Nama Master Ord Warehouse": sampleWarehouseName,
        "Supplier / Vendor": sampleSupplierCode,
        "Nama Supplier / Vendor": sampleSupplierName,
        "Line Produksi / Work Center": "LOC-PR-002",
        "Process 1": "EDGE",
        "Cycle Time 1 (s)": 0,
        "Process 2": "INS",
        "Cycle Time 2 (s)": 0,
        "Process 3": "PKG",
        "Cycle Time 3 (s)": 5,
        "Lead Time (hari)": 2,
        "Shelf Life (hari)": 720,
        "Status Item": "Active",
        "Remarks Non Aktif": "",
        "Safety Stock": 500,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Items");
    XLSX.writeFile(wb, "Template_Items.xlsx");
  };

  const handleExportItemsXls = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = masterItems.map((item) => {
      const suppliers = (itemSupplierMap.get(item.code) || []).map((row) => row.vendorId).filter(Boolean).join(', ');
      const customers = (itemCustomerMap.get(item.code) || []).map((row) => row.customerId).filter(Boolean).join(', ');
      const warehouse = masterWarehousesById.get(String(item.location_id || '').trim()) || null;
      const locationLabel = getMasterWarehouseLabel(warehouse) || item.location_name || item.location_id || '';
      const workCenter = masterLocationsById.get(String(item.line_production || '').trim()) || null;
      const workCenterLabel = workCenter ? getMasterLocationLabel(workCenter) : item.line_production || '';
      const routingSteps = Array.isArray(item.process_routing) && item.process_routing.length > 0
        ? item.process_routing
        : Array.isArray(item.process_flow) && item.process_flow.length > 0
          ? item.process_flow
          : [];
      const routingLabel = routingSteps.map((step, index) => {
        const code = String(step?.code || step?.processCode || step || '').trim();
        const name = String(step?.name || step?.processName || '').trim();
        const cycle = Number(step?.standardTime ?? step?.standard_time ?? 0);
        const title = [code, name].filter(Boolean).join(' - ') || code || name || `Step ${index + 1}`;
        return `${index + 1}. ${title}${Number.isFinite(cycle) ? ` (${cycle}s)` : ''}`;
      }).filter(Boolean).join(' | ');
      const firstRoutingStep = routingSteps[0] || null;
      const firstRoutingCode = String(firstRoutingStep?.code || firstRoutingStep?.processCode || firstRoutingStep || '').trim();
      return {
        "Kode Item": item.code,
        "Nama Item": item.name,
        "Part No": item.part_no || item.partNo || '',
        "Type": item.type,
        "Satuan": item.unit,
        "SNP": item.pack_qty ?? '',
        "Type Pack": item.type_pack || '',
        "Order Lot Size": item.order_lot_size ?? '',
        "Max Delivery / Rit": item.max_delivery_per_rit ?? '',
        "Model": formatModelCodes(masterModelsMap, resolveModelCodesFromMaster(item.model)) || item.model || '',
        "Berat Part (kg)": item.weight ?? '',
        "Material Grade": item.material_grade || item.materialGrade || '',
        "Grade": item.grade || '',
        "Form": item.material_form || item.materialForm || '',
        "Width (mm)": item.width_mm ?? item.widthMm ?? '',
        "Thickness (mm)": item.thickness_mm ?? item.thicknessMm ?? '',
        "Length (mm)": item.length_mm ?? item.lengthMm ?? '',
        "Diameter (mm)": item.diameter_mm ?? item.diameterMm ?? '',
        "Master Ord Warehouse": locationLabel,
        "Nama Master Ord Warehouse": item.location_name || locationLabel || '',
        "Work Center": workCenterLabel,
        "Master Proses": getMasterProcessLabel(masterProcessesByCode.get(firstRoutingCode)) || firstRoutingCode || workCenterLabel || '',
        "Routing Proses": routingLabel,
        "Lead Time (hari)": item.lead_time_days ?? '',
        "Cycle": item.cycle || '',
        "Cycle Time (s)": item.cycle_time_seconds ?? '',
        Supplier: suppliers,
        Customers: customers,
        "Shelf Life (hari)": item.shelf_life_days ?? (item.shelf_life_months ? Math.round(Number(item.shelf_life_months) * 30) : ''),
        "Moving Status": item.moving_status || '',
        Seasonal: !!item.is_seasonal,
        "Status Item": normalizeItemActiveStatus(item.item_status || item.itemStatus) === 'inactive' ? 'Non Aktif' : 'Active',
        "Remarks Non Aktif": normalizeItemActiveStatus(item.item_status || item.itemStatus) === 'inactive' ? (item.inactive_remarks || item.inactiveRemarks || '') : '',
        "Safety Stock": item.safety_stock ?? '',
        "Image URL": item.image_url || '',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Master Items");
    XLSX.writeFile(wb, `Master_Items_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportBomProjectXls = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const triggerStaticDownload = () => {
      const anchor = document.createElement('a');
      anchor.href = '/BOM_Import_By_Project.xlsx';
      anchor.download = 'BOM_Import_By_Project.xlsx';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    };
    try {
      const report = await apiFetch('/api/master/bom/project-report');
      const projects = Array.isArray(report?.projects) ? report.projects : [];
      if (projects.length === 0) {
        triggerStaticDownload();
        showToastMessage('Data report kosong, memakai file laporan terakhir yang tersedia.', '', null, 'success');
        return;
      }
      const columns = [
        'Level',
        'Row Type',
        'Parent Code',
        'Kode Item',
        'Nama Item',
        'Model',
        'Tipe',
        'Qty (Use)',
        'UOM',
        'Berat (Kg)',
        'Scrap %',
        'Lead Time',
        'Line',
        'Process List',
        'Process Code',
        'Consumption Basis',
        'Cycle Time (s)',
        'Packing',
        'Revision No',
        'Effective Start',
        'Effective End',
        'Yield Factor',
        'Position Code',
        'Substitute Codes',
        'BOM Version',
        'Reference',
      ];
      const sanitizeSheetName = (value, fallback = 'Project') => {
        const raw = String(value || '').trim() || fallback;
        const cleaned = raw.replace(/[\\/?*\[\]:]/g, ' ').replace(/\s+/g, ' ').trim();
        return (cleaned || fallback).slice(0, 31);
      };
      const uniqueSheetName = (name, usedNames) => {
        let base = sanitizeSheetName(name);
        if (!base) base = 'Project';
        let candidate = base;
        let counter = 2;
        while (usedNames.has(candidate)) {
          const suffix = `_${counter}`;
          candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
          counter += 1;
        }
        usedNames.add(candidate);
        return candidate;
      };
      const workbook = XLSX.utils.book_new();
      const usedSheetNames = new Set();
      const summaryRows = projects.map((project) => ({
        'Project / BOM Version': project.bomVersion || '-',
        'Sheet Name': project.sheetName || project.bomVersion || '-',
        'Parent Headers': Number(project.parentCount || 0),
        'Total Rows': Number(project.rowCount || 0),
        'Child Rows': Number(project.childCount || 0),
        'Root Rows': Number(project.rootCount || 0),
        'Empty Routing Header': Number(project.emptyRoutingHeaders || 0),
        'Empty Routing Child': Number(project.emptyRoutingChildren || 0),
      }));
      const summarySheet = XLSX.utils.json_to_sheet(summaryRows, {
        header: [
          'Project / BOM Version',
          'Sheet Name',
          'Parent Headers',
          'Total Rows',
          'Child Rows',
          'Root Rows',
          'Empty Routing Header',
          'Empty Routing Child',
        ],
      });
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');
      projects.forEach((project, index) => {
        const rows = Array.isArray(project.rows) ? project.rows : [];
        const sheetName = uniqueSheetName(project.sheetName || project.bomVersion || `Project ${index + 1}`, usedSheetNames);
        const ws = XLSX.utils.json_to_sheet(rows, { header: columns });
        XLSX.utils.book_append_sheet(workbook, ws, sheetName);
      });
      const dateLabel = new Date().toISOString().split('T')[0];
      XLSX.writeFile(workbook, `BOM_Import_By_Project_${dateLabel}.xlsx`);
      showToastMessage('Export BOM per project berhasil dibuat.', '', null, 'success');
    } catch (error) {
      triggerStaticDownload();
      showToastMessage(`Export BOM per project gagal dari server, memakai file laporan terakhir.`, '', null, 'success');
    }
  };

  const handleDownloadProductionTemplate = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = [
      { "Product Item": "AS-FR-FRAME", "Qty": 10 },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Production");
    XLSX.writeFile(wb, "Template_Production.xlsx");
  };

  const handleOpenCreateUserForm = () => {
    setEditingUserId(null);
    setNewUserForm({
      username: '',
      password: '',
      role: 'user',
      supplierId: '',
      permissions: buildRolePresetPermissions('user'),
    });
    setShowUserFormDrawer(true);
  };

  const handleUserRoleChange = (nextRole) => {
    setNewUserForm((prev) => ({
      ...prev,
      role: nextRole,
      supplierId: nextRole === 'supplier' ? prev.supplierId : '',
      permissions: buildRolePresetPermissions(nextRole),
    }));
  };

  const handleEditUser = (userItem) => {
    setEditingUserId(userItem.id);
    setNewUserForm({
      username: userItem.username,
      password: '',
      role: userItem.role || 'user',
      supplierId: userItem.supplier_id || userItem.supplierId || '',
      permissions: { ...defaultUserPermissions, ...(userItem.permissions || {}) },
    });
    setShowUserFormDrawer(true);
  };

  const getEnabledPermissionKeys = (permissions = {}) => (
    Object.keys(permissions).filter((key) => permissions[key])
  );

  const getPermissionGroupSummary = (permissions = {}, keys = []) => {
    const enabledCount = keys.filter((key) => permissions[key]).length;
    return {
      enabledCount,
      totalCount: keys.length,
      allEnabled: keys.length > 0 && enabledCount === keys.length,
      someEnabled: enabledCount > 0 && enabledCount < keys.length,
    };
  };

  const handlePermissionToggle = (key, checked) => {
    setNewUserForm((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [key]: checked },
    }));
  };

  const handlePermissionGroupToggle = (keys, checked) => {
    setNewUserForm((prev) => {
      const nextPermissions = { ...prev.permissions };
      keys.forEach((key) => {
        nextPermissions[key] = checked;
      });
      return {
        ...prev,
        permissions: nextPermissions,
      };
    });
  };

  const formatUserCreatedAt = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getFifoStatusBadge = (status) => {
    if (status === 'Active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Low Stock') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Expired' || status === 'Quarantine') return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const getFifoQualityBadge = (status) => {
    if (status === 'OK') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'HOLD') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-red-50 text-red-700 border-red-200';
  };

  const getInventoryStatusBadge = (status) => {
    if (status === 'Minus') return 'bg-rose-50 text-rose-700 border-rose-200';
    if (status === 'Critical') return 'bg-red-50 text-red-700 border-red-200';
    if (status === 'Reserved') return 'bg-amber-50 text-amber-700 border-amber-200';
    if (status === 'Active') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'Inactive') return 'bg-slate-100 text-slate-600 border-slate-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  const handleFifoReceive = () => {
    if (!selectedFifoKanban) {
      alert('Pilih kanban terlebih dahulu.');
      return;
    }
    const selected = fifoKanbanItems.find((item) => item.kanbanId === selectedFifoKanban);
    const inventory = inventoryItems.find((item) => item.kanbanId === selectedFifoKanban);
    const now = new Date().toISOString().split('T')[0];
    const nextSequence = Math.max(0, ...filteredFifoLots.map((lot) => Number(lot.fifoSequence || 0))) + 1;
    const autoQty = Number(inventory?.kanbanQty || inventory?.minQty || 0);
    if (!autoQty) {
      alert('Kanban Qty belum tersedia.');
      return;
    }
    const lotNumber = `LOT-${now.replaceAll('-', '')}-${String(nextSequence).padStart(3, '0')}`;
    const batchNumber = selected?.category === 'Raw Material' ? `BATCH-${String(nextSequence).padStart(3, '0')}` : '';
    const newLot = {
      id: String(Date.now()),
      kanbanId: selectedFifoKanban,
      lotNumber,
      batchNumber,
      receivedDate: now,
      expiryDate: '',
      fifoSequence: nextSequence,
      location: inventory?.location || selected?.locationFIFO || '',
      initialQty: autoQty,
      remainingQty: autoQty,
      status: inventory?.minQty && autoQty <= inventory.minQty ? 'Low Stock' : 'Active',
      daysInStock: 0,
      qualityStatus: 'OK',
      supplier: inventory?.supplier || '',
      dnNumber: `DN-${String(Date.now()).slice(-6)}`,
      rnNumber: `RN-${String(Date.now()).slice(-6)}`,
    };
    setFifoLots((prev) => [...prev, newLot]);
    setInventoryItems((prev) =>
      prev.map((item) =>
        item.kanbanId === selectedFifoKanban
          ? { ...item, onHand: Number(item.onHand || 0) + autoQty }
          : item
      )
    );
  };

  const handleFifoIssue = () => {
    if (!selectedFifoKanban) {
      alert('Pilih kanban terlebih dahulu.');
      return;
    }
    const inventory = inventoryItems.find((item) => item.kanbanId === selectedFifoKanban);
    const issueQty = Number(inventory?.kanbanQty || 0);
    if (!issueQty) {
      alert('Kanban Qty belum tersedia.');
      return;
    }
    if (issueQty > fifoTotalStock) {
      alert(`Stok tidak cukup. Tersedia: ${fifoTotalStock}`);
      return;
    }
    let remaining = issueQty;
    const updated = filteredFifoLots.map((lot) => ({ ...lot }));
    const consumedLots = [];
    for (let i = 0; i < updated.length && remaining > 0; i += 1) {
      const lot = updated[i];
      if (lot.status === 'Active' && lot.remainingQty > 0) {
        const qty = Math.min(remaining, lot.remainingQty);
        lot.remainingQty -= qty;
        if (lot.remainingQty === 0) {
          lot.status = 'Depleted';
        }
        consumedLots.push({
          batchNo: lot.batchNumber || lot.lotNumber || lot.batch_no || lot.batchNo || lot.id,
          qty,
        });
        remaining -= qty;
      }
    }
    setFifoLots((prev) => prev.map((lot) => updated.find((u) => u.id === lot.id) || lot));
    setInventoryItems((prev) =>
      prev.map((item) =>
        item.kanbanId === selectedFifoKanban
          ? { ...item, onHand: Math.max(0, Number(item.onHand || 0) - issueQty) }
          : item
      )
    );
    const lotSummary = buildLotSummaryText(consumedLots, { label: 'Lot terpakai' });
    showToastMessage(
      `Issue FIFO selesai. Stok terpotong ${formatNumber0(issueQty)}${lotSummary ? ` | ${lotSummary}` : ''}.`,
      '',
      null,
      'success',
    );
  };

  const handleFifoDelete = (lotId) => {
    if (!window.confirm('Hapus lot FIFO ini?')) return;
    setFifoLots((prev) => prev.filter((lot) => lot.id !== lotId));
  };

  const handleInventoryDelete = (itemId) => {
    if (!window.confirm('Hapus item inventory ini?')) return;
    const target = String(itemId || '').trim();
    setInventoryItems((prev) => prev.filter((item) => {
      const keys = [item.id, item.kanbanId, item.kanban_id, item.itemCode, item.item_code]
        .map((value) => String(value || '').trim())
        .filter(Boolean);
      return !keys.includes(target);
    }));
    if (selectedFifoKanban === itemId) {
      setSelectedFifoKanban('');
    }
  };

  const toggleRequestSelection = (requestId) => {
    setSelectedRequestIds((prev) => (
      prev.includes(requestId) ? prev.filter((id) => id !== requestId) : [...prev, requestId]
    ));
  };

  const handleRequestDnBatch = async ({ remarksBySupplier = null, remarks = '', approveBeforeDn = false } = {}) => {
    if (selectedRequestIds.length === 0) {
      showToastMessage('Pilih minimal 1 request.', '', null, 'warning');
      return { ok: false, action: approveBeforeDn ? 'approve-dn' : 'dn', error: 'Pilih minimal 1 request.' };
    }
    const selectedRows = selectedRequestIds
      .map((id) => kanbanRequests.find((reqRow) => reqRow.id === id))
      .filter(Boolean);
    const eligibleIds = selectedRequestIds.filter((id) => {
      const row = kanbanRequests.find((reqRow) => reqRow.id === id);
      if (!row) return false;
      const statusKey = String(row?.status || 'requested').trim().toLowerCase();
      return ['triggered', 'requested', 'approved', 'production_ready'].includes(statusKey) && !row?.dn_id;
    });
    const localSkipped = selectedRows
      .filter((row) => !eligibleIds.includes(row.id))
      .map((row) => ({
        id: row.id,
        itemCode: row.item_code,
        requestQty: Number(row.request_qty || 0),
        reason: row?.dn_id ? 'dn_linked' : 'status',
        status: row.status,
        dnId: row.dn_id || null,
      }));
    if (eligibleIds.length === 0) {
      const message = `Tidak ada request yang valid untuk dibuat DN.
Kemungkinan status masih ${getKanbanRequestStatusLabel(selectedRows[0]) || 'Pending'}, sudah punya DN, atau belum lolos eligibility DN.
${describeKanbanSelectionIssues(selectedRows, { mode: 'dn' })}`;
      showToastMessage(message, '', null, 'warning');
      return { ok: false, action: approveBeforeDn ? 'approve-dn' : 'dn', error: message, result: { skipped: localSkipped }, selectedRows };
    }
    const invalidSupplierItems = [];
    const invalidRoleItems = [];
    const invalidFlowItems = [];
    const validIds = eligibleIds.filter((id) => {
      const row = kanbanRequests.find((reqRow) => reqRow.id === id);
      if (!row) return false;
      const flowMeta = getKanbanRequestFlowMeta(row);
      if (flowMeta.key !== 'supplier-dn') {
        invalidFlowItems.push(`${row.item_code} (${flowMeta.label})`);
        localSkipped.push({ id: row.id, itemCode: row.item_code, requestQty: Number(row.request_qty || 0), reason: 'invalid_flow' });
        return false;
      }
      const masterItem = masterItemsByCode.get(row.item_code);
      const supplierMeta = resolveItemPrimarySupplier(row.item_code, masterItem);
      const supplier = String(supplierMeta.supplierCode || supplierMeta.supplierName || '').trim();
      if (!supplier) {
        invalidSupplierItems.push(row.item_code);
        localSkipped.push({ id: row.id, itemCode: row.item_code, requestQty: Number(row.request_qty || 0), reason: 'missing_supplier' });
        return false;
      }
      const vendor = masterVendors.find((v) => String(v.id).toLowerCase() === supplier.toLowerCase()
        || String(v.name || '').toLowerCase() === supplier.toLowerCase());
      const vendorRole = String(vendor?.role || '').trim().toLowerCase();
      if (vendorRole && vendorRole !== 'delivery note') {
        invalidRoleItems.push(row.item_code);
        localSkipped.push({ id: row.id, itemCode: row.item_code, requestQty: Number(row.request_qty || 0), supplier, reason: 'invalid_role' });
        return false;
      }
      return true;
    });
    if (invalidSupplierItems.length > 0) {
      const preview = Array.from(new Set(invalidSupplierItems)).slice(0, 3).join(', ');
      const suffix = invalidSupplierItems.length > 3 ? ` dan ${invalidSupplierItems.length - 3} lainnya` : '';
      showToastMessage(`Supplier Master Item belum diisi untuk item: ${preview}${suffix}.`);
    }
    if (invalidRoleItems.length > 0) {
      const preview = Array.from(new Set(invalidRoleItems)).slice(0, 3).join(', ');
      const suffix = invalidRoleItems.length > 3 ? ` dan ${invalidRoleItems.length - 3} lainnya` : '';
      showToastMessage(`Supplier bukan role Delivery Note untuk item: ${preview}${suffix}.`);
    }
    if (invalidFlowItems.length > 0) {
      const preview = Array.from(new Set(invalidFlowItems)).slice(0, 3).join(', ');
      const suffix = invalidFlowItems.length > 3 ? ` dan ${invalidFlowItems.length - 3} lainnya` : '';
      showToastMessage(`Request bukan flow Supplier DN: ${preview}${suffix}.`);
    }
    if (validIds.length === 0) {
      const message = `Tidak ada request yang valid untuk dibuat DN.
${describeKanbanSelectionIssues(selectedRows, { mode: 'dn' })}`;
      showToastMessage(message, '', null, 'warning');
      return { ok: false, action: approveBeforeDn ? 'approve-dn' : 'dn', error: message, result: { skipped: localSkipped }, selectedRows };
    }
    if (eligibleIds.length !== selectedRequestIds.length) {
      showToastMessage(`Sebagian request di-skip karena status tidak valid atau sudah punya DN.
${describeKanbanSelectionIssues(selectedRows, { mode: 'dn' })}`);
    }
    try {
      const result = await apiFetch('/api/kanban/requests/batch-dn', {
        method: 'POST',
        body: JSON.stringify({
          requestIds: validIds,
          remarksBySupplier,
          remarks,
          approveBeforeDn,
        }),
      });
      const resultPayload = result || {};
      resultPayload.skipped = [...localSkipped, ...(Array.isArray(resultPayload?.skipped) ? resultPayload.skipped : [])];
      setSelectedRequestIds([]);
      const dns = Array.isArray(resultPayload?.dns) ? resultPayload.dns : resultPayload?.dn ? [resultPayload.dn] : [];
      const skippedCount = Array.isArray(resultPayload?.skipped) ? resultPayload.skipped.length : 0;
      const approvedCount = Array.isArray(resultPayload?.approvedIds) ? resultPayload.approvedIds.length : 0;
      const dnLabels = dns.map((dn) => dn?.dn_number).filter(Boolean);
      const dnText = dnLabels.length ? dnLabels.join(', ') : '';
      const dnPrefix = dnText ? `DN ${dnText}` : 'DN';
      const approvePrefix = approveBeforeDn ? `Approve + ${dnPrefix}` : dnPrefix;
      const approvedNote = approveBeforeDn && approvedCount > 0 ? ` (${approvedCount} di-approve dulu)` : '';
      showToastMessage(`${approvePrefix} dibuat untuk ${validIds.length} request${approvedNote}.${skippedCount ? ` (${skippedCount} di-skip)` : ''}`);
      if (skippedCount) {
        console.warn('Batch DN skipped rows:', resultPayload.skipped);
      }
      await fetchKanbanRequests();
      await fetchDeliveryNotes();
      return { ok: true, action: approveBeforeDn ? 'approve-dn' : 'dn', result: resultPayload, selectedRows };
    } catch (error) {
      const errorResult = error.response ? { ...error.response } : {};
      errorResult.skipped = [...localSkipped, ...(Array.isArray(errorResult.skipped) ? errorResult.skipped : [])];
      return {
        ok: false,
        action: approveBeforeDn ? 'approve-dn' : 'dn',
        error: error.message || 'Gagal membuat DN.',
        result: errorResult,
        selectedRows,
        status: error.status || null,
      };
    }
  };

  const executeScanResultFlow = async (result, options = {}) => {
    if (!result) {
      return { ok: false, reason: 'Hasil scan belum tersedia.' };
    }
    if (result.scanPreviewError) {
      return { ok: false, reason: result.scanPreviewError };
    }
    const actionType = String(result?.actionType || '').trim();
    const categoryText = [
      result?.itemCategoryCode,
      result?.itemCategoryLabel,
      result?.category,
      result?.actionLabel,
      result?.actionHint,
      result?.cardMeta?.itemCategoryCode,
      result?.cardMeta?.itemCategoryLabel,
    ].map((value) => String(value || '').trim().toLowerCase()).join(' ');
    const issueAction = actionType === 'issue'
      || actionType === 'consumption'
      || actionType === 'consumption_only'
      || /\brm\b|raw|indirect|consum/.test(categoryText);
    const routingAction = actionType === 'routing_execution';
    const subconAction = actionType === 'external_transfer';
    const verificationOnly = actionType === 'verification_only';

    try {
      if (verificationOnly) {
        return {
          ok: true,
          actionType,
          message: `Part ${result.itemCode || result.kanbanId} terverifikasi. Scan QR Kanban ID untuk transaksi.`,
        };
      }
      if (issueAction) {
        const outcome = await consumeStockFromScan(result);
        if (!outcome.ok) return { ok: false, reason: outcome.reason || 'Gagal potong stok.' };
        return { ok: true, actionType };
      }
      if (routingAction) {
        const currentStatus = String(result.processState?.status || result.currentProcess?.status || '').trim().toLowerCase();
        const currentStepStatus = String(result.processState?.currentStep?.status || '').trim().toLowerCase();
        const isInProcess = currentStatus === 'in_process' || currentStepStatus === 'started' || currentStepStatus === 'in_process';
        const outcome = isInProcess
          ? await handleKanbanProcessFinish(result)
          : await handleKanbanProcessStart(result);
        if (!outcome.ok) return { ok: false, reason: outcome.reason || (isInProcess ? 'Gagal finish proses.' : 'Gagal start proses.') };
        const transactionMode = outcome?.productionTransaction?.mode || '';
        const transactionMessage = transactionMode === 'draft_review'
          ? ' Scan proses tersimpan; transaksi abnormal masuk Draft Produksi untuk review admin.'
          : transactionMode === 'posted'
            ? (isInProcess ? ' Hasil produksi berhasil diposting.' : ' Konsumsi BOM berhasil diposting.')
            : '';
        return {
          ok: true,
          actionType,
          message: `${isInProcess ? 'Finish proses tersimpan.' : 'Start proses tersimpan.'}${transactionMessage}`,
        };
      }
      if (subconAction) {
        if (isProductionUser || options.source === 'camera') {
          return { ok: false, reason: 'Kartu ini termasuk flow Subcon dan tidak diproses otomatis.' };
        }
        setMainTab('subcon');
        return { ok: true, actionType };
      }
      return { ok: false, reason: 'Kategori item belum dikenali.' };
    } catch (error) {
      return { ok: false, reason: error.message || 'Gagal eksekusi scan.' };
    }
  };

  useEffect(() => {
    fetchScanPreviewRef.current = fetchScanPreview;
  }, [fetchScanPreview]);

  useEffect(() => {
    executeScanResultFlowRef.current = executeScanResultFlow;
  });

  const stopScanner = useCallback(async () => {
    scanStartTokenRef.current += 1;
    scanStartPendingRef.current = false;
    if (scanInstanceRef.current) {
      try {
        await scanInstanceRef.current.stop();
      } catch (error) {
        console.warn('Failed to stop scanner:', error);
      }
      try {
        scanInstanceRef.current.destroy();
      } catch (error) {
        console.warn('Failed to destroy scanner:', error);
      }
      scanInstanceRef.current = null;
    }
    setScanCameraStatus('');
  }, []);

  const startScanner = useCallback(async () => {
    if (kanbanSubTab !== 'scan' || scanMode !== 'camera') return;
    if (!scanVideoRef.current) return;
    if (scanInstanceRef.current || scanStartPendingRef.current) return;

    const token = scanStartTokenRef.current + 1;
    scanStartTokenRef.current = token;
    scanStartPendingRef.current = true;
    setScanCameraStatus('Meminta akses kamera...');
    try {
      const qrModule = await import('qr-scanner');
      if (scanStartTokenRef.current !== token) return;
      const QrScanner = qrModule.default || qrModule;
      const scanner = new QrScanner(
        scanVideoRef.current,
        async (result) => {
          const value = result?.data || '';
          const now = Date.now();
          if (!value) return;
          if (scanAutoProcessingRef.current) return;
          if (lastScanRef.current.value === value && now - lastScanRef.current.time < 7000) {
            return;
          }
          scanAutoProcessingRef.current = true;
          lastScanRef.current = { value, time: now };
          setScanCameraStatus('QR terbaca, memproses...');
          try {
            if (/^(?:MSKS\|LBL\||INB-)/i.test(value)) {
              if (!canEditSchedules) {
                setScanError('Anda tidak memiliki akses Penerimaan Aktual.');
                setScanCameraStatus('Akses penerimaan tidak tersedia.');
                return;
              }
              setScanError('');
              setScanResults([]);
              setScanActiveResult(null);
              setIncomingQuickAction({
                type: 'schedule',
                nonce: Date.now(),
                source: 'unified-camera-scan',
                scanValue: value,
              });
              setMainTab('monitoring');
              setScanCameraStatus('Label inbound terbaca. Membuka form penerimaan...');
              return;
            }
            const payload = parseScanLine(value);
            const built = await (fetchScanPreviewRef.current || fetchScanPreview)(payload, 0);
            if (built.scanPreviewError) {
              setScanError(built.scanPreviewError);
              pushScanHistory({
                status: 'error',
                kanbanId: built.kanbanId,
                itemCode: built.itemCode,
                itemName: built.itemName,
                actionLabel: built.actionLabel,
                message: built.scanPreviewError,
              });
              setScanResults([]);
              setScanActiveResult(null);
              setScanCameraStatus('QR tidak valid. Siap scan berikutnya.');
              return;
            }
            const outcome = await executeScanResultFlowRef.current?.(built, { source: 'camera' });
            if (outcome?.ok) {
              setScanError('');
              pushScanHistory({
                status: 'success',
                kanbanId: built.kanbanId,
                itemCode: built.itemCode,
                itemName: built.itemName,
                actionLabel: built.actionLabel,
                message: buildScanHistoryMessage(built, outcome),
              });
              setScanResults([]);
              setScanActiveResult(null);
              setScanCameraStatus('Scan tersimpan. Siap scan berikutnya.');
            } else {
              const reason = outcome?.reason || 'Gagal eksekusi scan.';
              setScanError(reason);
              pushScanHistory({
                status: 'error',
                kanbanId: built.kanbanId,
                itemCode: built.itemCode,
                itemName: built.itemName,
                actionLabel: built.actionLabel,
                message: reason,
              });
              setScanResults([]);
              setScanActiveResult(null);
              setScanCameraStatus('Gagal memproses. Siap scan berikutnya.');
            }
          } catch (scanError) {
            setScanError(scanError.message || 'Gagal memproses QR.');
            setScanCameraStatus('Gagal memproses. Siap scan berikutnya.');
          } finally {
            lastScanRef.current = { value, time: Date.now() };
            window.setTimeout(() => {
              scanAutoProcessingRef.current = false;
            }, 600);
          }
        },
        {
          returnDetailedScanResult: true,
          preferredCamera: 'environment',
        },
      );
      if (scanStartTokenRef.current !== token) {
        try {
          scanner.destroy();
        } catch (destroyError) {
          console.warn('Failed to destroy stale scanner:', destroyError);
        }
        return;
      }
      scanInstanceRef.current = scanner;
      await scanner.start();
      if (scanStartTokenRef.current !== token) {
        try {
          await scanner.stop();
        } catch (stopError) {
          console.warn('Failed to stop stale scanner:', stopError);
        }
        try {
          scanner.destroy();
        } catch (destroyError) {
          console.warn('Failed to destroy stale scanner:', destroyError);
        }
        return;
      }
      setScanError('');
      setScanCameraStatus('Kamera aktif');
    } catch (error) {
      await stopScanner();
      setScanCameraEnabled(false);
      setScanError(getScanCameraErrorMessage(error));
    } finally {
      if (scanStartTokenRef.current === token) {
        scanStartPendingRef.current = false;
      }
    }
  }, [canEditSchedules, kanbanSubTab, pushScanHistory, scanMode, setMainTab, stopScanner]);

  const handleBatchApproveAndDn = async () => handleRequestDnBatch({ approveBeforeDn: true });

  const openInventoryDetail = (item) => {
    setInventoryDetailItem(item);
    setInventoryDetailOpen(true);
    setFifoSimActive(false);
    setFifoSimStep(0);
  };

  const closeInventoryDetail = () => {
    setInventoryDetailOpen(false);
    setInventoryDetailItem(null);
    setFifoSimActive(false);
    setFifoSimStep(0);
  };

  const handleSyncInventoryFromKanban = () => {
    if (!kanbanSettings.length) {
      alert('Data master kanban belum tersedia.');
      return;
    }
    const reservedStatuses = new Set(['triggered', 'requested', 'approved', 'production_ready', 'dn_created', 'scheduled', 'in_transit']);
    const terminalDnStatuses = new Set(['closed', 'received', 'cancelled', 'canceled', 'rejected']);
    const reservedTotals = new Map();
    (kanbanRequests || []).forEach((request) => {
      const itemCode = request.item_code || '';
      const status = String(request.status || '').toLowerCase();
      const dnStatus = String(request.dn_status || '').toLowerCase();
      if (!itemCode || !reservedStatuses.has(status)) return;
      if (request.dn_id && terminalDnStatuses.has(dnStatus)) return;
      reservedTotals.set(itemCode, Number(reservedTotals.get(itemCode) || 0) + Number(request.request_qty || 0));
    });
    const synced = kanbanSettings.map((row) => {
      const masterItem = masterItemsByCode.get(row.item_code);
      const masterLocation = masterLocationsById.get(masterItem?.location_id);
      const supplierMeta = resolveItemPrimarySupplier(row.item_code, masterItem);
      const locationCode = String(masterLocation?.id || masterItem?.location_id || row.drop_zone || '').trim();
      const locationName = String(masterLocation?.name || masterItem?.location_name || '').trim();
      const category = masterItem?.type || row.item_type || '';
      const kanbanId = buildKanbanId(row.item_code || '', category);
      const kanbanQty = Number(row.lot_qty || 0);
      const maxQty = Number(row.effective_max_qty ?? row.max_qty ?? 0);
      const minQty = Number(row.min_qty || 0);
      const noOfCards = kanbanQty ? Math.ceil(maxQty / kanbanQty) : 0;
      const onHand = Number(masterItem?.stock_qty || 0);
      const reserved = Number(reservedTotals.get(row.item_code) || 0);
      const available = onHand - reserved;
      let status = 'Active';
      if (available < 0) {
        status = 'Minus';
      } else if (minQty > 0 && available <= minQty) {
        status = 'Critical';
      } else if (reserved > 0) {
        status = 'Reserved';
      }
      return {
        id: kanbanId,
        kanbanId,
        itemCode: row.item_code || '',
        itemName: masterItem?.name || row.item_name || '',
        category,
        categoryCode: String(masterItem?.type || row.item_type || '').trim(),
        categoryLabel: getCategoryLabel(masterItem?.type || row.item_type || ''),
        locationCode,
        locationName,
        location: locationCode || locationName || '',
        onHand,
        reserved,
        available,
        minQty,
        maxQty,
        noOfCards,
        kanbanQty,
        supplierCode: supplierMeta.supplierCode,
        supplierName: supplierMeta.supplierName,
        supplier: supplierMeta.supplier,
        leadTime: Number(masterItem?.lead_time_days ?? row.lead_time_days ?? 0),
        uom: masterItem?.unit || '',
        status,
      };
    });
    setInventoryItems(synced);
  };

  const buildReportQuery = () => {
    const params = new URLSearchParams();
    if (reportStart) params.set('start', reportStart);
    if (reportEnd) params.set('end', reportEnd);
    if (reportSupplier) params.set('supplier', reportSupplier);
    const query = params.toString();
    return query ? `?${query}` : '';
  };

  const fetchReport = async () => {
    setReportLoading(true);
    try {
      const query = buildReportQuery();
      const data = await apiFetch(`/api/reports/supplier-performance${query}`);
      setReportSummary(data?.summary || null);
      setReportRows(Array.isArray(data?.suppliers) ? data.suppliers : []);
    } catch (error) {
      alert('Gagal memuat report.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportReportExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const exportRows = reportRows.map(row => ({
      Supplier: row?.supplier?.name || row?.supplier?.code || resolveSupplierLabel(row),
      'Kode Supplier': row?.supplier?.code || row?.supplier || '',
      'Kategori Supplier': row?.supplier?.category || '',
      'Total Score': row?.summary?.weightedScore ?? 0,
      Rating: row?.summary?.ratingLabel || '',
      'Ketepatan Waktu %': row?.summary?.timeScore ?? 0,
      'Fulfillment Qty %': row?.summary?.qtyScoreRaw ?? row?.summary?.qtyScore ?? 0,
      'QC Incoming %': row?.summary?.qcScore ?? 0,
      'Score SNP %': row?.summary?.snpScore ?? '',
      'SNP Diperiksa': row?.summary?.snpChecked ?? 0,
      'SNP Tidak Sesuai': row?.summary?.snpMismatch ?? 0,
      Jadwal: row?.summary?.totalSchedules ?? 0,
      'On Time': row?.summary?.onTime ?? 0,
      'Early + On Time': row?.summary?.earlyOnTime ?? 0,
      Late: row?.summary?.late ?? 0,
      'Late Completion': row?.summary?.lateCompletion ?? 0,
      'Partial OK': row?.summary?.partialOnTime ?? 0,
      'Partial Late': row?.summary?.partialLate ?? 0,
      'Too Early': row?.summary?.tooEarly ?? 0,
      Pending: row?.summary?.pending ?? 0,
      'Qty Rencana': row?.summary?.requestQty ?? 0,
      'Qty Diterima': row?.summary?.receivedQty ?? 0,
      'On Time Qty': row?.summary?.onTimeQty ?? 0,
      'Late Qty': row?.summary?.lateQty ?? 0,
      'QC Open': row?.summary?.qcOpen ?? 0,
      'QC Reject': row?.summary?.qcReject ?? 0,
      'Total DN': row?.summary?.dnCount ?? 0,
      'DN Completed': row?.summary?.dnCompleted ?? 0,
      'DN Pending': row?.summary?.dnPending ?? 0,
      'DN Selisih/Reject': row?.summary?.dnIssue ?? 0,
      'Qty DN': row?.summary?.dnDocQty ?? 0,
      'Qty DN Diterima': row?.summary?.dnReceivedQty ?? 0,
    }));
    const detailRows = reportRows.flatMap((supplierReport) => {
      const supplierName = supplierReport?.supplier?.name || supplierReport?.supplier?.code || resolveSupplierLabel(supplierReport);
      const supplierCode = supplierReport?.supplier?.code || supplierReport?.supplier || '';
      const schedules = Array.isArray(supplierReport?.schedules) ? supplierReport.schedules : [];
      return schedules.map((schedule) => ({
        Supplier: supplierName,
        'Kode Supplier': supplierCode,
        'No PO': schedule?.poNumber || '',
        Item: schedule?.itemCode || '',
        SNP: Number(schedule?.snp || 0) || '',
        'Tanggal Rencana': schedule?.requestDate || '',
        'Tanggal Tiba': schedule?.arrivalDate || '',
        'Qty Jadwal': Number(schedule?.requestQty || 0),
        'Qty Diterima': Number(schedule?.receivedQty || 0),
        Status: schedule?.status || '',
      }));
    });
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    if (detailRows.length > 0) {
      const detailWs = XLSX.utils.json_to_sheet(detailRows);
      XLSX.utils.book_append_sheet(wb, detailWs, 'Detail Jadwal');
    }
    XLSX.writeFile(wb, `Report_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchStockCoverageReport = async () => {
    setReportLoading(true);
    try {
      const query = `?days=${encodeURIComponent(stockCoverageDays || 30)}`;
      const data = await apiFetch(`/api/reports/stock-coverage${query}`);
      setStockCoverageRows(Array.isArray(data?.rows) ? data.rows : []);
      if (Number.isFinite(Number(data?.days))) {
        setStockCoverageDays(Number(data.days));
      }
    } catch (error) {
      alert('Gagal memuat report stock coverage.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportStockCoverageExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = stockCoverageRows.map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      Category: row.category,
      Unit: row.unit,
      'Stock Qty': row.stockQty,
      'Avg Daily Consumption': Number(row.avgDailyConsumption || 0),
      'Coverage Days': row.coverageDays === null ? '-' : Number(row.coverageDays || 0),
      'Safety Stock': row.safetyStock,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stock Coverage');
    XLSX.writeFile(wb, `Stock_Coverage_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchCustomerCategoryStockReport = async () => {
    setReportLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('targetDays', String(customerCategoryStockDays || 2));
      if (customerCategoryStockCategory && customerCategoryStockCategory !== 'all') {
        params.set('category', customerCategoryStockCategory);
      }
      if (customerCategoryStockCustomer) {
        params.set('customer', customerCategoryStockCustomer);
      }
      const data = await apiFetch(`/api/reports/customer-category-stock?${params.toString()}`);
      setCustomerCategoryStockRows(Array.isArray(data?.rows) ? data.rows : []);
      setCustomerCategoryStockDetailRows(Array.isArray(data?.detailRows) ? data.detailRows : []);
      setCustomerCategoryStockSummary({
        totalGroups: Number(data?.summary?.totalGroups || 0),
        amanGroups: Number(data?.summary?.amanGroups || 0),
        awasGroups: Number(data?.summary?.awasGroups || 0),
        bahayaGroups: Number(data?.summary?.bahayaGroups || 0),
        totalStockQty: Number(data?.summary?.totalStockQty || 0),
        totalSafetyStock: Number(data?.summary?.totalSafetyStock || 0),
        totalDailyConsumption: Number(data?.summary?.totalDailyConsumption || 0),
      });
      if (Number.isFinite(Number(data?.targetDays ?? data?.days))) {
        setCustomerCategoryStockDays(Number(data.targetDays ?? data.days));
      }
    } catch (error) {
      setCustomerCategoryStockRows([]);
      setCustomerCategoryStockDetailRows([]);
      setCustomerCategoryStockSummary({
        totalGroups: 0,
        amanGroups: 0,
        awasGroups: 0,
        bahayaGroups: 0,
        totalStockQty: 0,
        totalSafetyStock: 0,
        totalDailyConsumption: 0,
      });
      alert('Gagal memuat laporan stok per customer.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportCustomerCategoryStockExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = customerCategoryStockDetailRows.map((row) => ({
      Uniq: row.uniq,
      'Part No': row.partNo || '',
      'Part Name': row.partName || row.itemName || '',
      Model: row.model,
      'PLANT ROSES': row.plantProcess,
      'Qty PRL': row.qtyPrl || 0,
      'Qty Stock (Pcs)': row.stockQty,
      'Qty Stock (Day)': row.stockDay === null ? '-' : Number(row.stockDay || 0),
      'Safety Stock (Pcs)': row.safetyStock,
      'Safety Stock (Day)': row.safetyDay,
      'Recovery Stock Target': customerCategoryStockRecoveryTarget || '',
      Indicator: row.indicator,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Stok per Customer');
    XLSX.writeFile(wb, `Stok_per_Customer_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchSlowMovingReport = async () => {
    setReportLoading(true);
    try {
      const data = await apiFetch('/api/reports/slow-moving');
      setSlowMovingRows(Array.isArray(data) ? data : []);
    } catch (error) {
      alert('Gagal memuat report slow moving.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportSlowMovingExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = slowMovingRows.map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      Category: row.category,
      Unit: row.unit,
      'Stock Qty': row.stockQty,
      'Last Out': row.lastOutAt ? new Date(row.lastOutAt).toISOString().split('T')[0] : '-',
      'Days Since Last Out': row.daysSinceLastOut ?? '-',
      Status: row.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Slow Moving');
    XLSX.writeFile(wb, `Slow_Moving_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchItemSummaryReport = async () => {
    setReportLoading(true);
    try {
      const query = buildReportQuery();
      const data = await apiFetch(`/api/reports/item-summary${query}`);
      setItemSummaryReportRows(Array.isArray(data?.rows) ? data.rows : []);
      setItemSummaryReportSummary(data?.summary || null);
    } catch (error) {
      alert('Gagal memuat laporan per barang.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportItemSummaryReportExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = itemSummaryReportRows.map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      'Part No': row.partNo || '-',
      Kategori: row.category || '-',
      Unit: row.unit || '-',
      Lokasi: row.location || '-',
      Supplier: row.defaultSupplier || '-',
      'PO Count': row.poCount,
      'Qty PO': row.qtyOrder,
      'Qty Incoming RN': row.receivedQty,
      'Qty Release QC': row.releasedQty,
      'Pending QC': row.pendingQcQty,
      'Sisa PO': row.qtyRemainingPo,
      'Stock Saat Ini': row.stockQty,
      'RN Terakhir': row.rnNumbers || '-',
      'Last Incoming': row.lastIncomingDate || '-',
      Status: row.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Per Barang');
    XLSX.writeFile(wb, `Laporan_Per_Barang_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchInboundPerformanceReport = async () => {
    setReportLoading(true);
    try {
      const query = buildReportQuery();
      const data = await apiFetch(`/api/reports/inbound-performance${query}`);
      setInboundPerformanceRows(Array.isArray(data) ? data : []);
    } catch (error) {
      alert('Gagal memuat report inbound performance.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportInboundPerformanceExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = inboundPerformanceRows.map((row) => ({
      Supplier: resolveSupplierLabel(row),
      'No PO': row.poNumber,
      Item: row.item,
      'Plan Date': row.requestDate || '-',
      'Arrival Date': row.arrivalDate || '-',
      'Qty Order': row.requestQty,
      'Qty Received': row.receivedQty,
      Status: row.status,
      'Day Diff': row.dayDiff ?? '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inbound Performance');
    XLSX.writeFile(wb, `Inbound_Performance_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchReceiveNoteReport = async () => {
    setReportLoading(true);
    try {
      const query = buildReportQuery();
      const data = await apiFetch(`/api/reports/receive-notes${query}`);
      setReceiveNoteReportRows(Array.isArray(data?.rows) ? data.rows : []);
      setReceiveNoteReportSummary(data?.summary || null);
    } catch (error) {
      alert('Gagal memuat laporan RN.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportReceiveNoteReportExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = receiveNoteReportRows.map((row) => ({
      RN: row.rnNumber,
      Tanggal: row.receivedDate || '-',
      Supplier: [row.supplierCode, row.supplierName].filter(Boolean).join(' - ') || '-',
      PO: row.poNumber || '-',
      'SJ / DO': row.doNumber || '-',
      Line: row.lineNo,
      Item: row.itemCode,
      'Item Name': row.itemName,
      Unit: row.unit || '-',
      'Doc Qty': row.docQty,
      'Received Qty': row.receivedQty,
      'Released Qty': row.postedQty,
      QC: row.qcStatus,
      Status: row.lineStatus,
      Lot: row.supplierLotNo || '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Laporan RN');
    XLSX.writeFile(wb, `Laporan_RN_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchMasterPoReport = async () => {
    setReportLoading(true);
    try {
      const query = buildReportQuery();
      const data = await apiFetch(`/api/reports/master-po${query}`);
      setMasterPoReportRows(Array.isArray(data?.rows) ? data.rows : []);
      setMasterPoReportSummary(data?.summary || null);
    } catch (error) {
      alert('Gagal memuat laporan master PO.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportMasterPoReportExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const supplierMap = new Map();

    masterPoReportRows.forEach((row) => {
      const supplierCode = String(row.supplierCode || '').trim();
      const supplierName = String(row.supplierName || supplierCode || 'UNKNOWN').trim();
      const supplierKey = (supplierCode || supplierName || 'UNKNOWN').toLowerCase();

      if (!supplierMap.has(supplierKey)) {
        supplierMap.set(supplierKey, {
          supplierCode,
          supplierName,
          poNumbers: new Set(),
          rnNumbers: new Set(),
          doNumbers: new Set(),
          itemCodes: new Set(),
          lineCount: 0,
          qtyOrder: 0,
          qtyReceived: 0,
          qtyRemaining: 0,
          scheduledQty: 0,
          scheduleCount: 0,
          openLines: 0,
          partialLines: 0,
          closedLines: 0,
          lastReceivedDate: '',
        });
      }

      const bucket = supplierMap.get(supplierKey);
      if (row.poNumber) bucket.poNumbers.add(row.poNumber);
      if (row.itemCode) bucket.itemCodes.add(row.itemCode);
      String(row.rnNumbers || '').split(',').map((value) => value.trim()).filter(Boolean).forEach((value) => bucket.rnNumbers.add(value));
      String(row.doNumbers || '').split(',').map((value) => value.trim()).filter(Boolean).forEach((value) => bucket.doNumbers.add(value));
      bucket.lineCount += 1;
      bucket.qtyOrder += Number(row.qtyOrder || 0);
      bucket.qtyReceived += Number(row.qtyReceived || 0);
      bucket.qtyRemaining += Number(row.qtyRemaining || 0);
      bucket.scheduledQty += Number(row.scheduledQty || 0);
      bucket.scheduleCount += Number(row.scheduleCount || 0);
      const status = String(row.status || '').toLowerCase();
      if (status === 'open') bucket.openLines += 1;
      if (status === 'partial') bucket.partialLines += 1;
      if (status === 'closed') bucket.closedLines += 1;
      const receivedDate = row.lastReceivedDate ? String(row.lastReceivedDate).slice(0, 10) : '';
      if (receivedDate && (!bucket.lastReceivedDate || receivedDate > bucket.lastReceivedDate)) {
        bucket.lastReceivedDate = receivedDate;
      }
    });

    const matrixRows = Array.from(supplierMap.values()).map((row) => ({
      Supplier: [row.supplierCode, row.supplierName].filter(Boolean).join(' - ') || '-',
      PO: row.poNumbers.size,
      Line: row.lineCount,
      Item: row.itemCodes.size,
      'Qty PO': row.qtyOrder,
      'Incoming RN': row.qtyReceived,
      'Sisa PO': row.qtyRemaining,
      Schedule: row.scheduledQty,
      'Schedule Count': row.scheduleCount,
      'Open Line': row.openLines,
      'Partial Line': row.partialLines,
      'Closed Line': row.closedLines,
      'Fill %': row.qtyOrder > 0 ? (row.qtyReceived / row.qtyOrder) * 100 : 0,
      'RN Terkait': Array.from(row.rnNumbers).join(', ') || '-',
      'SJ / DO Terkait': Array.from(row.doNumbers).join(', ') || '-',
      'Last Incoming': row.lastReceivedDate || '-',
    })).sort((a, b) => (
      Number(b['Sisa PO'] || 0) - Number(a['Sisa PO'] || 0)
      || String(a.Supplier).localeCompare(String(b.Supplier), 'id')
    ));

    const detailRows = [...masterPoReportRows].sort((a, b) => (
      String(a.supplierName || a.supplierCode || '').localeCompare(String(b.supplierName || b.supplierCode || ''), 'id')
      || String(a.poNumber || '').localeCompare(String(b.poNumber || ''), 'id')
      || Number(a.lineNo || 0) - Number(b.lineNo || 0)
    )).map((row) => ({
      PO: row.poNumber,
      'Tanggal PO': row.poDate || '-',
      Supplier: String(row.supplierCode || '').trim() || '-',
      Status: row.status,
      Line: row.lineNo,
      Item: row.itemCode,
      'Item Name': row.itemName,
      Unit: row.unit || '-',
      'Qty PO': row.qtyOrder,
      'Qty Incoming': row.qtyReceived,
      'Qty Sisa': row.qtyRemaining,
      'Qty Terjadwal': row.scheduledQty,
      'Schedule Count': row.scheduleCount,
      'RN Terkait': row.rnNumbers || '-',
      'SJ / DO Terkait': row.doNumbers || '-',
      'Last Incoming': row.lastReceivedDate || '-',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixRows), 'Matrix Supplier');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Detail Line PO');
    XLSX.writeFile(wb, `Laporan_Master_PO_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchFifoViolationReport = async () => {
    setReportLoading(true);
    try {
      const data = await apiFetch('/api/reports/fifo-violations');
      setFifoViolationRows(Array.isArray(data) ? data : []);
    } catch (error) {
      alert('Gagal memuat report FIFO violations.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportFifoViolationExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = fifoViolationRows.map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      'Chosen Batch': row.chosenBatchNo || '-',
      'Oldest Batch': row.oldestBatchNo || '-',
      Reason: row.reason || '-',
      'Created At': row.createdAt ? new Date(row.createdAt).toISOString() : '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'FIFO Violations');
    XLSX.writeFile(wb, `FIFO_Violations_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchInventoryValueReport = async () => {
    setReportLoading(true);
    try {
      const data = await apiFetch('/api/reports/inventory-value');
      setInventoryValueRows(Array.isArray(data?.rows) ? data.rows : []);
      setInventoryValueTotal(Number(data?.totalValue || 0));
    } catch (error) {
      alert('Gagal memuat report inventory value.');
    } finally {
      setReportLoading(false);
    }
  };

  const fetchRawMaterialLedgerReport = async () => {
    setRawMaterialLedgerLoading(true);
    setRawMaterialLedgerError('');
    try {
      const period = rawMaterialLedgerPeriodType === 'yearly' ? 'yearly' : 'monthly';
      if (period === 'yearly' && !String(rawMaterialLedgerYear || '').trim()) {
        setRawMaterialLedgerError('Tahun wajib diisi.');
        return;
      }
      if (period === 'monthly' && !String(rawMaterialLedgerMonth || '').trim()) {
        setRawMaterialLedgerError('Bulan wajib diisi.');
        return;
      }
      const params = new URLSearchParams();
      params.set('period', period);
      if (rawMaterialLedgerCategory) params.set('category', rawMaterialLedgerCategory);
      if (String(rawMaterialLedgerLocation || '').trim()) {
        params.set('location', String(rawMaterialLedgerLocation || '').trim());
      }
      if (period === 'yearly') {
        params.set('year', rawMaterialLedgerYear || '');
      } else {
        const [yearPart, monthPart] = String(rawMaterialLedgerMonth || '').split('-');
        params.set('year', yearPart || rawMaterialLedgerYear || '');
        params.set('month', monthPart || '');
      }
      const data = await apiFetch(`/api/reports/raw-material-ledger?${params.toString()}`);
      setRawMaterialLedgerRows(Array.isArray(data?.rows) ? data.rows : []);
      setRawMaterialLedgerMeta({
        start: data?.start || null,
        end: data?.end || null,
        period: data?.period || period,
        year: data?.year || null,
        month: data?.month || null,
        category: data?.category || rawMaterialLedgerCategory,
        location: data?.location || (rawMaterialLedgerLocation || null),
      });
    } catch (error) {
      setRawMaterialLedgerRows([]);
      setRawMaterialLedgerMeta(null);
      setRawMaterialLedgerError(error?.message || 'Gagal memuat laporan mutasi material.');
    } finally {
      setRawMaterialLedgerLoading(false);
    }
  };

  const fetchAllMutationReport = async () => {
    setAllMutationLoading(true);
    setAllMutationError('');
    try {
      if (!String(allMutationStart || '').trim() || !String(allMutationEnd || '').trim()) {
        setAllMutationError('Tanggal mulai dan akhir wajib diisi.');
        return;
      }
      const params = new URLSearchParams();
      params.set('start', allMutationStart);
      params.set('end', allMutationEnd);
      if (allMutationCategory) params.set('category', allMutationCategory);
      if (String(allMutationLocation || '').trim()) {
        params.set('location', String(allMutationLocation || '').trim());
      }
      const data = await apiFetch(`/api/reports/all-mutations?${params.toString()}`);
      setAllMutationRows(Array.isArray(data?.rows) ? data.rows : []);
    } catch (error) {
      setAllMutationRows([]);
      setAllMutationError(error?.message || 'Gagal memuat laporan mutasi.');
    } finally {
      setAllMutationLoading(false);
    }
  };

  const handleExportRawMaterialLedgerExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = rawMaterialLedgerRows.map((row) => ({
      'Item Code': row.itemCode,
      'Part No': row.partNo || '-',
      'Item Name': row.itemName,
      Unit: row.unit,
      'Opening Balance': row.openingBalance,
      'Qty In': row.totalIn,
      'Qty Out': row.totalOut,
      'Closing Balance': row.closingBalance,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Mutasi');
    const periodTag = rawMaterialLedgerMeta?.period === 'yearly'
      ? `${rawMaterialLedgerMeta?.year || rawMaterialLedgerYear}`
      : `${rawMaterialLedgerMeta?.year || ''}${rawMaterialLedgerMeta?.month ? `-${String(rawMaterialLedgerMeta.month).padStart(2, '0')}` : ''}`;
    const categoryTag = rawMaterialLedgerMeta?.category || rawMaterialLedgerCategory || 'material';
    const locationTag = rawMaterialLedgerMeta?.location
      ? String(rawMaterialLedgerMeta.location).trim().replace(/\s+/g, '-')
      : '';
    const fileTag = [categoryTag, periodTag, locationTag].filter(Boolean).join('_') || 'mutasi';
    XLSX.writeFile(wb, `Mutasi_${fileTag}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportInventoryValueExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = inventoryValueRows.map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      Unit: row.unit,
      'Stock Qty': row.stockQty,
      Price: row.price,
      Value: row.value,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventory Value');
    XLSX.writeFile(wb, `Inventory_Value_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchSupplierShortageReport = async () => {
    setReportLoading(true);
    try {
      const params = new URLSearchParams();
      if (supplierShortageMonth) params.set('month', supplierShortageMonth);
      if (supplierShortageYear) params.set('year', supplierShortageYear);
      const query = params.toString();
      const data = await apiFetch(`/api/reports/supplier-shortage${query ? `?${query}` : ''}`);
      setSupplierShortageRows(Array.isArray(data?.rows) ? data.rows : []);
      setSupplierShortageSummary({
        totalItems: Number(data?.summary?.totalItems || 0),
        totalSuppliers: Number(data?.summary?.totalSuppliers || 0),
        urgentItems: Number(data?.summary?.urgentItems || 0),
        totalShortageQty: Number(data?.summary?.totalShortageQty || 0),
      });
      if (data?.monthKey) setSupplierShortageMonth(data.monthKey);
      if (data?.year) setSupplierShortageYear(String(data.year));
    } catch (error) {
      setSupplierShortageRows([]);
      setSupplierShortageSummary({
        totalItems: 0,
        totalSuppliers: 0,
        urgentItems: 0,
        totalShortageQty: 0,
      });
      alert('Gagal memuat report shortage supplier.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportSupplierShortageExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = filteredSupplierShortageRows.map((row) => ({
      Supplier: row.supplierName,
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      'Part No': row.partNo || '-',
      Unit: row.unit || '-',
      'Type Pack': row.typePack || '-',
      'Stock Qty': row.stockQty,
      'Safety Stock': row.safetyStock,
      'Plan Qty': row.planQty,
      'Daily Usage': row.dailyUsageQty,
      'Lead Time (Days)': row.leadTimeDays,
      'Shortage Qty': row.shortageQty,
      'Coverage (Days)': row.coverageDays ?? '-',
      Status: row.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Supplier Shortage');
    XLSX.writeFile(wb, `Supplier_Shortage_${supplierShortageYear}_${supplierShortageMonth}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchOutstandingPrlReport = async () => {
    setReportLoading(true);
    try {
      const params = new URLSearchParams();
      if (outstandingPrlMonth) params.set('month', outstandingPrlMonth);
      if (outstandingPrlYear) params.set('year', outstandingPrlYear);
      const query = params.toString();
      const data = await apiFetch(`/api/reports/outstanding-prl${query ? `?${query}` : ''}`);
      setOutstandingPrlRows(Array.isArray(data?.rows) ? data.rows : []);
      if (data?.monthKey) setOutstandingPrlMonth(data.monthKey);
      if (data?.year) setOutstandingPrlYear(String(data.year));
    } catch (error) {
      alert('Gagal memuat report outstanding PRL.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportOutstandingPrlExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const rows = outstandingPrlRows.map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      Model: formatModelCodes(masterModelsMap, resolveModelCodesFromMaster(row.model)) || row.model,
      UOM: row.uom,
      'Type Pack': row.typePack,
      'Plan Qty': row.planQty,
      Status: row.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Outstanding PRL');
    XLSX.writeFile(wb, `Outstanding_PRL_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const fetchQualityObjectivesReport = async () => {
    setReportLoading(true);
    try {
      const params = new URLSearchParams();
      if (qualityObjectivesMonth) params.set('month', qualityObjectivesMonth);
      if (qualityObjectivesSupplier) params.set('supplier', qualityObjectivesSupplier);
      if (qualityObjectivesMonthStart) params.set('monthStart', qualityObjectivesMonthStart);
      if (qualityObjectivesMonthEnd) params.set('monthEnd', qualityObjectivesMonthEnd);
      if (qualityObjectivesYear) params.set('year', qualityObjectivesYear);
      const query = params.toString();
      const data = await apiFetch(`/api/reports/quality-objectives${query ? `?${query}` : ''}`);
      setQualityObjectivesData({
        period: data?.period || null,
        sps: data?.sps || null,
        inboundSchedule: Array.isArray(data?.inboundSchedule) ? data.inboundSchedule : [],
        dnVsRn: Array.isArray(data?.dnVsRn) ? data.dnVsRn : [],
        deliveryVsPrl: Array.isArray(data?.deliveryVsPrl) ? data.deliveryVsPrl : [],
      });
      if (data?.period?.year && data?.period?.month) {
        const monthValue = String(data.period.month).padStart(2, '0');
        setQualityObjectivesMonth(`${data.period.year}-${monthValue}`);
      }
      if (data?.period?.year) setQualityObjectivesYear(String(data.period.year));
      if (data?.period?.supplier !== undefined) setQualityObjectivesSupplier(data.period.supplier || '');
      if (data?.period?.monthStart) setQualityObjectivesMonthStart(monthKeyByIndex[Number(data.period.monthStart) - 1] || 'jan');
      if (data?.period?.monthEnd) setQualityObjectivesMonthEnd(monthKeyByIndex[Number(data.period.monthEnd) - 1] || 'dec');
    } catch (error) {
      alert('Gagal memuat report sasaran mutu.');
    } finally {
      setReportLoading(false);
    }
  };

  const fetchCapacityPlanningReport = async () => {
    setReportLoading(true);
    try {
      const params = new URLSearchParams();
      if (capacityPlanningMonth) params.set('month', capacityPlanningMonth);
      if (capacityPlanningYear) params.set('year', capacityPlanningYear);
      const query = params.toString();
      const data = await apiFetch(`/api/reports/capacity-planning-daily${query ? `?${query}` : ''}`);
      setCapacityPlanningData({
        period: data?.period || null,
        summary: data?.summary || null,
        workCenters: Array.isArray(data?.workCenters) ? data.workCenters : [],
        dailyRows: Array.isArray(data?.dailyRows) ? data.dailyRows : [],
        workCenterDailyRows: Array.isArray(data?.workCenterDailyRows) ? data.workCenterDailyRows : [],
        rows: Array.isArray(data?.rows) ? data.rows : [],
      });
      if (data?.period?.monthKey) setCapacityPlanningMonth(data.period.monthKey);
      if (data?.period?.year) setCapacityPlanningYear(String(data.period.year));
    } catch (error) {
      setCapacityPlanningData({
        period: null,
        summary: null,
        workCenters: [],
        dailyRows: [],
        workCenterDailyRows: [],
        rows: [],
      });
      alert('Gagal memuat laporan capacity planning.');
    } finally {
      setReportLoading(false);
    }
  };

  const handleExportCapacityPlanningExcel = async () => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const summary = capacityPlanningData?.summary || {};
    const rows = (capacityPlanningData?.rows || []).map((row) => ({
      'Item Code': row.itemCode,
      'Item Name': row.itemName,
      Type: row.itemType,
      'Planned Qty': row.plannedQty,
      'Actual Qty': row.actualQty,
      'Lead Time / Unit (Hours)': row.unitLeadTimeHours,
      'Planned Load Hours': row.plannedLoadHours,
      'Actual Load Hours': row.actualLoadHours,
      Routing: row.routingSummary || '-',
    }));
    const workCenters = (capacityPlanningData?.workCenters || []).map((row) => ({
      'Work Center': row.workCenter,
      'Planned Qty': row.plannedQty,
      'Actual Qty': row.actualQty,
      'Planned Load Hours': row.plannedLoadHours,
      'Actual Load Hours': row.actualLoadHours,
      'Total Load Hours': row.totalLoadHours,
      Processes: Array.isArray(row.processNames) ? row.processNames.join(', ') : '-',
    }));
    const dailyRows = (capacityPlanningData?.dailyRows || []).map((row) => ({
      Date: row.date,
      'Planned Qty': row.plannedQty,
      'Actual Qty': row.actualQty,
      'Planned Load Hours': row.plannedLoadHours,
      'Actual Load Hours': row.actualLoadHours,
      'Total Load Hours': row.totalLoadHours,
    }));
    const workCenterDailyRows = (capacityPlanningData?.workCenterDailyRows || []).map((row) => ({
      Date: row.date,
      'Work Center': row.workCenter,
      'Planned Qty': row.plannedQty,
      'Actual Qty': row.actualQty,
      'Planned Load Hours': row.plannedLoadHours,
      'Actual Load Hours': row.actualLoadHours,
      'Total Load Hours': row.totalLoadHours,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
      Period: capacityPlanningData?.period?.label || `${capacityPlanningMonth || '-'} ${capacityPlanningYear || ''}`.trim(),
      'Total Planned Qty': summary.totalPlannedQty || 0,
      'Total Actual Qty': summary.totalActualQty || 0,
      'Total Planned Load Hours': summary.totalPlannedLoadHours || 0,
      'Total Actual Load Hours': summary.totalActualLoadHours || 0,
      'Routed Items': summary.routedItems || 0,
      'Work Centers': summary.workCenters || 0,
      'Dates': summary.dates || 0,
    }]), 'Summary');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(workCenters.length ? workCenters : [{ Info: 'Tidak ada data' }]), 'Work Centers');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dailyRows.length ? dailyRows : [{ Info: 'Tidak ada data' }]), 'Daily');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(workCenterDailyRows.length ? workCenterDailyRows : [{ Info: 'Tidak ada data' }]), 'WorkCenter Daily');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Tidak ada data' }]), 'Items');
    XLSX.writeFile(wb, `Capacity_Planning_${capacityPlanningYear || new Date().getFullYear()}_${capacityPlanningMonth || 'all'}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handleExportQualityObjectivesExcel = async () => {
    const sps = qualityObjectivesData?.sps;
    if (!sps?.units?.length) return;
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const supplierLabel = sps.supplier || 'Semua Supplier';
    const wb = XLSX.utils.book_new();
    const formatPercent = (value) => `${Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;
    for (const [index, report] of sps.units.entries()) {
      const { unit, months, avgIncoming, avgPoOrder, avgPercent, avgStatus } = report;
      const unitSuffix = unit ? ` (${unit})` : '';
      const ws = XLSX.utils.aoa_to_sheet([
        [`SASARAN MUTU PPIC TAHUN ${sps.year} - ${unit || 'Satuan belum diisi'}`],
        [`Supplier: ${supplierLabel}`],
        ['Periode mengikuti tanggal PO. Persentase = Incoming RN terkait PO / Qty PO per satuan.'],
        [supplierLabel, ...months.map((month) => month.label), 'AVG'],
        [`Incoming RN${unitSuffix}`, ...months.map((month) => month.hasData ? month.incomingQty : ''), avgStatus ? avgIncoming : ''],
        [`Total Qty PO${unitSuffix}`, ...months.map((month) => month.hasData ? month.poOrderQty : ''), avgStatus ? avgPoOrder : ''],
        ['%', ...months.map((month) => month.hasData ? formatPercent(month.percent) : ''), avgStatus ? formatPercent(avgPercent) : ''],
        ['Hasil 100% +-20%', ...months.map((month) => month.status || ''), avgStatus || ''],
      ]);
      const sheetName = ['PCS', 'KG'].includes(unit) ? unit : `Satuan ${index + 1}`;
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    }
    XLSX.writeFile(wb, `Sasaran_Mutu_PPIC_${sps.year}_${supplierLabel}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const handlePrintQualityObjectives = () => {
    if (typeof window === 'undefined') return;
    const periodLabel = qualityObjectivesData?.period?.label || qualityObjectivesMonth || '';
    const buildRows = (rows, emptyLabel) => {
      if (!rows || rows.length === 0) {
        return `<tr><td colspan="7" style="padding:8px;text-align:center;color:#777;">${emptyLabel}</td></tr>`;
      }
      return rows.map((row, idx) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${idx + 1}</td>
          <td style="padding:8px;border:1px solid #ddd;">${row.name || '-'}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${row.period || periodLabel}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:right;">${Number(row.planQty || 0).toLocaleString('id-ID')}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:right;">${Number(row.actualQty || 0).toLocaleString('id-ID')}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${Number(row.percent || 0).toFixed(2)}%</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">
            <span style="display:inline-block;padding:4px 8px;border-radius:6px;font-size:12px;background:${row.status === 'TERCAPAI' ? '#d1fae5' : '#fee2e2'};color:${row.status === 'TERCAPAI' ? '#065f46' : '#991b1b'};">${row.status || '-'}</span>
          </td>
        </tr>
      `).join('');
    };
    const html = `
      <html>
        <head>
          <title>Laporan Sasaran Mutu</title>
          <meta charset="utf-8" />
        </head>
        <body style="font-family: Arial, sans-serif; color:#111; margin:24px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:1px;">
            <div>
              <div style="font-size:18px;font-weight:bold;">PT. MATRA</div>
              <div style="font-size:12px;color:#666;">Laporan Sasaran Mutu</div>
            </div>
            <div style="text-align:right;font-size:12px;color:#444;">
              <div>Periode: <strong>${periodLabel}</strong></div>
              <div>Tanggal Cetak: ${new Date().toLocaleDateString('id-ID')}</div>
            </div>
          </div>

          <h3 style="margin:18px 0 6px;font-size:14px;">1) Inbound Schedule vs Incoming</h3>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="padding:8px;border:1px solid #ddd;">No</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Supplier</th>
                <th style="padding:8px;border:1px solid #ddd;">Periode</th>
                <th style="padding:8px;border:1px solid #ddd;">Plan Qty</th>
                <th style="padding:8px;border:1px solid #ddd;">Actual Qty</th>
                <th style="padding:8px;border:1px solid #ddd;">% Pencapaian</th>
                <th style="padding:8px;border:1px solid #ddd;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${buildRows(qualityObjectivesData.inboundSchedule, 'Tidak ada data inbound.')}
            </tbody>
          </table>

          <h3 style="margin:18px 0 6px;font-size:14px;">2) DN vs RN (Akurasi Surat Jalan)</h3>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="padding:8px;border:1px solid #ddd;">No</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Supplier</th>
                <th style="padding:8px;border:1px solid #ddd;">Periode</th>
                <th style="padding:8px;border:1px solid #ddd;">Doc Qty</th>
                <th style="padding:8px;border:1px solid #ddd;">Actual Qty</th>
                <th style="padding:8px;border:1px solid #ddd;">% Pencapaian</th>
                <th style="padding:8px;border:1px solid #ddd;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${buildRows(qualityObjectivesData.dnVsRn, 'Tidak ada data DN/RN.')}
            </tbody>
          </table>

          <h3 style="margin:18px 0 6px;font-size:14px;">3) Delivery vs PRL</h3>
          <table style="width:100%;border-collapse:collapse;font-size:12px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="padding:8px;border:1px solid #ddd;">No</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Customer</th>
                <th style="padding:8px;border:1px solid #ddd;">Periode</th>
                <th style="padding:8px;border:1px solid #ddd;">Plan Qty</th>
                <th style="padding:8px;border:1px solid #ddd;">Actual Qty</th>
                <th style="padding:8px;border:1px solid #ddd;">% Pencapaian</th>
                <th style="padding:8px;border:1px solid #ddd;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${buildRows(qualityObjectivesData.deliveryVsPrl, 'Tidak ada data delivery.')}
            </tbody>
          </table>

          <div style="margin-top:48px; display:flex; justify-content:flex-end;">
            <div style="text-align:center; font-size:12px;">
              <div>Disetujui,</div>
              <div>Manager</div>
              <div style="height:72px;"></div>
              <div style="border-top:1px solid #333; width:180px; margin:0 auto;"></div>
            </div>
          </div>
        </body>
      </html>
    `;
    const preview = window.open('', '_blank', 'noopener');
    if (!preview) return;
    preview.document.open();
    preview.document.write(html);
    preview.document.close();
    preview.focus();
    setTimeout(() => preview.print(), 200);
  };

  const fetchKpiSummary = async () => {
    setKpiLoading(true);
    try {
      const data = await apiFetch('/api/kpi/summary');
      setKpiSummary({
        inventoryValue: Number(data?.inventoryValue || 0),
        stockAlert: Number(data?.stockAlert || 0),
        pendingInbound: Number(data?.pendingInbound || 0),
        outstandingPr: Number(data?.outstandingPr || 0),
      });
    } catch (error) {
      console.error('Gagal memuat KPI summary:', error);
    } finally {
      setKpiLoading(false);
    }
  };

  useEffect(() => {
    if (mainTab === 'dashboard' && canViewReport) {
      fetchKpiSummary();
    }
  }, [mainTab, canViewReport]);

  useEffect(() => {
    const handleClickOutside = () => {
      setActiveMenu(null);
      setItemMenuOpen(false);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleClickOutside = () => {
      setReportMenuOpen(false);
      setSettingsMenuOpen(false);
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!fifoSimActive) {
      if (fifoSimTimerRef.current) {
        clearInterval(fifoSimTimerRef.current);
        fifoSimTimerRef.current = null;
      }
      return;
    }
    if (!inventoryDetailLots.length) return;
    fifoSimTimerRef.current = setInterval(() => {
      setFifoSimStep((prev) => (prev + 1) % inventoryDetailLots.length);
    }, 700);
    return () => {
      if (fifoSimTimerRef.current) {
        clearInterval(fifoSimTimerRef.current);
        fifoSimTimerRef.current = null;
      }
    };
  }, [fifoSimActive, inventoryDetailLots.length]);


  useEffect(() => {
    if (showUserModal) fetchUsers();
    if (!showUserModal) {
      setShowUserFormDrawer(false);
      setEditingUserId(null);
    }
  }, [showUserModal]);

  useEffect(() => {
    if ((mainTab === 'fifo' || mainTab === 'inventory') && !kanbanSettings.length) {
      fetchKanbanSettings();
    }
  }, [mainTab, kanbanSettings.length]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (mainTab !== 'reports') return;
    if (reportTab !== 'scorecard') return;
    fetchItems({ silent: dataCacheRef.current.itemsLoaded });
    fetchReceiveNotes({ silent: dataCacheRef.current.receiveNotesLoaded });
    const currentMonth = formatMonthKeyLocal(new Date());
    if (!scorecardFilterMonthStart || !scorecardFilterMonthEnd) {
      if (!scorecardFilterMonthStart) setScorecardFilterMonthStart(currentMonth);
      if (!scorecardFilterMonthEnd) setScorecardFilterMonthEnd(currentMonth);
      return;
    }
    fetchScorecardSchedules({
      startMonth: scorecardFilterMonthStart,
      endMonth: scorecardFilterMonthEnd,
      supplier: scorecardFilterSupplier,
    });
    if (!masterVendors.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [mainTab, reportTab, scorecardFilterMonthStart, scorecardFilterMonthEnd, scorecardFilterSupplier, masterVendors.length, canViewMaster]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (mainTab !== 'reports') return;
    if (reportTab !== 'rekap') return;
    fetchReport();
    if (!masterVendors.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [mainTab, reportTab]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (mainTab !== 'reports') return;
    if (reportTab !== 'rn-report') return;
    fetchReceiveNoteReport();
    if (!masterVendors.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [mainTab, reportTab]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (mainTab !== 'reports') return;
    if (reportTab !== 'master-po-report') return;
    fetchMasterPoReport();
    if (!masterVendors.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [mainTab, reportTab]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (mainTab !== 'reports') return;
    if (reportTab !== 'stock-by-customer') return;
    fetchCustomerCategoryStockReport();
    if (!masterCustomers.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [
    mainTab,
    reportTab,
    customerCategoryStockDays,
    customerCategoryStockCategory,
    customerCategoryStockCustomer,
    masterCustomers.length,
    canViewMaster,
  ]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (mainTab !== 'reports') return;
    if (reportTab !== 'item-summary') return;
    fetchItemSummaryReport();
    if (!masterVendors.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [mainTab, reportTab]);

  useEffect(() => {
    if (mainTab !== 'reports') return;
    if (reportTab !== 'capacity-planning') return;
    fetchCapacityPlanningReport();
  }, [mainTab, reportTab, capacityPlanningMonth, capacityPlanningYear]);

  useEffect(() => {
    if (mainTab !== 'reports') return;
    if (reportTab !== 'sasaran-mutu') return;
    fetchQualityObjectivesReport();
    if (!masterVendors.length && canViewMaster) {
      fetchMasterReferences({ silent: true });
    }
  }, [
    mainTab,
    reportTab,
    qualityObjectivesSupplier,
    qualityObjectivesMonthStart,
    qualityObjectivesMonthEnd,
    qualityObjectivesYear,
    masterVendors.length,
    canViewMaster,
  ]);

  useEffect(() => {
    if (mainTab === 'kanban') {
      let cancelled = false;
      const loadKanbanData = async () => {
        if (isProductionUser) {
          await fetchProductionAreas();
          if (cancelled) return;
        }
        await fetchKanbanSettings({ silent: dataCacheRef.current.kanbanSettingsLoaded });
        if (cancelled) return;
        await fetchKanbanRequests({ silent: dataCacheRef.current.kanbanRequestsLoaded });
        if (cancelled) return;
        await fetchKanbanEmptyLogs({ silent: dataCacheRef.current.kanbanEmptyLogsLoaded });
        if (cancelled) return;
        if (isProductionUser) {
          await fetchItems({ silent: dataCacheRef.current.itemsLoaded });
          return;
        }
        if (!isProductionUser) {
          await fetchDeliveryNotes({ silent: dataCacheRef.current.deliveryNotesLoaded });
          if (cancelled) return;
          await fetchReceiveNotes({ silent: dataCacheRef.current.receiveNotesLoaded });
          if (cancelled) return;
          await fetchItems({ silent: dataCacheRef.current.itemsLoaded });
        }
      };
      void loadKanbanData();
      return () => {
        cancelled = true;
      };
    }
  }, [mainTab, isProductionUser, fetchProductionAreas]);

  useEffect(() => {
    if (!user || isProductionUser) return;
    if (!['dashboard', 'dash-prl', 'dash-kanban', 'dash-inventory', 'dash-schedule'].includes(mainTab)) return;
    fetchItems({ silent: dataCacheRef.current.itemsLoaded });
    fetchKanbanRequests({ silent: dataCacheRef.current.kanbanRequestsLoaded });
    if (canViewPrl) {
      fetchPrlRows(prlFilters.year, { silent: dataCacheRef.current.prlLoadedYear === `${prlFilters.year || currentYear}:${prlFilters.supplier || 'all'}:${prlActiveMonthKey}` });
    }
  }, [mainTab, canViewPrl]);

  useEffect(() => {
    if (!['dashboard', 'dash-prl', 'dash-kanban', 'dash-inventory', 'dash-schedule'].includes(mainTab)) return;
    const monthKey = formatMonthKeyLocal(new Date());
    const range = resolveMonthRange(monthKey);
    fetchDashboardStats(range);
    fetchDashboardSchedules({ silent: dashboardSchedules.length > 0 });
    fetchScheduleReadiness({ month: monthKey, start: range.start, end: range.end });
    fetchScheduleReceivedSummary({ month: monthKey });
    fetchTodayScheduleSummary({ date: formatDateKey(new Date()) });
  }, [mainTab]);

  useEffect(() => {
    if (qcStatusOptions.length === 0) return;
    const normalized = String(receiveForm.qcStatus || '').toLowerCase();
    const available = qcStatusOptions.map((status) => status.toLowerCase());
    if (!available.includes(normalized)) {
      setReceiveForm((prev) => ({ ...prev, qcStatus: available[0] }));
    }
  }, [qcStatusOptions, receiveForm.qcStatus]);

  useEffect(() => {
    if (!isPrimaryTab) return;
    if (receiveNotesLoading) return;
    fetchReceiveNotes({ silent: dataCacheRef.current.receiveNotesLoaded });
  }, [mainTab, isPrimaryTab, receiveNotesLoading]);

  useEffect(() => {
    if (!user) return;
    fetchSoOpenSession();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (isProductionUser) {
      if (!['kanban', 'andon'].includes(mainTab)) {
        setMainTab('kanban');
      }
      if (mainTab === 'kanban' && !['dashboard', 'scan', 'empty', 'production'].includes(kanbanSubTab)) {
        setKanbanSubTab('scan');
      }
      return;
    }
    if (mainTab === 'andon' && !canProduction) {
      setMainTab('dashboard');
      return;
    }
    if (!canViewPrl && mainTab === 'prl') {
      setMainTab('dashboard');
      return;
    }
    if (!canQuality && mainTab === 'quality') {
      setMainTab('dashboard');
      return;
    }
    if (user.role === 'qc' && mainTab !== 'quality') {
      setMainTab('quality');
      return;
    }
    if (user.role === 'supplier' && !['supplier', 'logistics'].includes(mainTab)) {
      setMainTab('supplier');
    }
    if (user.role !== 'supplier' && mainTab === 'supplier') {
      setMainTab('dashboard');
    }
    if (user.role !== 'admin' && mainTab === 'audit') {
      setMainTab('dashboard');
    }
  }, [user, mainTab, kanbanSubTab, isProductionUser, canViewPrl, canQuality, setKanbanSubTab, setMainTab]);

  useEffect(() => {
    if (!receiveNotes.length && !kanbanSettings.length) {
      setFifoLots([]);
      setInventoryItems([]);
      return;
    }
    setFifoLots(buildFifoLotsFromReceiveNotes(receiveNotes));
    setInventoryItems(buildInventoryFromSources(receiveNotes));
  }, [receiveNotes, kanbanSettings, kanbanRequests, masterItems, masterLocations, masterVendors]);

  useEffect(() => {
    const shouldAutoEnableScanner = kanbanSubTab === 'scan' && scanMode === 'camera';
    if (shouldAutoEnableScanner) {
      setScanCameraEnabled(true);
    }
  }, [kanbanSubTab, scanMode]);

  useEffect(() => {
    const shouldRunScanner = kanbanSubTab === 'scan' && scanMode === 'camera' && scanCameraEnabled;
    if (shouldRunScanner) {
      void startScanner();
    } else {
      void stopScanner();
    }

    return () => {
      void stopScanner();
    };
  }, [kanbanSubTab, scanMode, scanCameraEnabled, startScanner, stopScanner]);

  useEffect(() => {
    const itemCodes = productionRequirements.map((row) => row.itemCode).filter(Boolean);
    fetchProductionBatches(itemCodes, productionSupplier);
  }, [productionRequirements, productionSupplier]);

  useEffect(() => {
    let isActive = true;
    const qtyNumber = Number(productionForm.qty);
    if (!productionForm.productCode || !Number.isFinite(qtyNumber) || qtyNumber <= 0) {
      setProductionRequirements([]);
      setProductionReqError('');
      return () => { isActive = false; };
    }
    setProductionReqLoading(true);
    setProductionReqError('');
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          productCode: productionForm.productCode,
          qty: String(qtyNumber),
        });
        if (productionSupplier) params.set('supplier', productionSupplier);
        const data = await apiFetch(`/api/production/requirements?${params.toString()}`);
        if (isActive) setProductionRequirements(data);
      } catch (error) {
        if (isActive) {
          setProductionRequirements([]);
          setProductionReqError(error.message || 'Gagal cek stok.');
        }
      } finally {
        if (isActive) setProductionReqLoading(false);
      }
    }, 300);
    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [productionForm.productCode, productionForm.qty, productionSupplier]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isChatOpen]);

  function parseDateOnly(value) {
    if (!value) return null;
    const parts = String(value).slice(0, 10).split('-').map(Number);
    if (parts.length !== 3) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatDateOnlyInput(value) {
    if (!value) return '';
    return String(value).slice(0, 10);
  }

  function getTodayDateInput() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function compareDateOnlyValue(left, right) {
    const a = formatDateOnlyInput(left);
    const b = formatDateOnlyInput(right);
    if (!a || !b) return null;
    return a.localeCompare(b);
  }

  function normalizeDnDeliveryType(value) {
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'urgent') return 'urgent';
    if (raw === 'additional') return 'additional';
    return 'normal';
  }

  function resolveDnDeliveryType({ plannedDate, createdAt, deliveryType, remarks } = {}) {
    const normalized = normalizeDnDeliveryType(deliveryType);
    if (normalized !== 'normal') return normalized;
    const text = String(remarks || '').toLowerCase();
    if (text.includes('urgent')) return 'urgent';
    if (text.includes('additional')) return 'additional';
    return compareDateOnlyValue(plannedDate, createdAt) === 0 ? 'additional' : 'normal';
  }

  function validateDnDateRules({ plannedDate, createdAt, deliveryType, remarks } = {}) {
    const comparison = compareDateOnlyValue(plannedDate, createdAt);
    if (comparison === null) return true;
    if (comparison < 0) {
      alert('Delivery date cannot be earlier than the DN created date.');
      return false;
    }
    const type = normalizeDnDeliveryType(deliveryType);
    const text = String(remarks || '').toLowerCase();
    const sameDayFlag = ['additional', 'urgent'].includes(type) || text.includes('additional') || text.includes('urgent');
    if (comparison === 0 && !sameDayFlag) {
      alert('Same-day delivery must be marked as Additional or Urgent.');
      return false;
    }
    return true;
  }

  const ROW_OPTIONS = [25, 50, 75, 100];
  const defaultPagination = { page: 1, perPage: 25 };
  const getPaginationConfig = (key) => tablePagination[key] || defaultPagination;
  const handleRowsPerPageChange = (key, perPage) => {
    setTablePagination((prev) => ({
      ...prev,
      [key]: { ...getPaginationConfig(key), page: 1, perPage },
    }));
  };
  const handlePageChange = (key, nextPage, totalPages = 1) => {
    setTablePagination((prev) => {
      const config = getPaginationConfig(key);
      const safeTotal = Math.max(1, totalPages);
      const safePage = Math.min(Math.max(1, nextPage), safeTotal);
      return {
        ...prev,
        [key]: { ...config, page: safePage },
      };
    });
  };
  const paginateRows = (key, rows) => {
    const config = getPaginationConfig(key);
    const perPage = config.perPage || defaultPagination.perPage;
    const page = config.page || defaultPagination.page;
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const startIndex = total === 0 ? 0 : (safePage - 1) * perPage + 1;
    const endIndex = Math.min(total, safePage * perPage);
    const paged = rows.slice((safePage - 1) * perPage, (safePage - 1) * perPage + perPage);
    return { page: safePage, perPage, total, totalPages, startIndex, endIndex, rows: paged };
  };
  const buildPageSequence = (current, total) => {
    const items = [];
    const maxButtons = 5;
    let start = Math.max(1, current - 2);
    let end = Math.min(total, start + maxButtons - 1);
    if (end - start < maxButtons - 1) {
      start = Math.max(1, end - maxButtons + 1);
    }
    if (start > 1) {
      items.push({ type: 'page', value: 1 });
      if (start > 2) items.push({ type: 'ellipsis' });
    }
    for (let i = start; i <= end; i += 1) {
      items.push({ type: 'page', value: i });
    }
    if (end < total) {
      if (end < total - 1) items.push({ type: 'ellipsis' });
      items.push({ type: 'page', value: total });
    }
    return items;
  };
  const renderPaginationControls = (key, meta) => {
    if (!meta) return null;
    const sequence = buildPageSequence(meta.page, meta.totalPages);
    return (
      <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select
            className="border rounded px-2 py-1 bg-white text-xs"
            value={meta.perPage}
            onChange={(e) => handleRowsPerPageChange(key, Number(e.target.value))}
          >
            {ROW_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => handlePageChange(key, meta.page - 1, meta.totalPages)}
            disabled={meta.page <= 1}
            className="px-2 py-1 rounded border bg-white disabled:opacity-40 text-[10px]"
          >
            Previous
          </button>
          {sequence.map((item, index) => (
            item.type === 'ellipsis' ? (
              <span key={`ell-${index}`} className="px-2 text-[12px]">
                ...
              </span>
            ) : (
              <button
                type="button"
                key={`page-${item.value}`}
            onClick={() => handlePageChange(key, item.value, meta.totalPages)}
                className={`px-2 py-1 rounded border text-[10px] ${item.value === meta.page ? 'bg-slate-900 text-white' : 'bg-white'}`}
              >
                {item.value}
              </button>
            )
          ))}
          <button
            type="button"
            onClick={() => handlePageChange(key, meta.page + 1, meta.totalPages)}
            disabled={meta.page >= meta.totalPages}
            className="px-2 py-1 rounded border bg-white disabled:opacity-40 text-[10px]"
          >
            Next
          </button>
        </div>
        <div>
          Showing {meta.startIndex} to {meta.endIndex} of {meta.total} entries
        </div>
      </div>
    );
  };

  const getKanbanCardsLabel = (row) => {
    const plan = getKanbanCardPlan(row);
    if (!plan.lotQty) return '-';
    return `${plan.totalCards} x ${formatNumber0(plan.lotQty)}`;
  };

  const getKanbanCardPlan = (row) => {
    const lot = Number(row?.lot_qty ?? 0);
    const effectiveCardCountRaw = row?.effective_card_count ?? row?.calculated_card_count;
    const effectiveCardCount = Number(effectiveCardCountRaw ?? 0);
    const prlQtyValue = row?.effective_prl_qty ?? row?.prl_month_qty;
    const hasPrlQty = prlQtyValue !== null && prlQtyValue !== undefined && prlQtyValue !== '';
    if (Number.isFinite(lot) && lot > 0 && effectiveCardCount > 0) {
      return {
        lotQty: lot,
        totalCards: effectiveCardCount,
        plannedQty: effectiveCardCount * lot,
        source: hasPrlQty ? 'PRL aktif' : 'Perhitungan kanban',
      };
    }
    if (Number.isFinite(lot) && lot > 0 && effectiveCardCountRaw !== null && effectiveCardCountRaw !== undefined && effectiveCardCount === 0 && hasPrlQty) {
      return {
        lotQty: lot,
        totalCards: 0,
        plannedQty: 0,
        source: 'PRL aktif',
      };
    }
    const max = Number(hasPrlQty ? row?.effective_max_qty ?? prlQtyValue : row?.max_qty ?? 0);
    if (!Number.isFinite(lot) || lot <= 0) {
      return {
        lotQty: 0,
        totalCards: 0,
        plannedQty: 0,
        source: 'Qty kanban belum diatur',
      };
    }
    const cards = hasPrlQty ? Math.ceil(Math.max(max, 0) / lot) : Math.max(1, Math.ceil(max / lot));
    return {
      lotQty: lot,
      totalCards: cards,
      plannedQty: cards * lot,
      source: hasPrlQty ? 'PRL aktif' : 'Max qty',
    };
  };

  const getCategoryLabel = (value) => {
    if (!value) return 'Material';
    const raw = String(value).trim();
    const code = resolveMasterCategoryCode(raw, '');
    if (code && categoryNameByCode.has(code)) {
      return categoryNameByCode.get(code) || code;
    }
    return raw;
  };

  const resolveKanbanActionMeta = (itemType) => {
    const text = String(itemType || '').trim().toLowerCase();
    if (!text) {
      return {
        categoryCode: 'UNKNOWN',
        categoryLabel: 'Material',
        actionType: 'routing_execution',
        actionLabel: 'Routing Execution',
        actionHint: 'Kategori belum ditentukan, cek routing item.',
        nextDestination: 'Routing Master',
      };
    }
    if (text.includes('raw')) {
      return {
        categoryCode: 'RM',
        categoryLabel: 'Raw Material',
        actionType: 'issue',
        actionLabel: 'Stock Movement / Issue',
        actionHint: 'Scan ini dipakai untuk issue stok ke line / work order.',
        nextDestination: 'Gudang / Line',
      };
    }
    if (text.includes('indirect')) {
      return {
        categoryCode: 'IM',
        categoryLabel: 'Indirect Material',
        actionType: 'consumption',
        actionLabel: 'Consumption',
        actionHint: 'Scan ini dipakai untuk pemakaian indirect material.',
        nextDestination: 'Work Center / Department',
      };
    }
    if (text.includes('consum')) {
      return {
        categoryCode: 'CS',
        categoryLabel: 'Consumable',
        actionType: 'consumption',
        actionLabel: 'Consumption',
        actionHint: 'Scan ini dipakai untuk pemakaian consumable.',
        nextDestination: 'Work Center / Department',
      };
    }
    if (text.includes('subcon')) {
      return {
        categoryCode: 'SUBCON',
        categoryLabel: 'Subcon',
        actionType: 'external_transfer',
        actionLabel: 'External Transfer / Subcon',
        actionHint: 'Scan ini dipakai untuk kirim / terima material subcon.',
        nextDestination: 'Vendor / Subcon',
      };
    }
    if (text.includes('fg') || text.includes('finish') || text.includes('sub assy') || text.includes('subassy') || text.includes('child part') || text === 'cp' || text.startsWith('cp')) {
      const categoryCode = text.includes('sub assy') || text.includes('subassy')
        ? 'SA'
        : text.includes('child part') || text === 'cp' || text.startsWith('cp')
          ? 'CP'
          : 'FG';
      return {
        categoryCode,
        categoryLabel: categoryCode === 'SA'
          ? 'Sub-Assy'
          : categoryCode === 'CP'
            ? 'Child Part'
            : 'Finished Goods',
        actionType: 'routing_execution',
        actionLabel: 'Routing Execution',
        actionHint: 'Scan ini mengikuti routing proses aktif item.',
        nextDestination: 'Routing / Work Center',
      };
    }
    return {
      categoryCode: 'MATERIAL',
      categoryLabel: itemType || 'Material',
      actionType: 'routing_execution',
      actionLabel: 'Routing Execution',
      actionHint: 'Kategori tidak dikenali, gunakan routing aktif item.',
      nextDestination: 'Routing / Work Center',
    };
  };

  const formatScanTime = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  };

  const filteredKanbanItems = useMemo(() => {
    const search = kanbanSearch.trim().toLowerCase();
    const category = String(kanbanCategoryFilter || 'all').trim().toLowerCase();
    const normalizeCategoryForFilter = (value) => {
      const raw = String(value || '').trim();
      if (!raw) return '';
      const lowered = raw.toLowerCase();
      const masterCategory = (masterCategories || []).find((entry) => (
        String(entry?.code || '').trim().toLowerCase() === lowered
        || String(entry?.name || '').trim().toLowerCase() === lowered
      ));
      return String(masterCategory?.code || raw).trim().toLowerCase();
    };
    return kanbanSettings.filter((row) => {
      const name = String(row.item_name || '').toLowerCase();
      const code = String(row.item_code || '').toLowerCase();
      const masterItem = masterItemsByCode.get(row.item_code);
      const rawCategory = row.item_type || masterItem?.type || '';
      const categoryCode = normalizeCategoryForFilter(rawCategory);
      const categoryLabel = getCategoryLabel(rawCategory).toLowerCase();
      const matchesSearch = !search || code.includes(search) || name.includes(search);
      const matchesCategory =
        category === 'all' ||
        categoryCode === category ||
        categoryLabel.includes(category);
      return matchesSearch && matchesCategory;
    });
  }, [kanbanSettings, kanbanSearch, kanbanCategoryFilter, masterCategories, masterItemsByCode]);

  const allKanbanCardPayloads = useMemo(() => {
    if (!showKanbanCardModal || !kanbanCardPreviewReady) return [];
    const payloads = [];
    const normalizeRoutingSource = (value) => {
      if (Array.isArray(value)) return value;
      if (typeof value === 'string' && value.trim()) {
        try {
          const parsed = JSON.parse(value);
          return Array.isArray(parsed) ? parsed : [];
        } catch (_error) {
          return value.split(/[;,|]/).map((part) => part.trim()).filter(Boolean);
        }
      }
      return [];
    };
    const getCardCategoryKey = (categoryValue) => {
      const text = String(categoryValue || '').trim().toLowerCase();
      if (/(^|[^a-z0-9])fg([^a-z0-9]|$)/i.test(categoryValue || '') || text.includes('finish')) return 'fg';
      if (/(^|[^a-z0-9])sa([^a-z0-9]|$)/i.test(categoryValue || '') || text.includes('assy') || text.includes('subassy') || text.includes('sub-assy')) return 'assy';
      if (/(^|[^a-z0-9])cp([^a-z0-9]|$)/i.test(categoryValue || '') || text.includes('child')) return 'child';
      if (text.includes('subcon')) return 'subcon';
      if (text.includes('raw') || /(^|[^a-z0-9])rm([^a-z0-9]|$)/i.test(categoryValue || '')) return 'raw';
      if (text.includes('indirect') || /(^|[^a-z0-9])im([^a-z0-9]|$)/i.test(categoryValue || '')) return 'indirect';
      if (text.includes('consumable') || /(^|[^a-z0-9])cb([^a-z0-9]|$)/i.test(categoryValue || '')) return 'consumable';
      return 'other';
    };
    const formatRoutingStepDestination = (step) => {
      if (step && typeof step === 'object') {
        const rawCode = String(step.code || step.processCode || step.process_code || '').trim();
        const masterProcess = rawCode ? masterProcessesByCode.get(rawCode) : null;
        const label = step.name || step.processName || masterProcess?.name || rawCode || '';
        return String(label || '').trim() || '-';
      }
      const raw = String(step || '').trim();
      const masterProcess = raw ? masterProcessesByCode.get(raw) : null;
      return masterProcess
        ? (masterProcess.name || masterProcess.code || '-')
        : raw;
    };
    const resolveCardNextProcess = (row, masterItem, supplierMeta) => {
      const categoryKey = getCardCategoryKey(row?.item_type || masterItem?.type || '');
      const routingSource = normalizeRoutingSource(masterItem?.process_routing);
      const flowSource = normalizeRoutingSource(masterItem?.process_flow);
      const routeSteps = (routingSource.length > 0 ? routingSource : flowSource)
        .map((step, index) => ({
          step,
          sequence: Number(
            step && typeof step === 'object'
              ? (step.sequence ?? step.seq ?? step.order ?? index + 1)
              : index + 1,
          ),
          index,
        }))
        .sort((left, right) => left.sequence - right.sequence || left.index - right.index);
      const routeLabels = routeSteps
        .map(({ step }) => formatRoutingStepDestination(step))
        .map((label) => String(label || '').trim())
        .filter((label) => label && label !== '-')
        .filter((label, index, labels) => labels.indexOf(label) === index);
      if (routeLabels.length > 0) return routeLabels.join(' → ');

      const vendorKey = String(supplierMeta?.supplierCode || supplierMeta?.supplierName || '').trim();
      const vendor = vendorKey
        ? masterVendorsById.get(vendorKey)
          || masterVendors.find((candidate) => String(candidate.id || '').trim().toLowerCase() === vendorKey.toLowerCase()
            || String(candidate.name || '').trim().toLowerCase() === vendorKey.toLowerCase())
        : null;
      const vendorRole = String(vendor?.role || '').trim().toLowerCase();
      const vendorType = String(vendor?.type || '').trim().toLowerCase();
      const isSubconRoute = categoryKey === 'subcon' || vendorRole.includes('subcon') || vendorType.includes('subcon');
      if (isSubconRoute) {
        const subconTarget = vendor?.subcon_warehouse_id || vendor?.subconWarehouseId || vendor?.id || vendorKey || vendor?.name || 'SUBCON';
        return `SUBCON ${subconTarget}`;
      }
      return '-';
    };
    filteredKanbanItems.forEach((row) => {
      const cardPlan = getKanbanCardPlan(row);
      const lotQty = Number(cardPlan.lotQty || row.lot_qty || row.min_qty || 0);
      const totalCards = Math.max(0, Number(cardPlan.totalCards || 0));
      if (totalCards <= 0) return;
      const masterItem = masterItemsByCode.get(row.item_code);
      const masterLocation = masterLocationsById.get(masterItem?.location_id || row.drop_zone);
      const masterWarehouse = masterWarehouses.find((warehouse) => warehouse.id === masterLocation?.warehouse_id);
      const masterArea = masterAreas.find((area) => (
        area.id === masterLocation?.area_id
        || area.id === row.drop_zone
        || area.id === masterWarehouse?.area_id
        || area.warehouse_id === masterWarehouse?.id
        || area.warehouse_id === masterLocation?.warehouse_id
      ));
      const masterDelivery = masterDeliveries.find((delivery) => (
        delivery.area_id === masterArea?.id
        || delivery.area_id === row.drop_zone
      ));
      const masterPlant = masterPlants.find((plant) => (
        plant.id === masterArea?.plant_id
        || plant.id === masterWarehouse?.plant_id
      ));
      const supplierMeta = resolveItemPrimarySupplier(row.item_code, masterItem);
      const supplier = supplierMeta.supplierCode || supplierMeta.supplierName || '';
      const supplierName = supplierMeta.supplierName || supplierMeta.supplier || supplier || '';
      const categoryKey = getCardCategoryKey(row.item_type || masterItem?.type || '');
      const customerRows = itemCustomerMap.get(row.item_code) || [];
      const customerCode = (categoryKey === 'fg' || categoryKey === 'assy')
        ? customerRows.map((customer) => customer.customerId).filter(Boolean).join(', ')
        : '';
      const itemName = row.item_name || masterItem?.name || row.item_code || '';
      const partNo = masterItem?.part_no || masterItem?.partNo || '';
      const sidNumber = row.item_code || '';
      const itemImageUrl = masterItem?.image_thumb_url || masterItem?.imageThumbUrl || masterItem?.image_url || masterItem?.imageUrl || '';
      const qtyBox = lotQty || row.min_qty || '';
      const itemUnit = row.item_unit || masterItem?.unit || '';
      const areaId = masterArea?.id || masterLocation?.area_id || row.drop_zone || masterLocation?.id || '';
      const normalizePartLocationLabel = (value) => String(value || '')
        .replace(/\bproduction\s*[-_/]?\s*line\b\s*(?:[-–—:|/]\s*)?/gi, '')
        .replace(/^[\s\-–—:|/]+|[\s\-–—:|/]+$/g, '')
        .trim();
      const partLocationLabel = [
        masterLocation?.line_description,
        masterItem?.location_name,
        masterItem?.line_production,
        masterLocation?.id,
        row.drop_zone,
      ].map(normalizePartLocationLabel).find(Boolean) || '';
      const dockCode = masterDelivery?.id || '';
      const progressLine = masterWarehouse?.id || masterLocation?.warehouse_id || '';
      const plantName = masterPlant?.name || masterPlant?.id || '';
      const nextProcessLabel = resolveCardNextProcess(row, masterItem, supplierMeta);
      Array.from({ length: totalCards }).forEach((_, idx) => {
        const printTime = new Date().toLocaleString('id-ID', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      const orderNo = `${String(idx + 1).padStart(2, '0')} / ${totalCards}`;
      const kanbanId = buildKanbanCardId(row.item_code || '', row.item_type, idx + 1, totalCards);
      const pressBarcodeValue = kanbanId;
      const lotBatch = String(
        row.lot_batch
        || row.lotBatch
        || row.batch_no
        || row.batchNo
        || row.lot_no
        || row.lotNo
        || row.batch_id
        || row.batchId
        || '',
      ).trim();
      payloads.push({
        key: `${row.item_code}-${idx}-${row.item_name}`,
        supplier,
        supplierName,
        customerCode,
        itemName,
        partNo,
        itemImageUrl,
          sidNumber,
          qtyBox,
          itemUnit,
          areaId,
          dockCode,
          progressLine,
          printTime,
          orderNo,
          uniqueNo: kanbanId,
          kanbanId,
        internalId: kanbanId,
        kanbanQrValue: JSON.stringify({
          kanbanId,
          itemCode: sidNumber,
          category: row.item_type || masterItem?.type || '',
          qty: qtyBox,
          seq: idx + 1,
          totalCards,
        }),
        pressLocation: partLocationLabel,
        pressBarcodeValue,
        plantName,
        lotBatch,
        plannedQty: cardPlan.plannedQty,
        planSource: cardPlan.source,
        nextProcessLabel,
        categoryKey,
        categoryLabel: getCategoryLabel(row.item_type || masterItem?.type || ''),
      });
    });
  });
    return payloads;
  }, [
    showKanbanCardModal,
    kanbanCardPreviewReady,
    filteredKanbanItems,
    masterAreas,
    masterDeliveries,
    masterWarehouses,
    masterPlants,
    masterVendors,
    masterVendorsById,
    masterProcessesByCode,
    masterItemsByCode,
    masterLocationsById,
    itemCustomerMap,
  ]);

  const kanbanCardPageSize = 4;
  const kanbanCardMaxPrintPages = 25;
  const kanbanCardLineOptions = useMemo(() => (
    Array.from(new Set(allKanbanCardPayloads.map((payload) => payload.progressLine || '-')))
      .sort((a, b) => a.localeCompare(b, 'id-ID'))
  ), [allKanbanCardPayloads]);
  const kanbanCardPayloads = useMemo(() => (
    kanbanCardLineFilter === 'all'
      ? allKanbanCardPayloads
      : allKanbanCardPayloads.filter((payload) => (payload.progressLine || '-') === kanbanCardLineFilter)
  ), [allKanbanCardPayloads, kanbanCardLineFilter]);
  const kanbanCardPageCount = useMemo(
    () => Math.max(1, Math.ceil(kanbanCardPayloads.length / kanbanCardPageSize)),
    [kanbanCardPayloads.length],
  );
  const kanbanCardPreviewSummary = useMemo(() => {
    const itemCodes = Array.from(new Set(kanbanCardPayloads.map((payload) => payload.sidNumber).filter(Boolean)));
    const firstPayload = kanbanCardPayloads[0] || null;
    const qtyLabel = firstPayload
      ? `${formatNumber0(firstPayload.qtyBox || 0)}${firstPayload.itemUnit ? ` ${firstPayload.itemUnit}` : ''}`
      : '-';
    const totalQtyLabel = firstPayload
      ? `${formatNumber0(firstPayload.plannedQty || 0)}${firstPayload.itemUnit ? ` ${firstPayload.itemUnit}` : ''}`
      : '-';
    return {
      itemCount: itemCodes.length,
      itemLabel: itemCodes.length === 1 ? itemCodes[0] : '',
      qtyLabel,
      totalQtyLabel,
    };
  }, [kanbanCardPayloads]);

  useEffect(() => {
    if (!showKanbanCardModal) return;
    setKanbanCardPreviewPageIndex((prev) => Math.min(prev, Math.max(kanbanCardPageCount - 1, 0)));
  }, [showKanbanCardModal, kanbanCardPageCount]);

  useEffect(() => {
    if (!showKanbanCardModal) return;
    setKanbanCardPreviewPageIndex(0);
    setKanbanCardPrintStartPage(1);
    setKanbanCardPrintEndPage(Math.min(kanbanCardPageCount, kanbanCardMaxPrintPages));
    setKanbanCardPrintReady(false);
  }, [showKanbanCardModal, kanbanCardLineFilter, kanbanCardPageCount]);

  const renderKanbanCard = (payload) => {
    const qtyLabel = `${formatNumber0(payload.qtyBox || 0)}${payload.itemUnit ? ` ${payload.itemUnit}` : ''}`;
    const totalLabel = `${formatNumber0(payload.plannedQty || 0)}${payload.itemUnit ? ` ${payload.itemUnit}` : ''}`;
    const headerThemeMap = {
      fg: { backgroundColor: '#7dd3fc', color: '#0f172a' },
      assy: { backgroundColor: '#c4b5fd', color: '#0f172a' },
      child: { backgroundColor: '#fdba74', color: '#0f172a' },
      raw: { backgroundColor: '#86efac', color: '#0f172a' },
      subcon: { backgroundColor: '#fca5a5', color: '#0f172a' },
      indirect: { backgroundColor: '#67e8f9', color: '#0f172a' },
      consumable: { backgroundColor: '#fde047', color: '#0f172a' },
      other: { backgroundColor: '#cbd5e1', color: '#0f172a' },
    };
    const headerTheme = headerThemeMap[payload.categoryKey] || headerThemeMap.other;
    return (
      <div
        key={payload.key}
        className="bg-white border border-slate-500 text-[10px] text-slate-900 shadow-sm print:shadow-none kanban-card"
        style={{ width: '190mm', height: '65mm' }}
      >
        <div className="grid grid-cols-[132mm_52mm] gap-1.5 p-2 h-full">
          <div className="border border-slate-500 flex flex-col h-full">
            <div className="grid grid-cols-[1fr_28mm] border-b border-slate-500">
              <div>
                <div
                  className="grid grid-cols-[1fr_1.15fr] border-b border-slate-500"
                  style={headerTheme}
                >
                  <div className="border-r border-slate-500 px-2 py-1 text-[15px] font-black">
                    KANBAN TRANSPORT
                  </div>
                  <div className="px-2 py-1">
                    <div className="text-[8px] uppercase opacity-80">Identitas Internal</div>
                    <div className="text-[11px] font-bold leading-tight">PT MRP</div>
                  </div>
                </div>
                <div className="grid grid-cols-[1fr_29mm_24mm]">
                  <div className="border-r border-slate-500 p-1">
                    <div className="text-[8px] uppercase text-slate-500">Item Code / Unique</div>
                    <div className="text-[14px] font-bold leading-tight">{payload.sidNumber}</div>
                  </div>
                  <div className="border-r border-slate-500 p-1">
                    <div className="text-[8px] uppercase text-slate-500">Qty / Kanban</div>
                    <div className="text-[14px] font-bold leading-tight">{qtyLabel}</div>
                  </div>
                  <div className="p-1">
                    <div className="text-[8px] uppercase text-slate-500">No Kartu</div>
                    <div className="text-[13px] font-bold leading-tight">{payload.orderNo}</div>
                  </div>
                </div>
              </div>
              <div className="border-l border-slate-500 p-1 flex items-center justify-center bg-white">
                <div className="h-[16mm] w-[25mm] overflow-hidden rounded border border-slate-300 bg-slate-50 flex items-center justify-center">
                  {payload.itemImageUrl ? (
                    <img
                      src={payload.itemImageUrl}
                      alt={payload.itemName || payload.sidNumber}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-[8px] font-semibold text-slate-400">No Img</span>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-[34mm_1fr] border-b border-slate-500 flex-1">
              <div className="border-r border-slate-500 p-1 flex flex-col">
                <div className="text-[8px] uppercase text-slate-500">QR Part</div>
                <div className="mt-1 flex flex-col items-center justify-center gap-1">
                  <QRCodeCanvas value={payload.sidNumber} size={52} includeMargin={false} />
                  <div className="text-[9px] font-semibold break-all text-center">{payload.sidNumber}</div>
                </div>
              </div>
              <div className="grid grid-rows-[auto_1fr_auto]">
                <div className="grid grid-cols-2 border-b border-slate-500">
                  <div className="border-r border-slate-500 p-1">
                    <div className="text-[8px] uppercase text-slate-500">Nama Part</div>
                    <div className="text-[11px] font-bold leading-tight">{payload.itemName || '-'}</div>
                  </div>
                  <div className="p-1">
                    <div className="text-[8px] uppercase text-slate-500">Kategori</div>
                    <div className="text-[11px] font-bold leading-tight">{payload.categoryLabel || '-'}</div>
                  </div>
                </div>
                <div
                  className="grid border-b border-slate-500"
                  style={{ gridTemplateColumns: payload.customerCode ? '1.2fr 0.7fr 0.9fr' : '1fr 1fr' }}
                >
                  <div className="border-r border-slate-500 p-1">
                    <div className="text-[8px] uppercase text-slate-500">Part No</div>
                    <div className="text-[10px] font-bold leading-tight break-all">{payload.partNo || '-'}</div>
                  </div>
                  {payload.customerCode && (
                    <div className="border-r border-slate-500 p-1">
                      <div className="text-[8px] uppercase text-slate-500">Customer</div>
                      <div className="text-[10px] font-bold leading-tight">{payload.customerCode}</div>
                    </div>
                  )}
                  <div className="p-1">
                    <div className="text-[8px] uppercase text-slate-500">Penerima / Plant</div>
                    <div className="text-[10px] font-bold leading-tight">{payload.plantName || '-'}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3">
                  <div className="border-r border-slate-500 p-1">
                    <div className="text-[8px] uppercase text-slate-500">Total Qty Kartu</div>
                    <div className="text-[10px] font-bold">{totalLabel}</div>
                  </div>
                  <div className="border-r border-slate-500 p-1">
                    <div className="text-[8px] uppercase text-slate-500">Batch / Lot</div>
                    <div className="text-[10px] font-bold break-all">{payload.lotBatch || '-'}</div>
                  </div>
                  <div className="p-1">
                    <div className="text-[8px] uppercase text-slate-500">Dasar Hitung</div>
                    <div className="text-[10px] font-bold">{payload.planSource || '-'}</div>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-[23mm_23mm_1fr_31mm]">
              <div className="border-r border-slate-500 p-1">
                <div className="text-[8px] uppercase text-slate-500">Area Store</div>
                <div className="text-[10px] font-bold">{payload.areaId || '-'}</div>
              </div>
              <div className="border-r border-slate-500 p-1">
                <div className="text-[8px] uppercase text-slate-500">Lokasi Part</div>
                <div className="text-[10px] font-bold">{payload.pressLocation || '-'}</div>
              </div>
              <div className="border-r border-slate-500 p-1">
                <div className="text-[8px] uppercase text-slate-500">Process Route</div>
                <div className="text-[10px] font-bold leading-tight" style={{ overflowWrap: 'anywhere' }}>{payload.nextProcessLabel || '-'}</div>
              </div>
              <div className="p-1">
                <div className="text-[8px] uppercase text-slate-500">Tanggal Cetak</div>
                <div className="text-[10px] font-bold">{payload.printTime}</div>
              </div>
            </div>
          </div>
          <div className="border border-slate-500 flex flex-col h-full">
            <div className="border-b border-slate-500 p-1">
              <div className="text-[8px] uppercase text-slate-500">Kanban ID</div>
              <div className="text-[13px] font-bold leading-tight break-all">{payload.kanbanId}</div>
            </div>
            <div className="flex-1 p-1 flex flex-col items-center justify-center">
              <div className="text-[8px] uppercase text-slate-500 self-start">QR Kanban ID</div>
              <QRCodeCanvas value={payload.kanbanQrValue || payload.kanbanId} size={78} includeMargin={false} />
              <div className="mt-1 text-[9px] font-semibold break-all text-center">{payload.kanbanId}</div>
            </div>
            <div className="grid grid-cols-2 border-t border-slate-500">
              <div className="border-r border-slate-500 p-1">
                <div className="text-[8px] uppercase text-slate-500">Dock</div>
                <div className="text-[11px] font-bold">{payload.dockCode || '-'}</div>
              </div>
              <div className="p-1">
                <div className="text-[8px] uppercase text-slate-500">Line / Store</div>
                <div className="text-[11px] font-bold">{payload.progressLine || '-'}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderKanbanCardPage = (payloadSlice, pageKey) => (
    <div key={pageKey} className="kanban-page">
      {payloadSlice.map((payload, idx) => (
        <React.Fragment key={`${pageKey}-${payload.key || idx}`}>
          {renderKanbanCard(payload)}
          {idx < payloadSlice.length - 1 && (
            <div className="kanban-cutline-row">
              <span className="kanban-cutline-icon">
                <Scissors size={12} />
              </span>
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  );

  const kanbanPrintPages = useMemo(() => {
    if (!showKanbanCardModal || !kanbanCardPrintReady) return [];
    const rawStartPage = kanbanCardPrintMode === 'current'
      ? kanbanCardPreviewPageIndex + 1
      : Number(kanbanCardPrintStartPage);
    const rawEndPage = kanbanCardPrintMode === 'current'
      ? kanbanCardPreviewPageIndex + 1
      : Number(kanbanCardPrintEndPage);
    const startPage = Math.max(1, Math.min(kanbanCardPageCount, rawStartPage || 1));
    const endPage = Math.max(startPage, Math.min(kanbanCardPageCount, rawEndPage || startPage));
    const pages = [];
    for (let i = (startPage - 1) * kanbanCardPageSize; i < endPage * kanbanCardPageSize; i += kanbanCardPageSize) {
      const slice = kanbanCardPayloads.slice(i, i + kanbanCardPageSize);
      if (slice.length > 0) pages.push(renderKanbanCardPage(slice, `page-${i}`));
    }
    return pages;
  }, [
    showKanbanCardModal,
    kanbanCardPrintReady,
    kanbanCardPrintMode,
    kanbanCardPreviewPageIndex,
    kanbanCardPrintStartPage,
    kanbanCardPrintEndPage,
    kanbanCardPageCount,
    kanbanCardPayloads,
  ]);

  const kanbanPreviewPageCards = useMemo(() => {
    if (!showKanbanCardModal || !kanbanCardPreviewReady || kanbanCardPayloads.length === 0) return [];
    const startIndex = kanbanCardPreviewPageIndex * kanbanCardPageSize;
    return kanbanCardPayloads.slice(startIndex, startIndex + kanbanCardPageSize);
  }, [showKanbanCardModal, kanbanCardPreviewReady, kanbanCardPreviewPageIndex, kanbanCardPayloads]);

  const handleKanbanCardPrint = () => {
    if (!showKanbanCardModal || !kanbanCardPreviewReady || kanbanCardPayloads.length === 0) return;
    if (kanbanCardPrintMode === 'range') {
      const startPage = Number(kanbanCardPrintStartPage);
      const endPage = Number(kanbanCardPrintEndPage);
      if (!Number.isInteger(startPage) || !Number.isInteger(endPage) || startPage < 1 || endPage < startPage || endPage > kanbanCardPageCount) {
        showToastMessage(`Rentang halaman harus antara 1 dan ${kanbanCardPageCount}.`, '', null, 'error');
        return;
      }
      if (endPage - startPage + 1 > kanbanCardMaxPrintPages) {
        showToastMessage(`Maksimal ${kanbanCardMaxPrintPages} halaman per sekali print agar browser tidak macet.`, '', null, 'error');
        return;
      }
    }
    setKanbanCardPrintReady(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  const renderInboundCard = (card) => (
    <div
      key={card.card_uid}
      className="bg-white border border-slate-400 text-[10px] text-slate-900 shadow-sm print:shadow-none kanban-card"
      style={{ width: '190mm', height: '65mm' }}
    >
      <div className="grid grid-cols-[2fr_1fr] gap-2 p-2 h-full">
        <div className="border border-slate-400 flex flex-col h-full">
          <div className="border-b border-slate-400 p-1">
            <div className="text-[9px] uppercase text-slate-500">PO / Supplier</div>
            <div className="text-[12px] font-bold">{card.po_number || '-'} - {resolveSupplierLabel(card)}</div>
          </div>
          <div className="border-b border-slate-400 p-1">
            <div className="text-[9px] uppercase text-slate-500">Item</div>
            <div className="text-[11px] font-semibold">{card.item_code} - {card.item_name || card.schedule_item || '-'}</div>
          </div>
          <div className="grid grid-cols-3 border-b border-slate-400">
            <div className="col-span-2 border-r border-slate-400 p-1">
              <div className="text-[9px] uppercase text-slate-500">Batch / Lot</div>
              <div className="text-[11px] font-semibold">{card.batch_no || '-'}</div>
            </div>
            <div className="p-1">
              <div className="text-[9px] uppercase text-slate-500">Qty / Box</div>
              <div className="text-[14px] font-bold">{card.card_qty}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 p-1">
            <div>
              <div className="text-[9px] uppercase text-slate-500">Schedule</div>
              <div className="text-[10px] font-semibold">
                {card.request_date ? formatDateID(card.request_date) : '-'} {card.delivery_time || ''}
              </div>
            </div>
            <div>
              <div className="text-[9px] uppercase text-slate-500">Card</div>
              <div className="text-[11px] font-semibold">{String(card.card_seq || 0).padStart(2, '0')} / {card.total_cards || 0}</div>
            </div>
          </div>
        </div>
        <div className="border border-slate-400 flex flex-col h-full p-1">
          <div className="text-[9px] uppercase text-slate-500">QR Card</div>
          <div className="mt-1 flex items-center gap-2">
            <QRCodeSVG value={card.card_uid} size={60} />
            <div className="text-[10px] font-semibold break-all">{card.card_uid}</div>
          </div>
          <div className="mt-auto text-[9px] uppercase text-slate-500">Status</div>
          <div className="text-[10px] font-semibold">{String(card.status || 'pending').toUpperCase()}</div>
        </div>
      </div>
    </div>
  );

  const inboundCardPrintPages = useMemo(() => {
    const cards = inboundCardPrintRows.map(renderInboundCard);
    const pages = [];
    for (let i = 0; i < cards.length; i += 4) {
      const slice = cards.slice(i, i + 4);
      pages.push(
        <div key={`inbound-page-${i}`} className="kanban-page">
          {slice.map((card, idx) => (
            <React.Fragment key={`inbound-print-${i}-${idx}`}>
              {card}
              {idx < slice.length - 1 && (
                <div className="kanban-cutline-row">
                  <span className="kanban-cutline-icon">
                    <Scissors size={12} />
                  </span>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      );
    }
    return pages;
  }, [inboundCardPrintRows]);

  const kanbanColumns = [
    { key: 'triggered', label: 'Triggered', tone: 'bg-amber-50 border-amber-200 text-amber-700' },
    { key: 'requested', label: 'Requested', tone: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
    { key: 'approved', label: 'Approved', tone: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
    { key: 'dn_created', label: 'DN Issued', tone: 'bg-blue-50 border-blue-200 text-blue-700' },
    { key: 'scheduled', label: 'Scheduled', tone: 'bg-sky-50 border-sky-200 text-sky-700' },
    { key: 'in_transit', label: 'In Transit', tone: 'bg-violet-50 border-violet-200 text-violet-700' },
    { key: 'receiving', label: 'Receiving/QC', tone: 'bg-orange-50 border-orange-200 text-orange-700' },
    { key: 'fifo', label: 'FIFO', tone: 'bg-lime-50 border-lime-200 text-lime-700' },
    { key: 'closed', label: 'Closed', tone: 'bg-slate-100 border-slate-200 text-slate-600' },
    { key: 'rejected', label: 'Rejected', tone: 'bg-red-50 border-red-200 text-red-700' },
  ];

  const kanbanByStatus = useMemo(() => {
    const groups = {};
    kanbanColumns.forEach((col) => { groups[col.key] = []; });
    kanbanRequests.forEach((row) => {
      const key = row.status || 'requested';
      if (!groups[key]) groups[key] = [];
      groups[key].push(row);
    });
    return groups;
  }, [kanbanRequests]);

  const getKanbanRequestHealth = (row) => {
    const statusKey = String(row?.status || 'requested').trim().toLowerCase();
    const onHand = Number(fifoTotalsByItemCode.get(row?.item_code) ?? 0);
    const requestQty = Number(row?.request_qty ?? 0);
    const createdAt = row?.created_at ? new Date(row.created_at) : null;
    const slaDueAt = row?.sla_due_at ? new Date(row.sla_due_at) : null;
    const nowMs = Date.now();
    const createdAtMs = createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt.getTime() : null;
    const slaDueAtMs = slaDueAt && !Number.isNaN(slaDueAt.getTime()) ? slaDueAt.getTime() : null;
    const ageHours = createdAtMs ? Math.max(0, Math.floor((nowMs - createdAtMs) / 3600000)) : 0;
    const exceptionCode = String(row?.exception_code || '').trim().toUpperCase();
    const exceptionNote = String(row?.exception_note || '').trim();
    const isOverPrl = exceptionCode === 'OVER_PRL' || /over[_\s-]?prl/i.test(`${exceptionCode} ${exceptionNote} ${row?.notes || ''}`);
    const hasException = Boolean(exceptionCode || exceptionNote);
    const hasStockGap = ['triggered', 'requested', 'approved', 'production_ready'].includes(statusKey) && onHand < requestQty;
    const isClosedLike = ['closed', 'rejected', 'fifo'].includes(statusKey);
    const fallbackOverdue = !isClosedLike && createdAtMs && ageHours >= 24;
    const isOverdue = !isClosedLike && (
      (slaDueAtMs && slaDueAtMs < nowMs) ||
      (!slaDueAtMs && fallbackOverdue)
    );
    const isBlocked = hasException || hasStockGap;
    return {
      onHand,
      requestQty,
      ageHours,
      exceptionCode,
      exceptionNote,
      hasException,
      hasStockGap,
      isOverPrl,
      isBlocked,
      isOverdue,
      slaDueAt,
      createdAt,
    };
  };

  const getKanbanRequestSourceLabel = (row) => {
    const triggerType = String(row?.trigger_type || '').trim().toLowerCase();
    if (triggerType === 'manual') return 'Manual';
    if (triggerType === 'scan') return 'Scan QR';
    if (['auto', 'forecast', 'prl', 'system'].includes(triggerType)) return 'Forecast / Auto';
    if (triggerType) {
      return triggerType
        .replace(/_/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (match) => match.toUpperCase());
    }
    if (/forecast|prl/i.test(`${row?.source || ''} ${row?.notes || ''}`)) return 'Forecast / PRL';
    return 'Auto';
  };

  const getKanbanRequestStatusLabel = (row) => {
    const statusKey = String(row?.status || 'requested').trim().toLowerCase();
    if (statusKey === 'triggered' || statusKey === 'requested') return 'Pending';
    if (statusKey === 'approved') return 'Approved';
    if (statusKey === 'production_ready') return 'WO Released';
    if (statusKey === 'dn_created') return 'DN Issued';
    if (statusKey === 'scheduled') return 'Scheduled';
    if (statusKey === 'in_transit') return 'In Transit';
    if (statusKey === 'receiving') return 'Receiving';
    if (statusKey === 'fifo') return 'FIFO';
    if (statusKey === 'closed') return 'Closed';
    if (statusKey === 'rejected') return 'Rejected';
    return String(row?.status || '-');
  };

  const getKanbanRequestCategoryMeta = (row = {}) => {
    const masterItem = masterItemsByCode.get(row?.item_code);
    const raw = String(row?.item_type || masterItem?.type || masterItem?.category || '').trim();
    const text = raw.toLowerCase();
    const hasToken = (token) => new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`, 'i').test(raw);
    if (hasToken('fg') || text.includes('finish')) return { key: 'fg', label: 'FG' };
    if (hasToken('sa') || text.includes('subassy') || text.includes('sub assy') || text.includes('sub-assy') || text.includes('assy')) {
      return { key: 'subassy', label: 'Subassy' };
    }
    if (hasToken('cp') || text.includes('child')) return { key: 'child', label: 'Child Part' };
    if (hasToken('rm') || text.includes('raw')) return { key: 'rm', label: 'RM' };
    if (hasToken('im') || text.includes('indirect')) return { key: 'indirect', label: 'Indirect' };
    if (hasToken('cb') || text.includes('consumable')) return { key: 'consumable', label: 'Consumable' };
    return { key: 'other', label: raw || 'Unmapped' };
  };

  const getKanbanRequestFlowMeta = (row = {}) => {
    const category = getKanbanRequestCategoryMeta(row);
    const masterItem = masterItemsByCode.get(row?.item_code);
    const supplierMeta = resolveItemPrimarySupplier(row?.item_code, masterItem);
    const supplier = String(supplierMeta.supplierCode || supplierMeta.supplierName || '').trim();
    const vendor = supplier
      ? masterVendors.find((v) => String(v.id || '').trim().toLowerCase() === supplier.toLowerCase()
        || String(v.name || '').trim().toLowerCase() === supplier.toLowerCase())
      : null;
    const vendorRole = String(vendor?.role || '').trim().toLowerCase();
    const vendorType = String(vendor?.type || '').trim().toLowerCase();
    const isExternalSupplier = vendorRole === 'delivery note'
      || vendorRole === 'schedule'
      || vendorType.includes('supplier')
      || vendorType.includes('vendor');
    const isSubcon = vendorRole.includes('subcon') || vendorType.includes('subcon');
    const productionCategories = new Set(['fg', 'subassy']);
    const childOrProduction = new Set(['fg', 'subassy', 'child']);

    if (isSubcon) {
      return {
        key: 'subcon',
        label: 'Subcon',
        actionLabel: 'Subcon Request',
        category,
        supplier,
        vendor,
        canCreateDn: false,
        reason: 'Supplier is configured as subcon.',
      };
    }
    if (vendorRole === 'schedule') {
      return {
        key: 'schedule',
        label: 'Supplier Schedule',
        actionLabel: 'Create Schedule',
        category,
        supplier,
        vendor,
        canCreateDn: false,
        reason: 'Supplier uses schedule flow, not DN batch.',
      };
    }
    if (supplier && vendorRole === 'delivery note' && (isExternalSupplier || !productionCategories.has(category.key))) {
      return {
        key: 'supplier-dn',
        label: 'Supplier DN',
        actionLabel: 'Approve + DN',
        category,
        supplier,
        vendor,
        canCreateDn: true,
        reason: 'Supplier is configured for Delivery Note.',
      };
    }
    if (childOrProduction.has(category.key)) {
      return {
        key: 'production',
        label: 'Production',
        actionLabel: 'Production Request',
        category,
        supplier,
        vendor,
        canCreateDn: false,
        reason: 'FG/Subassy/Child Part should be routed to production unless the master vendor is a Delivery Note supplier.',
      };
    }
    if (!supplier) {
      return {
        key: 'blocked',
        label: 'Blocked',
        actionLabel: 'Complete Master',
        category,
        supplier,
        vendor,
        canCreateDn: false,
        reason: 'Primary supplier is not configured in Master Item.',
      };
    }
    return {
      key: 'blocked',
      label: 'Blocked',
      actionLabel: 'Review Master',
      category,
      supplier,
      vendor,
      canCreateDn: false,
      reason: vendorRole ? `Vendor role ${vendorRole} is not eligible for DN.` : 'Vendor role is not configured for DN.',
    };
  };

  const describeKanbanRequestReason = (row) => {
    if (!row) return 'Data request tidak ditemukan.';
    const health = getKanbanRequestHealth(row);
    const parts = [];
    parts.push(`Sumber ${getKanbanRequestSourceLabel(row)}`);
    if (health.hasStockGap) {
      parts.push(`Stock Gap: on hand ${formatNumber0(health.onHand)} < request ${formatNumber0(health.requestQty)}`);
    }
    if (health.isOverPrl) {
      parts.push('Over PRL');
    }
    if (health.isOverdue) {
      parts.push(`Overdue ${formatNumber0(health.ageHours)} jam`);
    }
    if (health.hasException) {
      parts.push(health.exceptionNote ? `${health.exceptionCode || 'EXCEPTION'} - ${health.exceptionNote}` : health.exceptionCode);
    }
    if (row?.dn_id) {
      parts.push(`Sudah punya DN ${row.dn_number || row.dn_id}`);
    }
    return parts.filter(Boolean).join(' - ');
  };

  const describeKanbanSelectionIssues = (rows, { mode = 'dn' } = {}) => {
    const validRows = Array.isArray(rows) ? rows.filter(Boolean) : [];
    if (validRows.length === 0) return 'Tidak ada request yang dipilih.';
    const lines = [];
    validRows.slice(0, 4).forEach((row) => {
      const statusKey = String(row?.status || 'requested').trim().toLowerCase();
      const blockers = [];
      if (mode === 'approve') {
        if (!['triggered', 'requested'].includes(statusKey)) blockers.push(`status ${getKanbanRequestStatusLabel(row)}`);
      } else if (!['triggered', 'requested', 'approved', 'production_ready'].includes(statusKey)) {
        blockers.push(`status ${getKanbanRequestStatusLabel(row)}`);
      }
      if (row?.dn_id) blockers.push(`sudah punya DN ${row.dn_number || row.dn_id}`);
      const masterItem = masterItemsByCode.get(row?.item_code);
      const supplierMeta = resolveItemPrimarySupplier(row?.item_code, masterItem);
      const supplier = String(supplierMeta.supplierCode || supplierMeta.supplierName || '').trim();
      const flowMeta = getKanbanRequestFlowMeta(row);
      if (mode === 'dn' && flowMeta.key !== 'supplier-dn') blockers.push(`flow ${flowMeta.label}`);
      if (!supplier && mode === 'dn') blockers.push('supplier Master Item belum diisi');
      if (supplier && mode === 'dn') {
        const vendor = masterVendors.find((v) => String(v.id).toLowerCase() === supplier.toLowerCase()
          || String(v.name || '').toLowerCase() === supplier.toLowerCase());
        const vendorRole = String(vendor?.role || '').trim().toLowerCase();
        if (vendorRole && vendorRole !== 'delivery note') blockers.push(`role vendor ${vendorRole}`);
      }
      const health = getKanbanRequestHealth(row);
      if (health.hasStockGap) {
        blockers.push(`stock gap ${formatNumber0(health.onHand)}/${formatNumber0(health.requestQty)}`);
      }
      if (health.isOverPrl) blockers.push('over PRL');
      if (health.isOverdue) blockers.push(`overdue ${formatNumber0(health.ageHours)} jam`);
      if (health.hasException && health.exceptionNote) blockers.push(health.exceptionNote);
      if (blockers.length > 0) {
        lines.push(`${getRequestIdLabel(row)}: ${blockers.join(', ')}`);
      }
    });
    const remaining = validRows.length - Math.min(validRows.length, 4);
    if (remaining > 0) lines.push(`... dan ${remaining} request lainnya`);
    return lines.length ? lines.join('\n') : 'Tidak ada alasan spesifik yang terdeteksi.';
  };

  const filteredKanbanRequests = useMemo(() => {
    const statusFiltered = kanbanRequestStatusFilter === 'all'
      ? kanbanRequests
      : kanbanRequests.filter((row) => {
        const statusKey = String(row?.status || 'requested').trim().toLowerCase();
        if (kanbanRequestStatusFilter === 'pending') {
          return statusKey === 'triggered' || statusKey === 'requested';
        }
        return statusKey === kanbanRequestStatusFilter;
      });

    const quickFiltered = kanbanRequestQuickFilter === 'all'
      ? statusFiltered
      : statusFiltered.filter((row) => {
        const health = getKanbanRequestHealth(row);
        if (kanbanRequestQuickFilter === 'overdue') return health.isOverdue;
        if (kanbanRequestQuickFilter === 'blocked' || kanbanRequestQuickFilter === 'over-prl') return health.isOverPrl;
        if (kanbanRequestQuickFilter === 'stock-gap') return health.hasStockGap;
        return true;
      });

    const categoryFlowFiltered = quickFiltered.filter((row) => {
      const flowMeta = getKanbanRequestFlowMeta(row);
      if (kanbanRequestCategoryFilter !== 'all' && flowMeta.category?.key !== kanbanRequestCategoryFilter) return false;
      if (kanbanRequestFlowFilter !== 'all' && flowMeta.key !== kanbanRequestFlowFilter) return false;
      return true;
    });

    const filterValues = Object.values(kanbanRequestFilters || {}).some((val) => String(val || '').trim() !== '');
    if (!filterValues) return categoryFlowFiltered;

    const norm = (value) => String(value || '').trim().toLowerCase();
    const filters = {
      requestId: norm(kanbanRequestFilters.requestId),
      date: norm(kanbanRequestFilters.date),
      kanbanId: norm(kanbanRequestFilters.kanbanId),
      item: norm(kanbanRequestFilters.item),
      supplier: norm(kanbanRequestFilters.supplier),
      trigger: norm(kanbanRequestFilters.trigger),
      category: norm(kanbanRequestFilters.category),
      flow: norm(kanbanRequestFilters.flow),
      onHand: norm(kanbanRequestFilters.onHand),
      suggested: norm(kanbanRequestFilters.suggested),
      status: norm(kanbanRequestFilters.status),
    };

    return categoryFlowFiltered.filter((row) => {
      const health = getKanbanRequestHealth(row);
      const onHand = health.onHand;
      const orderQty = health.requestQty;
      const requestIdLabel = getRequestIdLabel(row);
      const createdLabel = row.created_at ? new Date(row.created_at).toLocaleString('id-ID') : '';
      const kanbanIdLabel = buildKanbanDisplayId(row.item_code, row.item_type, row);
      const itemLabel = `${row.item_code} - ${row.item_name || ''}`.trim();
      const masterItem = masterItemsByCode.get(row.item_code);
      const supplierMeta = resolveItemPrimarySupplier(row.item_code, masterItem);
      const supplierLabel = [
        supplierMeta.supplierCode,
        supplierMeta.supplierName,
        supplierMeta.supplier,
      ].filter(Boolean).join(' ');
      const triggerLabel = row.trigger_type === 'manual' ? 'Manual' : 'Auto';
      const flowMeta = getKanbanRequestFlowMeta(row);
      const statusLabel = row.status === 'triggered' || row.status === 'requested'
        ? 'Pending'
        : row.status === 'approved'
          ? 'Approved'
          : row.status === 'rejected'
            ? 'Rejected'
            : String(row.status || '');

      if (filters.requestId && !norm(requestIdLabel).includes(filters.requestId)) return false;
      if (filters.date && !norm(createdLabel).includes(filters.date)) return false;
      if (filters.kanbanId && !norm(kanbanIdLabel).includes(filters.kanbanId)) return false;
      if (filters.item && !norm(itemLabel).includes(filters.item)) return false;
      if (filters.supplier && !norm(supplierLabel).includes(filters.supplier)) return false;
      if (filters.trigger && !norm(triggerLabel).includes(filters.trigger)) return false;
      if (filters.category && !norm(flowMeta.category?.label).includes(filters.category)) return false;
      if (filters.flow && !norm(`${flowMeta.label} ${flowMeta.actionLabel} ${flowMeta.reason}`).includes(filters.flow)) return false;
      if (filters.status && !norm(statusLabel).includes(filters.status)) return false;
      if (filters.onHand) {
        const onHandText = norm(onHand);
        const onHandFormatted = norm(formatNumber0(onHand));
        if (!onHandText.includes(filters.onHand) && !onHandFormatted.includes(filters.onHand)) return false;
      }
      if (filters.suggested) {
        const orderText = norm(orderQty);
        const orderFormatted = norm(formatNumber0(orderQty));
        if (!orderText.includes(filters.suggested) && !orderFormatted.includes(filters.suggested)) return false;
      }
      return true;
    });
  }, [
    kanbanRequests,
    kanbanRequestStatusFilter,
    kanbanRequestQuickFilter,
    kanbanRequestCategoryFilter,
    kanbanRequestFlowFilter,
    kanbanRequestFilters,
    fifoTotalsByItemCode,
    itemSupplierMap,
    buildKanbanId,
    buildKanbanDisplayId,
    formatNumber0,
    getRequestIdLabel,
    masterItemsByCode,
    masterVendors,
  ]);

  const kanbanPaginationMeta = useMemo(
    () => paginateRows('kanbanRequests', filteredKanbanRequests),
    [filteredKanbanRequests, tablePagination.kanbanRequests?.page, tablePagination.kanbanRequests?.perPage],
  );
  const prlPaginationMeta = useMemo(
    () => paginateRows('prl', filteredPrlRows),
    [filteredPrlRows, tablePagination.prl?.page, tablePagination.prl?.perPage],
  );
  const masterItemsPaginationMeta = useMemo(
    () => paginateRows('masterItems', filteredMasterItems),
    [filteredMasterItems, tablePagination.masterItems?.page, tablePagination.masterItems?.perPage],
  );
  const deliveryNotesSorted = useMemo(() => {
    if (!Array.isArray(deliveryNotes)) return [];
    return [...deliveryNotes].sort((a, b) => {
      const dateA = new Date(a?.created_at || a?.planned_date || 0).getTime();
      const dateB = new Date(b?.created_at || b?.planned_date || 0).getTime();
      if (dateA !== dateB) return dateB - dateA;
      return Number(b?.id || 0) - Number(a?.id || 0);
    });
  }, [deliveryNotes]);
  const kanbanDnSupplierOptions = useMemo(() => {
    const map = new Map();
    deliveryNotesSorted.forEach((dn) => {
      const vendor = resolveVendorFromSupplier(dn?.supplier);
      const code = String(vendor?.id || dn?.supplier || '').trim();
      const name = String(vendor?.name || '').trim();
      if (!code && !name) return;
      const value = code || name;
      if (!map.has(value)) {
        map.set(value, {
          value,
          label: name && code && name !== code ? `${code} - ${name}` : code || name,
          searchText: `${code} ${name}`.trim().toLowerCase(),
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [deliveryNotesSorted, masterVendors]);
  const kanbanDnStatusOptions = useMemo(() => {
    const statuses = new Set();
    deliveryNotesSorted.forEach((dn) => {
      const status = String(dn?.status || '').trim().toLowerCase();
      if (status) statuses.add(status);
    });
    return Array.from(statuses).sort().map((status) => ({
      value: status,
      label: status.toUpperCase(),
    }));
  }, [deliveryNotesSorted]);
  const filteredDeliveryNotes = useMemo(() => {
    const norm = (value) => String(value || '').trim().toLowerCase();
    const query = norm(kanbanDnFilters.search);
    const supplierFilter = norm(kanbanDnFilters.supplier);
    const statusFilter = norm(kanbanDnFilters.status);

    return deliveryNotesSorted.filter((dn) => {
      const vendor = resolveVendorFromSupplier(dn?.supplier);
      const supplierCode = String(vendor?.id || dn?.supplier || '').trim();
      const supplierName = String(vendor?.name || '').trim();
      const plannedDate = dn?.planned_date ? new Date(dn.planned_date).toLocaleDateString('id-ID') : '';
      const createdDate = dn?.created_at ? new Date(dn.created_at).toLocaleDateString('id-ID') : '';
      const status = norm(dn?.status);
      const haystack = [
        dn?.dn_number,
        dn?.id ? `DN-${dn.id}` : '',
        supplierCode,
        supplierName,
        plannedDate,
        createdDate,
        dn?.total_qty,
        dn?.status,
      ].filter((value) => value !== null && value !== undefined).join(' ').toLowerCase();

      if (query && !haystack.includes(query)) return false;
      if (supplierFilter !== 'all' && norm(supplierCode || supplierName) !== supplierFilter) return false;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      return true;
    });
  }, [deliveryNotesSorted, kanbanDnFilters, masterVendors]);
  const kanbanDnPaginationMeta = useMemo(
    () => paginateRows('kanbanDn', filteredDeliveryNotes),
    [filteredDeliveryNotes, tablePagination.kanbanDn?.page, tablePagination.kanbanDn?.perPage],
  );
  const receiveNoteHeaders = useMemo(() => {
    const groups = new Map();
    (receiveNotes || []).forEach((note) => {
      if (!note) return;
      const isHeader = note.rn_type === 'header' && note.rn_header_id;
      const key = isHeader ? `header-${note.rn_header_id}` : `legacy-${note.rn_number || note.id}`;
      if (!groups.has(key)) {
        groups.set(key, {
          id: key,
          rn_number: note.rn_number || '-',
          rn_type: note.rn_type || 'legacy',
          rn_header_id: note.rn_header_id || null,
          supplier: note.supplier || '-',
          received_at: note.arrival_date || note.received_at || null,
          notes: note.notes || '',
          truck_no: note.truck_no || '',
          driver_name: note.driver_name || '',
          dn_numbers: new Set(),
          do_numbers: new Set(),
          qc_statuses: new Set(),
          status_set: new Set(),
          expected_total: 0,
          received_total: 0,
          item_ids: [],
          items: [],
        });
      }
      const group = groups.get(key);
      const expected = Number(note.expected_qty ?? note.doc_qty ?? 0);
      const actual = Number(note.received_qty ?? 0);
      group.expected_total += Number.isFinite(expected) ? expected : 0;
      group.received_total += Number.isFinite(actual) ? actual : 0;
      const receivedAt = note.arrival_date || note.received_at || null;
      if (receivedAt && (!group.received_at || new Date(receivedAt) > new Date(group.received_at))) {
        group.received_at = receivedAt;
      }
      if (!group.supplier && note.supplier) group.supplier = note.supplier;
      if (!group.notes && note.notes) group.notes = note.notes;
      if (!group.truck_no && note.truck_no) group.truck_no = note.truck_no;
      if (!group.driver_name && note.driver_name) group.driver_name = note.driver_name;
      if (note.dn_number) group.dn_numbers.add(note.dn_number);
      if (note.do_number) group.do_numbers.add(note.do_number);
      if (note.qc_status) group.qc_statuses.add(String(note.qc_status).toUpperCase());
      if (note.status) group.status_set.add(String(note.status).toLowerCase());
      if (note.id) group.item_ids.push(note.id);
      group.items.push(note);
    });
    const rows = Array.from(groups.values()).map((group) => {
      const dnList = Array.from(group.dn_numbers);
      const doList = Array.from(group.do_numbers);
      const referenceList = dnList.length > 0 ? dnList : doList;
      const qcList = Array.from(group.qc_statuses);
      const statusList = Array.from(group.status_set);
      const expectedTotal = group.expected_total;
      const receivedTotal = group.received_total;
      return {
        ...group,
        dn_numbers: dnList,
        do_numbers: doList,
        dn_reference: referenceList.length > 1 ? `${referenceList[0]} +${referenceList.length - 1}` : (referenceList[0] || '-'),
        qc_status: qcList.length > 1 ? 'MIX' : (qcList[0] || 'OK'),
        status: statusList.length > 1 ? 'mixed' : (statusList[0] || 'posted'),
        expected_total: expectedTotal,
        received_total: receivedTotal,
        variance: receivedTotal - expectedTotal,
        item_count: group.items.length,
      };
    });
    rows.sort((a, b) => {
      const left = a.received_at ? new Date(a.received_at).getTime() : 0;
      const right = b.received_at ? new Date(b.received_at).getTime() : 0;
      return right - left;
    });
    return rows;
  }, [receiveNotes]);
  const filteredReceiveNoteHeaders = useMemo(() => {
    const search = String(rnSearch || '').trim().toLowerCase();
    const start = rnDateStart ? String(rnDateStart) : '';
    const end = rnDateEnd ? String(rnDateEnd) : '';
    return receiveNoteHeaders.filter((row) => {
      const dateValue = row.received_at ? String(row.received_at).slice(0, 10) : '';
      if (start && (!dateValue || dateValue < start)) return false;
      if (end && (!dateValue || dateValue > end)) return false;
      const expected = Number(row.expected_total || 0);
      const actual = Number(row.received_total || 0);
      const isPartial = expected > 0 && actual < expected;
      const statusKey = isPartial ? 'partial' : 'received';
      if (rnStatus && rnStatus !== 'all' && statusKey !== rnStatus) return false;
      if (!search) return true;
      const dnText = Array.isArray(row.dn_numbers) ? row.dn_numbers.join(' ') : String(row.dn_reference || '');
      const doText = Array.isArray(row.do_numbers) ? row.do_numbers.join(' ') : '';
      const haystack = [
        row.rn_number,
        row.supplier,
        row.dn_reference,
        dnText,
        doText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(search);
    });
  }, [receiveNoteHeaders, rnSearch, rnDateStart, rnDateEnd, rnStatus]);
  const kanbanReceivingPaginationMeta = useMemo(
    () => paginateRows('kanbanReceiving', filteredReceiveNoteHeaders),
    [filteredReceiveNoteHeaders, tablePagination.kanbanReceiving?.page, tablePagination.kanbanReceiving?.perPage],
  );
  const kanbanEmptyPaginationMeta = useMemo(
    () => paginateRows('kanbanEmpty', kanbanEmptyLogs),
    [kanbanEmptyLogs, tablePagination.kanbanEmpty?.page, tablePagination.kanbanEmpty?.perPage],
  );

  const getGroupedSchedules = () => {
    const groups = {};
    const sortedData = [...filteredSchedules].sort((a, b) => new Date(a.requestDate) - new Date(b.requestDate));
    sortedData.forEach(item => {
      const date = item.requestDate;
      if (!groups[date]) groups[date] = [];
      groups[date].push(item);
    });
    return Object.keys(groups).map(date => ({ date, items: groups[date] }));
  };

  // --- HELPER LOGIC ---
  const scorecardSupplierOptions = useMemo(() => {
    const masterOptions = (masterVendors || [])
      .filter((vendor) => String(vendor?.type || '').toLowerCase() === 'supplier')
      .map((vendor) => {
        const value = String(vendor?.id || '').trim();
        const name = String(vendor?.name || '').trim();
        if (!value) return null;
        return {
          value,
          label: name ? `${value} - ${name}` : value,
        };
      })
      .filter(Boolean);
    if (masterOptions.length > 0) {
      return masterOptions.sort((a, b) => a.label.localeCompare(b.label, 'id'));
    }

    const seen = new Set();
    const fallbackRows = scorecardSchedules.length ? scorecardSchedules : schedules;
    return fallbackRows
      .map((row) => resolveScorecardSupplierMeta(row))
      .filter((supplier) => supplier.key && !seen.has(supplier.key) && seen.add(supplier.key))
      .map((supplier) => ({ value: supplier.key, label: supplier.name || supplier.key }))
      .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [masterVendors, resolveScorecardSupplierMeta, schedules, scorecardSchedules]);
  const getUniqueSuppliers = () => {
    const vendorNames = masterVendors
      .filter((vendor) => String(vendor.type || '').toLowerCase() === 'supplier')
      .map((vendor) => vendor.id || vendor.name)
      .filter(Boolean);
    const uniqueVendors = [...new Set(vendorNames)];
    if (uniqueVendors.length > 0) return uniqueVendors.sort();
    const fallbackRows = scorecardSchedules.length ? scorecardSchedules : schedules;
    return [...new Set(fallbackRows.map((item) => resolveScorecardSupplierMeta(item).key).filter(Boolean))].sort();
  };
  function formatDateID(dateString) {
    if (!dateString) return "-";
    const date = parseDateOnly(dateString);
    if (!date) return "-";
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  
  const isHolidayOrWeekend = (date) => {
    const day = date.getDay();
    if (day === 0 || day === 6) return true;
    const holidays = ['2023-12-25', '2024-01-01', '2024-04-10', '2024-04-11', '2024-05-01', '2024-06-17', '2024-08-17', '2024-12-25'];
    const dateString = date.toISOString().split('T')[0];
    return holidays.includes(dateString);
  };

  function getNextBusinessDay(date) {
    let nextDate = new Date(date);
    while (isHolidayOrWeekend(nextDate)) { nextDate.setDate(nextDate.getDate() + 1); }
    return nextDate;
  }

  function formatExcelDate(dateVal) {
    if (!dateVal) return "";
    if (dateVal instanceof Date && !Number.isNaN(dateVal.getTime())) {
      return dateVal.toISOString().split('T')[0];
    }
    if (typeof dateVal === 'number' && Number.isFinite(dateVal)) {
      const epoch = Date.UTC(1899, 11, 30);
      const date = new Date(epoch + Math.round(dateVal) * 86400 * 1000);
      return date.toISOString().split('T')[0];
    }
    const raw = String(dateVal).trim();
    if (!raw) return "";
    if (/^\d+(\.\d+)?$/.test(raw)) {
      const num = Number(raw);
      if (Number.isFinite(num)) {
        const epoch = Date.UTC(1899, 11, 30);
        const date = new Date(epoch + Math.round(num) * 86400 * 1000);
        return date.toISOString().split('T')[0];
      }
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(raw)) {
      const [dd, mm, yyyy] = raw.split('-');
      return `${yyyy}-${mm}-${dd}`;
    }
    return raw;
  }

  const formatPrintDateHeading = (value) => {
    const date = parseDateOnly(value);
    if (!date) return 'TANPA TANGGAL';
    const weekday = date.toLocaleDateString('id-ID', { weekday: 'long' }).toUpperCase();
    const rest = date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    return `${weekday}, ${rest}`;
  };

  const normalizeType = (value) => {
    const rawValue = String(value || '').trim();
    const val = rawValue.toLowerCase();
    if (!val) return '';
    const directCode = masterCategories.find((category) => String(category.code || '').trim().toLowerCase() === val)?.code
      || masterCategoryOptions.find((category) => String(category || '').trim().toLowerCase() === val);
    if (directCode) return directCode;
    const byName = categoryCodeByName.get(val);
    if (byName) return byName;
    const findByKeyword = (keywords, fallback) => {
      const foundMaster = masterCategories.find((category) => {
        const codeValue = String(category.code || '').trim().toLowerCase();
        const nameValue = String(category.name || '').trim().toLowerCase();
        return keywords.some((keyword) => codeValue.includes(keyword) || nameValue.includes(keyword));
      });
      if (foundMaster?.code) return foundMaster.code;
      const foundOption = masterCategoryOptions.find((category) => {
        const optionValue = String(category || '').trim().toLowerCase();
        return keywords.some((keyword) => optionValue.includes(keyword));
      });
      return foundOption || fallback;
    };
    if (val.includes('raw') || val === 'rm') return findByKeyword(['raw', 'rm'], 'Raw Material');
    if (val.includes('indirect') || val === 'im') return findByKeyword(['indirect', 'im'], 'Indirect Material');
    if (val.includes('consum')) return findByKeyword(['consum'], 'Consumable');
    if (val.includes('subcon')) return findByKeyword(['subcon'], 'Subcon');
    if (val.includes('child') || val === 'cp' || val.startsWith('cp ')) return findByKeyword(['child', 'cp'], 'Child Part');
    if (val.includes('sub assy') || val.includes('sub-assy') || val.includes('subassy') || val === 'sa') return findByKeyword(['sub assy', 'sub-assy', 'subassy', 'sa'], 'Sub-Assy');
    if (val.includes('fin') || val.includes('fg')) return findByKeyword(['finished', 'fg'], 'Finished');
    return '';
  };

  const normalizeImportRow = (row = {}) => {
    const normalized = {};
    Object.entries(row || {}).forEach(([key, value]) => {
      const normalizedKey = String(key || '').trim().toLowerCase();
      if (!normalizedKey || normalized[normalizedKey] !== undefined) return;
      normalized[normalizedKey] = value;
    });
    return normalized;
  };

  const getImportValue = (row, keys = []) => {
    const normalizedRow = normalizeImportRow(row);
    for (const key of keys) {
      const normalizedKey = String(key || '').trim().toLowerCase();
      if (!normalizedKey) continue;
      const value = normalizedRow[normalizedKey];
      if (value !== undefined && String(value ?? '').trim() !== '') return value;
    }
    return '';
  };

  const inferImportType = (typeValue, sheetName = '', fileName = '') => {
    const directType = normalizeType(typeValue);
    if (directType) return directType;
    const context = `${sheetName} ${fileName}`.toLowerCase();
    if (context.includes('raw') || /\brm\b/.test(context)) return normalizeType('raw');
    if (context.includes('indirect') || /\bim\b/.test(context)) return normalizeType('indirect');
    if (context.includes('consum')) return normalizeType('consumable');
    if (context.includes('subcon')) return normalizeType('subcon');
    if (context.includes('child') || /\bcp\b/.test(context)) return normalizeType('child part');
    if (context.includes('sub assy') || context.includes('sub-assy') || context.includes('subassy') || /\bsa\b/.test(context)) return normalizeType('sub assy');
    if (context.includes('finish') || /\bfg\b/.test(context) || context.includes('master product')) return normalizeType('finished');
    return '';
  };

  const readItemImportRows = async (file) => {
    const XLSX = await ensureXlsx();
    if (!XLSX || !file) return [];
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const headerHints = ['kode item', 'uniq', 'uniq no', 'part name', 'nama item', 'part no', 'type', 'kategori', 'category', 'unit', 'uom', 'oum'];
          const collectedRows = [];
          wb.SheetNames.forEach((sheetName) => {
            const ws = wb.Sheets[sheetName];
            const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' });
            if (!Array.isArray(matrix) || matrix.length === 0) return;
            let headerIndex = -1;
            for (let index = 0; index < Math.min(matrix.length, 12); index += 1) {
              const row = Array.isArray(matrix[index]) ? matrix[index] : [];
              const normalizedCells = row.map((cell) => String(cell || '').trim().toLowerCase());
              const hitCount = headerHints.filter((hint) => normalizedCells.some((cell) => cell.includes(hint))).length;
              if (hitCount >= 2) {
                headerIndex = index;
                break;
              }
            }
            if (headerIndex === -1) return;
            const headerRow = (matrix[headerIndex] || []).map((cell, index) => {
              const label = String(cell || '').trim();
              return label || `column_${index + 1}`;
            });
            for (let index = headerIndex + 1; index < matrix.length; index += 1) {
              const row = Array.isArray(matrix[index]) ? matrix[index] : [];
              if (!row.some((cell) => String(cell || '').trim() !== '')) continue;
              const rowObject = {};
              headerRow.forEach((header, cellIndex) => {
                rowObject[header] = row[cellIndex] ?? '';
              });
              rowObject.__sheetName = sheetName;
              collectedRows.push(rowObject);
            }
          });
          if (collectedRows.length > 0) {
            resolve(collectedRows);
            return;
          }
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const data = XLSX.utils.sheet_to_json(ws);
          resolve(Array.isArray(data) ? data : []);
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error('Gagal membaca file Excel.'));
      reader.readAsBinaryString(file);
    });
  };

  const readXlsRows = async (file, onRows) => {
    const XLSX = await ensureXlsx();
    if (!XLSX) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);
        onRows(data);
      } catch (error) {
        alert('Gagal membaca file XLS.');
      }
    };
    reader.readAsBinaryString(file);
  };

  const postSequential = async (items, handler) => {
    const results = [];
    for (const item of items) {
      const res = await handler(item);
      results.push(res);
    }
    return results;
  };

    // --- SCORECARD LOGIC ---
  const calculateSupplierPerformance = () => {
    const performance = {};
    const baseSchedules = scorecardSchedules;
    const scheduleById = new Map(baseSchedules.map((row) => [row.id, row]));
    const normalizedScorecardPeriod = normalizeMonthRange(scorecardFilterMonthStart, scorecardFilterMonthEnd);
    const getMonthKey = (value) => String(value || '').slice(0, 7);
    const formatPeriodLabel = (periodKey) => {
      const [yearStr, monthStr] = String(periodKey || '').split('-');
      const yearNum = Number(yearStr || 0);
      const monthNum = Number(monthStr || 0);
      if (!yearNum || !monthNum) return '';
      return new Date(yearNum, monthNum - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    };
    const selectedSupplierKey = scorecardFilterSupplier === 'All'
      ? 'All'
      : resolveScorecardSupplierMeta(scorecardFilterSupplier).key;
    const filteredForScorecard = baseSchedules.filter(item => {
        const supplierMeta = resolveScorecardSupplierMeta(item);
        const matchesSupplier = selectedSupplierKey === 'All' || supplierMeta.key === selectedSupplierKey;
        const matchesMonth = (!normalizedScorecardPeriod.startMonth && !normalizedScorecardPeriod.endMonth)
          || isMonthWithinRange(item.requestDate, normalizedScorecardPeriod.startMonth, normalizedScorecardPeriod.endMonth);
        return matchesSupplier && matchesMonth;
    });

    filteredForScorecard.forEach(item => {
      // ? FILTER: Abaikan item hasil split dari perhitungan "Total Jadwal"
      if (item.isSplitResult) return;

      const supplierMeta = resolveScorecardSupplierMeta(item);
      const supplierKey = String(supplierMeta.key || '').trim();
      const periodKey = getMonthKey(item.requestDate);
      if (!supplierKey) return;
      if (!periodKey) return;
      const bucketKey = `${supplierKey}::${periodKey}`;
      if (!performance[bucketKey]) {
        performance[bucketKey] = {
          supplierId: supplierKey,
          name: supplierMeta.name || supplierKey,
          periodKey,
          periodLabel: formatPeriodLabel(periodKey),
          totalSchedules: 0,
          onTime: 0,
          late: 0,
          pending: 0,
          tooEarly: 0,
          partialOnTime: 0,
          partialLate: 0,
          lateCompletion: 0,
          onTimeQty: 0,
          lateQty: 0,
          tooEarlyQty: 0,
          items: new Set(),
          totalOrdered: 0,
          totalReceived: 0,
          lastDate: item.requestDate,
          packingTotal: 0,
          packingLoose: 0,
        };
      }
      performance[bucketKey].name = supplierMeta.name || performance[bucketKey].name || supplierKey;
      performance[bucketKey].totalSchedules += 1;
      performance[bucketKey].items.add(item.item);
      const requestQty = Number(item.requestQty || 0);
      const receivedQty = Number(item.receivedQty || 0);
      const kpiStatus = getKpiStatus(item);
      const onTimeQty = Number.isFinite(Number(item.onTimeQty))
        ? Number(item.onTimeQty)
        : (kpiStatus === 'On Time' || kpiStatus === 'Partial On Time' ? receivedQty : 0);
      const lateQty = Number.isFinite(Number(item.lateQty))
        ? Number(item.lateQty)
        : (kpiStatus === 'Late' || kpiStatus === 'Late Completion' || kpiStatus === 'Partial Late' ? receivedQty : 0);
      const tooEarlyQty = Number.isFinite(Number(item.tooEarlyQty))
        ? Number(item.tooEarlyQty)
        : (kpiStatus === 'Too Early' || kpiStatus === 'Partial Too Early' ? receivedQty : 0);
      performance[bucketKey].totalOrdered += requestQty;
      performance[bucketKey].totalReceived += receivedQty;
      performance[bucketKey].onTimeQty += Math.max(0, onTimeQty);
      performance[bucketKey].lateQty += Math.max(0, lateQty);
      performance[bucketKey].tooEarlyQty += Math.max(0, tooEarlyQty);
      if(new Date(item.requestDate) > new Date(performance[bucketKey].lastDate)) performance[bucketKey].lastDate = item.requestDate;

      if (kpiStatus === 'On Time') performance[bucketKey].onTime += 1;
      else if (kpiStatus === 'Late') performance[bucketKey].late += 1;
      else if (kpiStatus === 'Late Completion') {
        performance[bucketKey].late += 1;
        performance[bucketKey].lateCompletion += 1;
      } else if (kpiStatus === 'Partial On Time') {
        performance[bucketKey].partialOnTime += 1;
      } else if (kpiStatus === 'Partial Late') {
        performance[bucketKey].late += 1;
        performance[bucketKey].partialLate += 1;
      } else if (kpiStatus === 'Too Early') performance[bucketKey].tooEarly += 1;
      else if (kpiStatus === 'Partial Too Early') performance[bucketKey].tooEarly += 1;
      else performance[bucketKey].pending += 1;
    });

    (receiveNotes || []).forEach((note) => {
      const schedule = scheduleById.get(note.schedule_id);
      const supplierMeta = resolveScorecardSupplierMeta({
        supplier_id: schedule?.supplier_id || schedule?.po_supplier_id,
        supplier: note.supplier || schedule?.supplier,
        supplier_name: schedule?.supplier_name,
      });
      const supplierKey = String(supplierMeta.key || '').trim();
      if (!supplierKey) return;
      if (selectedSupplierKey !== 'All' && supplierKey !== selectedSupplierKey) return;
      const dateRef = schedule?.requestDate || String(note.received_at || '').slice(0, 10);
      if ((normalizedScorecardPeriod.startMonth || normalizedScorecardPeriod.endMonth)
        && !isMonthWithinRange(dateRef, normalizedScorecardPeriod.startMonth, normalizedScorecardPeriod.endMonth)) return;
      const periodKey = getMonthKey(dateRef);
      if (!periodKey) return;
      const bucketKey = `${supplierKey}::${periodKey}`;
      if (!performance[bucketKey]) {
        performance[bucketKey] = {
          supplierId: supplierKey,
          name: supplierMeta.name || supplierKey,
          periodKey,
          periodLabel: formatPeriodLabel(periodKey),
          totalSchedules: 0,
          onTime: 0,
          late: 0,
          pending: 0,
          tooEarly: 0,
          partialOnTime: 0,
          partialLate: 0,
          lateCompletion: 0,
          onTimeQty: 0,
          lateQty: 0,
          tooEarlyQty: 0,
          items: new Set(),
          totalOrdered: 0,
          totalReceived: 0,
          lastDate: dateRef || new Date().toISOString().slice(0, 10),
          packingTotal: 0,
          packingLoose: 0,
        };
      }
      performance[bucketKey].name = supplierMeta.name || performance[bucketKey].name || supplierKey;
      const itemCode = note.item_code || schedule?.item || '';
      const masterItem = masterItemsByCode.get(itemCode);
      const packQty = Number(masterItem?.pack_qty ?? 0);
      const receivedQty = Number(note.received_qty || 0);
      if (!Number.isFinite(packQty) || packQty <= 0 || receivedQty <= 0) return;
      const isLooseFlag = Boolean(note.is_loose);
      const isWeightItem = isWeightItemUnit(masterItem?.unit);
      const packageCount = Math.max(1, Number(note.package_count ?? note.packageCount ?? 1) || 1);
      const receivedQtyPerPackage = receivedQty / packageCount;
      const computedLoose = isWeightItem
        ? !isPackingWithinTolerance(receivedQtyPerPackage, packQty, 0.15)
        : packQty > 0 && receivedQty % packQty !== 0;
      // The persisted legacy flag uses exact multiples and is not valid for Kg tolerance scoring.
      const isLoose = isWeightItem ? computedLoose : (isLooseFlag || computedLoose);
      performance[bucketKey].packingTotal += 1;
      if (isLoose) performance[bucketKey].packingLoose += 1;
      performance[bucketKey].items.add(itemCode);
      const lastRef = performance[bucketKey].lastDate || '';
      if (String(dateRef || '') > String(lastRef || '')) performance[bucketKey].lastDate = dateRef;
    });

    return Object.keys(performance).map(key => {
      const data = performance[key];
      const timeScore = data.totalOrdered > 0 ? (data.onTimeQty / data.totalOrdered) * 100 : 0;
      const qtyScore = data.totalOrdered > 0 ? Math.min(100, (data.totalReceived / data.totalOrdered) * 100) : 0;
      const hasPacking = data.packingTotal > 0;
      const packingScore = hasPacking ? ((data.packingTotal - data.packingLoose) / data.packingTotal) * 100 : null;
      const timeWeight = hasPacking ? 0.6 : 0.7;
      const qtyWeight = hasPacking ? 0.3 : 0.3;
      const packingWeight = hasPacking ? 0.1 : 0;
      const weightedScore = (timeScore * timeWeight) + (qtyScore * qtyWeight) + (hasPacking ? (packingScore * packingWeight) : 0);
      let rating = 1;
      if (weightedScore >= 95) rating = 5;
      else if (weightedScore >= 80) rating = 4;
      else if (weightedScore >= 60) rating = 3;
      else if (weightedScore >= 40) rating = 2;
      return {
        ...data,
        items: Array.from(data.items),
        timeScore: Math.round(timeScore),
        qtyScore: Math.round(qtyScore),
        packingScore: Number.isFinite(packingScore) ? Math.round(packingScore) : null,
        weightedScore: Math.round(weightedScore * 100) / 100,
        rating,
        monthLabel: data.periodLabel || '',
      };
    }).sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
      if (b.timeScore !== a.timeScore) return b.timeScore - a.timeScore;
      if (b.qtyScore !== a.qtyScore) return b.qtyScore - a.qtyScore;
      if ((b.packingScore ?? -1) !== (a.packingScore ?? -1)) return (b.packingScore ?? -1) - (a.packingScore ?? -1);
      if (b.totalSchedules !== a.totalSchedules) return b.totalSchedules - a.totalSchedules;
      if (a.periodKey !== b.periodKey) return String(b.periodKey || '').localeCompare(String(a.periodKey || ''));
      return String(a.name || '').localeCompare(String(b.name || ''), 'id');
    });
  };

  // --- VALIDATE & AI ---
  const callAiGenerate = useCallback(async ({ contents, responseMimeType }) => {
    return apiFetch('/api/ai/generate', {
      method: 'POST',
      body: JSON.stringify({ contents, responseMimeType }),
    });
  }, [apiFetch]);
  
  const callGeminiAI = async (prompt, title, isJson = false) => {
    const ready = await ensureAiConfigured();
    if (!ready) return;
    setAiActionTitle(title); setAiModalOpen(true); setIsAiLoading(true); setAiResponse(null);
    try {
      const data = await callAiGenerate({
        contents: [{ parts: [{ text: prompt }] }],
        responseMimeType: isJson ? "application/json" : undefined,
      });
      if (data?.error) throw new Error(data.error.message || data.error);
      if (data?.candidates?.length) {
          const text = data.candidates[0].content.parts[0].text;
          setAiResponse(isJson ? JSON.parse(text) : text);
      } else {
          setAiResponse('AI tidak memberikan jawaban.');
      }
    } catch (error) { setAiResponse(`Error: ${error.message}`); } finally { setIsAiLoading(false); }
  };

  // --- GENERATE AI REPORT (VISUAL) ---
  const handleGenerateReport = async () => {
      const rows = await ensureSchedulesLoaded();
      if (!Array.isArray(rows) || rows.length === 0) { alert("Data kosong!"); return; }
      const summary = rows.map(s => `- ${s.supplier}: PO ${s.poNumber}, Item ${s.item}, Status ${s.status}, Qty ${s.requestQty}, Tiba ${s.receivedQty}`).join('\n');
      const prompt = `Analisis data logistik ini dan berikan respons dalam format JSON murni. Data:n${summary}nFormat JSON: {"summary": "Ringkasan singkat...", "stats": {"onTime": 0, "late": 0, "pending": 0, "totalQtyReceived": 0}, "criticalIssues": ["Isu 1"], "recommendations": ["Saran 1"]}`;
      callGeminiAI(prompt, "Laporan Statistik Cerdas (AI)", true);
  };

  const handleAnalyzeData = async () => {
      await handleGenerateReport();
  };

  // --- OTHER AI HANDLERS ---
  const handleImageSelect = (e) => { 
    const file = e.target.files[0]; 
    if (file) { 
        setSelectedImage(file); 
        const reader = new FileReader(); 
        reader.onloadend = () => setImagePreview(reader.result); 
        reader.readAsDataURL(file); 
    } 
  };
  
  const fileToGenerativePart = (file) => new Promise((resolve) => { const reader = new FileReader(); reader.onloadend = () => resolve(reader.result.split(',')[1]); reader.readAsDataURL(file); });
  const handleSmartParse = async () => {
    const ready = await ensureAiConfigured();
    if (!ready) return;
    if (!rawInputText.trim() && !selectedImage) { alert("Masukkan teks/foto."); return; }
    setIsParsing(true);
    try {
      let parts = []; if (selectedImage) { const b64 = await fileToGenerativePart(selectedImage); parts.push({ inline_data: { mime_type: selectedImage.type, data: b64 } }); parts.push({ text: "Analisa gambar." }); }
      parts.push({ text: `Extract JSON: poNumber, supplier, item, requestQty (number), requestDate (YYYY-MM-DD), deliveryTime (string e.g '08:00'). ${rawInputText} Return ONLY valid JSON.` });
      const data = await callAiGenerate({ contents: [{ parts: parts }], responseMimeType: "application/json" });
      if (data?.error) throw new Error(data.error.message || data.error);
      if (data.candidates) { const parsed = JSON.parse(data.candidates[0].content.parts[0].text); let time = parsed.deliveryTime || '08:00 (Cycle 1)'; if (time.includes('13')) time = '13:30 (Cycle 2)'; else if (time.includes('20')) time = '20:30 (Cycle 3)'; else if (time.includes('01')) time = '01:30 (Cycle 4)'; setNewPlan(prev => ({ ...prev, poNumber: parsed.poNumber||prev.poNumber, supplier: parsed.supplier||prev.supplier, item: parsed.item||prev.item, requestQty: parsed.requestQty||prev.requestQty, requestDate: parsed.requestDate||prev.requestDate, deliveryTime: time })); setParseModalOpen(false); setRawInputText(''); setSelectedImage(null); setImagePreview(null); alert("Data diekstrak!"); }
    } catch (e) { alert("Error: " + e.message); } finally { setIsParsing(false); }
  };

  const compactAiRows = (rows, mapper, limit = 80) => {
    const sourceRows = Array.isArray(rows) ? rows : [];
    return sourceRows.slice(0, limit).map((row, index) => {
      try {
        return mapper ? mapper(row, index) : row;
      } catch {
        return row;
      }
    });
  };

  const formatChatMessageText = (value) => String(value || '')
    .replace(/\*\*/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const buildAiActiveContext = useCallback(async () => {
    const tabKey = String(mainTab || 'dashboard');
    const help = activeHelpContent || HELP_CONTENT[tabKey] || HELP_CONTENT.dashboard;
    const base = {
      menu: help.title || tabKey,
      detail: help.detailLabel || '',
      role: user?.role || '',
      batasan: [
        'Gunakan hanya data ringkas yang tersedia pada konteks ini.',
        'Jangan menyarankan edit langsung tanpa user melakukan validasi transaksi sumber.',
        'Jika data tidak cukup, minta user membuka/filter menu terkait.',
      ],
    };

    if (tabKey === 'quality' && canQuality) {
      try {
        const queue = await apiFetch('/api/quality/queue');
        return {
          ...base,
          source: 'Quality Control queue',
          summary: {
            incoming: Array.isArray(queue?.incoming) ? queue.incoming.length : 0,
            production: Array.isArray(queue?.production) ? queue.production.filter((row) => row?.sourceType !== 'material_line_ng').length : 0,
            materialLineNg: Array.isArray(queue?.production) ? queue.production.filter((row) => row?.sourceType === 'material_line_ng').length : 0,
            returns: Array.isArray(queue?.returns) ? queue.returns.length : 0,
            cases: Array.isArray(queue?.cases) ? queue.cases.length : 0,
          },
          rows: {
            incoming: compactAiRows(queue?.incoming, (row) => ({
              source: row.sourceDoc,
              item: row.itemCode,
              partner: row.supplier,
              qty: row.qty,
              status: row.status,
              defect: row.defectCategory,
            }), 30),
            materialLineNg: compactAiRows((queue?.production || []).filter((row) => row?.sourceType === 'material_line_ng'), (row) => ({
              case: row.caseNumber,
              source: row.sourceDoc,
              batchId: row.batchId,
              item: row.itemCode,
              supplier: row.supplier,
              qty: row.qty,
              defect: row.defectCategory,
              line: row.lineName,
              process: row.processName,
              status: row.status,
            }), 30),
          },
        };
      } catch (error) {
        return { ...base, warning: `Gagal mengambil queue Quality: ${error.message || error}` };
      }
    }

    if (tabKey === 'monitoring') {
      const rows = filteredSchedules?.length ? filteredSchedules : await ensureSchedulesLoaded();
      return {
        ...base,
        source: 'Inbound Schedule',
        filters: { start: filterStart, end: filterEnd, supplier: filterSupplier, status: filterStatus },
        rows: compactAiRows(rows, (row) => ({
          supplier: row.supplier,
          po: row.poNumber,
          item: row.item,
          requestQty: row.requestQty,
          receivedQty: row.receivedQty,
          scheduleDate: row.requestDate,
          status: row.status,
          doNumber: row.doNumber,
        })),
      };
    }

    if (tabKey === 'kanban') {
      return {
        ...base,
        source: `Kanban ${kanbanView || ''} ${kanbanSubTab || ''}`.trim(),
        summary: {
          requests: kanbanRequests.length,
          deliveryNotes: deliveryNotes.length,
          receiveNotes: receiveNotes.length,
          emptyCards: scanHistory.length,
        },
        rows: {
          requests: compactAiRows(kanbanRequests, (row) => ({
            request: row.request_id || row.id,
            kanbanId: row.kanban_id,
            item: row.item_code,
            supplier: row.supplier,
            qty: row.request_qty,
            status: row.status,
            createdAt: row.created_at,
          }), 50),
          deliveryNotes: compactAiRows(deliveryNotes, (row) => ({
            dn: row.dn_number || row.dnNumber,
            supplier: row.supplier,
            status: row.status,
            qty: row.total_qty || row.totalQty,
            createdAt: row.created_at || row.createdAt,
          }), 30),
          receiveNotes: compactAiRows(receiveNotes, (row) => ({
            rn: row.rn_number || row.rnNumber,
            supplier: row.supplier,
            dn: row.dn_reference || row.dnReference,
            status: row.status,
            qty: row.received_total || row.receivedTotal,
          }), 30),
        },
      };
    }

    if (tabKey === 'fifo') {
      return {
        ...base,
        source: 'FIFO lots',
        summary: { totalLots: fifoTotalLots, activeLots: fifoActiveLots, depletedLots: fifoDepletedLots, totalStock: fifoTotalStock },
        rows: compactAiRows(filteredFifoLots, (row) => ({
          item: row.itemCode,
          itemName: row.itemName,
          lot: row.lotNo || row.batchNo,
          receivedDate: row.receivedDate,
          remainingQty: row.remainingQty,
          status: row.status,
          supplier: row.supplier,
        })),
      };
    }

    if (tabKey === 'inventory') {
      return {
        ...base,
        source: 'Inventory overview',
        summary: {
          totalItems: inventoryItems.length,
          critical: criticalStockRows.length,
          expiringSoon: expiringSoonRows.length,
        },
        rows: {
          criticalStock: compactAiRows(criticalStockRows, (row) => ({
            item: row.code || row.itemCode,
            name: row.name || row.itemName,
            onHand: row.onHand,
            reserved: row.reserved,
            available: row.available,
            minQty: row.minQty,
            supplier: row.supplier,
          }), 40),
          expiringSoon: compactAiRows(expiringSoonRows, (row) => ({
            item: row.itemCode,
            lot: row.lotNo || row.batchNo,
            remainingQty: row.remainingQty,
            expiredDate: row.expiredDate,
            supplier: row.supplier,
          }), 30),
        },
      };
    }

    if (tabKey === 'prl') {
      return {
        ...base,
        source: 'PRL',
        filters: prlFilters,
        rows: compactAiRows(prlRows, (row) => ({
          item: row.item_code || row.itemCode,
          name: row.item_name || row.itemName,
          model: row.model,
          supplier: row.supplier,
          category: row.category,
          status: row.status,
          total: row.total || row.total_qty || row.totalQty,
        })),
      };
    }

    if (tabKey === 'masterref') {
      return {
        ...base,
        source: `Master Referensi ${masterRefTab || ''}`.trim(),
        summary: { items: masterItems.length, vendors: masterVendors.length, locations: masterLocations.length },
        rows: compactAiRows(masterItems, (row) => ({
          code: row.code,
          name: row.name,
          type: row.type,
          unit: row.unit,
          model: row.model,
          supplier: row.vendorId || row.vendor_id || row.supplierName || row.supplier_name,
          location: row.locationId || row.location_id || row.locationName || row.location_name,
          packQty: row.packQty || row.pack_qty,
        }), 60),
      };
    }

    if (tabKey === 'reports') {
      return {
        ...base,
        source: `Laporan ${HELP_REPORT_LABELS[reportTab] || reportTab || ''}`.trim(),
        filters: { start: reportStart, end: reportEnd, supplier: reportSupplier },
        summary: reportSummary || {},
        rows: compactAiRows(reportRows, (row) => row, 80),
      };
    }

    if (tabKey === 'supplier') {
      const today = new Date();
      const start = formatDateKey(new Date(today.getFullYear(), today.getMonth(), 1));
      const end = formatDateKey(today);
      const prlMonthKeys = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
      const performanceQuery = new URLSearchParams({ start, end }).toString();
      const listQuery = new URLSearchParams({ limit: '50', offset: '0', includeTotal: '1' }).toString();
      const periodListQuery = new URLSearchParams({ start, end, limit: '50', offset: '0', includeTotal: '1' }).toString();
      const prlQuery = new URLSearchParams({
        year: String(today.getFullYear()),
        month: prlMonthKeys[today.getMonth()] || 'jan',
      }).toString();
      try {
        const [performance, poPayload, prlPayload, schedulePayload, dnPayload, millsheetPayload] = await Promise.all([
          apiFetch(`/api/supplier/performance?${performanceQuery}`),
          apiFetch(`/api/supplier/po?${listQuery}`),
          apiFetch(`/api/prl/forecast-preview?${prlQuery}`, { timeoutMs: 60000 }),
          apiFetch(`/api/supplier/schedules?${periodListQuery}`),
          apiFetch(`/api/supplier/dn?${periodListQuery}`),
          apiFetch(`/api/supplier/millsheets`),
        ]);
        return {
          ...base,
          source: 'Supplier Portal',
          filters: { start, end },
          supplier: performance?.supplier || {},
          summary: performance?.summary || {},
          rows: {
            po: compactAiRows(poPayload?.rows || poPayload, (row) => ({
              po: row.po_number,
              status: row.status,
              poDate: row.po_date,
              orderQty: row.total_qty_order,
              receivedQty: row.total_qty_received,
              remainingQty: row.total_qty_remaining,
              lineCount: row.line_count,
            }), 30),
            prlReleased: compactAiRows((prlPayload?.rows || []).filter((row) => Number(row?.months?.n || 0) > 0), (row) => ({
              prl: prlPayload?.documentNumber,
              item: row.itemCode,
              itemName: row.description,
              period: prlPayload?.monthLabel,
              year: prlPayload?.year,
              releasedQty: row.months?.n,
              uom: row.uom,
              status: 'active',
            }), 30),
            schedules: compactAiRows(schedulePayload?.rows || schedulePayload, (row) => ({
              po: row.po_number,
              item: row.item_code,
              itemName: row.item_name,
              requestDate: row.request_date,
              arrivalDate: row.arrival_date,
              requestQty: row.request_qty,
              receivedQty: row.received_qty,
              status: row.status,
              doNumber: row.do_number,
            }), 40),
            deliveryNotes: compactAiRows(dnPayload?.rows || dnPayload, (row) => ({
              dn: row.dn_number,
              status: row.status,
              deliveryStatus: row.delivery_status,
              createdAt: row.created_at,
              plannedDate: row.planned_date,
              docQty: row.doc_qty,
              receivedQty: row.received_qty,
              variance: row.variance,
            }), 30),
            millSheets: {
              pendingDn: compactAiRows(millsheetPayload?.pendingDns, (row) => ({
                dn: row.dnNumber || row.dn_number,
                dueAt: row.millsheetDueAt || row.millsheet_due_at,
                status: row.millsheetStatus || row.millsheet_status,
              }), 20),
              documents: compactAiRows(millsheetPayload?.documents, (row) => ({
                dn: row.dnNumber || row.dn_number,
                item: row.itemCode || row.item_code,
                status: row.status,
                uploadedAt: row.uploadedAt || row.uploaded_at,
              }), 20),
            },
            performanceSchedules: compactAiRows(performance?.schedules, (row) => ({
              po: row.poNumber,
              item: row.itemCode,
              scheduleDate: row.requestDate,
              actualDate: row.arrivalDate,
              requestQty: row.requestQty,
              receivedQty: row.receivedQty,
              status: row.status,
            }), 30),
          },
        };
      } catch (error) {
        return {
          ...base,
          source: 'Supplier Portal',
          warning: `Gagal mengambil data supplier portal: ${error.message || error}`,
          note: 'Konteks supplier tetap dibatasi pada data supplier login.',
        };
      }
    }

    return {
      ...base,
      source: 'Dashboard',
      summary: dashboardStats,
      rows: {
        criticalStock: compactAiRows(criticalStockRows, (row) => ({
          item: row.code || row.itemCode,
          name: row.name || row.itemName,
          available: row.available,
          minQty: row.minQty,
        }), 20),
        expiringSoon: compactAiRows(expiringSoonRows, (row) => ({
          item: row.itemCode,
          lot: row.lotNo || row.batchNo,
          remainingQty: row.remainingQty,
          expiredDate: row.expiredDate,
        }), 20),
      },
    };
  }, [
    activeHelpContent,
    apiFetch,
    canQuality,
    criticalStockRows,
    dashboardStats,
    deliveryNotes,
    ensureSchedulesLoaded,
    expiringSoonRows,
    fifoActiveLots,
    fifoDepletedLots,
    fifoTotalLots,
    fifoTotalStock,
    filterEnd,
    filterStart,
    filterStatus,
    filterSupplier,
    filteredFifoLots,
    filteredSchedules,
    inventoryItems,
    kanbanRequests,
    kanbanSubTab,
    kanbanView,
    mainTab,
    masterItems,
    masterLocations,
    masterRefTab,
    masterVendors,
    prlFilters,
    prlRows,
    receiveNotes,
    reportEnd,
    reportRows,
    reportCategory,
    reportStart,
    reportSummary,
    reportSupplier,
    reportTab,
    scanHistory,
    user?.role,
  ]);

  // --- CHATBOT HANDLER ---
  const handleChatSubmit = async (e) => {
    e.preventDefault(); if (!chatInput.trim()) return;
    const ready = await ensureAiConfigured();
    if (!ready) return;
    const userQuestion = chatInput;
    const newMessages = [...chatMessages, { role: 'user', text: userQuestion }]; setChatMessages(newMessages); setChatInput(''); setIsChatLoading(true);
    try {
        const activeContext = await buildAiActiveContext();
        const history = newMessages.slice(-6).map((msg) => `${msg.role === 'user' ? 'User' : 'AI'}: ${msg.text}`).join('\n');
        const prompt = [
          'Anda adalah Asisten Logistik untuk sistem MSKS PT. Matra Roda Piranti.',
          'Jawab dalam bahasa Indonesia, ringkas, praktis, dan sesuai SOP sistem.',
          'Gunakan teks polos yang rapi. Jangan gunakan markdown tebal, heading markdown, tabel markdown, atau blok kode.',
          'Jika perlu daftar, gunakan baris pendek diawali tanda "-".',
          'Gunakan konteks menu aktif berikut. Jangan mengarang angka di luar konteks.',
          `Konteks JSON:\n${JSON.stringify(activeContext, null, 2)}`,
          `Riwayat chat singkat:\n${history}`,
          `Pertanyaan user:\n${userQuestion}`,
        ].join('\n\n');
        const data = await callAiGenerate({ contents: [{ parts: [{ text: prompt }] }] });
        if (data?.candidates?.length) {
            const aiText = String(data.candidates[0].content.parts[0].text);
            setChatMessages([...newMessages, { role: 'ai', text: aiText }]);
        } else {
            setChatMessages([...newMessages, { role: 'ai', text: "AI tidak memberikan jawaban." }]);
        }
    } catch (error) { setChatMessages([...newMessages, { role: 'ai', text: `Gagal terhubung ke AI: ${error.message || error}` }]); } finally { setIsChatLoading(false); }
  };

  const inboundPrintMeta = (() => {
    const supplierLabel = printSupplierGroups.length === 1
      ? (printSupplierGroups[0]?.supplierLabel || 'Semua Supplier')
      : 'Semua Supplier';
    const startLabel = filterStart ? formatDateID(filterStart) : '';
    const endLabel = filterEnd ? formatDateID(filterEnd) : '';
    const startMonthLabel = filterStart
      ? new Date(filterStart).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
      : '';
    const endMonthLabel = filterEnd
      ? new Date(filterEnd).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
      : '';
    let periodLabel = '';
    if (filterStart && filterEnd) {
      periodLabel = `${startLabel} - ${endLabel}`;
    } else if (filterStart) {
      periodLabel = `Mulai ${startLabel}`;
    } else if (filterEnd) {
      periodLabel = `Sampai ${endLabel}`;
    } else {
      periodLabel = new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    }
    let titleMonthLabel = '';
    if (startMonthLabel && endMonthLabel) {
      titleMonthLabel = startMonthLabel === endMonthLabel ? startMonthLabel : `${startMonthLabel} - ${endMonthLabel}`;
    } else {
      titleMonthLabel = startMonthLabel || endMonthLabel || new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    }
    const printDateLabel = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    return { supplierLabel, periodLabel, printDateLabel, titleMonthLabel };
  })();

  const inboundPrintLayout = (
    <div className="inbound-print-portal">
      <div className="inbound-schedule-print-wrapper hidden">
        {printSupplierGroups.length === 0 ? (
          <div className="text-xs text-slate-500 mt-4">Belum ada jadwal untuk periode ini.</div>
        ) : printSupplierGroups.map((supplierGroup, supplierIndex) => (
          <div
            key={supplierGroup.supplierKey || `supplier-${supplierIndex}`}
            className="print-supplier-group"
            style={supplierIndex > 0 ? { breakBefore: 'page', pageBreakBefore: 'always' } : undefined}
          >
            <div className="print-header">
              <div className="header-left">
                <h1>Jadwal Kedatangan Supplier-{inboundPrintMeta.titleMonthLabel}</h1>
                <p>Platform Terintegrasi: Perencanaan &amp; Evaluasi Kinerja</p>
                <div className="print-report-meta">
                  <div><span>Nama Supplier:</span> <strong>{supplierGroup.supplierLabel || inboundPrintMeta.supplierLabel}</strong></div>
                  <div><span>Periode:</span> <strong>{inboundPrintMeta.periodLabel}</strong></div>
                </div>
              </div>
              <div className="header-right">
                <img src={logoMatra} alt="Logo PT. Matra Roda Piranti" />
              </div>
            </div>
            <div className="inbound-schedule-summary-grid">
              <div className="summary-card summary-card--total">
                <div className="summary-label">
                  TOTAL PO{searchQuery || (filterSupplier && filterSupplier !== 'All') ? ' (Filtered)' : ''}
                </div>
                <div className="summary-value">{supplierGroup.stats.totalPO}</div>
                <div className="summary-meta">Total Jadwal {supplierGroup.stats.totalScheduleDates}</div>
              </div>
              <div className="summary-card summary-card--ontime">
                <div className="summary-label">ON TIME</div>
                <div className="summary-value">{supplierGroup.stats.onTime}</div>
              </div>
              <div className="summary-card summary-card--late">
                <div className="summary-label">LATE</div>
                <div className="summary-value">{supplierGroup.stats.late}</div>
              </div>
              <div className="summary-card summary-card--early">
                <div className="summary-label">TOO EARLY &gt; H-1</div>
                <div className="summary-value">{supplierGroup.stats.tooEarly}</div>
              </div>
              <div className="summary-card summary-card--pending">
                <div className="summary-label">PENDING</div>
                <div className="summary-value">{supplierGroup.stats.pending}</div>
              </div>
            </div>
            <div className="print-schedule-groups">
              {supplierGroup.schedulesByDate.map((group, idx) => (
                <div key={`${supplierGroup.supplierKey}-${group.date ?? 'nodate'}-${idx}`} className="print-date-group">
                  <div className="print-date-heading">
                    <span className="print-date-icon">
                      <CalendarDays size={16} />
                    </span>
                    <span className="print-date-label">{formatPrintDateHeading(group.date)}</span>
                  </div>
                  <div className="print-date-table-wrapper">
                    <table className="print-date-table">
                      <thead>
                        <tr>
                          <th>No PO</th>
                          <th>Supplier</th>
                          <th>Barang</th>
                          <th>Waktu</th>
                          <th>No SJ</th>
                          <th>Order</th>
                          <th>Actual</th>
                          <th>Balance +/-</th>
                          <th>Status</th>
                          <th>Catatan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map((row) => {
                          const displayOrderQty = getDisplayOrderQty(row);
                          const balance = (Number(row.receivedQty) || 0) - (Number(displayOrderQty) || 0);
                          const balanceText = formatSignedQuantity(balance);
                          const balanceClass = balance < 0 ? 'print-balance--negative' : 'print-balance--positive';
                          const displayStatus = typeof getKpiStatus === 'function' ? getKpiStatus(row) : row.status;
                          const timingFlag = typeof getTimingFlag === 'function' ? getTimingFlag(row.requestDate, row.arrivalDate) : '';
                          return (
                            <tr key={`print-${supplierGroup.supplierKey}-${row.id}`}>
                              <td>{row.poNumber}</td>
                              <td>{resolveSupplierLabel(row)}</td>
                              <td>{row.itemName || row.item}</td>
                              <td>{row.deliveryTime || '-'}</td>
                              <td>{row.doNumber || '-'}</td>
                              <td>{formatQuantity(displayOrderQty)}</td>
                              <td>{formatQuantity(row.receivedQty)}</td>
                              <td className={balanceClass}>{balanceText}</td>
                              <td>
                                <span className={`print-status-badge ${getPrintStatusClass(displayStatus)}`}>
                                  {displayStatus || '-'}
                                </span>
                                {timingFlag && <div className="mt-1 text-[9px] font-semibold text-cyan-700">{timingFlag}</div>}
                              </td>
                              <td>{row.notes || '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const inboundPrintPortal = showInboundPrint && typeof document !== 'undefined'
    ? createPortal(inboundPrintLayout, document.body)
    : null;

  const tabProps = {
    activeConfigModal,
    addModelCodeToItemForm,
    apiFetch,
    appendConfigToken,
    areaForm,
    batchForm,
    bomProcessOptions,
    buildKanbanId,
    buildKanbanDisplayId,
    inboundCardAdjustLoading,
    inboundCardAdjustOpen,
    inboundCardAdjustSchedule,
    inboundCardAdjustTarget,
    inboundCardScanLoading,
    inboundCardScanOpen,
    inboundCardScanValue,
    incomingQuickAction,
    productionQuickAction,
    inboundNav,
    clearInboundNav,
    calculateSupplierPerformance,
    canEditSchedules,
    canQuality,
    isStockOpnameLocked,
    canImportExport,
    canProduction,
    canViewMaster,
    canManageMaster,
    canManageVendors,
    canManageItems,
    canViewPrl,
    canPrlProcess,
    canPrlImport,
    canDeleteRecords,
    canUseAI,
    canViewReport,
      canViewScorecard,
      aiConfigured,
      aiStatusLoading,
    refreshAiConfigStatus,
    ensureAiConfigured,
    resolveSupplierLabel,
    categoryForm,
    categoryNameByCode,
    closeConfigModal,
    closeDnDetailModal,
    closeDnPrintModal,
    closeInventoryDetail,
    configModalDraft,
    configModalKey,
    configModalValue,
    consumeQty,
    consumeStockFromScan,
    createRequestFromScan,
    criticalStockRows,
    currentYear,
    customerForm,
    DELIVERY_CYCLES,
    deliveryForm,
    deliveryNotesLoading,
    dnDetailEditable,
    dnDetailEdits,
    dnHeaderEdits,
    dnDetailLoading,
    dnDetailRows,
    dnForm,
    dnPrintLoading,
    dnPrintPayload,
    dnPrintMode,
    dnEmailSendingId,
    dnStatusFlowList,
    emptyKanbanConfirm,
    emptyKanbanConfirmLoading,
    emptyKanbanConfirmSubmitting,
    emptyKanbanForm,
    expiringSoonRows,
    extractAreaNote,
    extractKanbanIdNote,
    fetchKanbanRequests,
    fetchKanbanSettings,
    fetchKanbanEmptyLogs,
    fetchDeliveryNotes,
    fetchReceiveNotes,
    refreshSchedules,
    fetchMasterReferences,
    fetchReport,
    fetchQualityObjectivesReport,
    fetchStockCoverageReport,
    fetchCustomerCategoryStockReport,
    fetchSlowMovingReport,
    fetchItemSummaryReport,
    fetchInboundPerformanceReport,
    fetchReceiveNoteReport,
    fetchMasterPoReport,
      fetchFifoViolationReport,
      fetchInventoryValueReport,
      fetchSupplierShortageReport,
      fetchRawMaterialLedgerReport,
      fetchAllMutationReport,
      fetchOutstandingPrlReport,
    fetchKpiSummary,
    fifoActiveLots,
    fifoDepletedLots,
    fifoKanbanItems,
    fifoLots,
    fifoMethodOptions,
    fifoSimActive,
    fifoSimStep,
    fetchSoOpenSession,
    fifoTotalLots,
    fifoTotalsByItemCode,
    fifoTotalStock,
    filteredFifoLots,
    filteredKanbanItems,
    filteredMasterItems,
    filteredSchedules,
    dashboardSchedules,
    dashboardSchedulesLoading,
    dashboardStats,
    dashboardStatsLoading,
    scheduleLoading,
    schedulePage,
    schedulePerPage,
    scheduleTotal,
    scheduleTotalPages,
    handleSchedulePageChange,
    handleSchedulePerPageChange,
    filterEnd,
    filterStart,
    filterStatus,
    filterSupplier,
    formatDateID,
    getNextBusinessDay,
    formatModelCodes,
    formatNumber0,
    formatNumber2,
    formatRelationList,
    formatRupiah,
    formatScanTime,
    normalizeQtyByNsp,
    getCategoryLabel,
    getDisplayOrderQty,
    getTotalOrderQty,
    getFifoQualityBadge,
    getFifoStatusBadge,
    getInventoryStatusBadge,
    getKanbanCardsLabel,
    getPrlTypePack,
    getPrlVolPerDay,
    getRemainingQty,
    getPoLineRemainingAfterSchedule,
    getKpiStatus,
    getTimingFlag,
    getRequestIdLabel,
    getUniqueSuppliers,
    ensureXlsx,
    ensureSchedulesLoaded: scheduleStore.ensureSchedulesLoaded,
    handleAnalyzeData,
    handleAddPlan,
    scheduleSaveResult,
    scheduleSaving,
    handleApproveKanban,
    handleBatchApproveKanban,
    handleBatchApproveAndDn,
    handleApproveAndCreateDn,
    handleBatchSubmit,
    handleCancelEdit,
    handleInboundCardAdjustSubmit,
    handleInboundCardScanSubmit,
    handlePrintInboundCards,
    scheduleSupplierOptions,
    handleCreateDn,
    handleCreateSchedule,
    handleDelete,
    handleDeleteDn,
    handleDownloadTemplate,
    handleImportExcel,
    handleExportExcel,
    scheduleEditOpen,
    scheduleEditForm,
    setScheduleEditForm,
    scheduleEditSaving,
    scheduleEditError,
    closeScheduleEdit,
    handleScheduleEditSave,
    handleGenerateReport,
    handleDeleteKanbanRequest,
    closeEmptyKanbanConfirm,
    confirmEmptyKanbanManualPost,
    updateEmptyKanbanConfirm,
    handleDeleteMaster,
    handleDeleteModel,
    handleDeleteProcess,
    handleDnEmail,
    isDnEmailSent,
    handleDnDetailSave,
    handleForceCloseDn,
    handleDnPreview,
    handleDnPrintPdf,
    handleDnPrintKanban,
    handleDownloadItemsTemplate,
    handleEdit,
    handleEditModel,
    handleEditProcess,
    handleEmptyKanbanScanValue,
    handleEmptyKanbanSubmit,
    handleExportItemsXls,
    handleExportBomProjectXls,
    handleExportReportExcel,
    handleExportQualityObjectivesExcel,
    handleExportStockCoverageExcel,
    handleExportCustomerCategoryStockExcel,
    handleExportSlowMovingExcel,
    handleExportItemSummaryReportExcel,
    handleExportInboundPerformanceExcel,
    handleExportReceiveNoteReportExcel,
    handleExportMasterPoReportExcel,
    handleExportFifoViolationExcel,
    handleExportInventoryValueExcel,
    handleExportSupplierShortageExcel,
    handleExportRawMaterialLedgerExcel,
    handleExportOutstandingPrlExcel,
    handleFifoDelete,
    handleFifoIssue,
    handleFifoReceive,
    handleInventoryDelete,
    handleManualRequest,
    manualRequestQueue,
    setManualRequestQueue,
    setActiveInventoryHelpTab,
    queueManualRequestFromForm,
    closeManualRequestModal,
    updateManualRequestQueueRow,
    handlePrintPDF,
    handlePrintQualityObjectives,
    handlePrlPrintPdf,
    handlePrlExport,
    handlePrlImport,
    handlePrlModelSelection,
    handlePrlPeriodChange,
    handlePrlRelease,
    handlePrlTemplateDownload,
    openKanbanShortageInPrl,
    handleProcessScan,
    handleReceive,
    handleRejectKanban,
    handleRequestDnBatch,
    handleSaveArea,
    handleSaveCategory,
    handleSaveConfig,
    handleSaveCustomer,
    handleSaveDelivery,
    handleSaveItemMaster,
    handleSaveKanbanSetting,
    handleGenerateKanbanFromMasterItems,
    handleSaveLocation,
    handleSaveModel,
    handleSaveProcess,
    handleSavePacking,
    handleSavePlant,
    handleSaveVendor,
    handleSaveWarehouse,
    handleSendEmail,
    handleSendFullScheduleEmail,
    handleSendEmailReminder,
    inboundEmailNotice,
    setInboundEmailNotice,
    inboundFullEmailReport,
    setInboundFullEmailReport,
    handleSyncInventoryFromKanban,
    handleUnlockActual,
    handleUpdateActual,
    inputMode,
    inventoryAgingData,
    inventoryCategoryAgingData,
    inventoryDetailItem,
    inventoryDetailLots,
    inventoryDetailOpen,
    inventoryFilterBucket,
    inventoryHealthSummary,
    inventoryHeatmapData,
    inventoryItems,
    inventoryNav,
    inventoryShowKanban,
    isEditing,
    itemBulkCategory,
    itemBulkCustomer,
    itemBulkOpen,
    itemBulkSaving,
    itemBulkShelfLife,
    itemBulkSupplier,
    itemBulkTypePack,
    itemBulkRoutingTemplateCode,
    itemBulkRoutingMode,
    itemBulkRoutingSaving,
    itemCustomerMap,
    itemMasterForm,
    itemMenuOpen,
    itemModelEntry,
    items,
    itemsImportRef,
    itemSupplierMap,
    itemTableFilters,
    itemDuplicateKeySets,
    kanbanCategory,
    kanbanCategoryFilter,
    kanbanDashboardCategoryFilter,
    kanbanDnFilters,
    kanbanDnPaginationMeta,
    kanbanDnStatusOptions,
    kanbanDnSupplierOptions,
    kanbanEditMode,
    kanbanEmptyPaginationMeta,
    kanbanError,
    kanbanLoading,
    kanbanPaginationMeta,
    kanbanPipelineSummary,
    kanbanRequestStatusFilter,
    kanbanRequestCategoryFilter,
    kanbanRequestFlowFilter,
    kanbanRequestQuickFilter,
    kanbanRequestFilters,
    kanbanReceivingPaginationMeta,
    kanbanRequests,
    filteredKanbanRequests,
    getKanbanRequestHealth,
    getKanbanRequestCategoryMeta,
    getKanbanRequestFlowMeta,
    kanbanSearch,
    kanbanSettings,
    kanbanSettingsByCode,
    kanbanSettingsForm,
    kanbanStatusData,
    kanbanSubTab,
    kanbanView,
    locationForm,
    editingLocationId,
    mainTab,
    manualRequestForm,
    masterAreas,
    masterCategories,
    masterCategoryOptions,
    masterConfig,
    masterCustomers,
    masterDataHealth,
    masterDeliveries,
    masterError,
    masterFormVisible,
    masterEditingItemCode,
    masterItems,
    masterItemsByCode,
    masterItemsPaginationMeta,
    masterLoading,
    masterLocations,
    masterLocationsById,
    masterModels,
    masterModelsMap,
    masterProcesses,
    masterPackings,
    masterPlants,
    masterRefTab,
    masterVendorSearch,
    masterVendors,
    masterWarehouses,
    modelCatalogForm,
    modelFormVisible,
    processCatalogForm,
    processFormVisible,
    monthKeyByIndex,
    newPlan,
    openConfigModal,
    openDnDetailModal,
    openDnModal,
    openInboundCardAdjustModal,
    openInboundScheduleFromToast,
    openInventoryDetail,
    openQrModal,
    openReceiveModal,
    openScheduleModal,
    openVendorDetail,
    packingForm,
    packingNameByCode,
    parseDateOnly,
    parseModelCodes,
    plantForm,
    prlCategoryOptions,
    prlClusteredData,
    prlColumns,
    prlCoverageData,
    prlAutoDraftSummary,
    prlActiveMonthKey,
    prlForecastSlots,
    getPrlPeriodQty,
    prlActiveMonthLabel,
    prlMonthKeys,
    prlFilters,
    prlFlowOpen,
    prlImportRef,
    prlImportHistoryError,
    prlImportHistoryLoading,
    prlImportHistoryRows,
    prlImportSummary,
    setPrlImportSummary,
    prlReleaseSummary,
    setPrlReleaseSummary,
    prlReleaseLoading,
    prlLoading,
    prlMenuOpen,
    prlMonthLabel,
    prlPaginationMeta,
    prlParetoData,
    prlScatterData,
    prlShortageSummary,
    productionTodaySummary,
    qcStatusOptions,
    qualityNav,
    setActiveQualityHelpTab,
    qrPayload,
    qrTitle,
    receiveForm,
    receiveNotesLoading,
    removeModelCodeFromItemForm,
    renderPaginationControls,
    reportEnd,
    reportLoading,
    reportRows,
    reportStart,
    reportSummary,
    reportSupplier,
    reportTab,
    refreshPrlImportHistory: fetchPrlImportHistory,
    getWorkingDays,
    capacityPlanningMonth,
    setCapacityPlanningMonth,
    capacityPlanningYear,
    setCapacityPlanningYear,
    capacityPlanningData,
    qualityObjectivesMonth,
    setQualityObjectivesMonth,
    qualityObjectivesSupplier,
    setQualityObjectivesSupplier,
    qualityObjectivesMonthStart,
    setQualityObjectivesMonthStart,
    qualityObjectivesMonthEnd,
    setQualityObjectivesMonthEnd,
    qualityObjectivesYear,
    setQualityObjectivesYear,
    qualityObjectivesData,
    stockCoverageDays,
    stockCoverageRows,
    customerCategoryStockCategory,
    customerCategoryStockCustomer,
    customerCategoryStockDays,
    customerCategoryStockDetailRows,
    customerCategoryStockRecoveryTarget,
    customerCategoryStockRows,
    customerCategoryStockSummary,
    slowMovingRows,
    itemSummaryReportRows,
    itemSummaryReportSummary,
    inboundPerformanceRows,
    receiveNoteReportRows,
    receiveNoteReportSummary,
    masterPoReportRows,
    masterPoReportSummary,
    fifoViolationRows,
    inventoryValueRows,
    inventoryValueTotal,
    rawMaterialLedgerPeriodType,
    rawMaterialLedgerMonth,
    rawMaterialLedgerYear,
      rawMaterialLedgerRows,
      rawMaterialLedgerLoading,
      rawMaterialLedgerError,
      rawMaterialLedgerMeta,
      rawMaterialLedgerCategory,
      rawMaterialLedgerLocation,
      setRawMaterialLedgerCategory,
      setRawMaterialLedgerLocation,
      allMutationStart,
      setAllMutationStart,
      allMutationEnd,
      setAllMutationEnd,
      allMutationCategory,
      setAllMutationCategory,
      allMutationLocation,
      setAllMutationLocation,
      allMutationRows,
      allMutationLoading,
      allMutationError,
      supplierShortageRows: filteredSupplierShortageRows,
      supplierShortageSummary: filteredSupplierShortageSummary,
      supplierShortageSupplier,
      setSupplierShortageSupplier,
      supplierShortageSupplierOptions,
      supplierShortageMonth,
      setSupplierShortageMonth,
    supplierShortageYear,
    setSupplierShortageYear,
    outstandingPrlRows,
    outstandingPrlMonth,
    outstandingPrlYear,
    fetchCapacityPlanningReport,
    handleExportCapacityPlanningExcel,
    kpiSummary,
    kpiLoading,
    resetMasterForms,
    resolveVendorFromSupplier,
    handleKanbanProcessStart,
    handleKanbanProcessFinish,
    scanActiveResult,
    scanError,
    scanCameraStatus,
    scanHistory,
    scanInput,
    scanMode,
    scanResults,
    scanVideoRef,
    startScanner,
    stopScanner,
    scheduleForm,
    selectedKanban,
    scheduleReadinessData,
    scheduleReadinessMeta,
    scheduleReadinessLoading,
    scorecardSchedulesLoading,
    scorecardSupplierOptions,
    schedules,
    scorecardFilterMonthStart,
    scorecardFilterMonthEnd,
    scorecardFilterSupplier,
    searchQuery,
    selectedDnDetail,
    selectedFifoKanban,
    selectedItemCodes,
    selectedRequestIds,
    selectedScheduleIds,
    setActiveMenu,
    setAreaForm,
    setBatchForm,
    setInboundCardAdjustOpen,
    setInboundCardAdjustTarget,
    setInboundCardScanOpen,
    setInboundCardScanValue,
    setCategoryForm,
    setConfigModalDraft,
    setConfigModalValue,
    setConsumeQty,
    setCustomerForm,
    setDeliveryForm,
    setDnDetailEdits,
    setDnForm,
    setDnHeaderEdits,
    setEditingAreaId,
    setEditingCategoryCode,
    setEditingCustomerId,
    setEditingDeliveryId,
    setEditingLocationId,
    setEditingModelCode,
    setEditingProcessCode,
    editingPackingCode,
    setEditingPackingCode,
    setEditingPlantId,
    setEditingVendorId,
    setEditingWarehouseId,
    setEmptyKanbanForm,
    setFifoSimActive,
    setFilterEnd,
    setFilterStart,
    setFilterStatus,
    setFilterSupplier,
    setScorecardFilterMonthStart,
    setScorecardFilterMonthEnd,
    setInputMode,
    setInventoryFilterBucket,
    setInventoryShowKanban,
    setItemBulkCategory,
    setItemBulkCustomer,
    setItemBulkOpen,
    setItemBulkSaving,
    setItemBulkShelfLife,
    setItemBulkSupplier,
    setItemBulkRoutingTemplateCode,
    setItemBulkRoutingMode,
    setItemBulkRoutingSaving,
    setRawMaterialLedgerPeriodType,
    setRawMaterialLedgerMonth,
    setRawMaterialLedgerYear,
    setItemBulkTypePack,
    setItemMasterForm,
    setItemMenuOpen,
    setItemModelEntry,
    setItemTableFilters,
    setKanbanCategory,
    setKanbanCategoryFilter,
    setKanbanDashboardCategoryFilter,
    setKanbanDnFilters,
    setKanbanEditMode,
    setKanbanRequestStatusFilter,
    setKanbanRequestCategoryFilter,
    setKanbanRequestFlowFilter,
    setKanbanRequestQuickFilter,
    setKanbanRequestFilters,
    setKanbanSearch,
    setKanbanSettingsForm,
    setKanbanSubTab,
    setKanbanView,
    setLocationForm,
    setMainTab,
    setManualRequestForm,
    setMasterEditingItemCode,
    setMasterFormVisible,
    setMasterRefTab,
    setMasterVendorSearch,
    setModelCatalogForm,
    setModelFormVisible,
    setProcessCatalogForm,
    setProcessFormVisible,
    setNewPlan,
    setPackingForm,
    setParseModalOpen,
    setPlantForm,
    setPrlFilters,
    setPrlFlowOpen,
    setPrlMenuOpen,
    setReceiveForm,
    setReportEnd,
    setReportStart,
    setReportSupplier,
    setReportCategory,
    setReportTab,
    setStockCoverageDays,
    setCustomerCategoryStockCategory,
    setCustomerCategoryStockCustomer,
    setCustomerCategoryStockDays,
    setCustomerCategoryStockRecoveryTarget,
    setOutstandingPrlMonth,
    setOutstandingPrlYear,
    setScanCameraEnabled,
    setScanError,
    setScanInput,
    setScanMode,
    setScheduleForm,
    setTablePagination,
    setScorecardFilterSupplier,
    setRnDateEnd,
    setRnDateStart,
    setRnSearch,
    setRnStatus,
    setSearchQuery,
    setSelectedFifoKanban,
    setSelectedItemCodes,
    setSelectedRequestIds,
    setSelectedScheduleIds,
    setShowBatchModal,
    setShowConsumeModal,
    setShowDnModal,
    setShowForm,
    setShowKanbanCardModal,
    setShowKanbanEdit,
    setShowManualRequestModal,
    setShowQrModal,
    setShowReceiveModal,
    setShowScheduleModal,
    setShowTriggerChoiceModal,
    setVendorForm,
    setWarehouseForm,
    showBatchModal,
    showConsumeModal,
    showDnDetailModal,
    showDnModal,
    showDnPrintModal,
    showForm,
    showKanbanEdit,
    showManualRequestModal,
    showQrModal,
    showReceiveModal,
    showScheduleModal,
    showToastMessage,
    soOpenSession,
    stats: dashboardStats,
    supplierPerformanceData,
    toggleRequestSelection,
    user,
    vendorForm,
    vendorTypeOptions,
    warehouseTypeOptions,
    warehouseForm,
    rnDateEnd,
    rnDateStart,
    rnSearch,
    rnStatus,
  };

  const mobileNavItems = isSupplier
    ? [
        {
          key: 'supplier',
          label: 'Portal',
          icon: Package,
          active: mainTab === 'supplier',
          onSelect: () => setMainTab('supplier'),
        },
        {
          key: 'logistics',
          label: 'Logistics',
          icon: Truck,
          active: mainTab === 'logistics',
          onSelect: () => setMainTab('logistics'),
        },
      ]
    : isProductionUser
      ? [
          {
            key: 'kanban-dashboard',
            label: 'Kanban',
            icon: BarChart3,
            active: mainTab === 'kanban' && kanbanSubTab === 'dashboard',
            onSelect: () => {
              setMainTab('kanban');
              setKanbanView('board');
              setKanbanSubTab('dashboard');
            },
          },
          {
            key: 'kanban-scan',
            label: 'Scan QR',
            icon: QrCode,
            active: mainTab === 'kanban' && kanbanSubTab === 'scan',
            onSelect: () => {
              setMainTab('kanban');
              setKanbanView('board');
              setKanbanSubTab('scan');
            },
          },
          {
            key: 'kanban-empty',
            label: 'Kosong',
            icon: Package,
            active: mainTab === 'kanban' && kanbanSubTab === 'empty',
            onSelect: () => {
              setMainTab('kanban');
              setKanbanView('board');
              setKanbanSubTab('empty');
            },
          },
          {
            key: 'kanban-production',
            label: 'Produksi',
            icon: Play,
            active: mainTab === 'kanban' && kanbanSubTab === 'production',
            onSelect: () => {
              setMainTab('kanban');
              setKanbanView('board');
              setKanbanSubTab('production');
            },
          },
          {
            key: 'andon',
            label: 'Andon TV',
            icon: AlertTriangle,
            active: mainTab === 'andon',
            onSelect: () => setMainTab('andon'),
          },
        ]
      : [
          {
            key: 'dashboard',
            label: 'Beranda',
            icon: BarChart3,
            active: mainTab === 'dashboard',
            onSelect: () => setMainTab('dashboard'),
          },
          {
            key: 'monitoring',
            label: 'Inbound',
            icon: Truck,
            active: mainTab === 'monitoring',
            onSelect: () => setMainTab('monitoring'),
          },
          ...(canEditSchedules
            ? [{
                key: 'field-receiving',
                label: 'Receiving',
                icon: Truck,
                active: mainTab === 'kanban' && kanbanSubTab === 'receiving',
                onSelect: () => openIncomingQuickAction('dn'),
              }]
            : []),
          ...(canProduction
            ? [{
                key: 'field-production',
                label: 'Produksi',
                icon: Play,
                active: mainTab === 'kanban' && kanbanSubTab === 'production',
                onSelect: openProductionQuickAction,
              }]
            : []),
          ...(canQuality
            ? [{
                key: 'quality',
                label: 'Quality',
                icon: ShieldCheck,
                active: mainTab === 'quality',
                onSelect: () => setMainTab('quality'),
              }]
            : []),
          ...(canEditSchedules
            ? [{
                key: 'kanban',
                label: 'Kanban',
                icon: ListChecks,
                active: mainTab === 'kanban',
                onSelect: () => {
                  setMainTab('kanban');
                  setKanbanView('board');
                  setKanbanSubTab('requests');
                },
              }]
            : []),
          {
            key: 'fifo',
            label: 'FIFO',
            icon: ArrowDownUp,
            active: mainTab === 'fifo',
            onSelect: () => setMainTab('fifo'),
          },
          {
            key: 'inventory',
            label: 'Inventory',
            icon: Package,
            active: mainTab === 'inventory',
            onSelect: () => setMainTab('inventory'),
          },
          {
            key: 'logistics',
            label: 'Logistics',
            icon: Truck,
            active: mainTab === 'logistics',
            onSelect: () => setMainTab('logistics'),
          },
          ...(canProduction
            ? [{ key: 'andon', label: 'Andon TV', icon: AlertTriangle, active: mainTab === 'andon', onSelect: () => setMainTab('andon') }]
            : []),
          ...(canSubcon
            ? [{ key: 'subcon', label: 'Subcon', icon: GitFork, active: mainTab === 'subcon', onSelect: () => setMainTab('subcon') }]
            : []),
          ...(canViewPrl
            ? [{ key: 'prl', label: 'PRL', icon: FileText, active: mainTab === 'prl', onSelect: () => setMainTab('prl') }]
            : []),
          ...(canViewMaster
            ? [{ key: 'masterref', label: 'Master Data', icon: FileSpreadsheet, active: mainTab === 'masterref', onSelect: () => setMainTab('masterref') }]
            : []),
          { key: 'settings', label: 'Pengaturan', icon: User, active: mainTab === 'settings', onSelect: () => setMainTab('settings') },
          ...(isAdmin
            ? [{ key: 'audit', label: 'Audit Trail', icon: Eye, active: mainTab === 'audit', onSelect: () => setMainTab('audit') }]
            : []),
          ...(canOpenReportMenu
            ? [{ key: 'reports', label: 'Laporan', icon: FileSpreadsheet, active: mainTab === 'reports', onSelect: () => setMainTab('reports') }]
            : []),
        ];

  const mobilePrimaryNavItems = mobileNavItems.slice(0, 4);
  const mobileMenuIsActive = mobileMenuOpen || mobileNavItems.slice(4).some((item) => item.active);
  const selectMobileNavItem = (item) => {
    item.onSelect();
    setMobileMenuOpen(false);
    setSettingsMenuOpen(false);
    setReportMenuOpen(false);
    setIncomingMenuOpen(false);
  };

  return (
    <>
      <div className={`min-h-screen bg-slate-50 font-sans text-slate-800 print:bg-white print:p-0 app-container ${mainTab === 'andon' ? 'p-0' : 'p-4'}`}>
        <div className={`${mainTab === 'andon' ? 'max-w-none' : 'mx-auto app-shell-content'} content-wrapper`}>
        {/* HEADER SECTION */}
        <div className={`${showScorecard ? 'print:hidden' : ''} ${mainTab === 'andon' ? 'hidden' : ''}`}>
            <header className="app-header mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 print:mb-4 print:hidden">
              <div>
                <h1 className="text-2xl font-bold flex items-center gap-3 text-indigo-900 print:text-black">
                  <img src="/logo.png" alt="Logo Sistem" className="h-9 w-9 object-contain" />
                  <span className="print:hidden">Master Schedule &amp; Kanban System (MSK-S)</span>
                  <span className="hidden print:block">Master Schedule &amp; Kanban System (MSK-S)</span>
                </h1>
                <p className="text-gray-500 print:text-sm print:text-black">Platform Integrated PRL &amp; Material Forecasting System (kanban)</p>
                {user && (<div className="text-xs text-gray-400 print:text-black">Login: {user.username} ({user.role})</div>)}
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                  {/* ICON ONLY BUTTONS WITH TOOLTIPS */}
                  <button
                    type="button"
                    onClick={() => setHelpOpen(true)}
                    className="bg-white border border-slate-200 text-slate-500 p-2 rounded-lg shadow-sm hover:bg-slate-50 hover:text-indigo-600 transition"
                    title={`Bantuan SOP - ${activeHelpContent.title}`}
                    aria-label={`Bantuan SOP - ${activeHelpContent.title}`}
                  >
                    <HelpCircle size={20} />
                  </button>
                  {canEditSchedules && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGlobalSearch}
                        className="bg-white border border-slate-200 text-slate-600 p-2 rounded-lg shadow-sm hover:bg-slate-50 transition"
                        title="Global Search"
                      >
                        <Search size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={handleNotifications}
                        className="relative bg-white border border-slate-200 text-slate-600 p-2 rounded-lg shadow-sm hover:bg-slate-50 transition"
                        title="Notifikasi"
                      >
                        <Bell size={20} />
                        {notificationCount > 0 && (
                          <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                            {notificationCount}
                          </span>
                        )}
                      </button>
                      <div className={`relative ${incomingMenuOpen ? 'z-[260]' : 'z-10'}`}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenu(null);
                            setSettingsMenuOpen(false);
                            setReportMenuOpen(false);
                            setIncomingMenuOpen((prev) => !prev);
                          }}
                          className="bg-white border border-slate-200 text-slate-600 p-2 rounded-lg shadow-sm hover:bg-slate-50 hover:text-emerald-700 transition"
                          title="Incoming Cepat"
                          aria-label="Incoming Cepat"
                        >
                          <Truck size={20} />
                        </button>
                        {incomingMenuOpen && (
                          <div className="absolute right-0 top-full z-[270] mt-2 w-52 overflow-hidden rounded-lg border border-gray-100 bg-white shadow-xl">
                            <button
                              type="button"
                              onClick={() => openIncomingQuickAction('schedule')}
                              className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <CalendarDays size={16} /> Schedule
                            </button>
                            <button
                              type="button"
                              onClick={() => openIncomingQuickAction('dn')}
                              className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <FileText size={16} /> Receiving PCD
                            </button>
                            {canProduction && (
                              <button
                                type="button"
                                onClick={() => openIncomingQuickAction('ssp')}
                                className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-3 text-left text-sm text-sky-700 hover:bg-sky-50"
                              >
                                <Package size={16} /> Terima SSP/ISSP
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenu(null);
                        setIncomingMenuOpen(false);
                        setReportMenuOpen(false);
                        setShowForm(false);
                        setMainTab('kanban');
                        setKanbanView('board');
                        setKanbanSubTab('scan');
                      }}
                      className="bg-slate-900 hover:bg-slate-800 text-white p-2 rounded-lg shadow transition"
                      title="Pemindai QR/Barcode"
                    >
                      <QrCode size={20} />
                    </button>
                    </div>
                  )}

                  {canProduction && !canEditSchedules && (
                    <div className={`relative ${incomingMenuOpen ? 'z-[260]' : 'z-10'}`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenu(null);
                          setSettingsMenuOpen(false);
                          setReportMenuOpen(false);
                          setIncomingMenuOpen((prev) => !prev);
                        }}
                        className="bg-white border border-slate-200 text-slate-600 p-2 rounded-lg shadow-sm hover:bg-slate-50 hover:text-emerald-700 transition"
                        title="Incoming Cepat"
                        aria-label="Incoming Cepat"
                      >
                        <Truck size={20} />
                      </button>
                      {incomingMenuOpen && (
                        <div className="absolute right-0 top-full z-[270] mt-2 w-52 overflow-hidden rounded-lg border border-gray-100 bg-white shadow-xl">
                          <button
                            type="button"
                            onClick={() => openIncomingQuickAction('ssp')}
                            className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-sky-700 hover:bg-sky-50"
                          >
                            <Package size={16} /> Terima SSP/ISSP
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {canProduction && (
                    <button
                      type="button"
                      onClick={openProductionQuickAction}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white p-2 rounded-lg shadow transition"
                      title="Input Produksi Cepat"
                      aria-label="Input Produksi Cepat"
                    >
                      <Play size={20} />
                    </button>
                  )}




                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    ref={itemsImportRef}
                    onChange={handleImportItemsXls}
                  />

                  {canManageUsers && (
                    <button onClick={() => setShowUserModal(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-lg shadow transition" title="Manajemen User">
                      <Users size={20} />
                    </button>
                  )}


                  {isProductionUser && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenu(null);
                        setReportMenuOpen(false);
                        setShowForm(false);
                        setMainTab('kanban');
                        setKanbanView('board');
                        setKanbanSubTab('scan');
                      }}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-lg shadow transition"
                      title="QR Cepat"
                    >
                      <QrCode size={20} />
                    </button>
                  )}
                  <div className="w-px h-8 bg-gray-300 mx-1"></div>
                  <button onClick={onLogout} className="bg-red-600 hover:bg-red-700 text-white p-2 rounded-lg shadow transition" title="Keluar"><LogOut size={20} /></button>
              </div>
            </header>
            {isPrimaryLoading && (
              <div className="mb-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
                Memuat data...
              </div>
            )}
            {isPrimaryTab && !isPrimaryLoading && isMasterEmpty && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                Data Master belum tersedia. Silakan input di menu Master Referensi.
              </div>
            )}
            {soOpenSession && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                Stock Opname sedang OPEN ({soOpenSession.period}). Hindari input produksi/receiving sampai selesai.
              </div>
            )}

            {isSupplier ? (
              <div className="app-main-nav mb-6 flex flex-wrap gap-3 print:hidden">
                <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 p-1 shadow-sm backdrop-blur">
                  <button
                    onClick={() => setMainTab('supplier')}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'supplier' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Supplier Portal
                  </button>
                  <button
                    onClick={() => setMainTab('logistics')}
                    title={MAIN_MENU_DESCRIPTIONS.logistics}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'logistics' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Logistics
                  </button>
                </div>
              </div>
            ) : isProductionUser ? (
              <div className="app-main-nav mb-6 flex flex-wrap gap-3 print:hidden">
                <div className="app-main-nav-track flex flex-wrap items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 p-1 shadow-sm backdrop-blur">
                  <button
                    onClick={() => {
                      setMainTab('kanban');
                      setKanbanView('board');
                      setKanbanSubTab('dashboard');
                    }}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'kanban' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Kanban Board
                  </button>
                  <button
                    onClick={() => {
                      setMainTab('kanban');
                      setKanbanView('board');
                      setKanbanSubTab('scan');
                    }}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'kanban' && kanbanSubTab === 'scan' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Scan QR
                  </button>
                  <button
                    onClick={() => {
                      setMainTab('kanban');
                      setKanbanView('board');
                      setKanbanSubTab('empty');
                    }}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'kanban' && kanbanSubTab === 'empty' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Kanban Kosong
                  </button>
                  <button
                    onClick={() => {
                      setMainTab('kanban');
                      setKanbanView('board');
                      setKanbanSubTab('production');
                    }}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'kanban' && kanbanSubTab === 'production' ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Produksi
                  </button>
                  <button
                    onClick={() => setMainTab('andon')}
                    className={`px-4 py-2 rounded-full text-sm transition ${mainTab === 'andon' ? 'bg-rose-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Andon TV
                  </button>
                </div>
              </div>
            ) : (
              <div className="app-main-nav relative z-40 mb-6 overflow-visible print:hidden">
                <div className="app-main-nav-track relative z-40 flex w-full flex-nowrap items-center gap-1 overflow-visible rounded-2xl border border-slate-200 bg-white/90 p-1.5 shadow-sm backdrop-blur">
                  <button
                    onClick={() => setMainTab('dashboard')}
                    title={MAIN_MENU_DESCRIPTIONS.dashboard}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'dashboard' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Dashboard
                  </button>
                  <button
                    onClick={() => setMainTab('monitoring')}
                    title={MAIN_MENU_DESCRIPTIONS.monitoring}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'monitoring' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Inbound
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canQuality) return;
                      setMainTab('quality');
                    }}
                    disabled={!canQuality}
                    title={canQuality ? MAIN_MENU_DESCRIPTIONS.quality : getMainNavAccessMessage('quality')}
                    className={getMainNavButtonClassName(`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'quality' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`, !canQuality)}
                  >
                    Quality
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canEditSchedules) return;
                      setMainTab('kanban');
                      setKanbanView('board');
                      setKanbanSubTab('requests');
                    }}
                    disabled={!canEditSchedules}
                    title={canEditSchedules ? MAIN_MENU_DESCRIPTIONS.kanban : getMainNavAccessMessage('kanban')}
                    className={getMainNavButtonClassName(`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'kanban' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`, !canEditSchedules)}
                  >
                    Kanban Board
                  </button>
                  <button
                    onClick={() => setMainTab('fifo')}
                    title={MAIN_MENU_DESCRIPTIONS.fifo}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'fifo' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    FIFO
                  </button>
                  <button
                    onClick={() => setMainTab('inventory')}
                    title={MAIN_MENU_DESCRIPTIONS.inventory}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'inventory' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Inventory
                  </button>
                  <button
                    onClick={() => setMainTab('logistics')}
                    title={MAIN_MENU_DESCRIPTIONS.logistics}
                    className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'logistics' ? 'bg-amber-500 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    Logistics
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canProduction) return;
                      setMainTab('andon');
                    }}
                    disabled={!canProduction}
                    title={canProduction ? MAIN_MENU_DESCRIPTIONS.andon : getMainNavAccessMessage('production')}
                    className={getMainNavButtonClassName(`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'andon' ? 'bg-rose-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`, !canProduction)}
                  >
                    Andon TV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canSubcon) return;
                      setMainTab('subcon');
                    }}
                    disabled={!canSubcon}
                    title={canSubcon ? MAIN_MENU_DESCRIPTIONS.subcon : getMainNavAccessMessage('subcon')}
                    className={getMainNavButtonClassName(`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'subcon' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`, !canSubcon)}
                  >
                    Subcon
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canViewPrl) return;
                      setMainTab('prl');
                    }}
                    disabled={!canViewPrl}
                    title={canViewPrl ? MAIN_MENU_DESCRIPTIONS.prl : getMainNavAccessMessage('prl')}
                    className={getMainNavButtonClassName(`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'prl' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`, !canViewPrl)}
                  >
                    PRL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!canViewMaster) return;
                      setMainTab('masterref');
                    }}
                    disabled={!canViewMaster}
                    title={canViewMaster ? MAIN_MENU_DESCRIPTIONS.masterref : getMainNavAccessMessage('masterref')}
                    className={getMainNavButtonClassName(`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${mainTab === 'masterref' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`, !canViewMaster)}
                  >
                    Master Data
                  </button>
                  {isAdmin ? (
                    <div className={`app-nav-dropdown relative ${settingsMenuOpen ? 'z-[100]' : 'z-10'}`}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setReportMenuOpen(false);
                          setSettingsMenuOpen((prev) => !prev);
                        }}
                        className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition flex items-center gap-1.5 ${(mainTab === 'settings' || mainTab === 'audit') ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                      >
                        Pengaturan
                        <ChevronDown size={14} />
                      </button>
                      {settingsMenuOpen && (
                        <div className="absolute left-0 top-full z-[110] mt-2 w-48 overflow-hidden rounded-lg border border-gray-100 bg-white shadow-xl">
                          <button
                            onClick={() => {
                              setMainTab('settings');
                              setSettingsMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 text-slate-700"
                          >
                            Pengaturan
                          </button>
                          <button
                            onClick={() => {
                              setMainTab('audit');
                              setSettingsMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm hover:bg-slate-50 text-slate-700"
                          >
                            Audit Trail
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={() => setMainTab('settings')}
                      className={`shrink-0 px-3.5 py-2 rounded-full text-sm transition ${(mainTab === 'settings') ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      Pengaturan
                    </button>
                  )}

                {canOpenReportMenu ? (
                  <div className={`app-nav-dropdown relative shrink-0 ${reportMenuOpen ? 'z-[100]' : 'z-10'}`}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSettingsMenuOpen(false);
                        setReportMenuOpen((prev) => !prev);
                      }}
                      className={`px-3.5 py-2 rounded-full text-sm transition flex items-center gap-1.5 ${mainTab === 'reports' ? 'bg-slate-900 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                      title={MAIN_MENU_DESCRIPTIONS.reports}
                    >
                      Laporan
                      <ChevronDown size={14} />
                    </button>
                    {reportMenuOpen && (
                      <div className="absolute right-0 top-full z-[110] mt-2 w-[620px] overflow-hidden rounded-xl border border-gray-100 bg-white shadow-2xl">
                        <div className="grid grid-cols-[210px_1fr]">
                          <div className="border-r border-slate-100 bg-slate-50 p-2">
                            {reportMenuGroups.map((group) => {
                              const GroupIcon = group.icon;
                              const active = activeReportMenuGroup?.key === group.key;
                              return (
                                <button
                                  key={group.key}
                                  type="button"
                                  onMouseEnter={() => setReportMenuCategory(group.key)}
                                  onClick={() => {
                                    setReportMenuCategory(group.key);
                                    openReportFromTree(group.key, group.reports[0]?.key);
                                  }}
                                  className={`flex w-full items-start justify-between gap-2 rounded-lg px-3 py-2.5 text-left ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/70'}`}
                                >
                                  <span className="flex min-w-0 items-start gap-2">
                                    <GroupIcon size={15} className="mt-0.5 shrink-0" />
                                    <span>
                                      <span className="block text-sm font-semibold">{group.label}</span>
                                      <span className="mt-0.5 block text-[10px] leading-4 text-slate-400">{group.description}</span>
                                    </span>
                                  </span>
                                  <ChevronDown size={13} className="mt-0.5 shrink-0 -rotate-90 text-slate-400" />
                                </button>
                              );
                            })}
                          </div>
                          <div className="p-2">
                            <div className="px-3 pb-2 pt-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{activeReportMenuGroup?.label || 'Laporan'}</div>
                              <div className="mt-1 text-xs leading-4 text-slate-500">{activeReportMenuGroup?.description}</div>
                            </div>
                            {(activeReportMenuGroup?.reports || []).map((report) => {
                              const ReportIcon = report.icon;
                              return (
                                <button
                                  key={report.key}
                                  type="button"
                                  onClick={() => openReportFromTree(activeReportMenuGroup.key, report.key)}
                                  className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 ${reportTab === report.key ? 'bg-indigo-50/70' : ''}`}
                                >
                                  <ReportIcon size={16} className="mt-0.5 shrink-0 text-slate-500" />
                                  <span className="min-w-0">
                                    <span className="block text-sm font-semibold text-slate-700">{report.label}</span>
                                    <span className="mt-0.5 block text-xs leading-4 text-slate-500">{report.description}</span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled
                    title={getMainNavAccessMessage('reports')}
                    className={getMainNavButtonClassName('shrink-0 px-3.5 py-2 rounded-full text-sm border transition flex items-center gap-2 bg-white/80 text-slate-400 border-slate-200', true)}
                  >
                    Laporan
                    <ChevronDown size={14} />
                  </button>
                )}
                </div>
              </div>
            )}
        </div>
            
            <TabErrorBoundary key={`${mainTab}-${tabReloadNonce}`} onRetry={handleTabRetry}>
              <Suspense
                fallback={(
                  <div className="mb-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
                    Memuat tab...
                  </div>
                )}
              >
                {isDashboardTab && <TabDashboard {...tabProps} />}
                {mainTab === 'supplier' && <TabSupplierPortal {...tabProps} canBookDock={isSupplier} />}
                {mainTab === 'monitoring' && <TabInbound {...tabProps} />}
                {mainTab === 'fifo' && <TabFifo {...tabProps} />}
                  {mainTab === 'inventory' && <TabInventory {...tabProps} />}
                {mainTab === 'prl' && <TabPrl {...tabProps} />}
                {mainTab === 'masterref' && <TabMasterRef {...tabProps} />}
                {mainTab === 'kanban' && <TabKanban {...tabProps} />}
                {mainTab === 'quality' && <TabQuality {...tabProps} />}
                {mainTab === 'reports' && <TabReports {...tabProps} />}
                {mainTab === 'subcon' && <TabSubcon {...tabProps} />}
                {mainTab === 'audit' && <TabAuditLogs {...tabProps} />}
                {mainTab === 'settings' && <TabSettings {...tabProps} />}
                {mainTab === 'andon' && <TabAndon {...tabProps} />}
                {mainTab === 'logistics' && (
                  <TabLogistics
                    {...tabProps}
                    navigationTarget={logisticsNav}
                    onViewChange={setActiveLogisticsHelpTab}
                    onOpenHelp={() => setHelpOpen(true)}
                  />
                )}
              </Suspense>
            </TabErrorBoundary>
                    {/* MODALS */}
                    {showTriggerChoiceModal && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:hidden">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh] overflow-hidden">
                          <div className="p-4 border-b flex justify-between items-center">
                            <div className="text-sm font-semibold">Buat Kanban</div>
                            <button onClick={() => setShowTriggerChoiceModal(false)} className="text-slate-500"><X size={18} /></button>
                          </div>
                          <div className="p-5 space-y-3 text-sm text-slate-600">
                            <div className="text-xs text-slate-500">
                              Pilih mode pembuatan request. Otomatis hanya untuk item Critical tanpa request aktif.
                            </div>
                            <div className="grid grid-cols-1 gap-2">
                              <button
                                className="px-4 py-2 rounded border text-left hover:bg-slate-50"
                                onClick={() => {
                                  setShowTriggerChoiceModal(false);
                                  setShowManualRequestModal(true);
                                }}
                              >
                                Manual Request
                              </button>
                              <button
                                className="px-4 py-2 rounded bg-slate-900 text-white text-left hover:bg-slate-800 disabled:opacity-70 disabled:cursor-not-allowed"
                                onClick={async () => {
                                  setShowTriggerChoiceModal(false);
                                  await handleAutoTriggerKanban();
                                }}
                                disabled={isAutoTriggering}
                              >
                                {isAutoTriggering ? 'Memproses...' : 'Auto Trigger (Critical)'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    {parseModalOpen && canUseAI && (<div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:hidden"><div className="bg-white rounded-xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh] overflow-y-auto"><div className="p-4 border-b bg-gradient-to-r from-purple-500 to-indigo-600 rounded-t-xl flex justify-between items-center"><h3 className="font-bold text-white flex items-center gap-2"><Wand2 className="text-yellow-300" size={20} /> Isi Otomatis (AI)</h3><button onClick={() => setParseModalOpen(false)} className="text-white/80"><X size={20} /></button></div><div className="p-6"><div className="mb-4"><label className="block text-sm font-semibold text-gray-700 mb-2">Opsi 1: Upload Foto Dokumen/PO</label><div onClick={() => fileInputRef.current.click()} className="border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-50 transition">{imagePreview ? (<div className="relative w-full h-32"><img src={imagePreview} alt="Preview" className="w-full h-full object-contain rounded"/><button onClick={(e) => { e.stopPropagation(); setImagePreview(null); setSelectedImage(null); }} className="absolute top-0 right-0 bg-red-500 text-white rounded-full p-1 shadow hover:bg-red-600"><X size={12} /></button></div>) : (<><ImageIcon className="text-gray-400 mb-2" size={32} /><p className="text-xs text-gray-500">Klik untuk upload foto (JPG/PNG)</p></>)}<input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageSelect}/></div></div><div className="relative flex py-2 items-center"><div className="flex-grow border-t border-gray-200"></div><span className="flex-shrink-0 mx-4 text-gray-400 text-xs">ATAU</span><div className="flex-grow border-t border-gray-200"></div></div><div className="mt-2"><label className="block text-sm font-semibold text-gray-700 mb-2">Opsi 2: Paste Teks Pesan</label><textarea className="w-full border p-3 rounded-lg text-sm h-24 focus:ring-2 focus:ring-purple-500 outline-none" placeholder="Contoh: 'Pak, kiriman PT Maju Jaya PO-9905 bsk dikirim separuh dulu ya 500 pcs.'" value={rawInputText} onChange={(e) => setRawInputText(e.target.value)}/></div></div><div className="p-4 border-t flex justify-end gap-2 bg-gray-50 rounded-b-xl"><button onClick={() => setParseModalOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">Batal</button><button onClick={handleSmartParse} disabled={isParsing} className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm flex items-center gap-2 disabled:opacity-50 shadow-lg">{isParsing ? <Loader2 className="animate-spin" size={16} /> : <Sparkles size={16} />} {isParsing ? 'Sedang Memproses...' : 'Ekstrak Data'}</button></div></div></div>)}
            
                    {showKanbanCardModal && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:static print:bg-white print:p-0 print:items-start print:justify-start kanban-print-scope">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[90vh] overflow-hidden print:shadow-none print:rounded-none print:max-h-none kanban-print-page">
                          <div className="p-4 border-b flex flex-wrap justify-between items-center gap-3 print:hidden">
                            <div className="text-sm font-semibold">Kanban Cards</div>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <label className="flex items-center gap-1 text-xs text-slate-600">
                                Line / Store
                                <select
                                  value={kanbanCardLineFilter}
                                  onChange={(event) => setKanbanCardLineFilter(event.target.value)}
                                  className="max-w-40 rounded border bg-white px-2 py-1.5 text-xs text-slate-700"
                                >
                                  <option value="all">Semua line</option>
                                  {kanbanCardLineOptions.map((line) => (
                                    <option key={line} value={line}>{line}</option>
                                  ))}
                                </select>
                              </label>
                              <select
                                value={kanbanCardPrintMode}
                                onChange={(event) => setKanbanCardPrintMode(event.target.value)}
                                className="rounded border bg-white px-2 py-1.5 text-xs text-slate-700"
                                aria-label="Cakupan print"
                              >
                                <option value="current">Halaman ini</option>
                                <option value="range">Rentang halaman</option>
                              </select>
                              {kanbanCardPrintMode === 'range' && (
                                <div className="flex items-center gap-1 text-xs text-slate-600">
                                  <input
                                    type="number"
                                    min="1"
                                    max={kanbanCardPageCount}
                                    value={kanbanCardPrintStartPage}
                                    onChange={(event) => setKanbanCardPrintStartPage(event.target.value)}
                                    className="w-16 rounded border px-2 py-1.5"
                                    aria-label="Halaman awal"
                                  />
                                  <span>s/d</span>
                                  <input
                                    type="number"
                                    min="1"
                                    max={kanbanCardPageCount}
                                    value={kanbanCardPrintEndPage}
                                    onChange={(event) => setKanbanCardPrintEndPage(event.target.value)}
                                    className="w-16 rounded border px-2 py-1.5"
                                    aria-label="Halaman akhir"
                                  />
                                </div>
                              )}
                              <button
                                onClick={handleKanbanCardPrint}
                                disabled={!kanbanCardPreviewReady || kanbanCardPayloads.length === 0}
                                className="px-3 py-1.5 text-xs border rounded disabled:opacity-50"
                              >
                                Print
                              </button>
                              <button onClick={() => setShowKanbanCardModal(false)} className="text-slate-500"><X size={18} /></button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between border-b bg-slate-50 px-4 py-2 text-xs text-slate-500 print:hidden">
                            <div>
                              <div>
                                Preview halaman {Math.min(kanbanCardPreviewPageIndex + 1, kanbanCardPageCount)} / {kanbanCardPageCount}
                                {' '}-- {kanbanCardPayloads.length} kartu dari {kanbanCardPreviewSummary.itemCount} item
                              </div>
                              {kanbanCardPreviewSummary.itemLabel && (
                                <div className="mt-0.5 text-[11px] text-slate-600">
                                  {kanbanCardPreviewSummary.itemLabel}: {kanbanCardPayloads.length} kartu x {kanbanCardPreviewSummary.qtyLabel} = {kanbanCardPreviewSummary.totalQtyLabel}
                                </div>
                              )}
                              <div className="mt-0.5 text-[11px] text-amber-700">
                                Print dibatasi maksimal {kanbanCardMaxPrintPages} halaman per batch agar browser tetap responsif.
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setKanbanCardPreviewPageIndex((prev) => Math.max(0, prev - 1))}
                                disabled={kanbanCardPreviewPageIndex <= 0 || !kanbanCardPreviewReady}
                                className="rounded border px-2 py-1 disabled:opacity-50"
                              >
                                Prev
                              </button>
                              <button
                                type="button"
                                onClick={() => setKanbanCardPreviewPageIndex((prev) => Math.min(kanbanCardPageCount - 1, prev + 1))}
                                disabled={kanbanCardPreviewPageIndex >= kanbanCardPageCount - 1 || !kanbanCardPreviewReady}
                                className="rounded border px-2 py-1 disabled:opacity-50"
                              >
                                Next
                              </button>
                            </div>
                          </div>
                        <div className="p-4 overflow-y-auto bg-slate-50 print:bg-white print:p-0 kanban-print-scroll">
                          <div className="kanban-print-screen print:hidden">
                            <div className="kanban-preview-page">
                              {!kanbanCardPreviewReady ? (
                                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
                                  Menyiapkan preview kartu kanban...
                                </div>
                              ) : kanbanPreviewPageCards.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
                                  Tidak ada kartu untuk dipreview.
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 kanban-print-grid kanban-preview-grid">
                                  {renderKanbanCardPage(kanbanPreviewPageCards, `preview-${kanbanCardPreviewPageIndex}`)}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="kanban-print-only hidden print:block">{kanbanPrintPages}</div>
                        </div>
                      </div>
                    </div>
                    )}

                    {showInboundCardModal && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:static print:bg-white print:p-0 print:items-start print:justify-start kanban-print-scope">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[90vh] overflow-hidden print:shadow-none print:rounded-none print:max-h-none kanban-print-page">
                          <div className="p-4 border-b flex justify-between items-center print:hidden">
                            <div className="text-sm font-semibold">Inbound Kanban Cards</div>
                            <div className="flex items-center gap-2">
                              <button onClick={() => window.print()} className="px-3 py-1.5 text-xs border rounded">Print</button>
                              <button onClick={() => { setShowInboundCardModal(false); setInboundCardPrintRows([]); }} className="text-slate-500"><X size={18} /></button>
                            </div>
                          </div>
                          <div className="p-4 overflow-y-auto bg-slate-50 print:bg-white print:p-0 kanban-print-scroll">
                            <div className="kanban-print-screen print:hidden">
                              <div className="kanban-preview-page">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 kanban-print-grid kanban-preview-grid">
                                  {inboundCardPrintPages}
                                </div>
                              </div>
                            </div>
                            <div className="kanban-print-only hidden print:block">
                              {inboundCardPrintPages}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
            
                    {/* AI REPORT MODAL (VISUAL) */}
                    {aiModalOpen && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:hidden">
                            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden">
                                <div className="p-4 border-b bg-indigo-600 rounded-t-xl flex justify-between items-center text-white">
                                    <h3 className="font-bold flex items-center gap-2"><Sparkles size={20} /> {aiActionTitle}</h3>
                                    <button onClick={() => setAiModalOpen(false)} className="hover:bg-indigo-700 p-1 rounded"><X size={20} /></button>
                                </div>
                                <div className="p-6 overflow-y-auto bg-slate-50 flex-1">
                                    {isAiLoading ? (
                                        <div className="flex flex-col items-center justify-center py-12 text-gray-500">
                                            <Loader2 className="animate-spin text-indigo-500 mb-2" size={40} />
                                            <p className="text-sm font-medium animate-pulse">AI sedang menganalisis data...</p>
                                        </div>
                                    ) : (
                                        aiResponse && typeof aiResponse === 'object' ? (
                                            <div className="space-y-6">
                                                <div className="bg-white p-4 rounded-lg shadow-sm border-l-4 border-indigo-500">
                                                    <h4 className="text-indigo-900 font-bold mb-2">Ringkasan Eksekutif</h4>
                                                    <p className="text-gray-700 text-sm leading-relaxed">{aiResponse.summary}</p>
                                                </div>
                                                {aiResponse.stats && (
                                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                                        <div className="bg-white p-3 rounded-lg shadow-sm text-center border border-gray-100">
                                                            <div className="text-2xl font-bold text-green-600">{aiResponse.stats.onTime}</div>
                                                            <div className="text-[10px] text-gray-500 uppercase font-bold">On Time</div>
                                                        </div>
                                                        <div className="bg-white p-3 rounded-lg shadow-sm text-center border border-gray-100">
                                                            <div className="text-2xl font-bold text-red-600">{aiResponse.stats.late}</div>
                                                            <div className="text-[10px] text-gray-500 uppercase font-bold">Late</div>
                                                        </div>
                                                        <div className="bg-white p-3 rounded-lg shadow-sm text-center border border-gray-100">
                                                            <div className="text-2xl font-bold text-yellow-600">{aiResponse.stats.pending}</div>
                                                            <div className="text-[10px] text-gray-500 uppercase font-bold">Pending</div>
                                                        </div>
                                                        <div className="bg-white p-3 rounded-lg shadow-sm text-center border border-gray-100">
                                                            <div className="text-lg font-bold text-gray-800">{aiResponse.stats.totalQtyReceived?.toLocaleString()}</div>
                                                            <div className="text-[10px] text-gray-500 uppercase font-bold">Qty Diterima</div>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="grid md:grid-cols-2 gap-4">
                                                    <div className="bg-red-50 p-4 rounded-lg border border-red-100">
                                                        <h4 className="text-red-800 font-bold mb-3 flex items-center gap-2"><AlertTriangle size={16}/> Isu Kritis</h4>
                                                        <ul className="list-disc pl-5 space-y-1 text-sm text-red-700">
                                                            {aiResponse.criticalIssues?.map((issue, i) => <li key={i}>{issue}</li>)}
                                                        </ul>
                                                    </div>
                                                    <div className="bg-green-50 p-4 rounded-lg border border-green-100">
                                                        <h4 className="text-green-800 font-bold mb-3 flex items-center gap-2"><CheckCircle size={16}/> Rekomendasi</h4>
                                                        <ul className="list-disc pl-5 space-y-1 text-sm text-green-700">
                                                            {aiResponse.recommendations?.map((rec, i) => <li key={i}>{rec}</li>)}
                                                        </ul>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="prose prose-sm max-w-none bg-white p-6 rounded-lg shadow-sm whitespace-pre-wrap">{aiResponse}</div>
                                        )
                                    )}
                                </div>
                                {!isAiLoading && (
                                    <div className="p-4 border-t flex justify-end bg-gray-50">
                                        <button onClick={() => setAiModalOpen(false)} className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium text-sm shadow-lg transition">Tutup Laporan</button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
            {/* USER MANAGEMENT MODAL */}
            {showUserModal && canManageUsers && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm print:hidden">
                <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[90vh] overflow-hidden">
                  <div className="p-4 border-b bg-indigo-600 rounded-t-xl flex justify-between items-center text-white">
                    <h3 className="font-bold flex items-center gap-2"><Users size={20} /> Manajemen User</h3>
                    <button onClick={() => setShowUserModal(false)} className="text-white/80"><X size={18} /></button>
                  </div>
                  <div className="p-6 overflow-y-auto bg-slate-50 flex-1">
                    <div className="flex items-center justify-between mb-4">
                      <div className="text-sm text-slate-600">Kelola akun user, role, dan hak akses.</div>
                      <button
                        type="button"
                        onClick={handleOpenCreateUserForm}
                        className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg text-sm shadow-sm"
                      >
                        <Plus size={14} /> Tambah User
                      </button>
                    </div>
                    {userError && <div className="text-sm text-red-600 mb-2">{userError}</div>}
                    <div className="bg-white rounded-lg border overflow-x-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-slate-100">
                          <tr>
                            <th className="text-left p-3">Username</th>
                            <th className="text-left p-3">Role</th>
                            <th className="text-left p-3">Supplier</th>
                            <th className="text-left p-3">Akses</th>
                            <th className="text-left p-3">Created</th>
                            <th className="text-left p-3">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {userLoading && (
                            <tr><td colSpan="6" className="p-4 text-center text-gray-400">Memuat...</td></tr>
                          )}
                          {!userLoading && userList.length === 0 && (
                            <tr><td colSpan="6" className="p-4 text-center text-gray-400">Belum ada user.</td></tr>
                          )}
                          {!userLoading && userList.map((u) => {
                            const enabledPermissions = getEnabledPermissionKeys(u.permissions || {});
                            const permissionTooltip = enabledPermissions.length
                              ? enabledPermissions.map((key) => permissionLabels[key] || key).join(', ')
                              : 'Tidak ada akses';
                            return (
                              <tr key={u.id} className="border-t">
                                <td className="p-3 font-medium">{u.username}</td>
                                <td className="p-3">
                                  <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs uppercase tracking-wide text-slate-600">
                                    {u.role}
                                  </span>
                                </td>
                                <td className="p-3 text-xs text-gray-500">{u.supplier_id || u.supplierId || '-'}</td>
                                <td className="p-3">
                                  <span title={permissionTooltip} className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs text-sky-700">
                                    {enabledPermissions.length} Akses
                                  </span>
                                </td>
                                <td className="p-3 text-xs text-gray-500">{formatUserCreatedAt(u.created_at)}</td>
                                <td className="p-3">
                                  <div className="flex flex-wrap items-center gap-3">
                                    <button onClick={() => handleEditUser(u)} className="text-indigo-600 text-xs">Edit</button>
                                    <button
                                      type="button"
                                      onClick={() => handleResetUserPassword(u)}
                                      disabled={userResettingId === u.id}
                                      className="text-rose-600 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      {userResettingId === u.id ? 'Resetting...' : 'Reset Password'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                {showUserFormDrawer && (
                  <div className="absolute inset-0 z-10 flex justify-end bg-slate-950/20" onClick={() => setShowUserFormDrawer(false)}>
                    <div className="h-full w-full max-w-3xl bg-white shadow-2xl border-l border-slate-200 p-5 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <div className="text-lg font-semibold text-slate-900">{editingUserId ? 'Edit User' : 'Tambah User'}</div>
                          <div className="text-xs text-slate-500">Role akan mengisi preset hak akses otomatis, lalu bisa Anda custom.</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowUserFormDrawer(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X size={16} />
                        </button>
                      </div>
                      <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Username</label>
                            <input
                              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              placeholder="Username"
                              value={newUserForm.username}
                              onChange={(e) => setNewUserForm((prev) => ({ ...prev, username: e.target.value }))}
                              disabled={!!editingUserId}
                            />
                          </div>
                          {!editingUserId && (
                            <div>
                              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Password</label>
                              <input
                                type="password"
                                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                                placeholder="Password"
                                value={newUserForm.password}
                                onChange={(e) => setNewUserForm((prev) => ({ ...prev, password: e.target.value }))}
                              />
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div>
                              <div className="text-sm font-semibold text-slate-900">Role Matrix</div>
                              <div className="text-xs text-slate-500">Pilih role preset, lalu custom checkbox jika perlu.</div>
                            </div>
                            <span className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                              Role aktif: {newUserForm.role}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                            {userRoleOptions.map((role) => {
                              const rolePermissions = buildRolePresetPermissions(role);
                              const enabledCount = getEnabledPermissionKeys(rolePermissions).length;
                              const isActiveRole = newUserForm.role === role;
                              return (
                                <button
                                  key={role}
                                  type="button"
                                  onClick={() => handleUserRoleChange(role)}
                                  className={`rounded-xl border p-3 text-left transition ${
                                    isActiveRole
                                      ? 'border-indigo-500 bg-indigo-50 shadow-sm'
                                      : 'border-slate-200 bg-white hover:border-slate-300'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <div className="text-sm font-semibold uppercase tracking-wide text-slate-900">{role}</div>
                                      <div className="mt-1 text-xs text-slate-500">{userRoleDescriptions[role] || '-'}</div>
                                    </div>
                                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      isActiveRole ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                                    }`}
                                    >
                                      {enabledCount} akses
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
                            <table className="min-w-[760px] w-full text-xs">
                              <thead className="bg-slate-100 text-slate-600">
                                <tr>
                                  <th className="p-2 text-left font-semibold">Grup Akses</th>
                                  {userRoleOptions.map((role) => (
                                    <th key={role} className="p-2 text-center font-semibold uppercase tracking-wide">{role}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {permissionGroups.map((group) => (
                                  <tr key={group.title} className="border-t border-slate-100">
                                    <td className="p-2 font-medium text-slate-700">{group.title}</td>
                                    {userRoleOptions.map((role) => {
                                      const summary = getPermissionGroupSummary(buildRolePresetPermissions(role), group.keys);
                                      return (
                                        <td key={`${group.title}-${role}`} className="p-2 text-center">
                                          <span className={`inline-flex min-w-[68px] items-center justify-center rounded-full px-2 py-1 font-semibold ${
                                            summary.allEnabled
                                              ? 'bg-emerald-100 text-emerald-700'
                                              : summary.someEnabled
                                                ? 'bg-amber-100 text-amber-700'
                                                : 'bg-slate-100 text-slate-500'
                                          }`}
                                          >
                                            {summary.enabledCount}/{summary.totalCount}
                                          </span>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {newUserForm.role === 'supplier' && (
                          <div>
                            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Supplier</label>
                            <select
                              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                              value={newUserForm.supplierId}
                              onChange={(e) => setNewUserForm((prev) => ({ ...prev, supplierId: e.target.value }))}
                            >
                              <option value="">Pilih Supplier</option>
                              {masterVendors.map((vendor) => (
                                <option key={vendor.id} value={vendor.id}>{vendor.id} - {vendor.name}</option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="space-y-3">
                          {permissionGroups.map((group) => {
                            const summary = getPermissionGroupSummary(newUserForm.permissions || {}, group.keys);
                            return (
                              <div key={group.title} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="text-sm font-semibold text-slate-900">{group.title}</div>
                                    <div className="text-xs text-slate-500">{summary.enabledCount} dari {summary.totalCount} akses aktif</div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handlePermissionGroupToggle(group.keys, !summary.allEnabled)}
                                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                                      summary.allEnabled
                                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    }`}
                                  >
                                    {summary.allEnabled ? 'Clear Group' : 'Check Group'}
                                  </button>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                                  {group.keys.map((key) => {
                                    const checked = Boolean(newUserForm.permissions?.[key]);
                                    return (
                                      <label
                                        key={key}
                                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 text-sm transition ${
                                          checked
                                            ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                          checked={checked}
                                          onChange={(e) => handlePermissionToggle(key, e.target.checked)}
                                        />
                                        <div className="min-w-0">
                                          <div className="font-medium">{permissionLabels[key] || key}</div>
                                          <div className="mt-1 text-[11px] uppercase tracking-wide text-slate-400">{key}</div>
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                          <button
                            type="button"
                            className="px-4 py-2 text-sm rounded bg-gray-100 text-gray-600"
                            onClick={() => setShowUserFormDrawer(false)}
                          >
                            Batal
                          </button>
                          <button type="submit" className="bg-indigo-600 text-white px-4 py-2 rounded text-sm">
                            {editingUserId ? 'Simpan' : 'Buat User'}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            )}
        {helpOpen && (
          <div className="fixed inset-0 z-[1200] print:hidden">
            <div className="absolute inset-0 bg-slate-900/30" onClick={() => setHelpOpen(false)} />
            <div className="absolute right-0 top-0 h-full w-full max-w-md overflow-hidden border-l border-slate-200 bg-white shadow-2xl">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-indigo-600">
                    <HelpCircle size={14} />
                    Bantuan SOP
                  </div>
                  <div className="mt-1 text-base font-semibold text-slate-900">{activeHelpContent.title}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-500">{activeHelpContent.subtitle}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  title="Tutup bantuan"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="h-[calc(100%-89px)] overflow-y-auto px-5 py-4">
                <section>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">SOP ringkas</div>
                  <ol className="mt-3 space-y-3">
                    {(activeHelpContent.sop || []).map((step, index) => (
                      <li key={`${activeHelpContent.title}-sop-${index}`} className="flex gap-3 text-sm leading-6 text-slate-700">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                          {index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </section>

                <section className="mt-6">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Menu terhubung</div>
                  <div className="mt-3 space-y-2">
                    {(activeHelpContent.links || []).map((link) => (
                      <button
                        key={`${activeHelpContent.title}-${link.label}`}
                        type="button"
                        onClick={() => handleHelpLinkClick(link)}
                        className="group flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-3 text-left shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50"
                      >
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-slate-900">{link.label}</span>
                          <span className="mt-0.5 block text-xs leading-5 text-slate-500">{link.description}</span>
                        </span>
                        <ArrowRightCircle className="shrink-0 text-slate-300 group-hover:text-indigo-600" size={18} />
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {globalSearchOpen && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm print:hidden">
            <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Pencarian Global</div>
                  <div className="text-xs text-slate-500">Cari nomor dokumen, PO, vendor, item, dan jadwal inbound dalam satu tempat.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setGlobalSearchOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="px-5 py-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <input
                    ref={globalSearchInputRef}
                    value={globalSearchQuery}
                    onChange={(e) => setGlobalSearchQuery(e.target.value)}
                    placeholder="Ketik No. RN / DN / PO / Item / Supplier..."
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-700 focus:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-200"
                  />
                </div>
                <div className="mt-4 max-h-[520px] overflow-y-auto rounded-xl border border-slate-200">
                  {globalSearchQuery.trim() === '' ? (
                    <div className="p-4 text-xs text-slate-500">Mulai mengetik untuk menampilkan hasil.</div>
                  ) : globalSearchLoading ? (
                    <div className="p-4 text-xs text-slate-500">Mencari data...</div>
                  ) : globalSearchError ? (
                    <div className="p-4 text-xs text-rose-600">{globalSearchError}</div>
                  ) : (globalSearchResults?.groups || []).every((group) => (group.items || []).length === 0) ? (
                    <div className="p-4 text-xs text-slate-500">Tidak ditemukan hasil.</div>
                  ) : (
                    (globalSearchResults?.groups || []).map((group) => {
                      const meta = globalSearchGroupMeta[group.key] || { label: group.label || group.key, icon: '[?]' };
                      if (!group.items || group.items.length === 0) return null;
                      return (
                        <div key={group.key} className="border-b border-slate-100 last:border-b-0">
                          <div className="px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                            {meta.icon} {meta.label} ({group.count || group.items.length})
                          </div>
                          <div className="divide-y divide-slate-100">
                            {group.items.map((item) => {
                              if (group.key === 'rn') {
                                return (
                                  <button
                                    key={`rn-${item.rn_number || item.id}`}
                                    type="button"
                                    onClick={() => handleGlobalSearchResultClick(group.key, item)}
                                    className="w-full px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                                  >
                                    <div className="font-semibold text-slate-900">{item.rn_number}</div>
                                    <div className="text-xs text-slate-500">
                                      DN {item.dn_number || '-'} - SJ/DO {item.do_number || '-'} - {item.supplier || '-'}
                                    </div>
                                  </button>
                                );
                              }
                              if (group.key === 'dn') {
                                return (
                                  <button
                                    key={`dn-${item.dn_number || item.id}`}
                                    type="button"
                                    onClick={() => handleGlobalSearchResultClick(group.key, item)}
                                    className="w-full px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                                  >
                                    <div className="font-semibold text-slate-900">{item.dn_number}</div>
                                    <div className="text-xs text-slate-500">
                                      {item.supplier_name || item.supplier || '-'} - {String(item.status || '-').toUpperCase()} - {item.planned_date || item.created_date || '-'}
                                    </div>
                                  </button>
                                );
                              }
                              if (group.key === 'po') {
                                const supplierLabel = item.supplier_name || item.supplier_code || '-';
                                return (
                                  <button
                                    key={`po-${item.po_number}`}
                                    type="button"
                                    onClick={() => handleGlobalSearchResultClick(group.key, item)}
                                    className="w-full px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                                  >
                                    <div className="font-semibold text-slate-900">{item.po_number}</div>
                                    <div className="text-xs text-slate-500">{supplierLabel} - {item.status || '-'} - {item.po_date || '-'}</div>
                                  </button>
                                );
                              }
                              if (group.key === 'vendors') {
                                return (
                                  <button
                                    key={`vendor-${item.id}`}
                                    type="button"
                                    onClick={() => handleGlobalSearchResultClick(group.key, item)}
                                    className="w-full px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                                  >
                                    <div className="font-semibold text-slate-900">{item.name || item.id}</div>
                                    <div className="text-xs text-slate-500">{item.id || '-'} - {item.type || 'Vendor'}</div>
                                  </button>
                                );
                              }
                              if (group.key === 'items') {
                                return (
                                  <button
                                    key={`item-${item.code}`}
                                    type="button"
                                    onClick={() => handleGlobalSearchResultClick(group.key, item)}
                                    className="w-full px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                                  >
                                    <div className="font-semibold text-slate-900">{item.code}</div>
                                    <div className="text-xs text-slate-500">{item.name || '-'} - {item.part_no || '-'}</div>
                                  </button>
                                );
                              }
                              return (
                                <button
                                  key={`schedule-${item.id}`}
                                  type="button"
                                  onClick={() => handleGlobalSearchResultClick(group.key, item)}
                                  className="w-full px-4 py-3 text-left text-sm text-slate-700 hover:bg-slate-50"
                                >
                                  <div className="font-semibold text-slate-900">{item.po_number || '-'}</div>
                                  <div className="text-xs text-slate-500">{item.item || '-'} - {item.supplier_name || item.supplier || '-'} - {item.request_date || '-'}</div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {notificationsOpen && (
          <div className="fixed inset-0 z-[1200] print:hidden">
            <div className="absolute inset-0 bg-slate-900/30" onClick={() => setNotificationsOpen(false)} />
            <div className="absolute right-0 top-0 h-full w-full max-w-sm bg-white shadow-2xl border-l border-slate-200">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Notifikasi</div>
                  <div className="text-xs text-slate-500">Update terbaru untuk operasional.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="border-b border-slate-100 px-5 py-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{notificationTotal} notifikasi tersimpan</span>
                    <button
                      type="button"
                      onClick={markAllNotificationsAsRead}
                      className="font-semibold text-indigo-600 hover:text-indigo-700 disabled:text-slate-400"
                      disabled={!notificationUnreadCount || notificationLoading}
                    >
                      Tandai semua dibaca
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={notificationModuleFilter}
                      onChange={(event) => setNotificationModuleFilter(event.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                    >
                      {NOTIFICATION_MODULE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setNotificationModuleFilter('all')}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      disabled={notificationModuleFilter === 'all'}
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>
              <div className="p-4 space-y-4 overflow-y-auto h-[calc(100%-118px)]">
                {notificationLoading && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                    Memuat notifikasi...
                  </div>
                )}
                {notificationError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                    {notificationError}
                  </div>
                )}
                {!notificationLoading && !notificationError && notificationRecords.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                    Tidak ada notifikasi baru.
                  </div>
                )}
                {unreadNotificationItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Belum dibaca</div>
                    {unreadNotificationItems.map((item) => (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openNotificationTarget(item)}
                        onKeyDown={(event) => handleNotificationCardKeyDown(event, item)}
                        title="Buka lokasi notifikasi"
                        className="cursor-pointer rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left transition hover:border-amber-300 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-300"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[10px] uppercase tracking-wide text-slate-400">{item.module}</div>
                            <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              item.severity === 'warning'
                                ? 'bg-amber-100 text-amber-700'
                                : item.severity === 'error'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}>
                              {item.severity}
                            </span>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                markNotificationAsRead(item.id);
                              }}
                              className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[10px] font-semibold text-amber-700 hover:bg-amber-100"
                            >
                              Dibaca
                            </button>
                          </div>
                        </div>
                        <div className="mt-1 text-xs text-slate-600">{item.detail}</div>
                        {String(item?.payload?.reason || item?.payload?.cause || item?.payload?.note || '').trim() && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Alasan: {String(item?.payload?.reason || item?.payload?.cause || item?.payload?.note || '').trim()}
                          </div>
                        )}
                        <div className="mt-2 text-[10px] text-slate-400">
                          {item.created_at ? new Date(item.created_at).toLocaleString('id-ID') : '-'}
                          {item.status ? ` - ${String(item.status).toUpperCase()}` : ''}
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 font-semibold text-amber-700">
                            <MapPin size={10} /> Buka
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {readNotificationItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Riwayat</div>
                    {readNotificationItems.map((item) => (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openNotificationTarget(item)}
                        onKeyDown={(event) => handleNotificationCardKeyDown(event, item)}
                        title="Buka lokasi notifikasi"
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-indigo-200 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-[10px] uppercase tracking-wide text-slate-400">{item.module}</div>
                            <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                          </div>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-700'
                              : item.severity === 'warning'
                                ? 'bg-amber-100 text-amber-700'
                                : item.severity === 'error'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-100 text-slate-600'
                          }`}>
                            {String(item.status || item.severity || 'info').toUpperCase()}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-slate-500">{item.detail}</div>
                        {String(item?.payload?.reason || item?.payload?.cause || item?.payload?.note || '').trim() && (
                          <div className="mt-1 text-[11px] text-slate-500">
                            Alasan: {String(item?.payload?.reason || item?.payload?.cause || item?.payload?.note || '').trim()}
                          </div>
                        )}
                        <div className="mt-2 text-[10px] text-slate-400">
                          {item.read_at ? `Dibaca: ${new Date(item.read_at).toLocaleString('id-ID')}` : ''}
                          {item.created_at ? ` - Dibuat: ${new Date(item.created_at).toLocaleString('id-ID')}` : ''}
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                            <MapPin size={10} /> Buka
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {dnEmailConfirm && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/40 p-4 print:hidden">
            <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
              <div className="bg-sky-50 px-5 py-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 rounded-full bg-sky-100 p-2 text-sky-700">
                    <Mail size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-sky-950">Email DN sudah pernah dikirim</div>
                    <div className="mt-1 text-sm leading-6 text-sky-800">
                      Klik Resend Email hanya jika supplier belum menerima email.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDnEmailConfirm(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/70 hover:text-slate-600"
                    title="Tutup konfirmasi email"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="space-y-3 px-5 py-4 text-sm">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">DN Number</div>
                  <div className="mt-1 font-semibold text-slate-900">{dnEmailConfirm.meta?.dnNumber || '-'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Penerima terakhir</div>
                  <div className="mt-1 text-slate-800">{dnEmailConfirm.meta?.to || 'Belum tercatat'}</div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Waktu kirim</div>
                    <div className="mt-1 text-slate-800">{dnEmailConfirm.meta?.sentAtLabel || 'Belum tercatat'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Status SMTP</div>
                    <div className="mt-1 text-slate-800">
                      {dnEmailConfirm.meta?.smtpStatus
                        ? String(dnEmailConfirm.meta.smtpStatus).toUpperCase()
                        : (dnEmailConfirm.meta?.sendCount ? 'ACCEPTED' : 'RIWAYAT LAMA')}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Jumlah kirim</div>
                    <div className="mt-1 text-slate-800">{dnEmailConfirm.meta?.sendCount ? `${dnEmailConfirm.meta.sendCount}x` : 'Riwayat lama'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Message ID</div>
                    <div className="mt-1 truncate text-slate-800" title={dnEmailConfirm.meta?.messageId || ''}>{dnEmailConfirm.meta?.messageId || '-'}</div>
                  </div>
                </div>
                {(dnEmailConfirm.meta?.rejectedTo || dnEmailConfirm.meta?.lastError) && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {dnEmailConfirm.meta?.lastError || `Penerima ditolak SMTP: ${dnEmailConfirm.meta.rejectedTo}`}
                  </div>
                )}
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                  Status ACCEPTED berarti SMTP sudah menerima email. Jika supplier belum menerima, cek Spam/Junk atau kemungkinan server penerima menahan email; bounce belakangan belum bisa dibaca otomatis oleh sistem.
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
                {dnEmailConfirm.meta?.previewUrl && (
                  <a
                    href={dnEmailConfirm.meta.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileText size={14} /> Preview DN
                  </a>
                )}
                {dnEmailConfirm.meta?.labelUrl && (
                  <a
                    href={dnEmailConfirm.meta.labelUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Setting Label
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleDnEmail(dnEmailConfirm.dn, { resend: true })}
                  disabled={Number(dnEmailSendingId) === Number(dnEmailConfirm.dn?.id)}
                  className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:cursor-wait disabled:bg-sky-300"
                >
                  {Number(dnEmailSendingId) === Number(dnEmailConfirm.dn?.id) ? 'Mengirim...' : 'Resend Email'}
                </button>
                <button
                  type="button"
                  onClick={() => setDnEmailConfirm(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {dnEmailResult && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/40 p-4 print:hidden">
            <div className="w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
              <div className={`px-5 py-4 ${dnEmailResult.sent ? 'bg-emerald-50' : 'bg-amber-50'}`}>
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 rounded-full p-2 ${dnEmailResult.sent ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {dnEmailResult.sent ? <CheckCircle size={18} /> : <AlertTriangle size={18} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold ${dnEmailResult.sent ? 'text-emerald-900' : 'text-amber-900'}`}>
                      {dnEmailResult.title}
                    </div>
                    <div className={`mt-1 text-sm leading-6 ${dnEmailResult.sent ? 'text-emerald-800' : 'text-amber-800'}`}>
                      {dnEmailResult.message}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDnEmailResult(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/70 hover:text-slate-600"
                    title="Tutup hasil email"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="space-y-3 px-5 py-4 text-sm">
                {dnEmailResult.subject && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Subject</div>
                    <div className="mt-1 text-slate-800">{dnEmailResult.subject}</div>
                  </div>
                )}
                {dnEmailResult.to && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Penerima</div>
                    <div className="mt-1 text-slate-800">{dnEmailResult.to}</div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
                {dnEmailResult.previewUrl && (
                  <a
                    href={dnEmailResult.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileText size={14} /> Preview DN
                  </a>
                )}
                {(dnEmailResult.labelUrl || dnEmailResult.portalUrl) && (
                  <a
                    href={dnEmailResult.labelUrl || dnEmailResult.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Setting Label
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setDnEmailResult(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {dnEmailPreview && (
          <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/45 p-4 print:hidden">
            <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-sky-600">
                    <Mail size={14} />
                    Preview Email DN
                  </div>
                  <div className="mt-1 truncate text-base font-semibold text-slate-900">{dnEmailPreview.subject}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {dnEmailPreview.to ? `To: ${dnEmailPreview.to}` : 'Penerima belum tersedia'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDnEmailPreview(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  title="Tutup preview email"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="border-b border-amber-100 bg-amber-50 px-5 py-3 text-sm text-amber-800">
                {dnEmailPreview.notice}
              </div>
              <div className="min-h-0 flex-1 bg-slate-100 p-4">
                <iframe
                  title="Preview Email DN"
                  srcDoc={dnEmailPreview.html}
                  className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">
                {dnEmailPreview.portalUrl && (
                  <a
                    href={dnEmailPreview.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Buka Portal
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setDnEmailPreview(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {toast.open && (
            <div className="fixed top-6 right-6 z-[1210] print:hidden">
              <div
                role={toast.onAction ? 'button' : undefined}
                tabIndex={toast.onAction ? 0 : undefined}
                onClick={toast.onAction ? () => {
                  toast.onAction();
                  setToast((prev) => ({ ...prev, open: false }));
                } : undefined}
                onKeyDown={toast.onAction ? (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    toast.onAction();
                    setToast((prev) => ({ ...prev, open: false }));
                  }
                } : undefined}
                className={`rounded-lg shadow-lg px-4 py-3 flex items-center gap-3 border ${
                  toast.tone === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : toast.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : toast.tone === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-white border-slate-200 text-slate-700'
                } ${toast.onAction ? 'cursor-pointer hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-indigo-200' : ''}`}
              >
                <div className="text-sm">{toast.message}</div>
                {toast.actionLabel && toast.onAction && (
                  <button
                    onClick={(event) => {
                      event.stopPropagation();
                      toast.onAction();
                      setToast((prev) => ({ ...prev, open: false }));
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                  >
                    {toast.actionLabel}
                  </button>
                )}
                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    setToast((prev) => ({ ...prev, open: false }));
                  }}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

        {/* AI Chat Widget */}
        {canUseAI && (
        <div className="app-chat-widget fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2 print:hidden">
          {isChatOpen && (
            <div className="bg-white rounded-xl shadow-2xl w-80 h-96 flex flex-col border border-gray-200 mb-2 overflow-hidden animate-fade-in-up">
              <div className="bg-indigo-600 p-3 flex justify-between items-center text-white">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><Bot size={18} /><span className="font-bold text-sm">Asisten Logistik</span></div>
                  <div className="truncate text-[10px] text-indigo-100">Konteks: {activeHelpContent?.title || 'Dashboard'}</div>
                </div>
                <button onClick={() => setIsChatOpen(false)} className="hover:bg-indigo-700 p-1 rounded"><Minimize2 size={16} /></button>
              </div>
              <div className="flex-1 p-3 overflow-y-auto bg-gray-50 space-y-3">
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[88%] whitespace-pre-line break-words p-3 rounded-lg text-xs leading-relaxed ${msg.role === 'user' ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-white border border-gray-200 text-gray-700 rounded-bl-none shadow-sm'}`}>{formatChatMessageText(msg.text)}</div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={handleChatSubmit} className="p-2 bg-white border-t flex gap-2">
                <input 
                  className="flex-1 border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder={`Tanya menu ${activeHelpContent?.title || 'aktif'}...`}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  disabled={isChatLoading}
                />
                <button type="submit" disabled={isChatLoading || !chatInput.trim()} className="bg-indigo-600 text-white p-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition">
                  {isChatLoading ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
                </button>
              </form>
            </div>
          )}
          <button 
            onClick={() => setIsChatOpen(!isChatOpen)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white p-4 rounded-full shadow-lg transition-all hover:scale-110 flex items-center justify-center"
            title="Chat dengan AI"
          >
            {isChatOpen ? <X size={24} /> : <MessageCircle size={24} />}
          </button>
        </div>
        )}
        
        <div className="mt-4 text-xs text-gray-400 text-center print:mt-8"><span> @2026 PT. MRP | Sistem Informasi Master Schedule & Kanban System [MSKS] . (ERP) </span></div>
      </div>
      </div>
      {mainTab !== 'andon' && (
        <>
          {mobileMenuOpen && (
            <div className="mobile-menu-layer fixed inset-0 z-[60] md:hidden print:hidden" role="dialog" aria-modal="true" aria-label="Menu aplikasi">
              <button
                type="button"
                className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
              />
              <div id="mobile-app-menu" className="mobile-menu-sheet absolute inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] max-h-[min(70dvh,560px)] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-4 shadow-2xl">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">Semua menu</div>
                    <div className="text-xs text-slate-500">Pilih halaman yang ingin dibuka</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-600"
                    aria-label="Tutup menu"
                  >
                    <X size={19} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {mobileNavItems.map((item) => {
                    const MobileItemIcon = item.icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => selectMobileNavItem(item)}
                        className={`flex min-h-16 items-start gap-3 rounded-2xl border px-3 py-3 text-left transition ${item.active ? 'border-indigo-200 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-700 active:bg-slate-100'}`}
                        aria-current={item.active ? 'page' : undefined}
                      >
                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${item.active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                          <MobileItemIcon size={19} strokeWidth={1.8} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold leading-tight">{item.label}</span>
                          <span className={`mt-1 block text-[10px] leading-4 ${item.active ? 'text-indigo-600/80' : 'text-slate-500'}`}>
                            {MAIN_MENU_DESCRIPTIONS[item.key] || ''}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <nav className="mobile-bottom-navigation fixed inset-x-0 bottom-0 z-[70] border-t border-slate-200 bg-white/95 shadow-[0_-8px_28px_rgba(15,23,42,0.10)] backdrop-blur-xl md:hidden print:hidden" aria-label="Navigasi utama mobile">
            <div
              className="mx-auto grid max-w-lg items-stretch px-1 pt-1"
              style={{ gridTemplateColumns: `repeat(${mobilePrimaryNavItems.length + 1}, minmax(0, 1fr))` }}
            >
              {mobilePrimaryNavItems.map((item) => {
                const MobileItemIcon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => selectMobileNavItem(item)}
                    className={`mobile-bottom-navigation__item ${item.active ? 'is-active' : ''}`}
                    aria-current={item.active ? 'page' : undefined}
                  >
                    <MobileItemIcon size={21} strokeWidth={item.active ? 2.25 : 1.75} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((open) => !open)}
                className={`mobile-bottom-navigation__item ${mobileMenuIsActive ? 'is-active' : ''}`}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-app-menu"
              >
                <MenuIcon size={22} strokeWidth={mobileMenuIsActive ? 2.25 : 1.75} />
                <span>Menu</span>
              </button>
            </div>
          </nav>
        </>
      )}
            {inboundPrintPortal}
          </>
          );
};

// --- KOMPONEN UTAMA (WRAPPER) ---
const MainApp = () => {
  const [auth, setAuth] = useState({ token: null, user: null, loading: true });
  const [authNotice, setAuthNotice] = useState('');
  const apiHealth = useApiHealth();
  const authBootstrappedRef = useRef(false);
  const idleLogoutTimerRef = useRef(null);
  const idleLogoutPendingRef = useRef(false);
  const publicDnRoute = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search || '');
    const mode = String(params.get('public') || '').trim().toLowerCase();
    if (!['dn-preview', 'dn-label'].includes(mode)) return null;
    return {
      mode,
      dnNumber: String(params.get('dn') || params.get('dnNumber') || '').trim(),
    };
  }, []);
  const publicTruckRequestToken = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const match = String(window.location.pathname || '').match(/^\/public\/logistics\/truck-request\/([^/]+)\/?$/i);
    if (!match?.[1]) return '';
    try { return decodeURIComponent(match[1]); } catch { return ''; }
  }, []);
  const publicIdentificationLabelCode = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const match = String(window.location.pathname || '').match(/^\/public\/identification-label\/([^/]+)\/?$/i);
    return match?.[1] || '';
  }, []);
  const publicApiFetch = useCallback((path, options = {}) => apiRequest(path, options), []);

  useEffect(() => {
    if (authBootstrappedRef.current) return;
    authBootstrappedRef.current = true;
    const token = localStorage.getItem('authToken');
    if (!token) {
      setAuth({ token: null, user: null, loading: false });
      return;
    }
    const verify = async () => {
      try {
        const data = await apiRequest('/api/auth/me', {}, token);
        setAuth({ token, user: data.user, loading: false });
      } catch (error) {
        localStorage.removeItem('authToken');
        setAuth({ token: null, user: null, loading: false });
      }
    };
    verify();
  }, []);


  const handleLogin = useCallback((token, user) => {
    setAuthNotice('');
    idleLogoutPendingRef.current = false;
    localStorage.setItem('authToken', token);
    setAuth({ token, user, loading: false });
  }, []);

  const handleLogout = useCallback(async (options = {}) => {
    const reasonMessage = String(options?.reasonMessage || '').trim();
    if (auth.token) {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST' }, auth.token);
      } catch {
        // ignore logout errors; local session is cleared regardless
      }
    }
    if (idleLogoutTimerRef.current) {
      clearTimeout(idleLogoutTimerRef.current);
      idleLogoutTimerRef.current = null;
    }
    idleLogoutPendingRef.current = false;
    localStorage.removeItem('authToken');
    setAuthNotice(reasonMessage);
    setAuth({ token: null, user: null, loading: false });
  }, [auth.token]);

  useEffect(() => {
    if (!auth.token) {
      if (idleLogoutTimerRef.current) {
        clearTimeout(idleLogoutTimerRef.current);
        idleLogoutTimerRef.current = null;
      }
      idleLogoutPendingRef.current = false;
      return undefined;
    }
    if (String(auth.user?.role || '').toLowerCase() === 'production') {
      if (idleLogoutTimerRef.current) {
        clearTimeout(idleLogoutTimerRef.current);
        idleLogoutTimerRef.current = null;
      }
      idleLogoutPendingRef.current = false;
      return undefined;
    }

    const triggerIdleLogout = () => {
      if (idleLogoutPendingRef.current) return;
      idleLogoutPendingRef.current = true;
      handleLogout({ reasonMessage: 'Sesi berakhir otomatis setelah 15 menit tanpa aktivitas. Silakan login kembali.' });
    };

    const resetIdleTimer = () => {
      if (idleLogoutTimerRef.current) {
        clearTimeout(idleLogoutTimerRef.current);
      }
      idleLogoutPendingRef.current = false;
      idleLogoutTimerRef.current = setTimeout(triggerIdleLogout, AUTO_LOGOUT_IDLE_MS);
    };

    const events = ['mousemove', 'keydown', 'click', 'touchstart'];
    events.forEach((eventName) => {
      window.addEventListener(eventName, resetIdleTimer, { passive: true });
    });
    resetIdleTimer();

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, resetIdleTimer);
      });
      if (idleLogoutTimerRef.current) {
        clearTimeout(idleLogoutTimerRef.current);
        idleLogoutTimerRef.current = null;
      }
    };
  }, [auth.token, auth.user?.role, handleLogout]);

  if (auth.loading) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center text-slate-600">Loading...</div>;
  }

  if (publicDnRoute) {
    return (
      <>
        <ApiStatusBanner
          online={apiHealth.online}
          checking={apiHealth.checking}
          lastCheckedAt={apiHealth.lastCheckedAt}
          lastError={apiHealth.lastError}
          lastLatencyMs={apiHealth.lastLatencyMs}
          onRetry={apiHealth.checkNow}
        />
        <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">Memuat halaman DN publik...</div>}>
          <TabSupplierPortal
            apiFetch={publicApiFetch}
            ensureXlsx={null}
            formatDateID={publicFormatDateID}
            formatNumber0={publicFormatNumber0}
            publicMode
            publicView={publicDnRoute.mode}
            publicDnNumber={publicDnRoute.dnNumber}
          />
        </Suspense>
      </>
    );
  }

  if (publicTruckRequestToken) {
    return (
      <>
        <ApiStatusBanner
          online={apiHealth.online}
          checking={apiHealth.checking}
          lastCheckedAt={apiHealth.lastCheckedAt}
          lastError={apiHealth.lastError}
          lastLatencyMs={apiHealth.lastLatencyMs}
          onRetry={apiHealth.checkNow}
        />
        <Suspense fallback={<div className="min-h-screen bg-slate-50 p-6 text-sm text-slate-500">Memuat form data armada...</div>}>
          <PublicTruckRequestPage token={publicTruckRequestToken} apiFetch={publicApiFetch} />
        </Suspense>
      </>
    );
  }

  if (publicIdentificationLabelCode) {
    return (
      <Suspense fallback={<div className="identification-label-public-state">Memuat label...</div>}>
        <PublicIdentificationLabelPage code={publicIdentificationLabelCode} apiFetch={publicApiFetch} />
      </Suspense>
    );
  }

  return (
    <>
      <ApiStatusBanner
        online={apiHealth.online}
        checking={apiHealth.checking}
        lastCheckedAt={apiHealth.lastCheckedAt}
        lastError={apiHealth.lastError}
        lastLatencyMs={apiHealth.lastLatencyMs}
        onRetry={apiHealth.checkNow}
      />
      {auth.token
        ? <Dashboard onLogout={handleLogout} token={auth.token} user={auth.user} />
        : <LoginPage onLogin={handleLogin} notice={authNotice} />}
    </>
  );
};

export default MainApp;


