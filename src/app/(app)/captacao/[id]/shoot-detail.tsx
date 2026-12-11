"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleCheck,
  Clapperboard,
  Clock,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Alert, Badge, Button, buttonVariants, Card, EmptyState, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import { deleteItem, saveItem, setShootStatus, toggleScene } from "@/features/captacao/actions";
import {
  DESTINATIONS,
  EMPTY_ITEM,
  FEED_FORMATS,
  FORMATS,
  SHOOT_STATUS,
  itemSchema,
  progress,
  shootDateLabel,
  timeRange,
  type ItemInput,
} from "@/features/captacao/schemas";
import type { Person, ShootItemRow, ShootRow } from "../data";
import { ShootFormModal } from "../shoot-form";

export function ShootDetail({
  shoot,
  items: initialItems,
  people,
  clients,
  canEdit,
  canCheck,
  today,
}: {
  shoot: ShootRow;
  items: ShootItemRow[];
  people: Person[];
  clients: { id: string; name: string }[];
  canEdit: boolean;
  canCheck: boolean;
  today: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [editingShoot, setEditingShoot] = useState(false);
  const [editingItem, setEditingItem] = useState<ShootItemRow | "new-feed" | "new-stories" | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  // Mantém o estado local em dia quando o servidor devolve dados novos.
  const [seen, setSeen] = useState(initialItems);
  if (seen !== initialItems) {
    setSeen(initialItems);
    setItems(initialItems);
  }

  const total = progress(items);
  const teamNames = shoot.team.map((id) => people.find((p) => p.id === id)?.name).filter(Boolean);
  const isToday = shoot.shoot_date === today;

  function check(item: ShootItemRow, index: number, done: boolean) {
    setItems((list) =>
      list.map((i) => (i.id === item.id ? { ...i, scenes: i.scenes.map((s, k) => (k === index ? { ...s, done } : s)) } : i)),
    );
    toggleScene(shoot.id, item.id, index, done).then((r) => {
      if (!r.ok) {
        setError(r.error);
        router.refresh();
      }
    });
  }

  function status(next: "agendada" | "realizada" | "cancelada") {
    start(async () => {
      const r = await setShootStatus(shoot.id, next);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  return (
    <>
      <Link href="/captacao" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> Captações
      </Link>
      <PageHeader
        title={shoot.clientName}
        icon={Clapperboard}
        actions={
          <>
            <Link href={`/captacao/${shoot.id}/roteiro`} className={buttonVariants({ variant: "secondary" })}>
              <FileText /> Gerar documento
            </Link>
            {canEdit && (
              <Button variant="secondary" onClick={() => setEditingShoot(true)}>
                <Pencil /> Editar
              </Button>
            )}
          </>
        }
      >
        <Badge tone={SHOOT_STATUS[shoot.status].tone}>{SHOOT_STATUS[shoot.status].label}</Badge>
        {isToday && shoot.status === "agendada" && <Badge tone="brand">Hoje</Badge>}
      </PageHeader>

      {error && <Alert className="mb-4">{error}</Alert>}

      <Card className="mb-6 flex flex-col gap-3">
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-4 text-muted" aria-hidden /> {shootDateLabel(shoot.shoot_date)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-4 text-muted" aria-hidden /> {timeRange(shoot.start_time, shoot.end_time)}
          </span>
          {shoot.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 text-muted" aria-hidden /> {shoot.location}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4 text-muted" aria-hidden /> {teamNames.length ? teamNames.join(", ") : "Equipe não definida"}
          </span>
        </div>
        {shoot.notes && <p className="text-sm whitespace-pre-wrap text-muted">{shoot.notes}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-48 flex-1">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>Checklist gravado</span>
              <span>
                {total.done}/{total.total} · {total.percent}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={total.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do checklist">
              <div className="h-full rounded-full bg-success transition-all" style={{ width: `${total.percent}%` }} />
            </div>
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              {shoot.status !== "realizada" && (
                <Button size="sm" variant="secondary" loading={pending} onClick={() => status("realizada")}>
                  <CircleCheck /> Marcar como realizada
                </Button>
              )}
              {shoot.status === "agendada" && (
                <Button size="sm" variant="ghost" loading={pending} onClick={() => status("cancelada")}>
                  <XCircle /> Cancelar captação
                </Button>
              )}
              {shoot.status !== "agendada" && (
                <Button size="sm" variant="ghost" loading={pending} onClick={() => status("agendada")}>
                  Voltar para agendada
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {(["feed", "stories"] as const).map((dest) => {
          const list = items.filter((i) => i.destination === dest);
          const p = progress(list);
          return (
            <section key={dest} className="flex flex-col gap-3" aria-label={DESTINATIONS[dest]}>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold">{DESTINATIONS[dest]}</h2>
                <span className="text-xs text-muted">
                  {list.length} {list.length === 1 ? "conteúdo" : "conteúdos"}
                  {p.total > 0 && ` · ${p.done}/${p.total} gravados`}
                </span>
                <span className="flex-1" />
                {canEdit && (
                  <Button size="sm" variant="secondary" onClick={() => setEditingItem(dest === "feed" ? "new-feed" : "new-stories")}>
                    <Plus /> Adicionar
                  </Button>
                )}
              </div>
              {list.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={Clapperboard}
                    title={`Nada para ${DESTINATIONS[dest]} ainda`}
                    description={canEdit ? "Adicione o roteiro e o que precisa ser gravado." : undefined}
                  />
                </Card>
              ) : (
                list.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    canEdit={canEdit}
                    canCheck={canCheck}
                    onEdit={() => setEditingItem(item)}
                    onCheck={(k, done) => check(item, k, done)}
                  />
                ))
              )}
            </section>
          );
        })}
      </div>

      {editingShoot && (
        <ShootFormModal
          shoot={shoot}
          clients={clients}
          people={people}
          defaultDate={shoot.shoot_date}
          onClose={() => setEditingShoot(false)}
        />
      )}
      {editingItem && (
        <ItemModal
          shootId={shoot.id}
          item={typeof editingItem === "string" ? null : editingItem}
          destination={editingItem === "new-stories" ? "stories" : "feed"}
          onClose={() => setEditingItem(null)}
        />
      )}
    </>
  );
}

function ItemCard({
  item,
  canEdit,
  canCheck,
  onEdit,
  onCheck,
}: {
  item: ShootItemRow;
  canEdit: boolean;
  canCheck: boolean;
  onEdit: () => void;
  onCheck: (index: number, done: boolean) => void;
}) {
  const p = progress([item]);
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <Badge tone="brand">{FORMATS[item.format]}</Badge>
        <h3 className="min-w-0 flex-1 font-semibold">{item.title}</h3>
        {p.total > 0 && (
          <span className={cn("text-xs", p.done === p.total ? "text-success" : "text-muted")}>
            {p.done}/{p.total}
          </span>
        )}
        {canEdit && (
          <Button size="icon-sm" variant="ghost" aria-label={`Editar ${item.title}`} onClick={onEdit}>
            <Pencil />
          </Button>
        )}
      </div>
      {item.script && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Roteiro</p>
          <p className="text-sm whitespace-pre-wrap">{item.script}</p>
        </div>
      )}
      {item.scenes.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted">O que gravar</p>
          <ul className="flex flex-col gap-1">
            {item.scenes.map((s, k) => (
              <li key={k}>
                <label className={cn("flex items-start gap-2 rounded-md px-1 py-1 text-sm", canCheck && "cursor-pointer hover:bg-surface-2")}>
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    checked={s.done}
                    disabled={!canCheck}
                    onChange={(e) => onCheck(k, e.target.checked)}
                  />
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 grid size-4 shrink-0 place-items-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-brand",
                      s.done ? "border-success bg-success text-white" : "border-line-2 bg-surface",
                    )}
                  >
                    {s.done && <Check className="size-3" />}
                  </span>
                  <span className={cn(s.done && "text-muted line-through")}>{s.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      {item.notes && <p className="text-xs whitespace-pre-wrap text-muted">Obs.: {item.notes}</p>}
    </Card>
  );
}

function ItemModal({
  shootId,
  item,
  destination,
  onClose,
}: {
  shootId: string;
  item: ShootItemRow | null;
  destination: "feed" | "stories";
  onClose: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ItemInput>({
    resolver: zodResolver(itemSchema),
    defaultValues: item
      ? {
          destination: item.destination,
          format: item.format,
          title: item.title,
          script: item.script,
          scenes_text: item.scenes.map((s) => s.text).join("\n"),
          notes: item.notes,
        }
      : { ...EMPTY_ITEM, destination, format: destination === "stories" ? "stories" : "reels" },
  });
  const dest = watch("destination");

  const onSubmit = handleSubmit(() =>
    start(async () => {
      const r = await saveItem(shootId, item?.id ?? null, getValues());
      if (!r.ok) return setError(r.error);
      onClose();
      router.refresh();
    }),
  );

  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title={item ? "Editar" : "Novo"}
      accent="conteúdo"
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          {item &&
            (confirmDelete ? (
              <Button
                variant="danger"
                size="sm"
                loading={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteItem(shootId, item.id);
                    if (!r.ok) return setError(r.error);
                    onClose();
                    router.refresh();
                  })
                }
              >
                Confirmar exclusão
              </Button>
            ) : (
              <Button variant="danger-outline" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 /> Excluir
              </Button>
            ))}
          <span className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="form-conteudo" loading={pending}>
            Salvar
          </Button>
        </div>
      }
    >
      <form id="form-conteudo" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {error && <Alert className="sm:col-span-2">{error}</Alert>}
        <Field label="Onde vai" htmlFor="it-dest" error={errors.destination?.message} required>
          <Select
            id="it-dest"
            {...register("destination", {
              onChange: (e) => setValue("format", e.target.value === "stories" ? "stories" : "reels"),
            })}
          >
            <option value="feed">Feed</option>
            <option value="stories">Stories</option>
          </Select>
        </Field>
        <Field label="Formato" htmlFor="it-format" error={errors.format?.message} required>
          <Select id="it-format" {...register("format")}>
            {(dest === "stories" ? (["stories"] as const) : FEED_FORMATS).map((f) => (
              <option key={f} value={f}>
                {FORMATS[f]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Título" htmlFor="it-title" error={errors.title?.message} required className="sm:col-span-2">
          <Input id="it-title" placeholder="Ex.: Reels do prato do dia" {...register("title")} />
        </Field>
        <Field label="Roteiro" htmlFor="it-script" error={errors.script?.message} className="sm:col-span-2">
          <Textarea id="it-script" rows={6} placeholder="Gancho, falas, legenda na tela, CTA…" {...register("script")} />
        </Field>
        <Field
          label="O que gravar (uma cena por linha)"
          htmlFor="it-scenes"
          error={errors.scenes_text?.message}
          hint="Vira o checklist do dia. Ex.: fachada, close do prato, cliente falando…"
          className="sm:col-span-2"
        >
          <Textarea id="it-scenes" rows={5} {...register("scenes_text")} />
        </Field>
        <Field label="Observações" htmlFor="it-notes" error={errors.notes?.message} className="sm:col-span-2">
          <Textarea id="it-notes" rows={2} {...register("notes")} />
        </Field>
      </form>
    </Modal>
  );
}
