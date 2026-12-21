import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Key, Mail, RefreshCw, Save } from 'lucide-react';

const TabSettings = ({ apiFetch, user, aiConfigured, aiStatusLoading, refreshAiConfigStatus }) => {
  const isAdmin = user?.role === 'admin';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordStatus, setPasswordStatus] = useState('');
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState('');
  const [modelOptions, setModelOptions] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [emailSettings, setEmailSettings] = useState({
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    smtpFrom: '',
    smtpSecure: false,
  });
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailVerifying, setEmailVerifying] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [emailStatus, setEmailStatus] = useState('');
  const [showSmtpPass, setShowSmtpPass] = useState(false);

  const loadSettings = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    setStatusMessage('');
    try {
      const data = await apiFetch('/api/settings/ai');
      setGeminiApiKey(data?.geminiApiKey || '');
      setGeminiModel(data?.geminiModel || '');
    } catch (err) {
      setError(err.message || 'Gagal memuat pengaturan AI.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isAdmin]);

  const loadModels = useCallback(async () => {
    if (!isAdmin) return;
    setModelsLoading(true);
    setModelsError('');
    try {
      const data = await apiFetch('/api/settings/ai/models');
      const models = Array.isArray(data?.models) ? data.models : [];
      setModelOptions(models);
      if (data?.notice) setModelsError(data.notice);
      if (data?.latestModel && geminiModel && geminiModel !== data.latestModel) {
        setStatusMessage(`Model terbaru tersedia: ${data.latestModel}.`);
      }
    } catch (err) {
      setModelOptions([]);
      setModelsError(err.message || 'Gagal memuat daftar model AI.');
    } finally {
      setModelsLoading(false);
    }
  }, [apiFetch, geminiModel, isAdmin]);

  const loadEmailSettings = useCallback(async () => {
    if (!isAdmin) return;
    setEmailLoading(true);
    setEmailError('');
    setEmailStatus('');
    try {
      const data = await apiFetch('/api/settings/email');
      setEmailSettings({
        smtpHost: data?.smtpHost || '',
        smtpPort: data?.smtpPort || '587',
        smtpUser: data?.smtpUser || '',
        smtpPass: data?.smtpPass || '',
        smtpFrom: data?.smtpFrom || '',
        smtpSecure: Boolean(data?.smtpSecure),
      });
    } catch (err) {
      setEmailError(err.message || 'Gagal memuat pengaturan email.');
    } finally {
      setEmailLoading(false);
    }
  }, [apiFetch, isAdmin]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  useEffect(() => {
    loadEmailSettings();
  }, [loadEmailSettings]);

  const modelDropdownOptions = useMemo(() => {
    const list = Array.isArray(modelOptions) ? [...modelOptions] : [];
    if (geminiModel && !list.find((model) => model.name === geminiModel)) {
      list.unshift({
        name: geminiModel,
        displayName: `${geminiModel} (manual)`,
        description: '',
      });
    }
    return list;
  }, [geminiModel, modelOptions]);

  const handleSave = async (event) => {
    event.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setError('');
    setStatusMessage('');
    try {
      await apiFetch('/api/settings/ai', {
        method: 'PUT',
        body: JSON.stringify({ geminiApiKey, geminiModel }),
      });
      setStatusMessage('API Key berhasil disimpan.');
      if (refreshAiConfigStatus) {
        await refreshAiConfigStatus();
      }
    } catch (err) {
      setError(err.message || 'Gagal menyimpan API Key.');
    } finally {
      setSaving(false);
    }
  };

  const handleRefreshStatus = async () => {
    setStatusMessage('');
    if (refreshAiConfigStatus) {
      const configured = await refreshAiConfigStatus();
      setStatusMessage(configured ? 'Status AI: Aktif.' : 'Status AI: Belum dikonfigurasi.');
    }
  };

  const handleSaveEmailSettings = async (event) => {
    event.preventDefault();
    if (!isAdmin) return;
    setEmailSaving(true);
    setEmailError('');
    setEmailStatus('');
    try {
      const data = await apiFetch('/api/settings/email', {
        method: 'PUT',
        body: JSON.stringify(emailSettings),
      });
      setEmailSettings({
        smtpHost: data?.smtpHost || '',
        smtpPort: data?.smtpPort || '587',
        smtpUser: data?.smtpUser || '',
        smtpPass: data?.smtpPass || '',
        smtpFrom: data?.smtpFrom || '',
        smtpSecure: Boolean(data?.smtpSecure),
      });
      setEmailStatus('Pengaturan email pengirim berhasil disimpan.');
    } catch (err) {
      setEmailError(err.message || 'Gagal menyimpan pengaturan email.');
    } finally {
      setEmailSaving(false);
    }
  };

  const handleVerifyEmailSettings = async () => {
    setEmailVerifying(true);
    setEmailError('');
    setEmailStatus('');
    try {
      await apiFetch('/api/settings/email/verify', { method: 'POST' });
      setEmailStatus('Koneksi dan login SMTP berhasil.');
    } catch (err) {
      setEmailError(err.message || 'Uji SMTP gagal.');
    } finally {
      setEmailVerifying(false);
    }
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordStatus('');
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Lengkapi password lama, password baru, dan konfirmasi password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi password baru tidak sama.');
      return;
    }
    setPasswordSaving(true);
    try {
      const result = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordStatus(result?.message || 'Password berhasil diubah.');
    } catch (err) {
      setPasswordError(err.message || 'Gagal mengubah password.');
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Key size={16} /> Ubah Password
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Ganti password akun Anda sendiri. Password baru minimal 6 karakter.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswordFields((prev) => !prev)}
            className="px-3 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
            title={showPasswordFields ? 'Sembunyikan password' : 'Tampilkan password'}
          >
            {showPasswordFields ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <form onSubmit={handleChangePassword} className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Password Lama</label>
            <input
              type={showPasswordFields ? 'text' : 'password'}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={passwordSaving}
              placeholder="Masukkan password lama"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Password Baru</label>
            <input
              type={showPasswordFields ? 'text' : 'password'}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={passwordSaving}
              placeholder="Masukkan password baru"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Konfirmasi Password</label>
            <input
              type={showPasswordFields ? 'text' : 'password'}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={passwordSaving}
              placeholder="Ulangi password baru"
            />
          </div>

          {passwordError && (
            <div className="md:col-span-3 rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-xs text-red-600">
              {passwordError}
            </div>
          )}

          {passwordStatus && (
            <div className="md:col-span-3 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2 text-xs text-emerald-700">
              {passwordStatus}
            </div>
          )}

          <div className="md:col-span-3 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={passwordSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save size={16} />
              {passwordSaving ? 'Menyimpan...' : 'Ubah Password'}
            </button>
          </div>
        </form>
      </div>

      {isAdmin && (
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Mail size={16} /> Pengaturan Email Pengirim
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Dipakai untuk Kirim PDF, Reminder Inbound, DN, dan notifikasi email sistem.
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs ${emailSettings.smtpHost ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
            {emailSettings.smtpHost ? 'SMTP Terisi' : 'Belum Diisi'}
          </span>
        </div>

        <form onSubmit={handleSaveEmailSettings} className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">SMTP Host</label>
            <input
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={emailSettings.smtpHost}
              onChange={(e) => setEmailSettings((prev) => ({ ...prev, smtpHost: e.target.value }))}
              disabled={emailLoading || emailSaving}
              placeholder="smtp.domain.com"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Port</label>
            <input
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={emailSettings.smtpPort}
              onChange={(e) => setEmailSettings((prev) => ({ ...prev, smtpPort: e.target.value }))}
              disabled={emailLoading || emailSaving}
              placeholder="587"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">SMTP User</label>
            <input
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={emailSettings.smtpUser}
              onChange={(e) => setEmailSettings((prev) => ({ ...prev, smtpUser: e.target.value }))}
              disabled={emailLoading || emailSaving}
              placeholder="user@email.com"
            />
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={emailSettings.smtpSecure}
                onChange={(e) => setEmailSettings((prev) => ({ ...prev, smtpSecure: e.target.checked }))}
                disabled={emailLoading || emailSaving}
              />
              Secure
            </label>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">SMTP Password</label>
            <div className="flex items-center gap-2">
              <input
                type={showSmtpPass ? 'text' : 'password'}
                className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={emailSettings.smtpPass}
                onChange={(e) => setEmailSettings((prev) => ({ ...prev, smtpPass: e.target.value }))}
                disabled={emailLoading || emailSaving}
                placeholder="Password / app password"
              />
              <button
                type="button"
                onClick={() => setShowSmtpPass((prev) => !prev)}
                className="px-3 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
                title={showSmtpPass ? 'Sembunyikan' : 'Lihat'}
              >
                {showSmtpPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Email From</label>
            <input
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              value={emailSettings.smtpFrom}
              onChange={(e) => setEmailSettings((prev) => ({ ...prev, smtpFrom: e.target.value }))}
              disabled={emailLoading || emailSaving}
              placeholder="no-reply@domain.com"
            />
          </div>

          {emailError && (
            <div className="lg:col-span-6 rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-xs text-red-600">
              {emailError}
            </div>
          )}
          {emailStatus && (
            <div className="lg:col-span-6 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2 text-xs text-emerald-700">
              {emailStatus}
            </div>
          )}

          <div className="lg:col-span-6 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={emailLoading || emailSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save size={16} />
              {emailSaving ? 'Menyimpan...' : 'Simpan Email'}
            </button>
            <button
              type="button"
              onClick={handleVerifyEmailSettings}
              disabled={emailLoading || emailSaving || emailVerifying}
              title="Uji koneksi dan login dengan pengaturan tersimpan"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Mail size={16} />
              {emailVerifying ? 'Menguji SMTP...' : 'Uji SMTP'}
            </button>
            <button
              type="button"
              onClick={loadEmailSettings}
              disabled={emailLoading || emailSaving}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={16} />
              {emailLoading ? 'Memuat...' : 'Muat Ulang'}
            </button>
          </div>
        </form>
      </div>
      )}

      {isAdmin && (
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <Key size={16} /> Pengaturan AI
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Simpan API Key Gemini hanya sekali. Hanya Super Admin yang bisa mengubahnya.
            </div>
          </div>
          <div className="text-xs">
            <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
              aiStatusLoading ? 'bg-slate-100 text-slate-500' : (aiConfigured ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')
            }`}
            >
              {aiStatusLoading ? 'Memeriksa...' : (aiConfigured ? 'AI Aktif' : 'Belum Diisi')}
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Gemini API Key</label>
            <div className="flex items-center gap-2">
              <input
                type={showKey ? 'text' : 'password'}
                className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="Tempel API Key Gemini di sini"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                disabled={loading || saving}
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="px-3 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
                title={showKey ? 'Sembunyikan' : 'Lihat'}
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <div className="text-[11px] text-slate-500 mt-2">
              Kunci ini disimpan aman di database dan tidak tampil di modal AI untuk user biasa.
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase">Pilih Model AI</label>
            <div className="flex items-center gap-2">
              <select
                className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                disabled={loading || saving || modelsLoading}
              >
                {!modelDropdownOptions.length && (
                  <option value="">Muat daftar model terlebih dulu</option>
                )}
                {modelDropdownOptions.map((model) => (
                  <option key={model.name} value={model.name}>
                    {model.displayName || model.name}{model.recommended ? ' (terbaru)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={loadModels}
                disabled={modelsLoading || saving}
                className="px-3 py-2 border rounded-lg text-slate-600 hover:bg-slate-50"
                title="Cek update model Gemini"
              >
                <RefreshCw size={16} />
              </button>
            </div>
            <div className="text-[11px] text-slate-500 mt-2">
              Klik refresh untuk cek update model Gemini. Jika API key belum aktif, sistem memakai daftar rekomendasi bawaan.
            </div>
            {modelsError && (
              <div className="mt-2 text-[11px] text-rose-600">{modelsError}</div>
            )}
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-xs text-red-600">
              {error}
            </div>
          )}

          {statusMessage && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2 text-xs text-emerald-700">
              {statusMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save size={16} />
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
            <button
              type="button"
              onClick={loadSettings}
              disabled={loading || saving}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={16} />
              {loading ? 'Memuat...' : 'Muat Ulang'}
            </button>
            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw size={16} />
              Cek Status AI
            </button>
          </div>
        </form>
      </div>
      )}
    </div>
  );
};

export default TabSettings;
