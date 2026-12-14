import { useEffect, useMemo, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react';
import { AlertTriangle, GripVertical, Layers, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  newStepUid,
  PALETTE_COLORS,
  phaseTemplatesOnly,
  serializeStepsForApi,
  slugKey,
  templateSteps,
} from './model.js';

function TemplateStepRow({ step, canEdit, onChangeLabel, onRemove }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={step}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-2 rounded-lg border border-border/70 bg-card px-2 py-1.5"
      whileDrag={{ scale: 1.02, boxShadow: '0 10px 24px -10px rgba(9,30,66,0.45)', zIndex: 10 }}
    >
      <span
        onPointerDown={e => canEdit && controls.start(e)}
        aria-hidden
        className={cn('text-du-text-dim', canEdit ? 'cursor-grab active:cursor-grabbing' : 'opacity-30')}
      >
        <GripVertical className="size-4" />
      </span>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: step.color || '#06b6d4' }} />
      <input
        value={step.label}
        disabled={!canEdit}
        onChange={e => onChangeLabel(e.target.value)}
        placeholder="Nom de l'étape"
        className="h-7 flex-1 bg-transparent text-[13px] font-medium text-du-text outline-none placeholder:text-du-text-dim disabled:opacity-75"
      />
      {canEdit && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onRemove}
          aria-label={`Supprimer l'étape ${step.label}`}
          className="text-du-text-dim hover:text-du-danger"
        >
          <Trash2 className="size-3.5" />
        </Button>
      )}
    </Reorder.Item>
  );
}

