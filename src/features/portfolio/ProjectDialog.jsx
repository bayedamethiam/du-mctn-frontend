import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, Reorder, motion, useAnimationControls, useDragControls } from 'motion/react';
import {
  AlertTriangle,
  AlignLeft,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  Coins,
  Eye,
  EyeOff,
  FolderKanban,
  Gauge,
  GripVertical,
  Layers,
  Loader2,
  Lock,
  PartyPopper,
  Plus,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DatePicker } from '@/components/ui/date-picker';
import { Popover, PopoverContent, PopoverHeader, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  clampProgress,
  filterProgramsByAxis,
  fmtDateFull,
  fmtDateShort,
  isProjectLate,
  isStepLate,
  isTemplateLocked,
  newStepUid,
  normalizeSteps,
  PALETTE_COLORS,
  parseTrackingMeta,
  phaseTemplatesOnly,
  serializeStepsForApi,
  slugKey,
  stepsStats,
  templateSteps,
} from './model.js';

const LOCAL_ESCAPE = { 'data-local-escape': '' };
const SECTION = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 380, damping: 32 } } };
const STAGGER = { hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.06 } } };
const ITEM_SPRING = { type: 'spring', stiffness: 520, damping: 38 };
const QUICK_PCTS = [0, 25, 50, 75, 100];

function AutoTextarea({ value, className, minRows = 1, inputRef, ...props }) {
  const own = useRef(null);
  const ref = inputRef || own;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} rows={minRows} value={value} className={cn('block w-full resize-none overflow-hidden outline-none', className)} {...props} />;
}

