"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CalendarDays, Clapperboard, Clock, MapPin, Plus, Users } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Badge, Button, Card, EmptyState, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import { SHOOT_STATUS, groupShoots, shootDateLabel, timeRange } from "@/features/captacao/schemas";
import type { Person, ShootRow } from "./data";
import { ShootFormModal } from "./shoot-form";

export type ShootListRow = ShootRow & { feedCount: number; storiesCount: number; scenesDone: number; scenesTotal: number };

export function ShootsApp({
  shoots,
  clients,
  people,
  canEdit,
  userId,
  today,
  initialClient,
}: {
  shoots: ShootListRow[];
  clients: { id: string; name: string }[];
  people: Person[];
  canEdit: boolean;
  userId: string;
  today: string;
  initialClient: string;
}) {
  const router = useRouter();
  const [client, setClient] = useState(initialClient);
  const [mine, setMine] = useState(false);
  const [creating, setCreating] = useState(false);
  const visible = useMemo(
    () => shoots.filter((s) => (!client || s.client_id === client) && (!mine || s.team.includes(userId))),
    [shoots, client, mine, userId],
  );
  const groups = groupShoots(visible, today);
  const name = (id: string) => people.find((p) => p.id === id)?.name.split(" ")[0] ?? "";

  return (
    <>
      <PageHeader
        title="Captação"
        icon={Clapperboard}
        actions={
          canEdit && (
            <Button onClick={() => setCreating(true)}>
              <Plus /> Nova captação
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Filtrar por cliente" value={client} onChange={(e) => setClient(e.target.value)} className="w-56">
          <option value="">Todos os clientes</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Button variant={mine ? "primary" : "secondary"} size="sm" onClick={() => setMine((v) => !v)} aria-pressed={mine}>
          <Users /> Só as minhas
        </Button>
      </div>

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={Clapperboard}
            title={shoots.length ? "Nenhuma captação com esse filtro" : "Nenhuma captação marcada"}
            description={canEdit ? "Marque o dia de gravação de um cliente e monte os roteiros e o checklist do que gravar." : undefined}
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <Group title="Hoje" list={groups.today} highlight name={name} />
          <Group title="Próximas" list={groups.upcoming} name={name} />
          <Group title="Anteriores" list={groups.past} name={name} muted />
        </div>
      )}

      {creating && (
        <ShootFormModal
          shoot={null}
          clients={clients}
          people={people}
          defaultClient={client}
          defaultDate={today}
          onClose={() => setCreating(false)}
          onSaved={(id) => router.push(`/captacao/${id}?importar=1`)}
        />
      )}
    </>
  );
}

function Group({
  title,
  list,
  highlight,
  muted,
  name,
}: {
  title: string;
  list: ShootListRow[];
  highlight?: boolean;
  muted?: boolean;
  name: (id: string) => string;
}) {
  if (!list.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((s) => (
          <li key={s.id}>
            <Link
              href={`/captacao/${s.id}`}
              className={cn(
                "lift flex h-full flex-col gap-2 rounded-card bg-surface p-4",
                highlight && "ring-2 ring-brand",
                (muted || s.status === "cancelada") && "opacity-80",
              )}
            >
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.clientName}</span>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <CalendarDays className="size-3.5" aria-hidden /> {shootDateLabel(s.shoot_date)}
                  </span>
                </span>
                <Badge tone={SHOOT_STATUS[s.status].tone}>{SHOOT_STATUS[s.status].label}</Badge>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" aria-hidden /> {timeRange(s.start_time, s.end_time)}
                </span>
                {s.location && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{s.location}</span>
                  </span>
                )}
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="rounded-full bg-surface-2 px-2 py-0.5">Feed: {s.feedCount}</span>
                <span className="rounded-full bg-surface-2 px-2 py-0.5">Stories: {s.storiesCount}</span>
                {s.scenesTotal > 0 && (
                  <span className="rounded-full bg-surface-2 px-2 py-0.5">
                    Gravado: {s.scenesDone}/{s.scenesTotal}
                  </span>
                )}
                {s.team.length > 0 && (
                  <span className="ml-auto truncate text-muted">{s.team.map(name).filter(Boolean).join(", ")}</span>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
