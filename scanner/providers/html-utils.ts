export function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

export function textOf(html: string): string {
  return decodeHtml(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/[\u200b\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function attrOf(html: string, name: string): string | null {
  const match = html.match(new RegExp("\\b" + name + "=[\"']([^\"']*)[\"']", "i"));
  return match ? decodeHtml(match[1]) : null;
}

export function firstText(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern);
  return match ? textOf(match[1]) : null;
}

export function parseRate(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const normalized = raw.replace(/\s/g, "").replace(",", ".").replace(/[^\d.]/g, "");
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function parseMoscowDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const match = raw.match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, day, month, year, hour, minute] = match;
  const iso = year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":00+03:00";
  return Number.isFinite(Date.parse(iso)) ? new Date(iso).toISOString() : null;
}

export async function fetchOfficialHtml(url: string): Promise<{ html: string; retrievedAt: string }> {
  const retrievedAt = new Date().toISOString();
  const response = await fetch(url, {
    headers: {
      "user-agent": "MoscowArbitrageBot/1.0 (+official-source cash quote monitoring)",
      accept: "text/html,application/xhtml+xml",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new Error("Official source returned HTTP " + response.status + ": " + url);
  const html = await response.text();
  if (html.length < 5_000) throw new Error("Official source response unexpectedly small (" + html.length + " bytes): " + url);
  return { html, retrievedAt };
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString();
}