function StatusPillPicker({ value, options, onChange }) {
  const [open, setOpen] = useState(false);
  const current = options.find(o => String(o.code) === String(value)) || options[0];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Statut du projet"
          className="inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-bold outline-none transition-all hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97]"
          style={{
            background: `color-mix(in srgb, ${current?.color || 'var(--du-text-dim)'} 16%, transparent)`,
            color: current?.color || 'var(--du-text-muted)',
          }}
        >
          <motion.span
            key={value}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 600, damping: 20 }}
            className="size-2.5 rounded-full"
            style={{ background: current?.color || 'var(--du-text-dim)' }}
          />
          {current?.label || value || 'Statut'}
          <ChevronDown className="size-3.5 opacity-70" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-2">
        <PopoverHeader className="mt-1">Statut du projet</PopoverHeader>
        <ul className="flex flex-col gap-0.5">
          {options.map(o => {
            const active = String(o.code) === String(value);
            return (
              <li key={o.code}>
                <button
                  type="button"
                  onClick={() => { onChange(String(o.code)); setOpen(false); }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-accent',
                    active && 'bg-accent font-semibold',
                  )}
                >
                  <span className="size-2.5 rounded-full" style={{ background: o.color || 'var(--du-text-dim)' }} />
                  <span className="flex-1">{o.label}</span>
                  {active && <Check className="size-4 text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/* Ligne d'étape à cocher avec dates début / fin pliables et édition directe */
function StepRow({ step, canReorder, today, closed, onToggle, onUpdate, onRemove }) {
  const controls = useDragControls();
  const [editing, setEditing] = useState(false);
  const late = isStepLate(step, today, closed);
  const hasDates = Boolean(step.start_date || step.end_date);
  const [datesOpen, setDatesOpen] = useState(late);

  return (
    <Reorder.Item
      value={step}
      dragListener={false}
      dragControls={controls}
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0, transition: { duration: 0.16 } }}
      transition={ITEM_SPRING}
      whileDrag={{ scale: 1.015, boxShadow: '0 12px 28px -10px rgba(9,30,66,0.45)', zIndex: 10 }}
      className="relative rounded-xl bg-card"
    >
      <div className="group rounded-xl border border-transparent px-1 py-1 transition-colors hover:border-border/70 hover:bg-du-surface2/55">
        <div className="flex items-start gap-1.5">
          <span
            onPointerDown={e => canReorder && controls.start(e)}
            aria-hidden
            className={cn(
              'mt-1.5 flex w-5 shrink-0 justify-center text-du-text-dim opacity-0 transition-opacity',
              canReorder && 'cursor-grab group-hover:opacity-100 active:cursor-grabbing',
            )}
          >
            <GripVertical className="size-4" />
          </span>

          <span className="flex w-6 shrink-0 justify-center pt-[7px]">
            <Checkbox
              checked={step.done}
              onCheckedChange={v => onToggle(v === true)}
              aria-label={`Étape terminée : ${step.label}`}
            />
          </span>

          <div className="min-w-0 flex-1">
            {editing ? (
              <StepLabelEditor
                initial={step.label}
                onSave={label => {
                  setEditing(false);
                  if (label) onUpdate({ label });
                  else onRemove();
                }}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                title="Cliquer pour renommer l'étape"
                className={cn(
                  'relative w-full rounded-md px-2 py-1.5 text-left text-[13.5px] leading-snug transition-colors duration-200',
                  step.done ? 'text-du-text-dim' : 'text-du-text',
                )}
              >
                <span className="relative">
                  {step.label}
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute left-0 right-0 top-1/2 h-[1.5px] origin-left rounded bg-du-text-dim"
                    initial={false}
                    animate={{ scaleX: step.done ? 1 : 0 }}
                    transition={{ duration: 0.26, ease: 'easeOut' }}
                  />
                </span>
              </button>
            )}
          </div>

          {/* Pastille dates début / fin */}
          <button
            type="button"
            onClick={() => setDatesOpen(o => !o)}
            title="Définir les dates de début et de fin de l'étape"
            className={cn(
              'mt-0.5 inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors',
              late
                ? 'bg-du-danger/12 text-du-danger ring-1 ring-du-danger/25'
                : hasDates
                  ? 'bg-du-surface2 text-du-text-muted hover:text-du-text'
                  : 'text-du-text-dim opacity-0 hover:bg-du-surface2 hover:text-du-text group-hover:opacity-100 focus-visible:opacity-100',
              datesOpen && !late && 'bg-primary/12 text-primary opacity-100',
            )}
          >
            <CalendarDays className="size-3.5" />
            {hasDates ? (
              <span className="tabular-nums">
                {step.start_date ? fmtDateShort(step.start_date, today) : '?'}
                {' - '}
                {step.end_date ? fmtDateShort(step.end_date, today) : '?'}
              </span>
            ) : (
              <span className="hidden sm:inline">Dates</span>
            )}
          </button>

          {!editing && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onRemove}
              aria-label={`Supprimer l'étape ${step.label}`}
              className="mt-0.5 text-du-text-dim opacity-0 transition-opacity hover:text-du-danger focus-visible:opacity-100 group-hover:opacity-100"
            >
              <Trash2 />
            </Button>
          )}
        </div>

        {/* Ligne de dates début / fin conservées sur chaque étape */}
        <AnimatePresence initial={false}>
          {datesOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden"
            >
              <div className="mt-2 flex flex-wrap items-center gap-2.5 pb-1 pl-12 pr-2">
                <label className="flex items-center gap-1.5 text-[11.5px] font-medium text-du-text-muted">
                  <span>Début</span>
                  <input
                    {...LOCAL_ESCAPE}
                    type="date"
                    value={step.start_date || ''}
                    onChange={e => onUpdate({ start_date: e.target.value })}
                    className="h-7 rounded-md border border-border bg-du-field px-2 text-[12px] text-du-text outline-none focus:border-primary"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-[11.5px] font-medium text-du-text-muted">
                  <span>Fin prévue</span>
                  <input
                    {...LOCAL_ESCAPE}
                    type="date"
                    value={step.end_date || ''}
                    onChange={e => onUpdate({ end_date: e.target.value })}
                    className={cn(
                      'h-7 rounded-md border bg-du-field px-2 text-[12px] text-du-text outline-none focus:border-primary',
                      late ? 'border-du-danger text-du-danger' : 'border-border',
                    )}
                  />
                </label>
                {hasDates && (
                  <button
                    type="button"
                    onClick={() => onUpdate({ start_date: '', end_date: '' })}
                    className="text-[11px] font-semibold text-du-text-dim hover:text-du-danger"
                  >
                    Effacer
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Reorder.Item>
  );
}

function StepLabelEditor({ initial, onSave, onCancel }) {
  const [value, setValue] = useState(initial);
  const finished = useRef(false);
  const finish = fn => {
    if (finished.current) return;
    finished.current = true;
    fn();
  };
  return (
    <div className="py-0.5">
      <input
        {...LOCAL_ESCAPE}
        autoFocus
        value={value}
        onFocus={e => e.currentTarget.select()}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); finish(() => onSave(value.trim())); }
          if (e.key === 'Escape') { e.preventDefault(); finish(onCancel); }
        }}
        onBlur={() => finish(() => onSave(value.trim()))}
        className="block h-8 w-full rounded-md bg-du-field px-2 text-[13.5px] text-du-text shadow-[inset_0_0_0_2px_var(--du-teal)] outline-none"
      />
    </div>
  );
}

function StepComposer({ onAdd, onClose }) {
  const [value, setValue] = useState('');
  const inputRef = useRef(null);
  const submit = () => {
    const label = value.trim();
    if (!label) return;
    onAdd(label);
    setValue('');
    inputRef.current?.focus();
  };
  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
      className="flex flex-col gap-2"
    >
      <input
        {...LOCAL_ESCAPE}
        ref={inputRef}
        autoFocus
        value={value}
        onChange={e => setValue(e.target.value)}
        placeholder="Libellé de la nouvelle étape…"
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
          if (e.key === 'Escape') { e.preventDefault(); onClose(); }
        }}
        className="h-9 w-full rounded-lg bg-du-field px-3 text-[13.5px] text-du-text shadow-[inset_0_0_0_2px_var(--du-teal)] outline-none placeholder:text-du-text-dim"
      />
      <div className="flex items-center gap-1.5">
        <Button type="button" size="sm" onClick={submit} disabled={!value.trim()}>
          Ajouter
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          <X /> Annuler
        </Button>
        <span className="ml-auto hidden text-[11px] text-du-text-dim sm:inline">
          Entrée pour enchaîner, Échap pour fermer
        </span>
      </div>
    </motion.div>
  );
}

