// Coordinator API client (docs/DESIGN.md "Coordinator API"). Every error the API returns is
// `{code, message?}`; it is thrown as an ApiError. The shared token is kept in localStorage.
export const TOKEN_KEY = "terp-coordinator-token";

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

// Messages for the codes a coordinator can hit; anything else falls back to the API's message.
const MESSAGES = {
  unauthorized: "The coordinator token is missing or wrong.",
  token_not_configured: "The server has no COORDINATOR_TOKEN set.",
  database_not_configured: "The server has no MONGODB_URI set.",
  cutoff_passed: "The publish cutoff for this show has passed. Duplicate it with a later start.",
  session_inactive: "Activate the event before publishing.",
  overlap: "This show overlaps a published show.",
  published_locked: "Published shows cannot be changed or deleted. Unpublish it first.",
  compiler_unavailable: "The compile service is unavailable. Try again.",
  not_found: "That item no longer exists.",
};

export function describe(error) {
  if (!(error instanceof ApiError)) return "The coordinator API could not be reached.";
  const known = MESSAGES[error.code];
  const detail = error.message !== error.code ? error.message : "";
  if (known && detail && error.code === "overlap") return `${known} (${detail})`;
  return known || detail || error.code;
}

export function createApi({ fetch: fetchImpl = globalThis.fetch.bind(globalThis), base = "/api", getToken }) {
  async function request(method, path, body) {
    const headers = { Authorization: `Bearer ${getToken() ?? ""}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetchImpl(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, data?.code ?? "http_error", data?.message);
    return data;
  }
  const get = (path) => request("GET", path);
  const post = (path, body) => request("POST", path, body);
  return {
    venues: () => get("/venues"),
    presets: () => get("/presets"),
    createPreset: (body) => post("/presets", body),
    updatePreset: (id, body) => request("PATCH", `/presets/${id}`, body),
    deletePreset: (id) => request("DELETE", `/presets/${id}`),
    sessions: () => get("/sessions"),
    createSession: (body) => post("/sessions", body),
    activate: (id) => post(`/sessions/${id}/activate`),
    shows: (sessionId) => get(`/sessions/${sessionId}/shows`),
    createShow: (sessionId, body) => post(`/sessions/${sessionId}/shows`, body),
    updateShow: (id, body) => request("PATCH", `/shows/${id}`, body),
    deleteShow: (id) => request("DELETE", `/shows/${id}`),
    preview: (id) => post(`/shows/${id}/preview`),
    publish: (id) => post(`/shows/${id}/publish`),
    unpublish: (id) => post(`/shows/${id}/unpublish`),
  };
}
