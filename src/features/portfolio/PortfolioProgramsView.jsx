import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ChevronDown, Coins, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ProjectCardView } from './ProjectCard.jsx';

/* Vue secondaire « Par programme » : programmes groupés par axe NDT (si « Tous les axes »),
 * dépliables avec grille de cartes projets identiques à la vue Tableau. */
export function PortfolioProgramsView({
  axes,
  programs,
  projects,
  axisFilter,
  currency,
  progressMode,
  refData,
  perms,
  ctx,
  onEditProgram,
  onDeleteProgram,
  onCreateProjectInProgram,
}) {
  const [closedMap, setClosedMap] = useState({});

  const toggle = id => setClosedMap(prev => ({ ...prev, [id]: !prev[id] }));

  const projectsByProg = new Map();
  for (const pr of projects) {
    const k = String(pr.program_id);
    if (!projectsByProg.has(k)) projectsByProg.set(k, []);
    projectsByProg.get(k).push(pr);
  }

  const renderProgram = prog => {
    const list = projectsByProg.get(String(prog.id)) || [];
    const isOpen = !closedMap[prog.id];
    const color = prog.color || '#06b6d4';
    const pct = Math.min(100, Math.max(0, Math.round(Number(prog.progress) || 0)));
    const statusLabel = refData.label('program_status', prog.status);
    const statusColor = refData.color('program_status', prog.status, color);
    const budgetGap = (prog.projects_count || 0) > 0
      ? Math.round(((Number(prog.budget) || 0) - (Number(prog.projects_budget) || 0)) * 100) / 100
      : 0;

    return (
      <div
        key={prog.id}
        className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition-shadow hover:shadow-md"
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => toggle(prog.id)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(prog.id); } }}
          className="flex flex-wrap items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-du-surface2/50"
        >
          <span
            className="inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 text-[12px] font-bold text-white shadow-xs"
            style={{ background: color }}
          >
            {prog.code}
          </span>

          <div className="min-w-[200px] flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[14.5px] font-bold text-du-text">{prog.name}</h3>
              {statusLabel && (
                <span
                  className="inline-flex h-5 items-center rounded-full px-2 text-[10.5px] font-bold"
                  style={{
                    color: statusColor,
                    background: `color-mix(in srgb, ${statusColor} 14%, transparent)`,
                  }}
                >
                  {statusLabel}
                </span>
              )}
              {budgetGap !== 0 && (
                <span
                  title={`Écart budgétaire : programme ${prog.budget} vs projets ${prog.projects_budget} ${currency}`}
                  className="inline-flex h-5 items-center gap-1 rounded-full bg-du-warning/15 px-2 text-[10.5px] font-semibold text-du-warning"
                >
                  <AlertTriangle className="size-3" />
                  Écart {budgetGap > 0 ? '+' : ''}{budgetGap}
                </span>
              )}
            </div>
            {prog.description && (
              <p className="mt-0.5 line-clamp-1 text-[12px] text-du-text-dim">{prog.description}</p>
            )}
          </div>

          <div className="flex items-center gap-4 text-[12px] tabular-nums">
            <div className="text-right">
              <div className="font-bold text-du-text">
                {list.length} projet{list.length > 1 ? 's' : ''}
              </div>
              {Number(prog.budget) > 0 && (
                <div className="flex items-center justify-end gap-1 text-[11px] text-du-text-dim">
                  <Coins className="size-3" /> {Number(prog.budget)} {currency}
                </div>
              )}
            </div>

            <div className="w-24">
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-du-text-dim">{progressMode === 'projects' ? 'Auto' : 'Avanc.'}</span>
                <span className="font-bold" style={{ color }}>{pct} %</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-du-surface2">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
            {perms.projCreate && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 gap-1 px-2 text-[11.5px]"
                onClick={() => onCreateProjectInProgram(prog)}
              >
                <Plus className="size-3.5" /> Projet
              </Button>
            )}
            {perms.progUpdate && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Modifier ${prog.code}`}
                onClick={() => onEditProgram(prog)}
              >
                <Pencil className="size-3.5" />
              </Button>
            )}
            {perms.progDelete && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Supprimer ${prog.code}`}
                className="hover:text-du-danger"
                onClick={() => onDeleteProgram(prog)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </div>

          <ChevronDown
            className={cn('size-4 text-du-text-dim transition-transform duration-200', isOpen && 'rotate-180')}
          />
        </div>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden border-t border-border bg-du-surface2/35"
            >
              <div className="p-4">
                {list.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/60 py-6 text-center text-[12.5px] text-du-text-dim">
                    <FolderOpen className="size-5 opacity-60" />
                    <span>Aucun projet affiché dans ce programme.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {list.map(project => (
                      <ProjectCardView key={project.id} project={project} ctx={ctx} draggable={false} />
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  if (programs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/70 py-14 text-center text-[13.5px] text-du-text-dim">
        <FolderOpen className="size-7 opacity-50" />
        Aucun programme ne correspond aux filtres sélectionnés.
      </div>
    );
  }

  if (axisFilter !== 'all') {
    return <div className="flex flex-col gap-3">{programs.map(renderProgram)}</div>;
  }

  const validAxisIds = new Set(axes.map(a => String(a.id)));
  const orphanProgs = programs.filter(p => !p.axis_id || !validAxisIds.has(String(p.axis_id)));

  return (
    <div className="flex flex-col gap-7">
      {axes.map(ax => {
        const axProgs = programs.filter(p => String(p.axis_id) === String(ax.id));
        if (axProgs.length === 0) return null;
        const countProjects = axProgs.reduce((s, p) => s + (projectsByProg.get(String(p.id))?.length || 0), 0);
        return (
          <section key={ax.id}>
            <div className="mb-3 flex items-center gap-2.5 border-b border-border pb-2">
              <span className="h-5 w-1 rounded-full" style={{ background: ax.color || '#3b82f6' }} />
              <span
                className="rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white"
                style={{ background: ax.color || '#3b82f6' }}
              >
                {ax.code}
              </span>
              <h3 className="font-serif text-[19px] font-semibold text-du-text">{ax.label}</h3>
              <span className="ml-auto text-[12px] text-du-text-dim tabular-nums">
                {axProgs.length} programme{axProgs.length > 1 ? 's' : ''} · {countProjects} projet{countProjects > 1 ? 's' : ''}
              </span>
            </div>
            <div className="flex flex-col gap-3">{axProgs.map(renderProgram)}</div>
          </section>
        );
      })}

      {orphanProgs.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2.5 border-b border-border pb-2">
            <span className="h-5 w-1 rounded-full bg-du-text-dim" />
            <h3 className="font-serif text-[19px] font-semibold text-du-text-muted">Sans axe</h3>
            <span className="ml-auto text-[12px] text-du-text-dim">{orphanProgs.length} programme{orphanProgs.length > 1 ? 's' : ''}</span>
          </div>
          <div className="flex flex-col gap-3">{orphanProgs.map(renderProgram)}</div>
        </section>
      )}
    </div>
  );
}
