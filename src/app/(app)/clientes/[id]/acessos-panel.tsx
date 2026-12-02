"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Alert, Badge, Button, EmptyState, Field, Input, Modal, SectionCard, Select, Textarea } from "@/components/ui";
import { deleteCredential, revealCredential, saveCredential } from "@/features/acessos/actions";
import { EMPTY_CREDENTIAL, PLATFORMS, credentialSchema, platformLabel, type CredentialInput } from "@/features/acessos/schemas";
import type { ClientCredentialRow } from "@/lib/supabase/database.types";

export type CredentialView = Pick<
  ClientCredentialRow,
  "id" | "platform" | "label" | "url" | "username" | "notes" | "has_secret" | "secret_updated_at" | "last_revealed_at"
> & { lastRevealedBy: string | null };

const when = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
// a senha revelada some sozinha da tela depois deste tempo
const HIDE_AFTER_MS = 30_000;

export function AcessosPanel({
  clientId,
  items,
  canEdit,
  configured,
}: {
  clientId: string;
  items: CredentialView[];
  canEdit: boolean;
  configured: boolean;
}) {
  const [modal, setModal] = useState<CredentialView | "new" | null>(null);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <SectionCard
        title="Acessos"
        icon={KeyRound}
        description="Logins das plataformas do cliente."
        action={
          canEdit && (
            <Button size="sm" onClick={() => setModal("new")}>
              <Plus /> Novo acesso
            </Button>
          )
        }
      >
        {canEdit && !configured && (
          <Alert className="mb-3">
            A proteção das senhas ainda não está ativa no servidor. Dá para cadastrar os acessos, mas as senhas só podem ser salvas
            depois que o administrador configurar a chave CREDENTIALS_KEY.
          </Alert>
        )}
        {items.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="Nenhum acesso cadastrado"
            description={canEdit ? "Cadastre os logins do Instagram, Meta Business, Google, site e e-mail do cliente." : undefined}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((c) => (
              <CredentialItem key={c.id} c={c} canEdit={canEdit} onEdit={() => setModal(c)} />
            ))}
          </ul>
        )}
      </SectionCard>

      <aside className="flex flex-col gap-2 rounded-card bg-surface p-4 text-xs text-muted">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          <ShieldCheck className="size-4 text-success" aria-hidden /> Como as senhas ficam guardadas
        </p>
        <ul className="list-disc space-y-1 pl-4">
          <li>São criptografadas antes de ir para o banco de dados, com uma chave que só o servidor do portal conhece.</li>
          <li>Quem só <strong>vê</strong> clientes enxerga a lista, mas não as senhas.</li>
          <li>Quem <strong>edita</strong> clientes pode revelar ou copiar. Cada vez fica registrada (quem e quando).</li>
          <li>A senha revelada some da tela sozinha em 30 segundos.</li>
          <li>Nunca aparecem no Portal do Cliente.</li>
        </ul>
      </aside>

      {modal && <CredentialModal clientId={clientId} credential={modal === "new" ? null : modal} onClose={() => setModal(null)} />}
    </div>
  );
}

