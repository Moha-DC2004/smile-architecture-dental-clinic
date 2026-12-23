import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import type {
  BlockedDate,
  BusinessSettings,
  ContactMessageRecord,
  GalleryImage,
  NotificationLogRecord,
  ServiceItem,
  StaffMember,
  TestimonialItem,
  WorkingHour,
} from '../../types.ts';
import { authFetch } from '../../lib/firebase.ts';
import { formatInr } from '../../lib/format.ts';
import SafeImage from '../SafeImage.tsx';

// Resize uploaded image to clean JPEG data URL <= ~900KB for persistent PostgreSQL storage
export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Please choose a JPEG, PNG, or WebP image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 2_000_000) {
          reject(new Error('Image is still too large after compression. Please use a smaller image.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// ---------- SERVICES PANEL ----------
export function ServicesAdminPanel({
  services,
  onRefresh,
  notify,
}: {
  services: ServiceItem[];
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const emptyForm = {
    name: '',
    category: 'Orthodontics',
    description: '',
    priceInr: '',
    priceLabel: 'Price on consultation',
    durationMinutes: 30,
    imageUrl: '',
    isFeatured: false,
    isActive: true,
    displayOrder: 0,
  };
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (svc: ServiceItem) => {
    setEditingId(svc.id);
    setForm({
      name: svc.name,
      category: svc.category,
      description: svc.description,
      priceInr: svc.priceInr !== null ? String(svc.priceInr) : '',
      priceLabel: svc.priceLabel || 'Price on consultation',
      durationMinutes: svc.durationMinutes,
      imageUrl: svc.imageUrl || '',
      isFeatured: svc.isFeatured,
      isActive: svc.isActive,
      displayOrder: svc.displayOrder,
    });
    setShowForm(true);
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      notify('Image prepared for upload.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', true);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        ...form,
        priceInr: form.priceInr.trim() === '' ? null : Number(form.priceInr),
        durationMinutes: Number(form.durationMinutes),
        displayOrder: Number(form.displayOrder),
      };
      const res = await authFetch(
        editingId ? `/api/admin/services/${editingId}` : '/api/admin/services',
        {
          method: editingId ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save service.');
      notify(editingId ? 'Service updated.' : 'Service created.');
      setShowForm(false);
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error saving service.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/admin/services/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed.');
      notify(data.message || 'Service removed.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-3xl text-[#1C2120]">Services &amp; Pricing</h2>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Service
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-[#E5E0D6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <p className="font-medium text-sm text-[#1C2120]">
              {editingId ? 'Edit Service' : 'New Service'}
            </p>
            <button type="button" onClick={() => setShowForm(false)} className="text-[#767E79] cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              required
              placeholder="Service name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]"
            />
            <input
              required
              placeholder="Category (e.g., Orthodontics)"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]"
            />
            <input
              type="number"
              min={0}
              placeholder="Price in INR (leave blank for consultation)"
              value={form.priceInr}
              onChange={(e) => setForm({ ...form, priceInr: e.target.value })}
              className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2] tabular-nums"
            />
            <input
              type="number"
              min={15}
              max={240}
              step={5}
              required
              placeholder="Duration (minutes)"
              value={form.durationMinutes}
              onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
              className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2] tabular-nums"
            />
          </div>
          <textarea
            required
            rows={3}
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]"
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              placeholder="Image URL (or upload file)"
              value={form.imageUrl.startsWith('data:') ? '(Uploaded image ready)' : form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#D4CEC2] bg-white hover:border-[#1C2120] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFile} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#1C2120]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
              />
              Featured on Home
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Active / Bookable
            </label>
          </div>
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-xs font-medium bg-[#1F4A42] text-white hover:bg-[#173A33] cursor-pointer"
            >
              {busy ? 'Saving...' : 'Save Service'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs text-[#58605C] border border-[#E5E0D6] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#E5E0D6] overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-[#E5E0D6] bg-[#FAF9F6] text-xs text-[#767E79]">
            <tr>
              <th className="py-3 px-4 font-medium">Service</th>
              <th className="py-3 px-4 font-medium">Category</th>
              <th className="py-3 px-4 font-medium text-right">Duration</th>
              <th className="py-3 px-4 font-medium text-right">Price</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E0D6]">
            {services.map((svc) => (
              <tr key={svc.id} className="hover:bg-[#FAF9F6]">
                <td className="py-3 px-4 font-medium text-[#1C2120]">{svc.name}</td>
                <td className="py-3 px-4 text-[#58605C]">{svc.category}</td>
                <td className="py-3 px-4 text-right tabular-nums text-[#58605C]">{svc.durationMinutes} min</td>
                <td className="py-3 px-4 text-right tabular-nums text-[#1C2120]">
                  {formatInr(svc.priceInr, svc.priceLabel)}
                </td>
                <td className="py-3 px-4 text-xs text-[#58605C]">
                  {svc.isActive ? 'Active' : 'Hidden'}
                  {svc.isFeatured ? ' · Featured' : ''}
                </td>
                <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEdit(svc)}
                    className="text-xs font-medium text-[#1F4A42] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(svc.id)}
                    className="text-xs font-medium text-red-800 hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- STAFF PANEL ----------
export function StaffAdminPanel({
  staff,
  onRefresh,
  notify,
}: {
  staff: StaffMember[];
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const empty = { name: '', title: '', specialty: '', bio: '', experience: '', isActive: true, displayOrder: 0 };
  const [form, setForm] = useState(empty);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch(
        editingId ? `/api/admin/staff/${editingId}` : '/api/admin/staff',
        { method: editingId ? 'PUT' : 'POST', body: JSON.stringify(form) },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save clinician.');
      notify(editingId ? 'Clinician updated.' : 'Clinician added.');
      setShowForm(false);
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', true);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/admin/staff/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed.');
      notify('Clinician removed.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-3xl text-[#1C2120]">Clinicians &amp; Staff</h2>
        <button
          type="button"
          onClick={() => {
            setEditingId(null);
            setForm(empty);
            setShowForm(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Clinician
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-[#E5E0D6] p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
            <input required placeholder="Title / Credentials" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
            <input required placeholder="Specialty" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
            <input placeholder="Experience" value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          </div>
          <textarea required rows={3} placeholder="Short bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            Active for booking
          </label>
          <div className="flex gap-3">
            <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer">Save</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-[#E5E0D6] cursor-pointer">Cancel</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {staff.map((st) => (
          <div key={st.id} className="bg-white border border-[#E5E0D6] p-6 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-2xl text-[#1C2120]">{st.name}</p>
                <p className="text-xs text-[#767E79]">{st.title}</p>
              </div>
              <div className="space-x-3 text-xs shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(st.id);
                    setForm({ name: st.name, title: st.title, specialty: st.specialty, bio: st.bio, experience: st.experience, isActive: st.isActive, displayOrder: st.displayOrder });
                    setShowForm(true);
                  }}
                  className="text-[#1F4A42] hover:underline cursor-pointer"
                >
                  Edit
                </button>
                <button type="button" onClick={() => handleDelete(st.id)} className="text-red-800 hover:underline cursor-pointer">
                  Remove
                </button>
              </div>
            </div>
            <p className="text-xs text-[#1F4A42]">{st.specialty}</p>
            <p className="text-xs text-[#58605C] leading-relaxed">{st.bio}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- HOURS & BLOCKED DATES PANEL ----------
export function ScheduleAdminPanel({
  workingHours,
  blockedDates,
  onRefresh,
  notify,
}: {
  workingHours: WorkingHour[];
  blockedDates: BlockedDate[];
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [hours, setHours] = useState<WorkingHour[]>(workingHours);
  const [newBlockDate, setNewBlockDate] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('');

  const updateHour = (idx: number, patch: Partial<WorkingHour>) => {
    setHours((prev) => prev.map((h, i) => (i === idx ? { ...h, ...patch } : h)));
  };

  const saveHours = async () => {
    try {
      const res = await authFetch('/api/admin/working-hours', {
        method: 'PUT',
        body: JSON.stringify({ hours }),
      });
      if (!res.ok) throw new Error('Failed to save hours.');
      notify('Working hours updated.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', true);
    }
  };

  const addBlocked = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/blocked-dates', {
        method: 'POST',
        body: JSON.stringify({ date: newBlockDate, reason: newBlockReason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to block date.');
      setNewBlockDate('');
      setNewBlockReason('');
      notify('Date blocked.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to block date.', true);
    }
  };

  const removeBlocked = async (id: number) => {
    try {
      await authFetch(`/api/admin/blocked-dates/${id}`, { method: 'DELETE' });
      notify('Date unblocked.');
      onRefresh();
    } catch {
      notify('Failed to remove blocked date.', true);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-3xl text-[#1C2120]">Working Hours</h2>
          <button
            type="button"
            onClick={saveHours}
            className="px-5 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer"
          >
            Save Hours
          </button>
        </div>

        <div className="bg-white border border-[#E5E0D6] divide-y divide-[#E5E0D6]">
          {hours.map((h, idx) => (
            <div key={h.dayOfWeek} className="p-4 flex flex-wrap items-center gap-4 text-xs">
              <div className="w-28 font-medium text-[#1C2120]">{h.dayName}</div>
              <label className="inline-flex items-center gap-1.5 text-[#58605C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={h.isClosed}
                  onChange={(e) => updateHour(idx, { isClosed: e.target.checked })}
                />
                Closed
              </label>
              {!h.isClosed && (
                <>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span className="text-[#767E79]">AM</span>
                    <input type="time" value={h.morningStart} onChange={(e) => updateHour(idx, { morningStart: e.target.value })} className="border border-[#D4CEC2] px-2 py-1 bg-[#FAF9F6]" />
                    <span>–</span>
                    <input type="time" value={h.morningEnd} onChange={(e) => updateHour(idx, { morningEnd: e.target.value })} className="border border-[#D4CEC2] px-2 py-1 bg-[#FAF9F6]" />
                  </div>
                  <div className="flex items-center gap-1.5 tabular-nums">
                    <span className="text-[#767E79]">PM</span>
                    <input type="time" value={h.eveningStart} onChange={(e) => updateHour(idx, { eveningStart: e.target.value })} className="border border-[#D4CEC2] px-2 py-1 bg-[#FAF9F6]" />
                    <span>–</span>
                    <input type="time" value={h.eveningEnd} onChange={(e) => updateHour(idx, { eveningEnd: e.target.value })} className="border border-[#D4CEC2] px-2 py-1 bg-[#FAF9F6]" />
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="font-display text-2xl text-[#1C2120]">Blocked Dates &amp; Holidays</h3>
        <form onSubmit={addBlocked} className="bg-white border border-[#E5E0D6] p-5 flex flex-wrap gap-3">
          <input type="date" required value={newBlockDate} onChange={(e) => setNewBlockDate(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          <input required placeholder="Holiday / reason" value={newBlockReason} onChange={(e) => setNewBlockReason(e.target.value)} className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer">Block Date</button>
        </form>

        <div className="bg-white border border-[#E5E0D6] divide-y divide-[#E5E0D6]">
          {blockedDates.length === 0 ? (
            <p className="p-5 text-xs text-[#767E79]">No blocked dates configured.</p>
          ) : (
            blockedDates.map((b) => (
              <div key={b.id} className="px-5 py-3 flex items-center justify-between text-sm">
                <div>
                  <span className="font-mono text-xs text-[#1C2120] mr-3 tabular-nums">{b.date}</span>
                  <span className="text-[#58605C]">{b.reason}</span>
                </div>
                <button type="button" onClick={() => removeBlocked(b.id)} className="text-red-800 hover:underline text-xs cursor-pointer">
                  Unblock
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- GALLERY PANEL ----------
export function GalleryAdminPanel({
  images,
  onRefresh,
  notify,
}: {
  images: GalleryImage[];
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [form, setForm] = useState({
    title: '',
    category: 'Clinic Interiors',
    imageUrl: '',
    caption: '',
    isPlaceholder: false,
    displayOrder: 0,
  });

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setForm((prev) => ({ ...prev, imageUrl: dataUrl, isPlaceholder: false }));
      notify('Photo ready to save.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', true);
    }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.imageUrl) {
      notify('Please upload a photo or paste an image URL.', true);
      return;
    }
    try {
      const res = await authFetch('/api/admin/gallery', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add photo.');
      setForm({ title: '', category: 'Clinic Interiors', imageUrl: '', caption: '', isPlaceholder: false, displayOrder: 0 });
      notify('Photograph added to gallery.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Error adding photo.', true);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await authFetch(`/api/admin/gallery/${id}`, { method: 'DELETE' });
      notify('Photograph deleted.');
      onRefresh();
    } catch {
      notify('Delete failed.', true);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl text-[#1C2120]">Gallery Photographs</h2>

      <form onSubmit={handleAdd} className="bg-white border border-[#E5E0D6] p-6 space-y-4">
        <p className="text-xs font-medium text-[#58605C]">Upload authentic clinic photos (JPEG, PNG, WebP) or enter an image URL.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          <input required placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            placeholder="Image URL"
            value={form.imageUrl.startsWith('data:') ? '(Compressed image uploaded)' : form.imageUrl}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            className="flex-1 min-w-[200px] px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]"
          />
          <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#D4CEC2] bg-white hover:border-[#1C2120] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload Photo
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleFile} />
          </label>
        </div>
        <input placeholder="Caption (optional)" value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
        <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer">Add to Gallery</button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {images.map((img) => (
          <div key={img.id} className="bg-white border border-[#E5E0D6] overflow-hidden flex flex-col">
            <SafeImage src={img.imageUrl} alt={img.title} className="h-44 w-full" fallbackTitle={img.title} />
            <div className="p-4 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#1C2120] truncate">{img.title}</p>
                <p className="text-xs text-[#767E79]">
                  {img.category}
                  {img.isPlaceholder ? ' · Placeholder' : ''}
                </p>
              </div>
              <button type="button" onClick={() => handleDelete(img.id)} className="text-red-800 p-1 cursor-pointer" aria-label={`Delete ${img.title}`}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- TESTIMONIALS PANEL ----------
export function TestimonialsAdminPanel({
  items,
  onRefresh,
  notify,
}: {
  items: TestimonialItem[];
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [form, setForm] = useState({
    authorName: '',
    treatment: '',
    rating: 5,
    quote: '',
    source: 'Verified Google Review',
    isPlaceholder: false,
    isVisible: true,
    displayOrder: 0,
  });

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/testimonials', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error('Failed to add testimonial.');
      setForm({ authorName: '', treatment: '', rating: 5, quote: '', source: 'Verified Google Review', isPlaceholder: false, isVisible: true, displayOrder: 0 });
      notify('Testimonial saved.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', true);
    }
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/admin/testimonials/${id}`, { method: 'DELETE' });
    notify('Testimonial deleted.');
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl text-[#1C2120]">Patient Reviews</h2>
      <form onSubmit={handleAdd} className="bg-white border border-[#E5E0D6] p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <input required placeholder="Patient name" value={form.authorName} onChange={(e) => setForm({ ...form, authorName: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          <input required placeholder="Treatment" value={form.treatment} onChange={(e) => setForm({ ...form, treatment: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
          <input placeholder="Source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
        </div>
        <textarea required rows={3} placeholder="Verified review quote" value={form.quote} onChange={(e) => setForm({ ...form, quote: e.target.value })} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
        <button type="submit" className="px-5 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer">Add Review</button>
      </form>

      <div className="space-y-3">
        {items.map((t) => (
          <div key={t.id} className="bg-white border border-[#E5E0D6] p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm text-[#1C2120]">&ldquo;{t.quote}&rdquo;</p>
              <p className="text-xs text-[#767E79]">
                {t.authorName} · {t.treatment} · {t.source}
                {t.isPlaceholder ? ' · Placeholder' : ''}
              </p>
            </div>
            <button type="button" onClick={() => handleDelete(t.id)} className="text-xs text-red-800 hover:underline shrink-0 cursor-pointer">Delete</button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- BUSINESS SETTINGS PANEL ----------
export function SettingsAdminPanel({
  settings,
  onRefresh,
  notify,
}: {
  settings: BusinessSettings;
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [form, setForm] = useState<BusinessSettings>(settings);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      notify('Clinic information saved.');
      onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', true);
    } finally {
      setSaving(false);
    }
  };

  const field = (label: string, key: keyof BusinessSettings, type = 'text') => (
    <div>
      <label className="block text-xs text-[#767E79] mb-1">{label}</label>
      <input
        type={type}
        value={String(form[key] ?? '')}
        onChange={(e) =>
          setForm({
            ...form,
            [key]: type === 'number' ? Number(e.target.value) : e.target.value,
          })
        }
        className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]"
      />
    </div>
  );

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-3xl text-[#1C2120]">Clinic Profile</h2>
        <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-medium bg-[#1F4A42] text-white cursor-pointer">
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      <div className="bg-white border border-[#E5E0D6] p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {field('Business Name', 'name')}
        {field('Category', 'category')}
        <div className="sm:col-span-2">{field('Tagline', 'tagline')}</div>
        <div className="sm:col-span-2">{field('Street Address', 'address')}</div>
        {field('Landmark', 'landmark')}
        {field('City', 'city')}
        {field('State', 'state')}
        {field('Postal Code', 'postalCode')}
        {field('Mobile Phone', 'phoneMobile')}
        {field('Landline', 'phoneLandline')}
        {field('Emergency Phone', 'phoneEmergency')}
        {field('WhatsApp Number (digits w/ country code)', 'whatsappNumber')}
        {field('Email Address', 'email', 'email')}
        {field('Google Maps Link', 'googleMapsUrl')}
        {field('Latitude', 'latitude')}
        {field('Longitude', 'longitude')}
        {field('Cancellation Notice (hours)', 'cancellationNoticeHours', 'number')}
        {field('Booking Advance Limit (days)', 'bookingAdvanceDays', 'number')}
        {field('Slot Interval (minutes)', 'slotIntervalMinutes', 'number')}
        <div className="sm:col-span-2">
          <label className="block text-xs text-[#767E79] mb-1">Description</label>
          <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs text-[#767E79] mb-1">About Story</label>
          <textarea rows={4} value={form.aboutStory} onChange={(e) => setForm({ ...form, aboutStory: e.target.value })} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D4CEC2]" />
        </div>
      </div>
    </form>
  );
}

// ---------- MESSAGES & NOTIFICATIONS ----------
export function MessagesAdminPanel({
  messages,
  onRefresh,
  notify,
}: {
  messages: ContactMessageRecord[];
  onRefresh: () => void;
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const toggleRead = async (m: ContactMessageRecord) => {
    await authFetch(`/api/admin/messages/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isRead: !m.isRead }),
    });
    onRefresh();
  };

  const remove = async (id: number) => {
    await authFetch(`/api/admin/messages/${id}`, { method: 'DELETE' });
    notify('Message deleted.');
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl text-[#1C2120]">Contact Inquiries</h2>
      {messages.length === 0 ? (
        <div className="bg-white border border-[#E5E0D6] p-8 text-sm text-[#767E79]">
          No inquiries submitted yet.
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div key={m.id} className="bg-white border border-[#E5E0D6] p-5 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-[#1C2120]">
                    {m.subject} {!m.isRead && <span className="text-xs text-[#1F4A42] ml-2">Unread</span>}
                  </p>
                  <p className="text-xs text-[#767E79]">
                    {m.name} · {m.email} {m.phone ? `· ${m.phone}` : ''}
                  </p>
                </div>
                <div className="space-x-3 text-xs">
                  <button type="button" onClick={() => toggleRead(m)} className="text-[#1F4A42] hover:underline cursor-pointer">
                    Mark {m.isRead ? 'Unread' : 'Read'}
                  </button>
                  <button type="button" onClick={() => remove(m.id)} className="text-red-800 hover:underline cursor-pointer">
                    Delete
                  </button>
                </div>
              </div>
              <p className="text-sm text-[#58605C] leading-relaxed">{m.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotificationsAdminPanel({
  logs,
  providerStatus,
  notify,
}: {
  logs: NotificationLogRecord[];
  providerStatus: {
    emailConfigured: boolean;
    whatsappConfigured: boolean;
    supabaseConfigured: boolean;
    supabaseKeyMode: string;
    supabaseProjectHost: string | null;
  };
  notify: (msg: string, isErr?: boolean) => void;
}) {
  const [testing, setTesting] = useState(false);

  const handleTestSupabase = async () => {
    setTesting(true);
    try {
      const res = await authFetch('/api/admin/supabase/test', { method: 'POST' });
      const data = await res.json();
      notify(data.detail || (res.ok ? 'Supabase connected.' : 'Supabase check failed.'), !res.ok);
    } catch {
      notify('Unable to reach server to test Supabase.', true);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-3xl text-[#1C2120]">Integrations &amp; Sync Log</h2>
      <div className="bg-white border border-[#E5E0D6] p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
        <div>
          <p className="font-medium text-[#1C2120]">Email (Resend API)</p>
          <p className="text-[#58605C] mt-1">
            {providerStatus.emailConfigured
              ? 'Configured and ready for automated delivery.'
              : 'Not configured — add RESEND_API_KEY and EMAIL_FROM in environment secrets.'}
          </p>
        </div>
        <div>
          <p className="font-medium text-[#1C2120]">WhatsApp Business Cloud API</p>
          <p className="text-[#58605C] mt-1">
            {providerStatus.whatsappConfigured
              ? 'Configured and ready for automated delivery.'
              : 'Not configured — add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID.'}
          </p>
        </div>
        <div className="space-y-2">
          <p className="font-medium text-[#1C2120]">Supabase Booking Sync</p>
          <p className="text-[#58605C]">
            {providerStatus.supabaseConfigured
              ? `Connected (${providerStatus.supabaseProjectHost || 'configured'} · ${providerStatus.supabaseKeyMode.replace('_', ' ')} key).`
              : 'Not configured — set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Settings → Secrets.'}
          </p>
          <button
            type="button"
            disabled={testing}
            onClick={handleTestSupabase}
            className="px-3 py-1.5 text-[11px] font-medium border border-[#D4CEC2] hover:border-[#1C2120] cursor-pointer disabled:opacity-50"
          >
            {testing ? 'Checking...' : 'Test Supabase Connection'}
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E5E0D6] overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="border-b border-[#E5E0D6] bg-[#FAF9F6] text-[#767E79]">
            <tr>
              <th className="py-3 px-4 font-medium">Booking</th>
              <th className="py-3 px-4 font-medium">Channel</th>
              <th className="py-3 px-4 font-medium">Event</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E0D6]">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 px-4 text-[#767E79]">No notification attempts recorded yet.</td>
              </tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums">{l.bookingCode}</td>
                  <td className="py-2.5 px-4 capitalize">{l.channel}</td>
                  <td className="py-2.5 px-4 capitalize">{l.event}</td>
                  <td className="py-2.5 px-4 capitalize font-medium">{l.status.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-[#58605C] max-w-sm truncate" title={l.detail}>{l.detail}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
