
/**
 * Unicode-safe Base64 encoding
 */
export function encodeSharedData(data: any): string {
  const jsonStr = JSON.stringify(data);
  // We use encodeURIComponent to handle non-ASCII characters, 
  // then unescape to convert back to Latin1 for btoa
  return btoa(unescape(encodeURIComponent(jsonStr)));
}

/**
 * Unicode-safe Base64 decoding
 */
export function decodeSharedData(base64: string): any {
  try {
    // btoa/atob handles Latin1. escape/decodeURIComponent restores UTF-8
    const decoded = decodeURIComponent(escape(atob(base64)));
    return JSON.parse(decoded);
  } catch (e) {
    console.error("Decoding shared data failed", e);
    return null;
  }
}
