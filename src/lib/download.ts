export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadBytes(bytes: Uint8Array, filename: string, mimeType: string): void {
  // Copy into a fresh ArrayBuffer so Blob never sees a SharedArrayBuffer view.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  downloadBlob(new Blob([copy.buffer], { type: mimeType }), filename);
}

export function downloadText(text: string, filename: string, mimeType = 'application/json'): void {
  downloadBlob(new Blob([text], { type: mimeType }), filename);
}
