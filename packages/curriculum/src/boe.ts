/** Lectura de textos consolidados del BOE (API de datos abiertos). */

export type Item = { kind: "p"; cls: string; text: string } | { kind: "row"; cells: string[] };

const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  amp: "&",
  nbsp: " ",
};

export function decode(html: string): string {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n =
          e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return String.fromCodePoint(n);
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Devuelve el XML de un bloque (<bloque id="...">) del texto consolidado. */
export function getBlock(xml: string, blockId: string): string {
  const start = xml.indexOf(`<bloque id="${blockId}"`);
  if (start < 0) throw new Error(`No se encuentra el bloque ${blockId}`);
  const end = xml.indexOf("</bloque>", start);
  return xml.slice(start, end);
}

/** Si un bloque tiene varias versiones, se usa la última (texto vigente). */
function lastVersion(block: string): string {
  const parts = block.split(/<version\b/);
  return parts.length > 1 ? "<version" + parts[parts.length - 1] : block;
}

/** Párrafos y filas de tabla de un bloque, en orden. */
export function items(blockXml: string): Item[] {
  const body = lastVersion(blockXml);
  const out: Item[] = [];
  const re = /<p\b([^>]*)>([\s\S]*?)<\/p>|<tr\b[^>]*>([\s\S]*?)<\/tr>/g;
  for (const m of body.matchAll(re)) {
    if (m[3] !== undefined) {
      const cells = [...m[3].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) =>
        decode(c[1]!.replace(/<\/p>/g, "</p> ")),
      );
      if (cells.some((c) => c)) out.push({ kind: "row", cells });
    } else {
      const cls = /class="([^"]*)"/.exec(m[1] ?? "")?.[1] ?? "";
      const text = decode(m[2] ?? "");
      if (text) out.push({ kind: "p", cls, text });
    }
  }
  return out;
}

/** Id de la última norma que ha modificado el texto consolidado. */
export function lastModifyingNorm(xml: string): string {
  let best = { date: "", id: "" };
  for (const m of xml.matchAll(/<version id_norma="([^"]+)" fecha_publicacion="(\d{8})"/g)) {
    if (m[2]! > best.date) best = { date: m[2]!, id: m[1]! };
  }
  return best.id;
}

export async function fetchConsolidated(officialId: string): Promise<string> {
  const url = `https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/${officialId}/texto`;
  const res = await fetch(url, { headers: { Accept: "application/xml" } });
  if (!res.ok) throw new Error(`BOE respondió ${res.status} para ${officialId}`);
  return res.text();
}
