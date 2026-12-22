"use client";

import Link from "next/link";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Archive,
  ArrowUpDown,
  CalendarDays,
  Eye,
  GanttChart,
  KanbanSquare,
  List,
  MoreHorizontal,
  Palette,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Tag,
} from "lucide-react";
import { LabelsManager } from "./label-field";
import { PageHeader } from "@/components/shell/page-header";
import {
  Alert,
  Button,
  FilterMenu,
  Input,
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuTrigger,
  Modal,
  SegmentedControl,
} from "@/components/ui";
import { cn } from "@/lib/utils";
import { createBoard, deleteBoard, updateBoard } from "@/features/demandas/actions";
import {
  DEFAULT_DISPLAY,
  DISPLAY_OPTIONS,
  EMPTY_FILTERS,
  PRIORITIES,
  readDisplay,
  type TaskDisplay,
  filterTasks,
  readFilters,
  sortTasks,
  writeFilters,
  FILTER_PARAMS,
  type TaskFilters,
  type TaskSort,
} from "@/features/demandas/schemas";
import { WeekFilter } from "./week-filter";
import type { DemandasData, TaskView } from "@/features/demandas/types";
import { KanbanView } from "./kanban-view";
import { ListView } from "./list-view";
import { CalendarView } from "./calendar-view";
import { GanttView } from "./gantt-view";
import { TaskModal } from "./task-modal";
import { BulkBar, useSelection } from "./selection";

