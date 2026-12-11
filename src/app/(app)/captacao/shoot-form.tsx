"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Trash2 } from "lucide-react";
import { Alert, Button, Field, Input, Modal, Select, Textarea } from "@/components/ui";
import { deleteShoot, saveShoot } from "@/features/captacao/actions";
import { shootSchema, type ShootInput } from "@/features/captacao/schemas";
import type { Person, ShootRow } from "./data";

/** Criar ou editar uma captação (cliente, dia, horário, local, equipe). */
export function ShootFormModal({
  shoot,
  clients,
  people,
  defaultClient,
  defaultDate,
  onClose,
  onSaved,
}: {
  shoot: ShootRow | null;
  clients: { id: string; name: string }[];
  people: Person[];
  defaultClient?: string;
  defaultDate: string;
  onClose: () => void;
  onSaved?: (id: string) => void;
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
  } = useForm<ShootInput, unknown, z.output<typeof shootSchema>>({
    resolver: zodResolver(shootSchema),
    defaultValues: {
      client_id: shoot?.client_id ?? defaultClient ?? "",
      shoot_date: shoot?.shoot_date ?? defaultDate,
      start_time: shoot?.start_time?.slice(0, 5) ?? "",
      end_time: shoot?.end_time?.slice(0, 5) ?? "",
      location: shoot?.location ?? "",
      notes: shoot?.notes ?? "",
      team: shoot?.team ?? [],
    },
  });
  const team = watch("team");

  const onSubmit = handleSubmit(() =>
    start(async () => {
      const r = await saveShoot(shoot?.id ?? null, getValues());
      if (!r.ok) return setError(r.error);
      onClose();
      if (onSaved) onSaved(r.data!.id);
      else router.refresh();
    }),
  );

  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title={shoot ? "Editar" : "Nova"}
      accent="captação"
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          {shoot &&
            (confirmDelete ? (
              <Button
                variant="danger"
                size="sm"
                loading={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteShoot(shoot.id);
                    if (!r.ok) return setError(r.error);
                    router.push("/captacao");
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
          <Button type="submit" form="form-captacao" loading={pending}>
            Salvar
          </Button>
        </div>
      }
    >
      <form id="form-captacao" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {error && <Alert className="sm:col-span-2">{error}</Alert>}
        {confirmDelete && (
          <Alert className="sm:col-span-2">Os roteiros e o checklist desta captação também serão apagados, e ela sai da Agenda.</Alert>
        )}
        <Field label="Cliente" htmlFor="sh-client" error={errors.client_id?.message} required className="sm:col-span-2">
          <Select id="sh-client" {...register("client_id")}>
            <option value="">Escolha…</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Data" htmlFor="sh-date" error={errors.shoot_date?.message} required>
          <Input id="sh-date" type="date" {...register("shoot_date")} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Início" htmlFor="sh-start" error={errors.start_time?.message}>
            <Input id="sh-start" type="time" {...register("start_time")} />
          </Field>
          <Field label="Fim" htmlFor="sh-end" error={errors.end_time?.message}>
            <Input id="sh-end" type="time" {...register("end_time")} />
          </Field>
        </div>
        <Field label="Local" htmlFor="sh-location" error={errors.location?.message} className="sm:col-span-2">
          <Input id="sh-location" placeholder="Ex.: loja do cliente, estúdio…" {...register("location")} />
        </Field>
        <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
          <legend className="mb-1 text-xs font-medium text-muted">Equipe da captação</legend>
          <div className="flex flex-wrap gap-1.5">
            {people.map((p) => {
              const on = team.includes(p.id);
              return (
                <label
                  key={p.id}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs ${on ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted hover:text-ink"}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() =>
                      setValue(
                        "team",
                        on ? team.filter((x) => x !== p.id) : [...team, p.id],
                        { shouldDirty: true },
                      )
                    }
                  />
                  {p.name}
                </label>
              );
            })}
          </div>
          <p className="text-[11px] text-muted-2">Quem estiver na equipe é convidado na Agenda e pode marcar o checklist no dia.</p>
        </fieldset>
        <Field label="Observações" htmlFor="sh-notes" error={errors.notes?.message} className="sm:col-span-2">
          <Textarea id="sh-notes" rows={3} placeholder="Ex.: levar ring light, cliente quer focar no prato novo…" {...register("notes")} />
        </Field>
      </form>
    </Modal>
  );
}
