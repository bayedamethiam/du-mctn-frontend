import { forwardRef, memo, useCallback } from 'react';
import { motion } from 'motion/react';
import { useDraggable } from '@dnd-kit/core';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Coins,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  avatarColor,
  clampProgress,
  fmtDateFull,
  fmtDateShort,
  initials,
  isProjectLate,
  isStepLate,
  isTemplateLocked,
  memberFor,
  normalizeSteps,
  resolveProjectLineage,
  stepsStats,
} from './model.js';

export const CARD_SPRING = { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 };

/* Carte visuelle d'un projet (utilisée dans le tableau Trello et dans la vue par programme) :
 *   - fil d'Ariane Axe / Programme toujours lisible (même lorsque « Tous » est sélectionné) ;
 *   - un seul avancement global manuel (barre + %) ;
 *   - compteur d'étapes cochées avec aperçu détaillé au survol ;
 *   - indicateur de retard sur la date de fin projet ou sur les dates d'étapes ;
 *   - raccourci Rendez-vous, menu d'actions et avatar du chef de projet. */
export function ProjectCardView({
  project,
  ctx,
  overlay = false,
  dragging = false,
  draggable = true,
  dragHandle = {},
}) {
  const {
    team,
    statuses,
    closedCodes,
    today,
    currency,
    programById,
    axisById,
    canEdit,
    canDelete,
    onOpen,
    onMove,
    onDelete,
    onOpenMeetings,
  } = ctx;

  const { program, axis } = resolveProjectLineage(project, programById, axisById);
  const steps = normalizeSteps(project);
  const closed = closedCodes.includes(String(project.status || ''));
  const done = String(project.status) === 'termine' || Boolean(statuses.find(s => String(s.code) === String(project.status))?.meta?.done);
  const abandoned = closed && !done;
  const stats = stepsStats(steps, today, closed);
  const late = isProjectLate(project, steps, today, closedCodes);
  const locked = isTemplateLocked(project, steps);
  const progress = clampProgress(project.progress);
  const member = memberFor(team, project.responsible);
  const who = member?.name || project.responsible;
  const accentColor = program?.color || axis?.color || '#06b6d4';

  const endShort = fmtDateShort(project.end_date, today);
  const endFull = fmtDateFull(project.end_date);

  return (
    <div
      {...dragHandle}
      role="button"
      tabIndex={0}
      aria-label={`Projet : ${project.name}`}
      onClick={() => !overlay && onOpen(project)}
      onKeyDown={e => { if (e.key === 'Enter' && !overlay) onOpen(project); }}
      className={cn(
        'group relative rounded-xl bg-white p-3 text-left shadow-[0_1px_2px_rgba(9,30,66,0.18)] ring-1 ring-black/[0.06] outline-none transition-[box-shadow,transform,opacity] duration-200',
        'dark:bg-[#11264a] dark:shadow-[0_1px_2px_rgba(0,0,0,0.5)] dark:ring-white/[0.07]',
        'hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-8px_rgba(9,30,66,0.35)] focus-visible:ring-2 focus-visible:ring-primary',
        canEdit && draggable && !overlay && 'cursor-grab active:cursor-grabbing',
        !draggable && !overlay && 'cursor-pointer',
        dragging && 'opacity-35 saturate-50',
        overlay && 'cursor-grabbing shadow-[0_24px_48px_-12px_rgba(9,30,66,0.55)] ring-2 ring-primary/60',
        abandoned && 'opacity-70',
      )}
    >
      {/* ── Fil d'Ariane Axe / Programme (toujours visible) ── */}
      <div className="mb-2 flex flex-wrap items-center gap-1 pr-7">
        {axis && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-flex h-5 max-w-[125px] items-center gap-1 rounded-md px-1.5 text-[10px] font-bold"
                style={{
                  color: axis.color || '#3b82f6',
                  background: `color-mix(in srgb, ${axis.color || '#3b82f6'} 14%, transparent)`,
                }}
              >
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: axis.color || '#3b82f6' }} />
                <span className="truncate">{axis.code}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>Axe : {axis.code} - {axis.label}</TooltipContent>
          </Tooltip>
        )}
        {axis && program && <span className="text-[10px] font-bold text-du-text-dim">/</span>}
        {program && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-flex h-5 max-w-[165px] items-center gap-1 rounded-md px-1.5 text-[10px] font-bold text-white shadow-2xs"
                style={{ background: `linear-gradient(135deg, ${accentColor}, color-mix(in srgb, ${accentColor} 78%, #000))` }}
              >
                <span className="shrink-0">{program.code}</span>
                <span className="truncate font-medium opacity-90">{program.name}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <p className="font-semibold">{program.code} - {program.name}</p>
              {axis && <p className="opacity-80">Axe : {axis.label}</p>}
            </TooltipContent>
          </Tooltip>
        )}
        {Number(project.budget) > 0 && (
          <span className="ml-auto inline-flex h-5 items-center gap-1 rounded-md bg-du-surface2 px-1.5 text-[10px] font-semibold text-du-text-muted tabular-nums">
            <Coins className="size-2.5 text-du-text-dim" />
            {Number(project.budget)} {currency}
          </span>
        )}
      </div>

      {/* ── Titre et description ── */}
      <p className={cn('line-clamp-2 text-[13.5px] font-semibold leading-snug text-du-text', abandoned && 'line-through decoration-du-text-dim/60')}>
        {done && <CheckCircle2 className="mr-1 inline size-4 -translate-y-px text-du-success" />}
        {abandoned && <XCircle className="mr-1 inline size-4 -translate-y-px text-du-text-dim" />}
        {project.name}
      </p>

      {project.description && (
        <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-du-text-dim">
          {project.description}
        </p>
      )}

      {/* ── Avancement global manuel unique ── */}
      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="font-medium text-du-text-dim">Avancement global</span>
          <span className="font-bold tabular-nums" style={{ color: progress >= 100 ? 'var(--du-success)' : accentColor }}>
            {progress} %
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-du-surface2">
          <motion.div
            initial={false}
            animate={{ width: `${progress}%` }}
            transition={{ type: 'spring', stiffness: 220, damping: 28 }}
            className="h-full rounded-full"
            style={{ background: progress >= 100 ? 'var(--du-success)' : accentColor }}
          />
        </div>
      </div>

      {/* ── Pied de carte : étapes, échéance / retard, RDV, responsable ── */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {stats.total > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold tabular-nums',
                  stats.allDone
                    ? 'bg-du-success text-white'
                    : stats.lateCount > 0
                      ? 'bg-du-danger/12 text-du-danger ring-1 ring-du-danger/25'
                      : 'bg-du-surface2 text-du-text-muted',
                )}
                aria-label={`Étapes : ${stats.done} sur ${stats.total}`}
              >
                <CheckSquare className="size-3.5" />
                {stats.done}/{stats.total}
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-72">
              <p className="mb-1 font-semibold">Étapes ({stats.done}/{stats.total})</p>
              {steps.slice(0, 8).map(s => {
                const sLate = isStepLate(s, today, closed);
                return (
                  <span key={s._uid || s.key} className={cn('flex items-center gap-1.5 text-[11.5px]', s.done && 'line-through opacity-70')}>
                    <span>{s.done ? '✓' : '○'}</span>
                    <span className="truncate">{s.label}</span>
                    {s.end_date && (
                      <span className={cn('ml-auto shrink-0 text-[10px]', sLate ? 'font-bold text-red-400' : 'opacity-70')}>
                        {fmtDateShort(s.end_date, today)}
                      </span>
                    )}
                  </span>
                );
              })}
              {steps.length > 8 && <span className="mt-0.5 block opacity-70">… et {steps.length - 8} autre{steps.length - 8 > 1 ? 's' : ''}</span>}
            </TooltipContent>
          </Tooltip>
        )}

        {late ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex h-6 items-center gap-1 rounded-md bg-du-danger/12 px-1.5 text-[11px] font-bold text-du-danger ring-1 ring-du-danger/25">
                <AlertTriangle className="size-3" />
                {endShort ? endShort : 'En retard'}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {stats.lateCount > 0
                ? `${stats.lateCount} étape${stats.lateCount > 1 ? 's' : ''} en retard`
                : `Échéance dépassée (${endFull})`}
            </TooltipContent>
          </Tooltip>
        ) : endShort ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex h-6 items-center gap-1 rounded-md bg-du-surface2 px-1.5 text-[11px] font-medium text-du-text-muted">
                <CalendarDays className="size-3 text-du-text-dim" />
                {endShort}
              </span>
            </TooltipTrigger>
            <TooltipContent>Fin prévue : {endFull}</TooltipContent>
          </Tooltip>
        ) : null}

        {locked && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex size-6 items-center justify-center rounded-md text-du-text-dim/80" aria-label="Modèle verrouillé">
                <Lock className="size-3" />
              </span>
            </TooltipTrigger>
            <TooltipContent>Modèle verrouillé (suivi des étapes entamé)</TooltipContent>
          </Tooltip>
        )}

        {!overlay && onOpenMeetings && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onPointerDown={e => e.stopPropagation()}
                onClick={e => { e.stopPropagation(); onOpenMeetings(project); }}
                aria-label="Rendez-vous du projet"
                className="inline-flex size-6 items-center justify-center rounded-md text-du-text-dim transition-colors hover:bg-du-surface2 hover:text-primary"
              >
                <CalendarDays className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Rendez-vous du projet</TooltipContent>
          </Tooltip>
        )}

        <span className="flex-1" />

        {who && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-flex size-7 items-center justify-center rounded-full text-[10.5px] font-bold text-white shadow-sm ring-2 ring-white dark:ring-[#11264a]"
                style={{ background: member?.color || avatarColor(who) }}
              >
                {member?.initials || initials(who)}
              </span>
            </TooltipTrigger>
            <TooltipContent>{who}{member?.role ? ` · ${member.role}` : ''}</TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* ── Menu d'actions au survol / clavier ── */}
      {!overlay && (canEdit || canDelete || onOpenMeetings) && (
        <div
          className="absolute right-1.5 top-1.5"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => e.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Actions du projet"
                className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:bg-accent data-[state=open]:opacity-100"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {canEdit && (
                <DropdownMenuItem onSelect={() => onOpen(project)}>
                  <Pencil /> Modifier le projet
                </DropdownMenuItem>
              )}
              {canEdit && (
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <ArrowRightLeft /> Changer le statut
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    <DropdownMenuLabel>Statut du projet</DropdownMenuLabel>
                    {statuses.map(s => (
                      <DropdownMenuItem
                        key={s.code}
                        disabled={String(s.code) === String(project.status)}
                        onSelect={() => onMove(project, String(s.code))}
                      >
                        <span className="size-2.5 rounded-full" style={{ background: s.color || 'var(--du-text-dim)' }} />
                        {s.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              )}
              {onOpenMeetings && (
                <DropdownMenuItem onSelect={() => onOpenMeetings(project)}>
                  <CalendarDays /> Rendez-vous
                </DropdownMenuItem>
              )}
              {canDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => onDelete(project)}>
                    <Trash2 /> Supprimer
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}

/* Carte déplaçable dans une colonne du tableau Kanban */
export const ProjectCard = memo(
  forwardRef(function ProjectCard({ project, ctx }, outerRef) {
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
      id: String(project.id),
      data: { project },
      disabled: !ctx.canEdit,
    });
    const setRefs = useCallback(
      node => {
        setNodeRef(node);
        if (typeof outerRef === 'function') outerRef(node);
        else if (outerRef) outerRef.current = node;
      },
      [setNodeRef, outerRef],
    );
    return (
      <motion.li
        ref={setRefs}
        layout="position"
        layoutId={`project-${project.id}`}
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16 } }}
        transition={CARD_SPRING}
      >
        <ProjectCardView
          project={project}
          ctx={ctx}
          dragging={isDragging}
          dragHandle={{ ...attributes, ...listeners }}
        />
      </motion.li>
    );
  }),
);

/* Copie de la carte qui suit le curseur pendant le glisser-déposer */
export function ProjectCardOverlay({ project, ctx }) {
  return (
    <motion.div
      initial={{ scale: 1, rotate: 0 }}
      animate={{ scale: 1.03, rotate: 2 }}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
      className="tw w-[290px]"
    >
      <ProjectCardView project={project} ctx={ctx} overlay />
    </motion.div>
  );
}
