import { useEffect, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CalendarDays, Layers, LayoutGrid, Loader2, Pencil, Trash2, Users, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { projectMeetingsApi } from '../../api.js';
import { fmtDateFull, PALETTE_COLORS } from './model.js';

function ModalShell({ open, onClose, title, subtitle, icon: Icon, maxWidth = 'max-w-[520px]', children }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay forceMount asChild>
              <motion.div
                className="tw fixed inset-0 z-[1050] flex items-start justify-center bg-[var(--du-overlay)] p-3 backdrop-blur-[3px] sm:p-6 sm:pt-[6vh]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
              >
                <DialogPrimitive.Content forceMount asChild aria-describedby={undefined}>
                  <motion.div
                    className={cn(
                      'flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl bg-card text-du-text shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] ring-1 ring-black/5 outline-none dark:ring-white/10',
                      maxWidth,
                    )}
                    initial={{ opacity: 0, y: 20, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.97, transition: { duration: 0.14 } }}
                    transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  >
                    <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5">
                      {Icon && (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                          <Icon className="size-4.5" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <DialogPrimitive.Title className="truncate font-serif text-[20px] font-semibold leading-tight text-du-text">
                          {title}
                        </DialogPrimitive.Title>
                        {subtitle && <p className="truncate text-[12px] text-du-text-dim">{subtitle}</p>}
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="rounded-full" onClick={onClose} aria-label="Fermer">
                        <X className="size-5" />
                      </Button>
                    </div>
                    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
                  </motion.div>
                </DialogPrimitive.Content>
              </motion.div>
            </DialogPrimitive.Overlay>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

function ColorRow({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PALETTE_COLORS.map(c => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={`Couleur ${c}`}
          style={{ background: c, outline: value === c ? `2px solid ${c}` : 'none' }}
          className={cn(
            'size-6 rounded-full border-2 transition-transform hover:scale-110',
            value === c ? 'border-white ring-offset-2' : 'border-transparent',
          )}
        />
      ))}
      <input
        type="color"
        value={value || '#3b82f6'}
        onChange={e => onChange(e.target.value)}
        title="Couleur personnalisée"
        className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
      />
    </div>
  );
}

/* ── 1. Modal Créer / Modifier un programme ── */
export function ProgramDialog({
  open,
  onClose,
  program,
  defaultAxisId,
  axes,
  progStatuses,
  currency,
  planShort,
  progressMode,
  onSave,
}) {
  const [form, setForm] = useState({ code: '', name: '', description: '', budget: '', progress: '0', status: 'on_track', color: '#3b82f6', axis_id: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (program) {
      const manual = program.manual_progress ?? program.progress;
      setForm({
        code: program.code || '',
        name: program.name || '',
        description: program.description || '',
        budget: String(program.budget ?? ''),
        progress: String(manual ?? '0'),
        status: program.status || progStatuses[0]?.code || 'on_track',
        color: program.color || '#3b82f6',
        axis_id: String(program.axis_id || ''),
      });
    } else {
      setForm({
        code: '',
        name: '',
        description: '',
        budget: '',
        progress: '0',
        status: progStatuses[0]?.code || 'on_track',
        color: '#3b82f6',
        axis_id: defaultAxisId && defaultAxisId !== 'all' && defaultAxisId !== 'none' ? String(defaultAxisId) : '',
      });
    }
  }, [open, program, defaultAxisId, progStatuses]);

  const budgetGap = program && (program.projects_count || 0) > 0
    ? Math.round(((parseFloat(form.budget) || 0) - (Number(program.projects_budget) || 0)) * 100) / 100
    : 0;

  const submit = async e => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      setError('Le code et le nom du programme sont obligatoires.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        description: form.description.trim(),
        budget: parseFloat(form.budget) || 0,
        progress: parseInt(form.progress, 10) || 0,
        status: form.status,
        color: form.color,
        axis_id: form.axis_id || null,
      }, program);
      onClose();
    } catch (err) {
      setError(err.message || 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={() => !saving && onClose()}
      title={program ? `Modifier - ${program.code}` : 'Nouveau programme'}
      subtitle={`Portefeuille ${planShort}`}
      icon={LayoutGrid}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Code *</label>
            <input
              value={form.code}
              onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
              placeholder="P13"
              className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] font-bold text-du-text outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Nom du programme *</label>
            <input
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Intitulé du programme"
              className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Axe {planShort}</label>
          <select
            value={form.axis_id}
            onChange={e => setForm(f => ({ ...f, axis_id: e.target.value }))}
            className="h-9 w-full rounded-lg border border-border bg-du-field px-2.5 text-[13px] text-du-text outline-none focus:border-primary"
          >
            <option value="">- Sélectionner un axe -</option>
            {axes.map(a => <option key={a.id} value={a.id}>{a.code} - {a.label}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Description</label>
          <input
            value={form.description}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="Périmètre et objectifs stratégiques"
            className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Budget ({currency})</label>
            <input
              type="number"
              step="any"
              value={form.budget}
              onChange={e => setForm(f => ({ ...f, budget: e.target.value }))}
              placeholder="0.0"
              className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Avancement (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              disabled={progressMode === 'projects'}
              value={progressMode === 'projects' && program?.projects_progress != null ? String(program.projects_progress) : form.progress}
              onChange={e => setForm(f => ({ ...f, progress: e.target.value }))}
              className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Statut</label>
            <select
              value={form.status}
              onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
              className="h-9 w-full rounded-lg border border-border bg-du-field px-2.5 text-[13px] text-du-text outline-none focus:border-primary"
            >
              {progStatuses.map(s => <option key={s.code} value={s.code}>{s.label}</option>)}
            </select>
          </div>
        </div>

        {budgetGap !== 0 && (
          <p className="flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-600 dark:text-amber-400">
            <AlertTriangle className="size-4 shrink-0" />
            Écart budgétaire : programme {parseFloat(form.budget) || 0} vs projets {program.projects_budget} {currency} ({budgetGap > 0 ? '+' : ''}{budgetGap})
          </p>
        )}

        <div>
          <label className="mb-2 block text-[11.5px] font-semibold text-du-text-muted">Couleur</label>
          <ColorRow value={form.color} onChange={color => setForm(f => ({ ...f, color }))} />
        </div>

        {error && (
          <p role="alert" className="flex items-center gap-2 rounded-lg bg-du-danger/10 px-3 py-2 text-[12.5px] font-semibold text-du-danger">
            <AlertTriangle className="size-4 shrink-0" /> {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button type="submit" disabled={saving} style={{ background: form.color || '#06b6d4', color: '#fff' }}>
            {saving ? <Loader2 className="animate-spin" /> : (program ? 'Mettre à jour' : 'Créer le programme')}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ── 2. Modal Gérer les Axes NDT ── */
export function AxesDialog({ open, onClose, axes, planShort, onSaveAxe, onDeleteAxe }) {
  const [editAxe, setEditAxe] = useState(null);
  const [form, setForm] = useState({ code: '', label: '', color: '#3b82f6', position: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState({ axe: null, open: false });

  useEffect(() => {
    if (!open) return;
    setEditAxe(null);
    setForm({ code: '', label: '', color: '#3b82f6', position: String(axes.length + 1) });
    setError('');
  }, [open, axes.length]);

  const startEdit = axe => {
    setEditAxe(axe);
    setForm({ code: axe.code || '', label: axe.label || '', color: axe.color || '#3b82f6', position: String(axe.position ?? 0) });
    setError('');
  };

  const resetForm = () => {
    setEditAxe(null);
    setForm({ code: '', label: '', color: '#3b82f6', position: String(axes.length + 1) });
    setError('');
  };

  const submit = async e => {
    e.preventDefault();
    if (!form.code.trim() || !form.label.trim()) {
      setError('Le code et le libellé sont obligatoires.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSaveAxe(
        { code: form.code.trim(), label: form.label.trim(), color: form.color, position: parseInt(form.position, 10) || 0 },
        editAxe,
      );
      resetForm();
    } catch (err) {
      setError(err.message || 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalShell open={open} onClose={() => !saving && onClose()} title={`Axes ${planShort}`} subtitle="Créer, modifier ou réordonner les axes stratégiques" icon={Layers}>
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <div className="grid grid-cols-[90px_1fr] gap-3">
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Code *</label>
              <input
                value={form.code}
                onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                placeholder="A1"
                className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] font-bold text-du-text outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Libellé *</label>
              <input
                value={form.label}
                onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                placeholder="Intitulé de l'axe"
                className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_84px] gap-3">
            <div>
              <label className="mb-1.5 block text-[11.5px] font-semibold text-du-text-muted">Couleur</label>
              <ColorRow value={form.color} onChange={color => setForm(f => ({ ...f, color }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">Ordre</label>
              <input
                type="number"
                value={form.position}
                onChange={e => setForm(f => ({ ...f, position: e.target.value }))}
                className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-lg bg-du-danger/10 px-3 py-2 text-[12.5px] font-semibold text-du-danger">
              <AlertTriangle className="size-4 shrink-0" /> {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            {editAxe && (
              <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
                Annuler la modification
              </Button>
            )}
            <Button type="submit" size="sm" disabled={saving} style={{ background: form.color || '#3b82f6', color: '#fff' }}>
              {saving ? <Loader2 className="animate-spin" /> : (editAxe ? 'Mettre à jour l\'axe' : 'Ajouter l\'axe')}
            </Button>
          </div>
        </form>

        {axes.length > 0 && (
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-du-text-dim">Axes existants ({axes.length})</p>
            <div className="flex flex-col gap-1.5">
              {axes.map(ax => (
                <div key={ax.id} className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-du-surface2/40 px-3 py-2">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: ax.color || '#3b82f6' }} />
                  <span className="text-[11.5px] font-bold text-du-text-dim">{ax.code}</span>
                  <span className="flex-1 truncate text-[13px] font-semibold text-du-text">{ax.label}</span>
                  <Button type="button" variant="ghost" size="icon-sm" onClick={() => startEdit(ax)} aria-label={`Modifier ${ax.label}`}>
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setToDelete({ axe: ax, open: true })}
                    aria-label={`Supprimer ${ax.label}`}
                    className="hover:text-du-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={toDelete.open}
        onOpenChange={o => setToDelete(t => ({ ...t, open: o }))}
        title="Supprimer l'axe ?"
        confirmLabel="Supprimer"
        onConfirm={async () => {
          try {
            await onDeleteAxe(toDelete.axe);
          } catch (err) {
            setError(err.message || 'Suppression impossible');
          }
        }}
        description={
          <>
            Supprimer l'axe « <span className="font-semibold text-du-text">{toDelete.axe?.label}</span> » ? Un axe rattaché à des programmes ne peut pas être supprimé.
          </>
        }
      />
    </>
  );
}

/* ── 3. Modal Rendez-vous projet ── */
export function ProjectMeetingsDialog({ open, onClose, project, meetingTypes, perms }) {
  const defaultType = meetingTypes[0]?.code || 'Réunion';
  const emptyForm = { title: '', date: '', time: '', type: defaultType, participants: '', notes: '' };
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editItem, setEditItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState({ item: null, open: false });

  useEffect(() => {
    if (!open || !project) return;
    setForm({ title: '', date: '', time: '', type: defaultType, participants: '', notes: '' });
    setEditItem(null);
    setError('');
    setLoading(true);
    projectMeetingsApi.list(project.id)
      .then(data => setMeetings(Array.isArray(data) ? data : []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [open, project, defaultType]);

  const submit = async e => {
    e.preventDefault();
    if (!form.title.trim() || !form.date) {
      setError('Le titre et la date sont obligatoires.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editItem) {
        const updated = await projectMeetingsApi.update(editItem.id, form);
        setMeetings(ms => ms.map(m => (m.id === editItem.id ? updated : m)));
      } else {
        const created = await projectMeetingsApi.create(project.id, form);
        setMeetings(ms => [...ms, created]);
      }
      setForm(emptyForm);
      setEditItem(null);
    } catch (err) {
      setError(err.message || 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalShell
        open={open}
        onClose={onClose}
        title="Rendez-vous du projet"
        subtitle={project?.name}
        icon={CalendarDays}
        maxWidth="max-w-[600px]"
      >
        {error && (
          <p role="alert" className="mb-3 flex items-center gap-2 rounded-lg bg-du-danger/10 px-3 py-2 text-[12.5px] font-semibold text-du-danger">
            <AlertTriangle className="size-4 shrink-0" /> {error}
          </p>
        )}

        {loading ? (
          <div className="flex justify-center py-8 text-du-text-dim">
            <Loader2 className="size-6 animate-spin" />
          </div>
        ) : meetings.length === 0 ? (
          <p className="mb-4 rounded-xl border border-dashed border-border py-5 text-center text-[12.5px] text-du-text-dim">
            Aucun rendez-vous enregistré pour ce projet.
          </p>
        ) : (
          <div className="mb-5 flex flex-col gap-2">
            {meetings.map(m => (
              <div key={m.id} className="rounded-xl border border-border bg-du-surface2/45 p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[10.5px] font-bold text-primary">
                        {m.type || 'Réunion'}
                      </span>
                      <span className="text-[13.5px] font-bold text-du-text">{m.title}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11.5px] text-du-text-dim">
                      <span>{fmtDateFull(m.date)}{m.time ? ` à ${m.time}` : ''}</span>
                      {m.participants && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3" /> {m.participants}
                        </span>
                      )}
                    </div>
                    {m.notes && <p className="mt-1.5 whitespace-pre-line text-[12px] text-du-text-muted">{m.notes}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    {perms.rdvEdit && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => {
                          setEditItem(m);
                          setForm({
                            title: m.title || '',
                            date: m.date || '',
                            time: m.time || '',
                            type: m.type || defaultType,
                            participants: m.participants || '',
                            notes: m.notes || '',
                          });
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                    )}
                    {perms.rdvDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="hover:text-du-danger"
                        onClick={() => setToDelete({ item: m, open: true })}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {perms.rdvEdit && (
          <form onSubmit={submit} className="flex flex-col gap-3 border-t border-border pt-4">
            <p className="text-[12px] font-bold uppercase tracking-wide text-du-text-muted">
              {editItem ? 'Modifier le rendez-vous' : 'Planifier un rendez-vous'}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                placeholder="Objet du rendez-vous *"
                className="h-9 rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary sm:col-span-2"
              />
              <input
                type="date"
                value={form.date}
                onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="h-9 rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
              />
              <input
                type="time"
                value={form.time}
                onChange={e => setForm(f => ({ ...f, time: e.target.value }))}
                className="h-9 rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
              />
              <select
                value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                className="h-9 rounded-lg border border-border bg-du-field px-2.5 text-[13px] text-du-text outline-none focus:border-primary"
              >
                {meetingTypes.map(t => <option key={t.code} value={t.code}>{t.label}</option>)}
                {!meetingTypes.some(t => t.code === form.type) && <option value={form.type}>{form.type}</option>}
              </select>
              <input
                value={form.participants}
                onChange={e => setForm(f => ({ ...f, participants: e.target.value }))}
                placeholder="Participants"
                className="h-9 rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
              />
              <textarea
                rows={2}
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="Notes et compte rendu"
                className="rounded-lg border border-border bg-du-field px-3 py-2 text-[13px] text-du-text outline-none focus:border-primary sm:col-span-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              {editItem && (
                <Button type="button" variant="ghost" size="sm" onClick={() => { setEditItem(null); setForm(emptyForm); }}>
                  Annuler
                </Button>
              )}
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : (editItem ? 'Mettre à jour' : 'Ajouter le rendez-vous')}
              </Button>
            </div>
          </form>
        )}
      </ModalShell>

      <ConfirmDialog
        open={toDelete.open}
        onOpenChange={o => setToDelete(t => ({ ...t, open: o }))}
        title="Supprimer ce rendez-vous ?"
        confirmLabel="Supprimer"
        onConfirm={async () => {
          await projectMeetingsApi.delete(toDelete.item.id);
          setMeetings(ms => ms.filter(m => m.id !== toDelete.item.id));
        }}
        description={
          <>
            Le rendez-vous « <span className="font-semibold text-du-text">{toDelete.item?.title}</span> » sera supprimé définitivement.
          </>
        }
      />
    </>
  );
}