/* Fiche projet (création et modification), inspirée de la fiche Diligence :
 *   - statut simple (project_status) ;
 *   - rattachement en cascade Axe NDT -> Programme de cet axe ;
 *   - un seul avancement global manuel (0 à 100 %) ;
 *   - étapes à cocher avec dates début / fin conservées ;
 *   - sélecteur de modèle verrouillé avec cadenas dès la moindre évolution des étapes. */
export function ProjectDialog({
  open,
  onClose,
  onSubmit,
  project,
  initialStatus,
  initialAxisId,
  initialProgramId,
  axes,
  programs,
  templates,
  statuses,
  closedCodes,
  team,
  currency,
  planShort,
  today,
  trackingReady,
  onOpenTemplates,
}) {
  const isEdit = Boolean(project);
  const phaseTemplates = useMemo(() => phaseTemplatesOnly(templates), [templates]);
  const validAxisIds = useMemo(() => new Set(axes.map(a => String(a.id))), [axes]);

  // Valeurs de départ calculées une seule fois (le parent remonte le composant avec une clé neuve)
  const start = useMemo(() => {
    if (project) {
      const prog = programs.find(p => String(p.id) === String(project.program_id));
      const axisId = prog?.axis_id && validAxisIds.has(String(prog.axis_id)) ? String(prog.axis_id) : 'all';
      const steps = normalizeSteps(project);
      const meta = parseTrackingMeta(project);
      return {
        name: project.name || '',
        description: project.description || '',
        axisId,
        programId: String(project.program_id || ''),
        status: String(project.status || statuses[0]?.code || 'non_initie'),
        progress: clampProgress(project.progress),
        budget: project.budget != null && project.budget !== '' ? String(project.budget) : '',
        start_date: project.start_date || '',
        end_date: project.end_date || '',
        responsible: project.responsible || '',
        steps,
        lockedFromServer: isTemplateLocked(project, steps),
        templateName: meta.templateName,
        appliedTemplateId: null,
      };
    }

    const defTpl = phaseTemplates.find(t => Number(t.is_default) === 1) || phaseTemplates[0] || null;
    const initAxis = initialAxisId && initialAxisId !== 'all' ? String(initialAxisId) : 'all';
    const eligibleProgs = filterProgramsByAxis(programs, initAxis, validAxisIds);
    const chosenProg = (initialProgramId && eligibleProgs.find(p => String(p.id) === String(initialProgramId)))
      || eligibleProgs[0]
      || programs[0]
      || null;
    const resolvedAxis = chosenProg?.axis_id && validAxisIds.has(String(chosenProg.axis_id))
      ? String(chosenProg.axis_id)
      : initAxis;

    return {
      name: '',
      description: '',
      axisId: resolvedAxis,
      programId: chosenProg ? String(chosenProg.id) : '',
      status: String(initialStatus || statuses[0]?.code || 'non_initie'),
      progress: 0,
      budget: '',
      start_date: '',
      end_date: '',
      responsible: '',
      steps: defTpl ? templateSteps(defTpl) : [],
      lockedFromServer: false,
      templateName: defTpl ? defTpl.name : null,
      appliedTemplateId: defTpl ? defTpl.id : null,
    };
  }, [project, initialStatus, initialAxisId, initialProgramId, programs, validAxisIds, statuses, phaseTemplates]);

  const [form, setForm] = useState(start);
  const [stepsTouched, setStepsTouched] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [composing, setComposing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [tplPopoverOpen, setTplPopoverOpen] = useState(false);
  const shake = useAnimationControls();
  const titleRef = useRef(null);
  const previousOpenStatus = useRef(null);

  const canChangeProgram = !isEdit || trackingReady;
  const set = patch => { setForm(f => ({ ...f, ...patch })); setError(''); setConfirmClose(false); };

  // Programmes disponibles pour l'axe sélectionné dans la fiche (cascade Axe -> Programme)
  const programsForSelectedAxis = useMemo(
    () => filterProgramsByAxis(programs, form.axisId, validAxisIds),
    [programs, form.axisId, validAxisIds],
  );

  const handleAxisChange = nextAxisId => {
    const matching = filterProgramsByAxis(programs, nextAxisId, validAxisIds);
    const keepCurrent = matching.some(p => String(p.id) === String(form.programId));
    set({
      axisId: nextAxisId,
      programId: keepCurrent ? form.programId : (matching[0] ? String(matching[0].id) : ''),
    });
  };

  const handleProgramChange = nextProgId => {
    const prog = programs.find(p => String(p.id) === String(nextProgId));
    const nextAxis = prog?.axis_id && validAxisIds.has(String(prog.axis_id)) ? String(prog.axis_id) : form.axisId;
    set({ programId: nextProgId, axisId: nextAxis });
  };

  // Verrouillage automatique dès qu'une étape est cochée, datée, ajoutée, modifiée, réordonnée ou supprimée
  const locked = form.lockedFromServer || stepsTouched || form.steps.some(s => s.done || s.start_date || s.end_date);

  const mutateSteps = updater => {
    setStepsTouched(true);
    setForm(f => ({ ...f, steps: updater(f.steps) }));
    setError('');
    setConfirmClose(false);
  };

  const applyTemplateLocally = tpl => {
    if (locked) return;
    setForm(f => ({
      ...f,
      steps: templateSteps(tpl),
      templateName: tpl.name,
      appliedTemplateId: tpl.id,
    }));
    setStepsTouched(false);
    setTplPopoverOpen(false);
    setError('');
    setConfirmClose(false);
  };

  const addStep = label => {
    mutateSteps(prev => [
      ...prev,
      {
        _uid: newStepUid(),
        key: slugKey(label, prev.length),
        label,
        color: PALETTE_COLORS[prev.length % PALETTE_COLORS.length],
        start_date: '',
        end_date: '',
        done: false,
      },
    ]);
  };

  const closed = closedCodes.includes(String(form.status));
  const doneStatus = statuses.find(s => s.meta?.done || String(s.code) === 'termine');
  const isDoneStatus = doneStatus && String(form.status) === String(doneStatus.code);
  const stats = stepsStats(form.steps, today, closed);
  const late = isProjectLate({ status: form.status, end_date: form.end_date, progress: form.progress }, form.steps, today, closedCodes);
  const shownSteps = hideDone ? form.steps.filter(s => !s.done) : form.steps;

  const toggleDoneStatus = () => {
    if (!doneStatus) return;
    if (isDoneStatus) {
      const back = previousOpenStatus.current
        || (!closedCodes.includes(start.status) && start.status)
        || statuses.find(s => !closedCodes.includes(String(s.code)))?.code;
      if (back) set({ status: String(back) });
    } else {
      previousOpenStatus.current = form.status;
      set({ status: String(doneStatus.code) });
    }
  };

  const dirty = useMemo(() => {
    const strip = f => ({
      name: f.name.trim(),
      description: f.description.trim(),
      programId: f.programId,
      status: f.status,
      progress: clampProgress(f.progress),
      budget: String(f.budget || ''),
      start_date: f.start_date || '',
      end_date: f.end_date || '',
      responsible: f.responsible || '',
      steps: serializeStepsForApi(f.steps),
      appliedTemplateId: f.appliedTemplateId,
    });
    return JSON.stringify(strip(form)) !== JSON.stringify(strip(start));
  }, [form, start]);

  const requestClose = () => {
    if (saving) return;
    if (dirty) { setConfirmClose(true); return; }
    onClose();
  };

  const missing = { name: !form.name.trim(), program: !form.programId };

  const submit = async () => {
    setTried(true);
    if (missing.name || missing.program) {
      setError(
        missing.name && missing.program
          ? 'Le nom du projet et le programme de rattachement sont obligatoires.'
          : missing.name
            ? 'Le nom du projet est obligatoire.'
            : 'Veuillez sélectionner un programme de rattachement.',
      );
      shake.start({ x: [0, -9, 9, -6, 6, 0], transition: { duration: 0.4 } });
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: form.name.trim(),
        description: form.description.trim(),
        programId: Number(form.programId),
        status: form.status,
        progress: clampProgress(form.progress),
        budget: parseFloat(form.budget) || 0,
        start_date: form.start_date || '',
        end_date: form.end_date || '',
        responsible: form.responsible || '',
        steps: serializeStepsForApi(form.steps),
        stepsDirty: stepsTouched || form.steps.some(s => s.done || s.start_date || s.end_date),
        appliedTemplateId: form.appliedTemplateId,
        templateChanged: form.appliedTemplateId !== start.appliedTemplateId && form.appliedTemplateId != null,
      });
    } catch (e) {
      setError(e.message || 'Enregistrement impossible');
      shake.start({ x: [0, -9, 9, -6, 6, 0], transition: { duration: 0.4 } });
    } finally {
      setSaving(false);
    }
  };

  const selectedProgObj = programs.find(p => String(p.id) === String(form.programId));
  const accentColor = selectedProgObj?.color || '#06b6d4';

  return (
    <DialogPrimitive.Root open={open} onOpenChange={o => { if (!o) requestClose(); }}>
      <AnimatePresence>
        {open && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay forceMount asChild>
              <motion.div
                className="tw fixed inset-0 z-[1000] flex items-start justify-center bg-[var(--du-overlay)] p-3 backdrop-blur-[3px] sm:p-6 sm:pt-[4vh]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.18 } }}
              >
                <DialogPrimitive.Content
                  forceMount
                  asChild
                  aria-describedby={undefined}
                  onOpenAutoFocus={e => { e.preventDefault(); if (!isEdit) titleRef.current?.focus(); }}
                  onEscapeKeyDown={e => {
                    if (e.target?.closest?.('[data-local-escape]')) e.preventDefault();
                    else if (confirmClose) { e.preventDefault(); setConfirmClose(false); }
                  }}
                  onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}
                >
                  <motion.div
                    className="relative flex max-h-full w-full max-w-[780px] flex-col overflow-hidden rounded-2xl bg-card text-du-text shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] ring-1 ring-black/5 outline-none sm:max-h-[92vh] dark:ring-white/10"
                    initial={{ opacity: 0, y: 28, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 16, scale: 0.97, transition: { duration: 0.16 } }}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  >
                    <motion.div animate={shake} className="flex min-h-0 flex-1 flex-col">
                      {/* ── Barre supérieure : statut simple + retard + fermer ── */}
                      <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3 sm:px-6">
                        <StatusPillPicker value={form.status} options={statuses} onChange={status => set({ status })} />
                        <AnimatePresence>
                          {late && (
                            <motion.span
                              initial={{ opacity: 0, scale: 0.8 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.8 }}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-du-danger/12 px-2 text-[12px] font-bold text-du-danger"
                            >
                              <AlertTriangle className="size-3.5" /> En retard
                            </motion.span>
                          )}
                        </AnimatePresence>
                        <span className="flex-1" />
                        <Button type="button" variant="ghost" size="icon" aria-label="Fermer" className="rounded-full" onClick={requestClose}>
                          <X className="size-5" />
                        </Button>
                      </div>

                      {/* ── Corps défilable ── */}
                      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-4">
                        <motion.div variants={STAGGER} initial="hidden" animate="show" className="flex flex-col gap-6 px-4 pb-2 pt-5 sm:px-7">
                          {/* Titre du projet + pastille Terminé */}
                          <motion.div variants={SECTION} className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={toggleDoneStatus}
                              disabled={!doneStatus}
                              aria-label={isDoneStatus ? 'Rouvrir le projet' : 'Marquer comme terminé'}
                              title={isDoneStatus ? 'Rouvrir le projet' : 'Marquer comme terminé'}
                              className={cn(
                                'mt-2 flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                                isDoneStatus
                                  ? 'border-du-success bg-du-success text-white'
                                  : 'border-du-text-dim/60 text-transparent hover:border-du-success hover:text-du-success/60',
                              )}
                            >
                              <motion.span
                                key={String(isDoneStatus)}
                                initial={{ scale: 0.3 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                                className="flex"
                              >
                                <Check className="size-3.5" strokeWidth={3.5} />
                              </motion.span>
                            </button>
                            <div className="min-w-0 flex-1">
                              <DialogPrimitive.Title className="sr-only">
                                {isEdit ? 'Modifier le projet' : 'Nouveau projet'}
                              </DialogPrimitive.Title>
                              <AutoTextarea
                                inputRef={titleRef}
                                value={form.name}
                                onChange={e => set({ name: e.target.value.replace(/\n/g, ' ') })}
                                onKeyDown={e => { if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) e.preventDefault(); }}
                                placeholder={isEdit ? 'Nom du projet' : 'Nouveau projet : quel est son intitulé ?'}
                                aria-label="Nom du projet"
                                className={cn(
                                  '-mx-2 rounded-lg bg-transparent px-2 py-1 font-serif text-[25px] font-semibold leading-tight text-du-text transition-shadow placeholder:text-du-text-dim/70',
                                  'hover:bg-du-surface2/50 focus:bg-du-field focus:shadow-[inset_0_0_0_2px_var(--du-teal)]',
                                  tried && missing.name && 'shadow-[inset_0_0_0_2px_var(--du-danger)]',
                                )}
                              />
                            </div>
                          </motion.div>

                          {/* ── Rattachement en cascade : 1. Axe NDT -> 2. Programme ── */}
                          <motion.div
                            variants={SECTION}
                            className="rounded-xl border border-border bg-du-surface2/45 p-3.5"
                          >
                            <div className="mb-2.5 flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-wide text-du-text-muted">
                              <Layers className="size-3.5 text-primary" />
                              Rattachement stratégique
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-du-text-muted">
                                  Axe {planShort}
                                </label>
                                <select
                                  value={form.axisId}
                                  disabled={!canChangeProgram}
                                  onChange={e => handleAxisChange(e.target.value)}
                                  className="h-9 w-full rounded-lg border border-border bg-du-field px-2.5 text-[13px] font-medium text-du-text outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-65"
                                >
                                  <option value="all">Tous les axes</option>
                                  {axes.map(ax => (
                                    <option key={ax.id} value={String(ax.id)}>
                                      {ax.code} - {ax.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="mb-1 flex items-center gap-1.5 text-[11.5px] font-semibold text-du-text-muted">
                                  <FolderKanban className="size-3.5" />
                                  Programme <span className="text-du-danger">*</span>
                                </label>
                                <select
                                  value={form.programId}
                                  disabled={!canChangeProgram}
                                  onChange={e => handleProgramChange(e.target.value)}
                                  className={cn(
                                    'h-9 w-full rounded-lg border bg-du-field px-2.5 text-[13px] font-semibold text-du-text outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-65',
                                    tried && missing.program ? 'border-du-danger' : 'border-border',
                                  )}
                                >
                                  <option value="">- Sélectionner un programme -</option>
                                  {programsForSelectedAxis.map(p => (
                                    <option key={p.id} value={String(p.id)}>
                                      {p.code} - {p.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            {!canChangeProgram && (
                              <p className="mt-2 text-[11px] text-du-text-dim">
                                Le déplacement vers un autre programme nécessite l'activation du module backend portfolio.
                              </p>
                            )}
                          </motion.div>

                          {/* ── Avancement global unique (saisi manuellement) ── */}
                          <motion.section
                            variants={SECTION}
                            className="rounded-xl border border-border bg-du-surface2/35 p-4"
                          >
                            <div className="mb-2.5 flex flex-wrap items-center gap-2">
                              <Gauge className="size-4.5 text-primary" />
                              <h4 className="text-[14.5px] font-bold text-du-text">Avancement global du projet</h4>
                              <span className="text-[11.5px] text-du-text-dim">Saisie manuelle indépendante des étapes</span>
                              <div className="ml-auto flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={form.progress}
                                  onChange={e => set({ progress: clampProgress(e.target.value) })}
                                  aria-label="Pourcentage d'avancement global"
                                  className="h-8 w-16 rounded-lg border border-border bg-du-field px-2 text-right text-[14px] font-bold tabular-nums text-du-text outline-none focus:border-primary"
                                />
                                <span className="text-[13px] font-bold text-du-text-muted">%</span>
                              </div>
                            </div>

                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={form.progress}
                              onChange={e => set({ progress: clampProgress(e.target.value) })}
                              aria-label="Curseur d'avancement global"
                              style={{ accentColor }}
                              className="h-2 w-full cursor-pointer rounded-lg"
                            />

                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {QUICK_PCTS.map(v => (
                                <button
                                  key={v}
                                  type="button"
                                  onClick={() => set({ progress: v })}
                                  className={cn(
                                    'rounded-full px-2.5 py-0.5 text-[11.5px] font-bold tabular-nums transition-colors',
                                    form.progress === v
                                      ? 'bg-primary text-primary-foreground shadow-xs'
                                      : 'bg-du-surface2 text-du-text-muted hover:bg-primary/15 hover:text-primary',
                                  )}
                                >
                                  {v} %
                                </button>
                              ))}
                              {stats.allDone && form.progress < 100 && (
                                <button
                                  type="button"
                                  onClick={() => set({ progress: 100 })}
                                  className="ml-auto inline-flex items-center gap-1 rounded-full bg-du-success/15 px-2.5 py-0.5 text-[11.5px] font-semibold text-du-success transition hover:bg-du-success/25"
                                >
                                  <Sparkles className="size-3" /> Toutes les étapes cochées - Passer à 100 %
                                </button>
                              )}
                            </div>
                          </motion.section>

                          {/* ── Informations projet (Chef de projet, Budget, Dates projet) ── */}
                          <motion.div variants={SECTION} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                            <div>
                              <label className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-du-text-muted">
                                <UserRound className="size-3.5" /> Chef de projet
                              </label>
                              <select
                                value={form.responsible}
                                onChange={e => set({ responsible: e.target.value })}
                                className="h-9 w-full rounded-lg border border-border bg-du-field px-2.5 text-[13px] text-du-text outline-none focus:border-primary"
                              >
                                <option value="">- Non assigné -</option>
                                {team.map(m => (
                                  <option key={m.id} value={m.name}>
                                    {m.name}{m.role ? ` · ${m.role}` : ''}
                                  </option>
                                ))}
                                {form.responsible && !team.some(m => m.name === form.responsible) && (
                                  <option value={form.responsible}>{form.responsible}</option>
                                )}
                              </select>
                            </div>

                            <div>
                              <label className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-du-text-muted">
                                <Coins className="size-3.5" /> Budget ({currency})
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={form.budget}
                                onChange={e => set({ budget: e.target.value })}
                                placeholder="0.0"
                                className="h-9 w-full rounded-lg border border-border bg-du-field px-3 text-[13px] text-du-text outline-none focus:border-primary"
                              />
                            </div>

                            <div>
                              <label className="mb-1.5 block text-[11.5px] font-semibold text-du-text-muted">
                                Début projet
                              </label>
                              <DatePicker value={form.start_date} onChange={start_date => set({ start_date })} title="Début du projet">
                                <button
                                  type="button"
                                  className="inline-flex h-9 w-full items-center gap-2 rounded-lg bg-du-surface2 px-3 text-[13px] font-medium text-du-text transition-colors hover:bg-du-surface2/75"
                                >
                                  <CalendarDays className="size-4 text-du-text-dim" />
                                  {form.start_date ? fmtDateFull(form.start_date) : <span className="text-du-text-dim">Définir une date</span>}
                                </button>
                              </DatePicker>
                            </div>

                            <div>
                              <label className="mb-1.5 block text-[11.5px] font-semibold text-du-text-muted">
                                Fin projet
                              </label>
                              <DatePicker value={form.end_date} onChange={end_date => set({ end_date })} title="Fin prévue du projet">
                                <button
                                  type="button"
                                  className="inline-flex h-9 w-full items-center gap-2 rounded-lg bg-du-surface2 px-3 text-[13px] font-medium text-du-text transition-colors hover:bg-du-surface2/75"
                                >
                                  <CalendarDays className="size-4 text-du-text-dim" />
                                  {form.end_date ? fmtDateFull(form.end_date) : <span className="text-du-text-dim">Définir une date</span>}
                                </button>
                              </DatePicker>
                            </div>
                          </motion.div>

                          {/* ── Description ── */}
                          <motion.section variants={SECTION}>
                            <div className="mb-2 flex items-center gap-2">
                              <AlignLeft className="size-4.5 text-du-text-muted" />
                              <h4 className="text-[14.5px] font-bold text-du-text">Description / Entité</h4>
                            </div>
                            <AutoTextarea
                              value={form.description}
                              onChange={e => set({ description: e.target.value })}
                              minRows={2}
                              placeholder="Objectifs, périmètre, entité porteuse, points d'attention…"
                              className="min-h-[72px] rounded-xl bg-du-surface2/65 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-du-text transition-shadow placeholder:text-du-text-dim hover:bg-du-surface2 focus:bg-du-field focus:shadow-[inset_0_0_0_2px_var(--du-teal)]"
                            />
                          </motion.section>

                          {/* ── Étapes à cocher (avec dates début/fin et verrouillage du modèle) ── */}
                          <motion.section variants={SECTION}>
                            <div className="mb-2.5 flex flex-wrap items-center gap-2">
                              <CheckSquare className="size-5 text-du-text-muted" />
                              <h4 className="text-[15px] font-bold text-du-text">Étapes du projet</h4>
                              {stats.total > 0 && (
                                <span
                                  className={cn(
                                    'rounded-full px-2 py-0.5 text-[11.5px] font-bold tabular-nums',
                                    stats.allDone ? 'bg-du-success/15 text-du-success' : 'bg-du-surface2 text-du-text-muted',
                                  )}
                                >
                                  {stats.done}/{stats.total}
                                </span>
                              )}

                              <span className="flex-1" />

                              {/* Sélecteur de modèle OU cadenas de verrouillage */}
                              {locked ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 text-[12px] font-semibold text-amber-600 dark:text-amber-400">
                                      <Lock className="size-3.5" />
                                      Modèle verrouillé
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-72">
                                    Les étapes de ce projet ont déjà commencé à évoluer (cases cochées, dates ou modifications). Il n'est plus possible d'appliquer un autre modèle par-dessus.
                                  </TooltipContent>
                                </Tooltip>
                              ) : (
                                <Popover open={tplPopoverOpen} onOpenChange={setTplPopoverOpen}>
                                  <PopoverTrigger asChild>
                                    <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]">
                                      <Sparkles className="size-3.5 text-primary" />
                                      {form.templateName ? `Modèle : ${form.templateName}` : 'Appliquer un modèle'}
                                      <ChevronDown className="size-3.5 opacity-60" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent align="end" className="w-72 p-2">
                                    <PopoverHeader className="mt-0.5">Modèles d'étapes disponibles</PopoverHeader>
                                    {phaseTemplates.length === 0 ? (
                                      <p className="px-2 py-3 text-[12px] text-du-text-dim">Aucun modèle enregistré.</p>
                                    ) : (
                                      <ul className="flex max-h-60 flex-col gap-0.5 overflow-y-auto">
                                        {phaseTemplates.map(tpl => {
                                          const count = templateSteps(tpl).length;
                                          const selected = form.appliedTemplateId === tpl.id || form.templateName === tpl.name;
                                          return (
                                            <li key={tpl.id}>
                                              <button
                                                type="button"
                                                onClick={() => applyTemplateLocally(tpl)}
                                                className={cn(
                                                  'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors hover:bg-accent',
                                                  selected && 'bg-accent font-semibold',
                                                )}
                                              >
                                                <div className="min-w-0 flex-1">
                                                  <div className="truncate font-semibold text-du-text">
                                                    {tpl.name}
                                                    {Number(tpl.is_default) === 1 && (
                                                      <span className="ml-1.5 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                                                        Défaut
                                                      </span>
                                                    )}
                                                  </div>
                                                  <div className="text-[11px] text-du-text-dim">
                                                    {count} étape{count > 1 ? 's' : ''}
                                                  </div>
                                                </div>
                                                {selected && <Check className="size-4 shrink-0 text-primary" />}
                                              </button>
                                            </li>
                                          );
                                        })}
                                      </ul>
                                    )}
                                    {onOpenTemplates && (
                                      <div className="mt-1.5 border-t border-border pt-1.5">
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          className="w-full justify-start text-[12px] text-primary"
                                          onClick={() => { setTplPopoverOpen(false); onOpenTemplates(); }}
                                        >
                                          Gérer les modèles dans la fenêtre dédiée
                                        </Button>
                                      </div>
                                    )}
                                  </PopoverContent>
                                </Popover>
                              )}

                              {stats.done > 0 && (
                                <Button type="button" variant="secondary" size="sm" className="h-8 text-[12px]" onClick={() => setHideDone(h => !h)}>
                                  {hideDone ? <><Eye className="size-3.5" /> Afficher ({stats.done})</> : <><EyeOff className="size-3.5" /> Masquer cochées</>}
                                </Button>
                              )}
                            </div>

                            {stats.allDone && (
                              <motion.p
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-du-success"
                              >
                                <PartyPopper className="size-4" />
                                Toutes les étapes de ce projet sont cochées
                              </motion.p>
                            )}

                            <Reorder.Group
                              axis="y"
                              values={shownSteps}
                              onReorder={next => !hideDone && mutateSteps(() => next)}
                              className="flex flex-col gap-0.5"
                            >
                              <AnimatePresence initial={false}>
                                {shownSteps.map(step => (
                                  <StepRow
                                    key={step._uid}
                                    step={step}
                                    today={today}
                                    closed={closed}
                                    canReorder={!hideDone && form.steps.length > 1}
                                    onToggle={done => mutateSteps(list => list.map(s => (s._uid === step._uid ? { ...s, done } : s)))}
                                    onUpdate={patch => mutateSteps(list => list.map(s => (s._uid === step._uid ? { ...s, ...patch } : s)))}
                                    onRemove={() => mutateSteps(list => list.filter(s => s._uid !== step._uid))}
                                  />
                                ))}
                              </AnimatePresence>
                            </Reorder.Group>

                            {form.steps.length === 0 && (
                              <p className="rounded-xl border border-dashed border-border py-4 text-center text-[12.5px] text-du-text-dim">
                                Aucune étape définie. Ajoutez une étape ci-dessous ou appliquez un modèle.
                              </p>
                            )}

                            {hideDone && shownSteps.length === 0 && form.steps.length > 0 && (
                              <p className="py-2 pl-10 text-[12.5px] text-du-text-dim">Toutes les étapes sont cochées et masquées.</p>
                            )}

                            <div className="mt-2.5 pl-1 sm:pl-8">
                              <AnimatePresence mode="wait" initial={false}>
                                {composing ? (
                                  <StepComposer key="composer" onAdd={addStep} onClose={() => setComposing(false)} />
                                ) : (
                                  <motion.div key="btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                    <Button type="button" variant="secondary" size="sm" onClick={() => setComposing(true)}>
                                      <Plus /> Ajouter une étape
                                    </Button>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          </motion.section>
                        </motion.div>
                      </div>

                      {/* ── Message d'erreur ── */}
                      <AnimatePresence>
                        {error && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="shrink-0 overflow-hidden px-4 sm:px-7"
                          >
                            <p role="alert" className="my-2.5 flex items-center gap-2 rounded-lg bg-du-danger/10 px-3 py-2 text-[13px] font-semibold text-du-danger">
                              <AlertTriangle className="size-4 shrink-0" /> {error}
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* ── Pied de fenêtre (avec confirmation inline si modifié) ── */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-du-surface2/35 px-4 py-3 sm:px-6">
                        {confirmClose ? (
                          <>
                            <span className="text-[13px] font-semibold text-du-warning">
                              Modifications non enregistrées : fermer quand même ?
                            </span>
                            <span className="flex-1" />
                            <Button type="button" variant="outline" size="sm" onClick={() => setConfirmClose(false)}>
                              Continuer l'édition
                            </Button>
                            <Button type="button" variant="destructive" size="sm" onClick={onClose}>
                              Fermer sans enregistrer
                            </Button>
                          </>
                        ) : (
                          <>
                            <span className="hidden text-[11.5px] text-du-text-dim sm:inline">
                              Ctrl+Entrée pour enregistrer
                            </span>
                            <span className="flex-1" />
                            <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>
                              Annuler
                            </Button>
                            <Button
                              type="button"
                              onClick={submit}
                              disabled={saving}
                              className="min-w-32 shadow-md"
                              style={{ background: accentColor, color: '#fff' }}
                            >
                              {saving ? <Loader2 className="animate-spin" /> : (isEdit ? 'Enregistrer' : 'Créer le projet')}
                            </Button>
                          </>
                        )}
                      </div>
                    </motion.div>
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