/* Fenêtre dédiée à la gestion des modèles d'étapes (sans poids ni pourcentage par phase) */
export function TemplatesDialog({
  open,
  onClose,
  templates,
  perms,
  onCreate,
  onUpdate,
  onDelete,
}) {
  const list = useMemo(() => phaseTemplatesOnly(templates), [templates]);
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: '', description: '', is_default: false, steps: [] });
  const [newStepLabel, setNewStepLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadTemplate = tpl => {
    setCreating(false);
    setSelectedId(tpl.id);
    setDraft({
      name: tpl.name || '',
      description: tpl.description || '',
      is_default: Number(tpl.is_default) === 1,
      steps: templateSteps(tpl),
    });
    setNewStepLabel('');
    setError('');
  };

  const startCreate = () => {
    setCreating(true);
    setSelectedId(null);
    setDraft({
      name: '',
      description: '',
      is_default: list.length === 0,
      steps: [
        { _uid: newStepUid(), key: 'cadrage', label: 'Cadrage', color: '#f59e0b', start_date: '', end_date: '', done: false },
        { _uid: newStepUid(), key: 'realisation', label: 'Réalisation', color: '#06b6d4', start_date: '', end_date: '', done: false },
        { _uid: newStepUid(), key: 'cloture', label: 'Clôture', color: '#10b981', start_date: '', end_date: '', done: false },
      ],
    });
    setNewStepLabel('');
    setError('');
  };

  useEffect(() => {
    if (!open) return;
    if (list.length > 0) {
      const current = list.find(t => t.id === selectedId) || list[0];
      loadTemplate(current);
    } else if (perms.tplCreate) {
      startCreate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const canEdit = creating ? perms.tplCreate : perms.tplUpdate;
  const activeTemplate = !creating ? list.find(t => t.id === selectedId) : null;

  const addStep = () => {
    const label = newStepLabel.trim();
    if (!label) return;
    setDraft(d => ({
      ...d,
      steps: [
        ...d.steps,
        {
          _uid: newStepUid(),
          key: slugKey(label, d.steps.length),
          label,
          color: PALETTE_COLORS[d.steps.length % PALETTE_COLORS.length],
          start_date: '',
          end_date: '',
          done: false,
        },
      ],
    }));
    setNewStepLabel('');
    setError('');
  };

  const save = async () => {
    if (!draft.name.trim()) {
      setError('Le nom du modèle est obligatoire.');
      return;
    }
    const serialized = serializeStepsForApi(draft.steps);
    if (serialized.length === 0) {
      setError('Ajoutez au moins une étape au modèle.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: draft.name.trim(),
        description: draft.description.trim(),
        level: 'phase',
        is_default: draft.is_default ? 1 : 0,
        phases: JSON.stringify(serialized),
      };
      if (creating) {
        const created = await onCreate(payload);
        loadTemplate(created);
      } else if (activeTemplate) {
        const updated = await onUpdate(activeTemplate.id, payload);
        loadTemplate(updated);
      }
    } catch (e) {
      setError(e.message || 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeTemplate) return;
    await onDelete(activeTemplate);
    const remaining = list.filter(t => t.id !== activeTemplate.id);
    if (remaining.length > 0) loadTemplate(remaining[0]);
    else if (perms.tplCreate) startCreate();
    else setSelectedId(null);
  };

  return (
    <>
      <DialogPrimitive.Root open={open} onOpenChange={o => { if (!o && !saving) onClose(); }}>
        <AnimatePresence>
          {open && (
            <DialogPrimitive.Portal forceMount>
              <DialogPrimitive.Overlay forceMount asChild>
                <motion.div
                  className="tw fixed inset-0 z-[1050] flex items-start justify-center bg-[var(--du-overlay)] p-3 backdrop-blur-[3px] sm:p-6 sm:pt-[5vh]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.16 } }}
                >
                  <DialogPrimitive.Content forceMount asChild aria-describedby={undefined}>
                    <motion.div
                      className="flex max-h-[90vh] w-full max-w-[840px] flex-col overflow-hidden rounded-2xl bg-card text-du-text shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] ring-1 ring-black/5 outline-none dark:ring-white/10"
                      initial={{ opacity: 0, y: 24, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.15 } }}
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    >
                      {/* En-tête */}
                      <div className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-3.5">
                        <span className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                          <Layers className="size-4.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <DialogPrimitive.Title className="font-serif text-[21px] font-semibold leading-tight text-du-text">
                            Modèles d'étapes projet
                          </DialogPrimitive.Title>
                          <p className="text-[12px] text-du-text-dim">
                            Listes d'étapes réutilisables sans poids ni pourcentage par phase
                          </p>
                        </div>
                        <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Fermer" className="rounded-full">
                          <X className="size-5" />
                        </Button>
                      </div>

                      {/* Corps Maître / Détail */}
                      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border md:grid-cols-[250px_1fr] md:divide-x md:divide-y-0">
                        {/* Liste des modèles */}
                        <aside className="flex flex-col bg-du-surface2/35 p-3">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-du-text-dim">
                              Modèles ({list.length})
                            </span>
                            {perms.tplCreate && (
                              <Button type="button" size="sm" variant="secondary" className="h-7 gap-1 px-2 text-[11.5px]" onClick={startCreate}>
                                <Plus className="size-3.5" /> Nouveau
                              </Button>
                            )}
                          </div>

                          <div className="scrollbar-thin flex flex-1 flex-col gap-1 overflow-y-auto">
                            {list.map(tpl => {
                              const active = !creating && selectedId === tpl.id;
                              const count = templateSteps(tpl).length;
                              return (
                                <button
                                  key={tpl.id}
                                  type="button"
                                  onClick={() => loadTemplate(tpl)}
                                  className={cn(
                                    'flex flex-col rounded-xl border px-3 py-2 text-left transition-all',
                                    active
                                      ? 'border-primary bg-primary/10 text-du-text shadow-xs'
                                      : 'border-transparent hover:bg-du-surface2',
                                  )}
                                >
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-[13px] font-semibold">{tpl.name}</span>
                                    {Number(tpl.is_default) === 1 && (
                                      <Star className="ml-auto size-3.5 shrink-0 fill-amber-400 text-amber-400" title="Modèle par défaut" />
                                    )}
                                  </div>
                                  <span className="mt-0.5 text-[11px] text-du-text-dim">
                                    {count} étape{count > 1 ? 's' : ''}
                                  </span>
                                </button>
                              );
                            })}
                            {list.length === 0 && (
                              <p className="py-6 text-center text-[12px] text-du-text-dim">Aucun modèle enregistré.</p>
                            )}
                          </div>
                        </aside>

                        {/* Éditeur du modèle sélectionné */}
                        <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
                          {(creating || activeTemplate) ? (
                            <>
                              <div className="grid grid-cols-1 gap-3">
                                <div>
                                  <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">
                                    Nom du modèle <span className="text-du-danger">*</span>
                                  </label>
                                  <input
                                    value={draft.name}
                                    disabled={!canEdit}
                                    onChange={e => { setDraft(d => ({ ...d, name: e.target.value })); setError(''); }}
                                    placeholder="Ex. Cycle projet standard NDT"
                                    className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13.5px] font-semibold text-du-text outline-none focus:border-primary disabled:opacity-70"
                                  />
                                </div>
                                <div>
                                  <label className="mb-1 block text-[11.5px] font-semibold text-du-text-muted">
                                    Description
                                  </label>
                                  <input
                                    value={draft.description}
                                    disabled={!canEdit}
                                    onChange={e => setDraft(d => ({ ...d, description: e.target.value }))}
                                    placeholder="Quand utiliser ce modèle..."
                                    className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary disabled:opacity-70"
                                  />
                                </div>
                                <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-du-text">
                                  <Checkbox
                                    checked={draft.is_default}
                                    disabled={!canEdit}
                                    onCheckedChange={v => setDraft(d => ({ ...d, is_default: v === true }))}
                                  />
                                  Proposer par défaut à la création d'un nouveau projet
                                </label>
                              </div>

                              <div>
                                <div className="mb-2 flex items-center justify-between">
                                  <span className="text-[12px] font-bold uppercase tracking-wide text-du-text-muted">
                                    Étapes du modèle ({draft.steps.length})
                                  </span>
                                  <span className="text-[11px] text-du-text-dim">Glisser la poignée pour réordonner</span>
                                </div>

                                <Reorder.Group
                                  axis="y"
                                  values={draft.steps}
                                  onReorder={next => canEdit && setDraft(d => ({ ...d, steps: next }))}
                                  className="flex flex-col gap-1.5"
                                >
                                  {draft.steps.map(step => (
                                    <TemplateStepRow
                                      key={step._uid}
                                      step={step}
                                      canEdit={canEdit}
                                      onChangeLabel={label =>
                                        setDraft(d => ({
                                          ...d,
                                          steps: d.steps.map(s => (s._uid === step._uid ? { ...s, label } : s)),
                                        }))
                                      }
                                      onRemove={() =>
                                        setDraft(d => ({ ...d, steps: d.steps.filter(s => s._uid !== step._uid) }))
                                      }
                                    />
                                  ))}
                                </Reorder.Group>

                                {canEdit && (
                                  <div className="mt-2.5 flex gap-2">
                                    <input
                                      value={newStepLabel}
                                      onChange={e => setNewStepLabel(e.target.value)}
                                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addStep(); } }}
                                      placeholder="Ajouter une étape au modèle…"
                                      className="h-9 flex-1 rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary placeholder:text-du-text-dim"
                                    />
                                    <Button type="button" variant="secondary" onClick={addStep} disabled={!newStepLabel.trim()}>
                                      <Plus className="size-4" /> Ajouter
                                    </Button>
                                  </div>
                                )}
                              </div>

                              {error && (
                                <p role="alert" className="flex items-center gap-2 rounded-lg bg-du-danger/10 px-3 py-2 text-[12.5px] font-semibold text-du-danger">
                                  <AlertTriangle className="size-4 shrink-0" /> {error}
                                </p>
                              )}

                              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                                {!creating && activeTemplate && perms.tplDelete && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    className="text-du-danger hover:bg-du-danger/10 hover:text-du-danger"
                                    onClick={() => setConfirmDelete(true)}
                                    disabled={saving}
                                  >
                                    <Trash2 className="size-4" /> Supprimer
                                  </Button>
                                )}
                                <span className="flex-1" />
                                <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                                  Fermer
                                </Button>
                                {canEdit && (
                                  <Button type="button" onClick={save} disabled={saving} className="min-w-32">
                                    {saving ? <Loader2 className="animate-spin" /> : (creating ? 'Créer le modèle' : 'Enregistrer')}
                                  </Button>
                                )}
                              </div>
                            </>
                          ) : (
                            <p className="py-10 text-center text-[13px] text-du-text-dim">
                              Sélectionnez un modèle à gauche ou créez-en un nouveau.
                            </p>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  </DialogPrimitive.Content>
                </motion.div>
              </DialogPrimitive.Overlay>
            </DialogPrimitive.Portal>
          )}
        </AnimatePresence>
      </DialogPrimitive.Root>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Supprimer le modèle ?"
        confirmLabel="Supprimer"
        onConfirm={handleDelete}
        description={
          <>
            Le modèle « <span className="font-semibold text-du-text">{activeTemplate?.name}</span> » sera supprimé. Les projets qui utilisent déjà ses étapes ne seront pas modifiés.
          </>
        }
      />
    </>
  );
}