function CredentialItem({ c, canEdit, onEdit }: { c: CredentialView; canEdit: boolean; onEdit: () => void }) {
  const router = useRouter();
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState<"user" | "pass" | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const hideLater = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSecret(null), HIDE_AFTER_MS);
  };

  const copy = async (text: string, what: "user" | "pass") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError("O navegador não deixou copiar. Revele a senha e copie à mão.");
    }
  };

  const reveal = (then?: (p: string) => void) =>
    start(async () => {
      setError("");
      const r = await revealCredential(c.id);
      if (!r.ok) return setError(r.error);
      const p = r.data!.password;
      if (then) then(p);
      else {
        setSecret(p);
        hideLater();
      }
      router.refresh(); // atualiza "última vez revelada"
    });

  return (
    <li className="rounded-xl bg-surface-2 p-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge>{platformLabel(c.platform)}</Badge>
            {c.label && <span className="text-sm font-medium">{c.label}</span>}
          </div>
          {c.username && (
            <p className="mt-1.5 flex items-center gap-1 text-sm">
              <span className="truncate">{c.username}</span>
              <button
                type="button"
                onClick={() => copy(c.username, "user")}
                className="inline-flex size-6 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink"
                aria-label="Copiar usuário"
                title="Copiar usuário"
              >
                {copied === "user" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
              </button>
            </p>
          )}
          {c.url && (
            <a
              href={c.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs text-brand-strong hover:underline"
            >
              <ExternalLink className="size-3 shrink-0" aria-hidden />
              <span className="truncate">{c.url}</span>
            </a>
          )}
        </div>
        {canEdit && (
          <Button size="icon" variant="ghost" onClick={onEdit} aria-label={`Editar acesso ${c.label || platformLabel(c.platform)}`}>
            <Pencil />
          </Button>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        {c.has_secret ? (
          <>
            <code
              className="min-w-0 flex-1 truncate rounded-lg bg-surface px-2.5 py-1.5 font-mono text-xs"
              aria-live="polite"
              aria-label={secret ? "Senha revelada" : "Senha escondida"}
            >
              {secret ?? "••••••••••"}
            </code>
            {canEdit && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={pending && !secret}
                  onClick={() => (secret ? setSecret(null) : reveal())}
                >
                  {secret ? <EyeOff /> : <Eye />}
                  {secret ? "Esconder" : "Mostrar"}
                </Button>
                <Button size="sm" variant="secondary" disabled={pending} onClick={() => (secret ? copy(secret, "pass") : reveal((p) => copy(p, "pass")))}>
                  {copied === "pass" ? <Check /> : <Copy />}
                  {copied === "pass" ? "Copiada" : "Copiar senha"}
                </Button>
              </>
            )}
            {!canEdit && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                <Lock className="size-3" aria-hidden /> Só quem edita clientes vê a senha
              </span>
            )}
          </>
        ) : (
          <span className="text-xs text-muted-2">Sem senha salva</span>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      {c.notes && <p className="mt-2 text-xs whitespace-pre-wrap text-muted">{c.notes}</p>}
      {c.last_revealed_at && (
        <p className="mt-2 text-[11px] text-muted-2">
          Senha vista por último em {when.format(new Date(c.last_revealed_at))}
          {c.lastRevealedBy ? ` por ${c.lastRevealedBy}` : ""}
        </p>
      )}
    </li>
  );
}

function CredentialModal({ clientId, credential, onClose }: { clientId: string; credential: CredentialView | null; onClose: () => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CredentialInput>({
    resolver: zodResolver(credentialSchema),
    defaultValues: credential
      ? {
          platform: credential.platform,
          label: credential.label,
          url: credential.url,
          username: credential.username,
          password: "",
          notes: credential.notes,
        }
      : EMPTY_CREDENTIAL,
  });

  const onSubmit = handleSubmit((values) =>
    start(async () => {
      setError("");
      const r = await saveCredential(clientId, credential?.id ?? null, values);
      if (!r.ok) return setError(r.error);
      onClose();
      router.refresh();
    }),
  );

  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title={credential ? "Editar" : "Novo"}
      accent="acesso"
      size="md"
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          {credential &&
            (confirmDelete ? (
              <Button
                variant="danger"
                size="sm"
                loading={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteCredential(clientId, credential.id);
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
          <Button type="submit" form="form-acesso" loading={pending}>
            Salvar
          </Button>
        </div>
      }
    >
      <form id="form-acesso" onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2" autoComplete="off">
        {error && <Alert className="sm:col-span-2">{error}</Alert>}
        <Field label="Plataforma" htmlFor="ac-platform" error={errors.platform?.message} required>
          <Select id="ac-platform" {...register("platform")}>
            {PLATFORMS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nome (opcional)" htmlFor="ac-label" error={errors.label?.message}>
          <Input id="ac-label" placeholder="Ex.: Conta principal" {...register("label")} />
        </Field>
        <Field label="Usuário ou e-mail" htmlFor="ac-user" error={errors.username?.message} className="sm:col-span-2">
          <Input id="ac-user" autoComplete="off" spellCheck={false} {...register("username")} />
        </Field>
        <Field
          label="Senha"
          htmlFor="ac-pass"
          error={errors.password?.message}
          hint={credential?.has_secret ? "Deixe em branco para manter a senha atual." : undefined}
          className="sm:col-span-2"
        >
          <div className="flex gap-1.5">
            <Input
              id="ac-pass"
              type={showPass ? "text" : "password"}
              autoComplete="new-password"
              spellCheck={false}
              placeholder={credential?.has_secret ? "••••••••  (sem mudança)" : ""}
              className="flex-1"
              {...register("password")}
            />
            <Button
              size="icon"
              variant="secondary"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? "Esconder senha" : "Mostrar senha"}
            >
              {showPass ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </Field>
        <Field label="Link de acesso (opcional)" htmlFor="ac-url" error={errors.url?.message} className="sm:col-span-2">
          <Input id="ac-url" type="url" placeholder="https://" {...register("url")} />
        </Field>
        <Field
          label="Observações (opcional)"
          htmlFor="ac-notes"
          error={errors.notes?.message}
          hint="Ex.: a verificação em duas etapas vai para o celular do dono."
          className="sm:col-span-2"
        >
          <Textarea id="ac-notes" rows={3} {...register("notes")} />
        </Field>
      </form>
    </Modal>
  );
}
