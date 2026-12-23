import { useEffect, useRef, useState } from "react";
import { IconChat, IconClose, IconUsers } from "../components/icons";
import { getCollabProfile, type CollabChatMessage, type CollabMember, type CollabRole, type CollabSession, type CollabStatus } from "../engine/collab";
import "./collab.css";

interface CollabPanelProps {
  open: boolean;
  onClose: () => void;
  session: CollabSession | null;
  status: CollabStatus;
  role: CollabRole | null;
  error: string | null;
  chat: CollabChatMessage[];
  busy: boolean;
  profileName: string;
  onProfileName: (name: string) => void;
  onStart: () => void;
  onStop: () => void;
  onKick: (memberId: string) => void;
  onRole: (memberId: string, role: Exclude<CollabRole, "owner">) => void;
  onTransfer: (memberId: string) => void;
  onChat: (text: string) => void;
  onClearError: () => void;
}

const ROLE_LABEL: Record<CollabRole, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  editor: "Editor",
  viewer: "Leitor",
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

export function CollabPanel(props: CollabPanelProps) {
  const { open, onClose, session, status, role, error, chat, busy, profileName } = props;
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const me = getCollabProfile();

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [chat.length, open]);

  if (!open) return null;

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied("Falha ao copiar");
    }
  };

  const canManage = role === "owner" || role === "admin";

  return (
    <aside className="re-collab" aria-label="Colaboração">
      <header className="re-collab__head">
        <div>
          <span className="re-collab__eyebrow">Multijogador</span>
          <h2>
            <IconUsers size={16} /> Colaboração
          </h2>
        </div>
        <button type="button" className="re-icon-btn" onClick={onClose} aria-label="Fechar colaboração">
          <IconClose size={15} />
        </button>
      </header>

      {error ? (
        <div className="re-collab__error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={props.onClearError}>×</button>
        </div>
      ) : null}

      {!session ? (
        <div className="re-collab__body">
          <p className="re-collab__lead">
            Convide até <strong>5 pessoas</strong> para editar este projeto em tempo real. As alterações são sincronizadas
            pelo servidor da Pixel Engine.
          </p>
          <label className="re-collab__field">
            <span>Seu nome na sessão</span>
            <input value={profileName} maxLength={40} onChange={(event) => props.onProfileName(event.target.value)} />
          </label>
          <button type="button" className="re-btn re-btn--primary re-collab__start" disabled={busy} onClick={props.onStart}>
            {busy ? "Criando sessão…" : "Criar sessão de colaboração"}
          </button>
          <p className="re-collab__hint">
            Para entrar na sessão de outra pessoa, use <strong>Projetos → Entrar com código</strong> no gerenciador de
            projetos.
          </p>
          <div className={`re-collab__server is-${status}`}>
            <span />
            {status === "online"
              ? "Servidor conectado"
              : status === "connecting"
                ? "Conectando ao servidor…"
                : status === "error"
                  ? "Servidor indisponível"
                  : "Servidor em espera"}
          </div>
        </div>
      ) : (
        <div className="re-collab__body">
          <div className="re-collab__code-row">
            <div className="re-collab__code">
              <span>Código</span>
              <strong>{session.code}</strong>
            </div>
            <button type="button" onClick={() => void copy(session.code, "Código copiado")}>Copiar</button>
          </div>
          <button
            type="button"
            className="re-collab__link"
            onClick={() => void copy(`${window.location.origin}/?join=${session.code}`, "Link copiado")}
          >
            Copiar link de convite
          </button>

          <div className="re-collab__section-head">
            <span>Participantes · {session.members.length}/5</span>
            <i className={`re-collab__status is-${status}`} title={status} />
          </div>
          <ul className="re-collab__members">
            {session.members.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                isMe={member.id === me.id}
                canManage={canManage}
                isOwner={role === "owner"}
                onKick={props.onKick}
                onRole={props.onRole}
                onTransfer={props.onTransfer}
              />
            ))}
          </ul>

          {role === "viewer" ? (
            <p className="re-collab__readonly">Você entrou como leitor. Alterações não serão enviadas ao projeto.</p>
          ) : null}

          <div className="re-collab__section-head">
            <span>
              <IconChat size={13} /> Chat da equipe
            </span>
          </div>
          <div className="re-collab__chat">
            {chat.length === 0 ? <p className="re-collab__empty">Nenhuma mensagem ainda.</p> : null}
            {chat.map((entry) => (
              <div key={entry.id} className={`re-collab__msg${entry.from === me.id ? " is-me" : ""}`}>
                <strong style={{ color: entry.color }}>{entry.name}</strong>
                <span>{entry.text}</span>
              </div>
            ))}
            <div ref={chatEnd} />
          </div>
          <form
            className="re-collab__chat-form"
            onSubmit={(event) => {
              event.preventDefault();
              props.onChat(message);
              setMessage("");
            }}
          >
            <input
              value={message}
              maxLength={500}
              placeholder="Mensagem para a equipe…"
              onChange={(event) => setMessage(event.target.value)}
            />
            <button type="submit" disabled={!message.trim()}>Enviar</button>
          </form>

          <button type="button" className="re-collab__stop" onClick={props.onStop}>
            {role === "owner" ? "Encerrar sessão" : "Sair da sessão"}
          </button>
        </div>
      )}

      {copied ? <div className="re-collab__copied">{copied}</div> : null}
    </aside>
  );
}

function MemberRow({
  member,
  isMe,
  canManage,
  isOwner,
  onKick,
  onRole,
  onTransfer,
}: {
  member: CollabMember;
  isMe: boolean;
  canManage: boolean;
  isOwner: boolean;
  onKick: (id: string) => void;
  onRole: (id: string, role: Exclude<CollabRole, "owner">) => void;
  onTransfer: (id: string) => void;
}) {
  return (
    <li className="re-collab__member">
      <span className="re-collab__avatar" style={{ background: member.color }}>
        {initials(member.name)}
      </span>
      <div className="re-collab__member-info">
        <strong>
          {member.name}
          {isMe ? " (você)" : ""}
        </strong>
        <span>
          {ROLE_LABEL[member.role]}
          {member.selection ? ` · ${member.selection.name}` : ""}
        </span>
      </div>
      <i className={`re-collab__online${member.online ? " is-on" : ""}`} title={member.online ? "Online" : "Offline"} />
      {canManage && !isMe && member.role !== "owner" ? (
        <div className="re-collab__member-actions">
          {isOwner ? (
            <>
              <select
                value={member.role}
                aria-label={`Permissão de ${member.name}`}
                onChange={(event) => onRole(member.id, event.target.value as Exclude<CollabRole, "owner">)}
              >
                <option value="admin">Admin</option>
                <option value="editor">Editor</option>
                <option value="viewer">Leitor</option>
              </select>
              <button type="button" title="Transferir propriedade" onClick={() => onTransfer(member.id)}>★</button>
            </>
          ) : null}
          <button type="button" className="is-danger" title="Remover da sessão" onClick={() => onKick(member.id)}>×</button>
        </div>
      ) : null}
    </li>
  );
}
