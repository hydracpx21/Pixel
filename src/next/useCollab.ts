import { useCallback, useEffect, useRef, useState } from "react";
import type { GameEngine } from "../engine/pro/GameEngine";
import type { Project } from "../data/projects";
import type { ProjectData } from "../engine/pro/types";
import {
  clearCredential,
  collabAction,
  CollabConnection,
  createCollabSession,
  getCollabProfile,
  getCredential,
  saveCredential,
  saveCollabProfile,
  type CollabChatMessage,
  type CollabMember,
  type CollabRole,
  type CollabSession,
  type CollabStatus,
} from "../engine/collab";

export function useCollab(project: Project, getEngine: () => GameEngine | null) {
  const [session, setSession] = useState<CollabSession | null>(null);
  const [status, setStatus] = useState<CollabStatus>("offline");
  const [role, setRole] = useState<CollabRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chat, setChat] = useState<CollabChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [profileName, setProfileName] = useState(() => getCollabProfile().name);
  const connectionRef = useRef<CollabConnection | null>(null);
  const closingRef = useRef(false);
  const engineRef = useRef(getEngine);
  engineRef.current = getEngine;

  const disconnect = useCallback(() => {
    connectionRef.current?.close();
    connectionRef.current = null;
    clearCredential(project.id);
    setSession(null);
    setRole(null);
    setStatus("offline");
    setChat([]);
  }, [project.id]);

  const applyRemote = useCallback((data: ProjectData, label: string) => {
    const engine = engineRef.current();
    if (!engine) return;
    engine.applyProjectData(data, {
      save: true,
      notifyChange: false,
      preserveSelection: true,
      log: label,
    });
  }, []);

  const connect = useCallback(
    (sessionId: string, token: string, code: string) => {
      closingRef.current = false;
      connectionRef.current?.close();
      const credential = { sessionId, token, code, projectId: project.id };
      saveCredential(credential);
      const connection = new CollabConnection(credential, {
        onStatus: setStatus,
        onInit: (payload) => {
          setSession(payload.session);
          setRole(payload.me?.role ?? null);
          setError(null);
          const shouldApply = Boolean(payload.project) && (payload.session.revision > 1 || payload.me?.role !== "owner");
          if (payload.project && shouldApply) applyRemote(payload.project, "Projeto sincronizado com a sessão");
        },
        onSnapshot: (data, revision, byName) => {
          setSession((current) => (current ? { ...current, revision } : current));
          setError(null);
          applyRemote(data, `Alterações de ${byName} sincronizadas`);
        },
        onMembers: (members: CollabMember[], revision) => {
          setSession((current) => (current ? { ...current, members, revision } : current));
          setRole((current) => {
            if (!current) return current;
            const me = getCollabProfile();
            return members.find((member) => member.id === me.id)?.role ?? current;
          });
        },
        onChat: (message) => setChat((current) => [...current.slice(-99), message]),
        onError: (message) => setError(message),
        onClosed: (reason) => {
          if (closingRef.current) {
            closingRef.current = false;
            disconnect();
            return;
          }
          setError(reason === "kicked" ? "Você foi removido da sessão pelo anfitrião." : "O anfitrião encerrou a sessão.");
          disconnect();
        },
      });
      connectionRef.current = connection;
    },
    [applyRemote, disconnect, project.id],
  );

  useEffect(() => {
    const credential = getCredential(project.id);
    if (!credential) return;
    connect(credential.sessionId, credential.token, credential.code);
    return () => {
      connectionRef.current?.close();
      connectionRef.current = null;
    };
  }, [connect, project.id]);

  const start = useCallback(async () => {
    const engine = engineRef.current();
    if (!engine) return;
    setBusy(true);
    setError(null);
    try {
      const profile = saveCollabProfile(profileName);
      const trimmed = profileName.trim();
      if (trimmed) setProfileName(trimmed);
      const payload = await createCollabSession(engine.getProjectData(), project.id, profile);
      setSession(payload.session);
      setRole("owner");
      connect(payload.session.id, payload.token, payload.session.code);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }, [connect, profileName, project.id]);

  const stop = useCallback(async () => {
    closingRef.current = true;
    const credential = getCredential(project.id);
    if (credential) {
      try {
        await collabAction(credential, role === "owner" ? "close" : "leave");
      } catch {
        /* ignore */
      }
    }
    disconnect();
  }, [disconnect, project.id, role]);

  const kick = useCallback(
    async (memberId: string) => {
      const credential = getCredential(project.id);
      if (!credential) return;
      try {
        await collabAction(credential, "kick", memberId);
      } catch (cause) {
        setError((cause as Error).message);
      }
    },
    [project.id],
  );

  const changeRole = useCallback(
    async (memberId: string, next: Exclude<CollabRole, "owner">) => {
      const credential = getCredential(project.id);
      if (!credential) return;
      try {
        await collabAction(credential, "role", memberId, next);
      } catch (cause) {
        setError((cause as Error).message);
      }
    },
    [project.id],
  );

  const transfer = useCallback(
    async (memberId: string) => {
      const credential = getCredential(project.id);
      if (!credential) return;
      try {
        await collabAction(credential, "transfer", memberId);
      } catch (cause) {
        setError((cause as Error).message);
      }
    },
    [project.id],
  );

  const handleProjectChange = useCallback((data: ProjectData) => {
    if (!connectionRef.current) return;
    if (role && role !== "owner" && role !== "admin" && role !== "editor") return;
    connectionRef.current.queueSnapshot(data);
  }, [role]);

  const sendPresence = useCallback((selection: { kind: string; name: string } | null) => {
    connectionRef.current?.sendPresence(selection);
  }, []);

  const sendChat = useCallback((text: string) => {
    if (!text.trim()) return;
    connectionRef.current?.sendChat(text.trim());
  }, []);

  return {
    session,
    status,
    role,
    error,
    chat,
    busy,
    profileName,
    setProfileName,
    start,
    stop,
    kick,
    changeRole,
    transfer,
    handleProjectChange,
    sendPresence,
    sendChat,
    clearError: () => setError(null),
  };
}