const VIEWS = [
  { id: "quadro", label: "Quadro", icon: KanbanSquare },
  { id: "lista", label: "Lista", icon: List },
  { id: "calendario", label: "Calendário", icon: CalendarDays },
  { id: "gantt", label: "Gantt", icon: GanttChart },
  { id: "arquivadas", label: "Arquivadas", icon: Archive },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

const FILTERS_KEY = "demandas:filtros";
const FILTERS_OPEN_KEY = "demandas:filtros-abertos";
const DISPLAY_KEY = "demandas:exibir";

/** Endereço de outro quadro levando junto visão e filtros. */
function boardQuery(boardId: string, view: string, filters: TaskFilters, sort: TaskSort) {
  const url = writeFilters(new URL("http://x"), filters, sort);
  url.searchParams.set("quadro", boardId);
  url.searchParams.set("visao", view);
  return url.searchParams.toString();
}

export function DemandasApp({ data }: { data: DemandasData }) {
  const params = useSearchParams();
  const [view, setView] = useState<ViewId>(() => {
    const v = params.get("visao");
    return VIEWS.some((x) => x.id === v) ? (v as ViewId) : "quadro";
  });
  // filtros vêm do endereço (?cliente=...), assim continuam ao recarregar a página
  const [filters, setFilters] = useState<TaskFilters>(() => readFilters(params).filters);
  const [sort, setSort] = useState<TaskSort>(() => readFilters(params).sort);
  const restored = useRef(false);

  // entrando pelo menu (sem filtros no endereço), volta aos últimos filtros usados neste navegador
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (
      [...new URLSearchParams(window.location.search).keys()].some((k) =>
        Object.values(FILTER_PARAMS).includes(k),
      )
    )
      return;
    try {
      const saved = window.localStorage.getItem(FILTERS_KEY);
      if (!saved) return;
      const r = readFilters(new URLSearchParams(saved));
      // a semana não volta sozinha: uma semana antiga salva confundiria quem abre a página
      setFilters({ ...r.filters, week: "" });
      setSort(r.sort);
    } catch {
      // navegador sem armazenamento: segue sem filtros salvos
    }
  }, []);

  // cada mudança de filtro vai para o endereço e fica lembrada
  useEffect(() => {
    if (!restored.current) return;
    const url = writeFilters(new URL(window.location.href), filters, sort);
    window.history.replaceState(null, "", url);
    try {
      const saved = writeFilters(new URL("http://x"), filters, sort).searchParams.toString();
      window.localStorage.setItem(FILTERS_KEY, saved);
    } catch {
      // sem armazenamento: o endereço já guarda os filtros
    }
  }, [filters, sort]);
  const [editing, setEditing] = useState<TaskView | "new" | null>(
    () => data.tasks.find((t) => t.id === params.get("demanda")) ?? null,
  );
  // link da notificação (?demanda=...): abre a demanda uma vez e tira o parâmetro do endereço
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("demanda")) return;
    url.searchParams.delete("demanda");
    window.history.replaceState(null, "", url);
  }, []);
  const [newInColumn, setNewInColumn] = useState<string | null>(null);
  const [boardModal, setBoardModal] = useState<"new" | "rename" | "delete" | "visual" | null>(null);
  const [labelsOpen, setLabelsOpen] = useState(false);
  // o que aparece em cada demanda no calendário (lembra a escolha neste navegador)
  const [display, setDisplay] = useState<TaskDisplay>(DEFAULT_DISPLAY);
  useEffect(() => {
    try {
      setDisplay(readDisplay(window.localStorage.getItem(DISPLAY_KEY)));
    } catch {
      // sem armazenamento: usa o padrão
    }
  }, []);
  const toggleDisplay = (key: keyof TaskDisplay) =>
    setDisplay((d) => {
      const next = { ...d, [key]: !d[key] };
      try {
        window.localStorage.setItem(DISPLAY_KEY, JSON.stringify(next));
      } catch {
        // ignora
      }
      return next;
    });
  // filtros podem ficar recolhidos (lembra a escolha neste navegador)
  const [filtersOpen, setFiltersOpen] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(FILTERS_OPEN_KEY) === "0") setFiltersOpen(false);
    } catch {
      // navegador sem armazenamento: fica aberto
    }
  }, []);
  const toggleFilters = () =>
    setFiltersOpen((open) => {
      try {
        window.localStorage.setItem(FILTERS_OPEN_KEY, open ? "0" : "1");
      } catch {
        // ignora
      }
      return !open;
    });
  const selection = useSelection();
  const canSelect = data.canEdit && (view === "quadro" || view === "lista" || view === "arquivadas");
  const { clear: clearSelection } = selection;
  // trocar de visão, de filtro ou de quadro limpa a seleção (evita arquivar o que não está na tela)
  useEffect(() => clearSelection(), [view, filters, data.board.id, clearSelection]);

  const changeView = (v: ViewId) => {
    setView(v);
    const url = new URL(window.location.href);
    url.searchParams.set("visao", v);
    window.history.replaceState(null, "", url);
  };

  const active = useMemo(() => data.tasks.filter((t) => !t.archived_at), [data.tasks]);
  const archived = useMemo(() => data.tasks.filter((t) => t.archived_at), [data.tasks]);
  const visible = useMemo(
    // no Quadro vale sempre a ordem do quadro (para arrastar fazer sentido)
    () =>
      sortTasks(
        filterTasks(view === "arquivadas" ? archived : active, filters),
        view === "quadro" ? "quadro" : sort,
      ),
    [active, archived, filters, sort, view],
  );
  const filtering = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const activeFilters = Object.values(filters).filter(Boolean).length;

  const openNew = (columnId?: string) => {
    setNewInColumn(columnId ?? null);
    setEditing("new");
  };

  return (
    <>
      <PageHeader
        title="Demandas"
        icon={KanbanSquare}
        actions={
          data.canEdit && (
            <Button onClick={() => openNew()}>
              <Plus /> Nova demanda
            </Button>
          )
        }
      ></PageHeader>

      {/* Quadros lado a lado: cada quadro é uma aba, e o "+ Novo quadro" fica no fim */}
      <nav aria-label="Quadros" className="mb-4 flex items-center gap-1 overflow-x-auto border-b border-line">
        {data.boards.map((b) => {
          const active = b.id === data.board.id;
          return (
            <Link
              key={b.id}
              href={`/demandas?${boardQuery(b.id, view, filters, sort)}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-medium whitespace-nowrap transition-colors",
                active
                  ? "border-brand text-ink"
                  : "border-transparent text-muted hover:border-line-2 hover:text-ink",
              )}
            >
              <KanbanSquare className="size-4" aria-hidden />
              {b.name}
            </Link>
          );
        })}
        {data.canEdit && (
          <button
            type="button"
            onClick={() => setBoardModal("new")}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 px-3 text-sm text-muted hover:text-ink"
          >
            <Plus className="size-4" aria-hidden /> Novo quadro
          </button>
        )}
        {data.canEdit && (
          <Menu>
            <MenuTrigger
              className="ml-auto inline-flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-surface"
              aria-label={`Opções do quadro ${data.board.name}`}
            >
              <MoreHorizontal className="size-4" />
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem onSelect={() => setBoardModal("rename")}>Renomear quadro</MenuItem>
              <MenuItem onSelect={() => setBoardModal("visual")}>
                <Palette /> Personalizar visual
              </MenuItem>
              <MenuItem onSelect={() => setLabelsOpen(true)}>
                <Tag /> Gerenciar etiquetas
              </MenuItem>
              {data.isAdmin && (
                <MenuItem onSelect={() => setBoardModal("delete")} className="text-danger">
                  <Trash2 /> Excluir quadro
                </MenuItem>
              )}
            </MenuContent>
          </Menu>
        )}
      </nav>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Visão" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              role="tab"
              aria-selected={view === v.id}
              onClick={() => changeView(v.id)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium",
                view === v.id ? "bg-brand text-brand-ink" : "text-muted hover:text-ink",
              )}
            >
              <v.icon className="size-3.5" aria-hidden />
              {v.label}
              {v.id === "arquivadas" && archived.length > 0 && (
                <span className="text-[10px] opacity-70">{archived.length}</span>
              )}
            </button>
          ))}
        </div>
        {view === "calendario" && (
          <Menu>
            <MenuTrigger className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-medium text-muted hover:text-ink">
              <Eye className="size-3.5" aria-hidden />
              Exibir
            </MenuTrigger>
            <MenuContent align="end">
              <MenuLabel>Mostrar em cada demanda</MenuLabel>
              {DISPLAY_OPTIONS.map((o) => (
                <MenuCheckboxItem
                  key={o.key}
                  checked={display[o.key]}
                  onCheckedChange={() => toggleDisplay(o.key)}
                >
                  {o.label}
                </MenuCheckboxItem>
              ))}
            </MenuContent>
          </Menu>
        )}
        <button
          type="button"
          onClick={toggleFilters}
          aria-expanded={filtersOpen}
          aria-controls="filtros-demandas"
          className={cn(
            view !== "calendario" && "ml-auto",
            "inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-medium text-muted hover:text-ink",
          )}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden />
          {filtersOpen ? "Esconder filtros" : "Mostrar filtros"}
          {!filtersOpen && activeFilters > 0 && (
            <span className="rounded-full bg-brand px-1.5 text-[10px] text-brand-ink">{activeFilters}</span>
          )}
        </button>
      </div>

      {!filtersOpen && filtering && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>
            {activeFilters} {activeFilters === 1 ? "filtro ativo" : "filtros ativos"}
          </span>
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
            Limpar filtros
          </Button>
        </div>
      )}
      <div id="filtros-demandas" hidden={!filtersOpen} className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-56">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <Input
            aria-label="Buscar demanda"
            placeholder="Buscar demanda"
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            className="h-8 bg-surface pl-9"
          />
        </div>
        <WeekFilter value={filters.week} onChange={(week) => setFilters((f) => ({ ...f, week }))} />
        <FilterMenu
          label="Cliente"
          value={filters.client}
          onChange={(v) => setFilters((f) => ({ ...f, client: v }))}
          options={[
            { value: "", label: "Todos os clientes" },
            { value: "none", label: "Sem cliente" },
            ...data.clients.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <FilterMenu
          label="Prioridade"
          value={filters.priority}
          icon={<SlidersHorizontal className="size-3.5 text-muted" aria-hidden />}
          onChange={(v) => setFilters((f) => ({ ...f, priority: v }))}
          options={[
            { value: "", label: "Toda prioridade" },
            ...PRIORITIES.map((p) => ({
              value: p.value,
              label: p.label,
              leading: <span className={cn("size-2 rounded-full", p.dot)} />,
            })),
            { value: "none", label: "Sem prioridade" },
          ]}
        />
        <FilterMenu
          label="Responsável"
          value={filters.assignee}
          onChange={(v) => setFilters((f) => ({ ...f, assignee: v }))}
          options={[
            { value: "", label: "Todos os responsáveis" },
            { value: data.userId, label: "Minhas demandas" },
            ...data.people.filter((p) => p.id !== data.userId).map((p) => ({ value: p.id, label: p.name })),
            { value: "none", label: "Sem responsável" },
          ]}
        />
        <FilterMenu
          label="Tipo"
          value={filters.type}
          onChange={(v) => setFilters((f) => ({ ...f, type: v }))}
          options={[
            { value: "", label: "Todos os tipos" },
            { value: "demanda", label: "Demandas" },
            { value: "post", label: "Posts" },
          ]}
        />
        <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full bg-surface px-3 text-xs font-medium select-none hover:bg-surface-2">
          <input
            type="checkbox"
            className="size-3.5 accent-brand"
            checked={filters.done === "ocultar"}
            onChange={(e) => setFilters((f) => ({ ...f, done: e.target.checked ? "ocultar" : "" }))}
          />
          Ocultar concluídas
        </label>
        {view !== "quadro" && (
          <FilterMenu
            label="Ordenar"
            value={sort}
            icon={<ArrowUpDown className="size-3.5 text-muted" aria-hidden />}
            onChange={(v) => setSort(v as TaskSort)}
            options={[
              { value: "quadro", label: "Ordem do quadro" },
              { value: "prazo", label: "Prazo" },
              { value: "cliente", label: "Cliente (A–Z)" },
              { value: "titulo", label: "Título (A–Z)" },
            ]}
          />
        )}
        {filtering && (
          <Button variant="ghost" size="sm" onClick={() => setFilters(EMPTY_FILTERS)}>
            Limpar filtros
          </Button>
        )}
      </div>

      {view === "quadro" && (
        <KanbanView
          data={data}
          tasks={visible}
          onOpen={(t) => setEditing(t)}
          onNew={data.canEdit ? openNew : undefined}
          selection={canSelect ? selection : undefined}
        />
      )}
      {(view === "lista" || view === "arquivadas") && (
        <ListView
          data={data}
          tasks={visible}
          archived={view === "arquivadas"}
          onOpen={(t) => setEditing(t)}
          selection={canSelect ? selection : undefined}
        />
      )}
      {view === "calendario" && (
        <CalendarView
          tasks={visible}
          columns={data.columns}
          labels={data.labels}
          display={display}
          hideDone={filters.done === "ocultar"}
          onOpen={(t) => setEditing(t)}
        />
      )}
      {view === "gantt" && <GanttView tasks={visible} columns={data.columns} onOpen={(t) => setEditing(t)} />}

      {editing && (
        <TaskModal
          key={editing === "new" ? "new" : editing.id}
          data={data}
          task={editing === "new" ? null : editing}
          defaultColumnId={newInColumn ?? data.columns[0]?.id}
          onClose={() => setEditing(null)}
        />
      )}

      {canSelect && <BulkBar selection={selection} archived={view === "arquivadas"} data={data} />}

      <BoardModals mode={boardModal} onClose={() => setBoardModal(null)} data={data} />
      {labelsOpen && <LabelsManager data={data} onClose={() => setLabelsOpen(false)} />}
    </>
  );
}

function BoardModals({
  mode,
  onClose,
  data,
}: {
  mode: "new" | "rename" | "delete" | "visual" | null;
  onClose: () => void;
  data: DemandasData;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [cardImage, setCardImage] = useState(data.board.card_image);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const close = () => {
    setError("");
    setName("");
    onClose();
  };
  if (!mode) return null;

  const run = (
    fn: () => Promise<{ ok: boolean; error?: string; data?: { id: string } }>,
    after?: (id?: string) => void,
  ) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Não foi possível salvar.");
      close();
      after?.(r.data?.id);
      router.refresh();
    });

  if (mode === "delete") {
    return (
      <Modal
        open
        onOpenChange={(v) => !v && close()}
        title="Excluir"
        accent="quadro"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={close}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={pending}
              disabled={name.trim() !== data.board.name}
              onClick={() =>
                run(
                  () => deleteBoard(data.board.id),
                  () => router.replace("/demandas"),
                )
              }
            >
              Excluir para sempre
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          {error && <Alert>{error}</Alert>}
          <p>
            Apaga <strong>{data.board.name}</strong> com todas as demandas e anexos, inclusive as arquivadas.
            Não dá para desfazer.
          </p>
          <label htmlFor="confirm-board" className="text-xs text-muted">
            Digite o nome do quadro para confirmar
          </label>
          <Input
            id="confirm-board"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
          />
        </div>
      </Modal>
    );
  }

  if (mode === "visual") {
    return (
      <Modal
        open
        onOpenChange={(v) => !v && close()}
        title="Personalizar"
        accent="visual"
        size="sm"
        footer={
          <Button
            loading={pending}
            onClick={() => run(() => updateBoard({ boardId: data.board.id, card_image: cardImage }))}
          >
            Salvar
          </Button>
        }
      >
        <div className="flex flex-col gap-3">
          {error && <Alert>{error}</Alert>}
          <p className="text-xs text-muted">Imagem no card (usa a primeira imagem anexada à demanda):</p>
          <SegmentedControl
            label="Imagem no card"
            value={cardImage}
            onChange={setCardImage}
            options={[
              { value: "miniatura", label: "Miniatura" },
              { value: "capa", label: "Capa" },
              { value: "sem", label: "Sem imagem" },
            ]}
          />
        </div>
      </Modal>
    );
  }

  const isNew = mode === "new";
  return (
    <Modal
      open
      onOpenChange={(v) => !v && close()}
      title={isNew ? "Novo" : "Renomear"}
      accent="quadro"
      size="sm"
      footer={
        <Button type="submit" form="form-quadro" loading={pending}>
          {isNew ? "Criar quadro" : "Salvar"}
        </Button>
      }
    >
      <form
        id="form-quadro"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const value = name || (isNew ? "" : data.board.name);
          if (isNew)
            run(
              () => createBoard(value),
              (id) => id && router.push(`/demandas?quadro=${id}`),
            );
          else run(() => updateBoard({ boardId: data.board.id, name: value }));
        }}
      >
        {error && <Alert>{error}</Alert>}
        <label htmlFor="nome-quadro" className="text-xs text-muted">
          Nome do quadro
        </label>
        <Input
          id="nome-quadro"
          defaultValue={isNew ? "" : data.board.name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
        {isNew && <p className="text-xs text-muted">Começa com as colunas A fazer, Fazendo e Feito.</p>}
      </form>
    </Modal>
  );
}
