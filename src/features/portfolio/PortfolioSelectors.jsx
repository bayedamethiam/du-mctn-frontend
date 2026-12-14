import { AnimatePresence, motion } from 'motion/react';
import { Check, FolderKanban, Layers, Pencil, Plus, Settings2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const CARD_TRANSITION = { type: 'spring', stiffness: 420, damping: 32 };

function selectedCardStyle(color, selected) {
  if (!selected) return undefined;
  return {
    background: `color-mix(in srgb, ${color} 12%, var(--du-surface))`,
    borderColor: color,
    boxShadow: `0 10px 26px -10px color-mix(in srgb, ${color} 55%, transparent), 0 0 0 1px color-mix(in srgb, ${color} 30%, transparent)`,
  };
}

/* Sélecteurs en cascade sous forme de cartes interactives :
 *   1. Ligne Axes NDT (Tous les axes + une carte par axe)
 *   2. Ligne Programmes (Tous les programmes + uniquement ceux de l'axe sélectionné) */
export function PortfolioSelectors({
  planShort,
  currency,
  axes,
  allPrograms,
  filteredPrograms,
  allProjects,
  axisFilter,
  programFilter,
  onSelectAxis,
  onSelectProgram,
  perms,
  onManageAxes,
  onCreateProgram,
  onEditProgram,
  onDeleteProgram,
}) {
  const validAxisIds = new Set(axes.map(a => String(a.id)));
  const orphanPrograms = allPrograms.filter(p => !p.axis_id || !validAxisIds.has(String(p.axis_id)));
  const selectedAxisObj = axes.find(a => String(a.id) === String(axisFilter)) || null;

  const projectCountByProg = new Map();
  for (const pr of allProjects) {
    const k = String(pr.program_id);
    projectCountByProg.set(k, (projectCountByProg.get(k) || 0) + 1);
  }

  const countForAxis = axisId => {
    const progs = axisId === 'none'
      ? orphanPrograms
      : allPrograms.filter(p => String(p.axis_id) === String(axisId));
    const projCount = progs.reduce((s, p) => s + (projectCountByProg.get(String(p.id)) ?? Number(p.projects_count || 0)), 0);
    return { progCount: progs.length, projCount };
  };

  const scopeProjectsCount = filteredPrograms.reduce(
    (s, p) => s + (projectCountByProg.get(String(p.id)) ?? Number(p.projects_count || 0)),
    0,
  );
  const scopeBudget = filteredPrograms.reduce((s, p) => s + (Number(p.budget) || 0), 0);

  return (
    <div className="mb-5 flex flex-col gap-4">
      {/* ── Ligne 1 : Axes NDT ── */}
      <section aria-label={`Axes ${planShort}`}>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Layers className="size-4 text-primary" />
          <h2 className="text-[12px] font-bold uppercase tracking-wider text-du-text-muted">
            Axes {planShort}
          </h2>
          <span className="rounded-full bg-du-surface2 px-2 py-0.5 text-[11px] font-semibold text-du-text-dim tabular-nums">
            {axes.length}
          </span>
          <span className="flex-1" />
          {perms.axes && (
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-[11.5px]" onClick={onManageAxes}>
              <Settings2 className="size-3.5" /> Gérer les axes
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {/* Carte Tous les axes */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.985 }}
            transition={CARD_TRANSITION}
            onClick={() => onSelectAxis('all')}
            style={selectedCardStyle('#06b6d4', axisFilter === 'all')}
            className={cn(
              'group relative flex flex-col items-start rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary',
              axisFilter === 'all'
                ? 'text-du-text'
                : 'border-border bg-card/90 text-du-text hover:border-primary/40 hover:bg-card',
            )}
          >
            <div className="flex w-full items-center gap-2">
              <span className="inline-flex h-5 items-center rounded-md bg-primary/15 px-1.5 text-[10.5px] font-bold text-primary">
                TOUS
              </span>
              <span className="truncate text-[13px] font-bold">Tous les axes</span>
              <span className="flex-1" />
              {axisFilter === 'all' && (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[11.5px] text-du-text-dim tabular-nums">
              {allPrograms.length} programme{allPrograms.length > 1 ? 's' : ''} · {allProjects.length} projet{allProjects.length > 1 ? 's' : ''}
            </p>
          </motion.button>

          {/* Une carte par axe */}
          {axes.map(ax => {
            const active = String(axisFilter) === String(ax.id);
            const color = ax.color || '#3b82f6';
            const { progCount, projCount } = countForAxis(ax.id);
            return (
              <motion.button
                key={ax.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                transition={CARD_TRANSITION}
                onClick={() => onSelectAxis(String(ax.id))}
                style={selectedCardStyle(color, active)}
                className={cn(
                  'group relative flex flex-col items-start overflow-hidden rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  active
                    ? 'text-du-text'
                    : 'border-border bg-card/90 text-du-text hover:bg-card',
                )}
              >
                <div className="absolute inset-x-0 top-0 h-1" style={{ background: color, opacity: active ? 1 : 0.65 }} />
                <div className="flex w-full items-center gap-2 pt-0.5">
                  <span
                    className="inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[10.5px] font-bold text-white shadow-xs"
                    style={{ background: color }}
                  >
                    {ax.code}
                  </span>
                  <span className="truncate text-[13px] font-bold">{ax.label}</span>
                  <span className="flex-1" />
                  {active && (
                    <span
                      className="flex size-5 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                      style={{ background: color }}
                    >
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[11.5px] text-du-text-dim tabular-nums">
                  {progCount} programme{progCount > 1 ? 's' : ''} · {projCount} projet{projCount > 1 ? 's' : ''}
                </p>
              </motion.button>
            );
          })}

          {/* Carte Sans axe (si nécessaire) */}
          {orphanPrograms.length > 0 && (() => {
            const active = axisFilter === 'none';
            const { progCount, projCount } = countForAxis('none');
            return (
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
                transition={CARD_TRANSITION}
                onClick={() => onSelectAxis('none')}
                style={selectedCardStyle('#64748b', active)}
                className={cn(
                  'group relative flex flex-col items-start rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  active ? 'text-du-text' : 'border-border bg-card/90 text-du-text hover:bg-card',
                )}
              >
                <div className="flex w-full items-center gap-2">
                  <span className="inline-flex h-5 items-center rounded-md bg-du-surface2 px-1.5 text-[10.5px] font-bold text-du-text-muted">
                    -
                  </span>
                  <span className="truncate text-[13px] font-bold">Sans axe</span>
                  <span className="flex-1" />
                  {active && (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-500 text-white">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[11.5px] text-du-text-dim tabular-nums">
                  {progCount} programme{progCount > 1 ? 's' : ''} · {projCount} projet{projCount > 1 ? 's' : ''}
                </p>
              </motion.button>
            );
          })()}
        </div>
      </section>

      {/* ── Ligne 2 : Programmes (filtrés par l'axe sélectionné) ── */}
      <section aria-label="Programmes">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <FolderKanban className="size-4 text-primary" />
          <h2 className="text-[12px] font-bold uppercase tracking-wider text-du-text-muted">
            Programmes
          </h2>
          {selectedAxisObj && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
              style={{
                color: selectedAxisObj.color || '#3b82f6',
                background: `color-mix(in srgb, ${selectedAxisObj.color || '#3b82f6'} 14%, transparent)`,
              }}
            >
              <span className="size-1.5 rounded-full" style={{ background: selectedAxisObj.color || '#3b82f6' }} />
              {selectedAxisObj.code} - {selectedAxisObj.label}
            </span>
          )}
          {axisFilter === 'none' && (
            <span className="rounded-full bg-du-surface2 px-2.5 py-0.5 text-[11px] font-semibold text-du-text-muted">
              Sans axe rattaché
            </span>
          )}
          <span className="rounded-full bg-du-surface2 px-2 py-0.5 text-[11px] font-semibold text-du-text-dim tabular-nums">
            {filteredPrograms.length}
          </span>
          <span className="flex-1" />
          {perms.progCreate && (
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-[11.5px]" onClick={onCreateProgram}>
              <Plus className="size-3.5" /> Nouveau programme
            </Button>
          )}
        </div>

        <motion.div
          key={`progs-${axisFilter}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="scrollbar-thin flex gap-2.5 overflow-x-auto pb-1.5 pt-0.5"
        >
          {/* Carte Tous les programmes (de l'axe actif) */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.985 }}
            transition={CARD_TRANSITION}
            onClick={() => onSelectProgram('all')}
            style={selectedCardStyle(selectedAxisObj?.color || '#06b6d4', programFilter === 'all')}
            className={cn(
              'flex min-w-[205px] max-w-[225px] shrink-0 flex-col justify-between rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary',
              programFilter === 'all'
                ? 'text-du-text'
                : 'border-border bg-card/90 text-du-text hover:border-primary/40 hover:bg-card',
            )}
          >
            <div className="flex w-full items-center gap-2">
              <span className="inline-flex h-5 items-center rounded-md bg-primary/15 px-1.5 text-[10.5px] font-bold text-primary">
                TOUS
              </span>
              <span className="truncate text-[12.5px] font-bold">
                {selectedAxisObj ? `Tous (${selectedAxisObj.code})` : 'Tous les programmes'}
              </span>
              <span className="flex-1" />
              {programFilter === 'all' && (
                <span
                  className="flex size-4.5 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                  style={{ background: selectedAxisObj?.color || '#06b6d4' }}
                >
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-du-text-dim tabular-nums">
              <span>{scopeProjectsCount} projet{scopeProjectsCount > 1 ? 's' : ''}</span>
              {scopeBudget > 0 && <span className="font-semibold text-du-text-muted">{scopeBudget.toFixed(1)} {currency}</span>}
            </div>
          </motion.button>

          <AnimatePresence mode="popLayout" initial={false}>
            {filteredPrograms.map(prog => {
              const active = String(programFilter) === String(prog.id);
              const color = prog.color || '#06b6d4';
              const projCount = projectCountByProg.get(String(prog.id)) ?? Number(prog.projects_count || 0);
              const pct = Math.min(100, Math.max(0, Math.round(Number(prog.progress) || 0)));

              return (
                <motion.div
                  key={prog.id}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  whileHover={{ y: -2 }}
                  transition={CARD_TRANSITION}
                  style={selectedCardStyle(color, active)}
                  onClick={() => onSelectProgram(String(prog.id))}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectProgram(String(prog.id)); } }}
                  className={cn(
                    'group relative flex min-w-[230px] max-w-[265px] shrink-0 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary',
                    active
                      ? 'text-du-text'
                      : 'border-border bg-card/90 text-du-text hover:bg-card',
                  )}
                >
                  <div className="absolute inset-x-0 top-0 h-1" style={{ background: color, opacity: active ? 1 : 0.6 }} />
                  <div className="flex w-full items-start gap-2 pt-0.5">
                    <span
                      className="inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[10.5px] font-bold text-white shadow-xs"
                      style={{ background: color }}
                    >
                      {prog.code}
                    </span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="line-clamp-1 flex-1 text-[12.5px] font-bold leading-5 text-du-text">
                          {prog.name}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-72">
                        <p className="font-semibold">{prog.code} - {prog.name}</p>
                        {prog.description && <p className="mt-0.5 opacity-80">{prog.description}</p>}
                      </TooltipContent>
                    </Tooltip>

                    {/* Actions rapides au survol (ou pastille de sélection) */}
                    <div
                      className="flex shrink-0 items-center gap-0.5"
                      onClick={e => e.stopPropagation()}
                    >
                      {perms.progUpdate && (
                        <button
                          type="button"
                          onClick={() => onEditProgram(prog)}
                          title="Modifier le programme"
                          aria-label={`Modifier ${prog.code}`}
                          className="rounded p-1 text-du-text-dim opacity-0 transition hover:bg-du-surface2 hover:text-du-text group-hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Pencil className="size-3" />
                        </button>
                      )}
                      {perms.progDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteProgram(prog)}
                          title="Supprimer le programme"
                          aria-label={`Supprimer ${prog.code}`}
                          className="rounded p-1 text-du-text-dim opacity-0 transition hover:bg-du-danger/10 hover:text-du-danger group-hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      )}
                      {active && (
                        <span
                          className="ml-0.5 flex size-4.5 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                          style={{ background: color }}
                        >
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Barre de progression + compteurs */}
                  <div className="mt-2">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-du-text-dim tabular-nums">
                      <span>{projCount} projet{projCount > 1 ? 's' : ''}</span>
                      <span className="flex items-center gap-2">
                        {Number(prog.budget) > 0 && <span>{Number(prog.budget)} {currency}</span>}
                        <strong className="font-bold" style={{ color }}>{pct}%</strong>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-du-surface2">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, background: color }}
                      />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {filteredPrograms.length === 0 && (
            <div className="flex min-w-[260px] items-center justify-center rounded-xl border border-dashed border-border bg-card/50 px-4 py-3 text-[12px] text-du-text-dim">
              Aucun programme rattaché à cet axe.
            </div>
          )}
        </motion.div>
      </section>
    </div>
  );
}
