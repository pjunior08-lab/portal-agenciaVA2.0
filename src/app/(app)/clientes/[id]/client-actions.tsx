"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { Alert, Button, Input, Modal } from "@/components/ui";
import type { ClientRow } from "@/lib/supabase/database.types";
import { ClientFormModal } from "@/features/clientes/client-form";
import { deleteClientAction, setClientArchived } from "@/features/clientes/actions";

export function ClientActions({
  client,
  logoUrls,
  isAdmin,
}: {
  client: ClientRow;
  logoUrls: { light: string | null; dark: string | null };
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const archived = client.status === "arquivado";
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <div className="flex gap-2">
      <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
        <Pencil /> Editar
      </Button>
      {archived ? (
        <Button
          variant="secondary"
          size="sm"
          loading={pending}
          onClick={() =>
            start(async () => {
              const res = await setClientArchived(client.id, false);
              if (!res.ok) return setError(res.error);
              router.refresh();
            })
          }
        >
          <ArchiveRestore /> Restaurar
        </Button>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setArchiving(true)}>
          <Archive /> Arquivar
        </Button>
      )}
      {error && !deleting && !archiving && <span className="self-center text-xs text-danger">{error}</span>}
      <Modal
        open={archiving}
        onOpenChange={(v) => {
          setArchiving(v);
          setError("");
        }}
        title="Arquivar"
        accent={client.name}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setArchiving(false)}>
              Cancelar
            </Button>
            <Button
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await setClientArchived(client.id, true);
                  if (!res.ok) return setError(res.error);
                  setArchiving(false);
                  router.refresh();
                })
              }
            >
              <Archive /> Arquivar cliente
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 text-sm">
          {error && <Alert>{error}</Alert>}
          <p>
            <strong>{client.name}</strong> sai da lista de clientes e dos seletores de Demandas, Aprovação, Agenda e outros
            módulos, e deixa de gerar mensalidade automática.
          </p>
          <p className="text-muted">
            Nada é apagado: demandas, posts, anotações, arquivos e lançamentos continuam guardados. Para ver os arquivados, use o
            filtro <strong>Status › Arquivado</strong> em Clientes. Dá para restaurar quando quiser.
          </p>
        </div>
      </Modal>
      {isAdmin && (
        <Button variant="danger-outline" size="sm" onClick={() => setDeleting(true)}>
          <Trash2 /> Excluir
        </Button>
      )}
      <ClientFormModal open={editing} onOpenChange={setEditing} client={client} logoUrls={logoUrls} />
      <Modal
        open={deleting}
        onOpenChange={(v) => {
          setDeleting(v);
          setConfirm("");
          setError("");
        }}
        title="Excluir"
        accent="cliente"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={pending}
              disabled={confirm.trim() !== client.name}
              onClick={() =>
                start(async () => {
                  const res = await deleteClientAction(client.id);
                  if (!res.ok) return setError(res.error);
                  router.replace("/clientes");
                })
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
            Isso apaga <strong>{client.name}</strong> com anotações, arquivos, Central Estratégica e acessos ao portal. Não dá para desfazer.
          </p>
          <p className="text-xs text-muted">Prefere guardar o histórico? Use o botão &quot;Arquivar&quot;.</p>
          <label htmlFor="confirm-delete" className="text-xs text-muted">
            Digite o nome do cliente para confirmar
          </label>
          <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </div>
      </Modal>
    </div>
  );
}
