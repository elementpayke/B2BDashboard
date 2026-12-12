/** Save a downloaded file, or hand it to the share sheet when the device has one. */

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** True when the browser can share files (most phones). */
export function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [new File([""], "x.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
}

/** Share a file; falls back to saving it. Returns how it was delivered. */
export async function shareOrSave(blob: Blob, filename: string, title: string): Promise<"shared" | "saved" | "cancelled"> {
  const file = new File([blob], filename, { type: blob.type || "application/pdf" });
  if (canShareFiles()) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  saveBlob(blob, filename);
  return "saved";
}
