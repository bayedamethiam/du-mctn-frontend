import { useCallback, useMemo, useState } from 'react';
import { LayoutGroup } from 'motion/react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { PortfolioColumn } from './PortfolioColumn.jsx';
import { ProjectCardOverlay } from './ProjectCard.jsx';

const COLLAPSE_KEY = 'du_portefeuille_colonnes_repliees';

const collision = args => {
  const under = pointerWithin(args);
  return under.length ? under : closestCorners(args);
};

const readCollapsed = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '[]'));
  } catch {
    return new Set();
  }
};

/* Tableau en colonnes Trello des projets, groupés par statut simple.
 * Glisser-déposer une carte sur une autre colonne met à jour son statut avec annulation possible. */
export function PortfolioBoard({ columns, ctx, onAdd }) {
  const [activeId, setActiveId] = useState(null);
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }),
  );

  const byId = useMemo(
    () => new Map(columns.flatMap(c => c.items).map(p => [String(p.id), p])),
    [columns],
  );
  const active = activeId ? byId.get(activeId) : null;

  const toggle = useCallback(id => {
    setCollapsed(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...next]));
      } catch {
        // stockage indisponible
      }
      return next;
    });
  }, []);

  const onDragEnd = ({ active: a, over }) => {
    setActiveId(null);
    const project = byId.get(String(a.id));
    if (!project || !over || String(over.id) === String(project.status)) return;
    ctx.onMove(project, String(over.id));
  };

  return (
    <div className="tw relative overflow-hidden rounded-3xl bg-[linear-gradient(135deg,var(--du-hero-from)_0%,var(--du-hero-via)_55%,var(--du-hero-to)_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 -top-24 size-96 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--du-purple)_42%,transparent),transparent_70%)] blur-2xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-32 right-0 size-[28rem] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--du-teal)_38%,transparent),transparent_70%)] blur-2xl"
      />

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={({ active: a }) => setActiveId(String(a.id))}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <LayoutGroup>
          <div className="scrollbar-thin relative flex snap-x snap-mandatory items-start gap-3 overflow-x-auto p-4 sm:snap-none sm:p-5">
            {columns.map((column, i) => (
              <PortfolioColumn
                key={column.id}
                index={i}
                column={column}
                ctx={ctx}
                dragActive={Boolean(active)}
                collapsed={collapsed.has(column.id)}
                onToggleCollapse={() => toggle(column.id)}
                onAdd={onAdd}
              />
            ))}
          </div>
        </LayoutGroup>
        <DragOverlay dropAnimation={null}>
          {active ? <ProjectCardOverlay project={active} ctx={ctx} /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
