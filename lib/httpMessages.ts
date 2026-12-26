/**
 * Plain-language copy for an HTTP failure that came back without a usable
 * `message` (e.g. FastAPI's `{"detail": "Method Not Allowed"}`, a gateway's
 * HTML 502). Users never see "Request failed (405)" or "HTTP 502".
 *
 * Shared by the browser client (lib/apiClient) and the BFF (lib/bff) — keep it
 * free of browser or server-only imports.
 */
export function friendlyStatusMessage(status: number): string {
  if (status === 400 || status === 422) return "Some details aren’t right. Check them and try again.";
  if (status === 401) return "Your session ended. Sign in again to continue.";
  if (status === 403) return "You don’t have permission to do this.";
  if (status === 404) return "We couldn’t find that. It may have been removed.";
  if (status === 405 || status === 501) return "This action isn’t available yet.";
  if (status === 409) return "This changed while you were working. Refresh and try again.";
  if (status === 413) return "That file is too large.";
  if (status === 429) return "Too many attempts. Wait a moment and try again.";
  if (status === 504) return "This is taking longer than usual. Try again in a moment.";
  if (status >= 500) return "Something went wrong on our side. Try again in a moment.";
  return "That didn’t work. Try again.";
}
