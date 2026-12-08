import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, TOKEN_KEY, createApi, describe } from "../api.js";

const SESSION_KEY = "terp-coordinator-session";
const read = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* Storage may be unavailable; the value lasts for this page. */
  }
};

/** Server state for the coordinator: token, sessions, the current session's shows, presets. */
export function useCoordinator({ notify }) {
  const [token, setTokenState] = useState(() => read(TOKEN_KEY));
  const [authError, setAuthError] = useState("");
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionIdState] = useState(() => read(SESSION_KEY));
  const [shows, setShows] = useState([]);
  const [presets, setPresets] = useState([]);
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const api = useMemo(() => createApi({ getToken: () => read(TOKEN_KEY) ?? token }), [token]);
  const session = sessions.find((s) => s.id === sessionId) ?? null;

  const setToken = (value) => {
    write(TOKEN_KEY, value);
    setAuthError("");
    setTokenState(value);
  };
  const setSessionId = (id) => {
    write(SESSION_KEY, id);
    setSessionIdState(id);
  };

  // Every failed call goes through here: a bad token sends the coordinator back to the token screen.
  const fail = useCallback((error) => {
    if (error instanceof ApiError && ["unauthorized", "token_not_configured"].includes(error.code)) {
      write(TOKEN_KEY, null);
      setTokenState(null);
      setAuthError(describe(error));
    } else notify(describe(error));
    throw error;
  }, [notify]);

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [allSessions, allPresets, allVenues] = await Promise.all([api.sessions(), api.presets(), api.venues()]);
      setSessions(allSessions);
      setPresets(allPresets);
      setVenues(allVenues);
      const current = allSessions.find((s) => s.id === read(SESSION_KEY)) ?? allSessions[0] ?? null;
      setSessionId(current?.id ?? null);
      setShows(current ? await api.shows(current.id) : []);
      setLoadError("");
    } catch (error) {
      if (error instanceof ApiError && ["unauthorized", "token_not_configured"].includes(error.code)) {
        write(TOKEN_KEY, null);
        setTokenState(null);
        setAuthError(describe(error));
      } else setLoadError(describe(error));
    } finally {
      setLoading(false);
    }
  }, [api, token]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const reloadShows = async (id = sessionId) => setShows(id ? await api.shows(id) : []);

  async function selectSession(id) {
    setSessionId(id);
    await reloadShows(id).catch(fail);
  }
  async function createSession(body) {
    const created = await api.createSession(body).catch(fail);
    setSessions((list) => [created, ...list]);
    setSessionId(created.id);
    setShows([]);
    return created;
  }
  async function activate() {
    const active = await api.activate(sessionId).catch(fail);
    setSessions((list) => list.map((s) => (s.id === active.id ? active : s)));
  }
  async function saveShow(id, body) {
    const saved = await (id ? api.updateShow(id, body) : api.createShow(sessionId, body)).catch(fail);
    await reloadShows();
    return saved;
  }
  async function deleteShow(id) {
    await api.deleteShow(id).catch(fail);
    await reloadShows();
  }
  async function publish(id) {
    const published = await api.publish(id).catch(fail);
    await reloadShows();
    return published;
  }
  async function unpublish(id) {
    const draft = await api.unpublish(id).catch(fail);
    await reloadShows();
    return draft;
  }
  async function savePreset(id, body) {
    const saved = await (id ? api.updatePreset(id, body) : api.createPreset(body)).catch(fail);
    setPresets(await api.presets().catch(fail));
    return saved;
  }

  return {
    token, setToken, authError, loading, loadError, refresh,
    sessions, session, selectSession, createSession, activate, venues,
    shows, saveShow, deleteShow, publish, unpublish, presets, savePreset,
  };
}
