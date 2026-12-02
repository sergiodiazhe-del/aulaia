import type { Item } from "./boe.js";
import type {
  Criterion,
  KeyCompetence,
  KnowledgeItem,
  SpecificCompetence,
  Stage,
  Subject,
} from "./types.js";

const ORDINALS: Record<string, number> = {
  primero: 1,
  primer: 1,
  segundo: 2,
  tercero: 3,
  tercer: 3,
  cuarto: 4,
};

/** «Cursos de primero a tercero» → [1,2,3]; «Cursos tercero y cuarto» → [3,4]. */
export function coursesFromLabel(label: string): number[] {
  const words = label.toLowerCase().split(/[^a-záéíóú]+/);
  const nums = words.map((w) => ORDINALS[w]).filter((n): n is number => n !== undefined);
  if (nums.length === 2 && /\ba\b/.test(label.toLowerCase())) {
    const [a, b] = nums as [number, number];
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  return [...new Set(nums)].sort((a, b) => a - b);
}

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function norm(text: string): string {
  return text.toLowerCase().replace(/\.$/, "").trim();
}

function titleCaseIfUpper(text: string): string {
  if (text !== text.toUpperCase()) return text;
  const lower = text.toLowerCase();
  return (
    lower.charAt(0).toUpperCase() +
    lower.slice(1).replace(/\s([a-z])$/, (_, c: string) => " " + c.toUpperCase())
  );
}

function stripFinalPeriod(text: string): string {
  return text.replace(/\.$/, "").trim();
}

// ---------------------------------------------------------------------------
// Anexo I: competencias clave y descriptores operativos
// ---------------------------------------------------------------------------

/**
 * @param column columna de la tabla de descriptores que corresponde a la etapa
 *   (en ambos reales decretos, la segunda: «al completar la enseñanza básica» /
 *   «al completar el Bachillerato»).
 */
export function parseKeyCompetences(list: Item[], column = 1): KeyCompetence[] {
  const out: KeyCompetence[] = [];
  let current: KeyCompetence | undefined;
  let inDescriptors = false;
  for (const it of list) {
    if (it.kind === "p") {
      const m = /^Competencia (.+) \(([A-Z]{2,6})\)$/.exec(it.text);
      if (m && it.cls.startsWith("centro")) {
        current = { code: m[2]!, name: `Competencia ${m[1]!}`, description: "", descriptors: [] };
        out.push(current);
        inDescriptors = false;
      } else if (current && norm(it.text) === "descriptores operativos") {
        inDescriptors = true;
      } else if (current && !inDescriptors && !it.cls.startsWith("centro")) {
        current.description = [current.description, it.text].filter(Boolean).join("\n\n");
      }
    } else if (current && inDescriptors) {
      // Una celda puede contener varios descriptores: en Bachillerato, «CPSAA1.1 … CPSAA1.2 …».
      const cell = it.cells[column] ?? "";
      const re = new RegExp(`(?:^|\\s)(${current.code}\\d{1,2}(?:\\.\\d)?)\\.?\\s+`, "g");
      const marks = [...cell.matchAll(re)];
      marks.forEach((m, i) => {
        const start = m.index + m[0].length;
        const end = marks[i + 1]?.index ?? cell.length;
        current!.descriptors.push({ code: m[1]!, text: cell.slice(start, end).trim() });
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Anexo II: materias
// ---------------------------------------------------------------------------

type Mode = "intro" | "competences" | "criteria" | "knowledge";

const DESCRIPTOR_LINE = /^Esta competencia específica se conecta con los siguientes descriptores/;

export function parseSubjects(list: Item[], stage: Stage, warnings: string[]): Subject[] {
  const subjects: Subject[] = [];
  let s: Subject | undefined;
  let mode: Mode = "intro";
  let comp: SpecificCompetence | undefined;
  let courseGroup = "";
  let variant = "";
  let courses: number[] = [];
  let lastL1: KnowledgeItem | undefined;
  let lastL2: KnowledgeItem | undefined;
  let lastL3: KnowledgeItem | undefined;

  const warn = (msg: string) => warnings.push(`${s?.name ?? "(sin materia)"}: ${msg}`);

  const startSubject = (name: string) => {
    s = {
      code: slugify(name),
      name,
      courses: [],
      introduction: "",
      competences: [],
      criteria: [],
      knowledge: [],
    };
    subjects.push(s);
    mode = "intro";
    comp = undefined;
    courseGroup = "";
    variant = "";
    courses = [];
    lastL1 = lastL2 = lastL3 = undefined;
  };

  const resetKnowledgeCursor = () => {
    lastL1 = lastL2 = lastL3 = undefined;
  };

  for (const it of list) {
    if (it.kind !== "p") continue;
    const { cls, text } = it;
    // Notas al pie de la versión consolidada (correcciones de errores): no son currículo.
    if (cls === "nota_pie") continue;
    const key = norm(text);

    // --- Cabeceras -----------------------------------------------------------
    if (cls === "centro_negrita") {
      // En Bachillerato, «Matemáticas I» / «Matemáticas II» tras «Matemáticas»
      // son las concreciones por curso de la misma materia.
      const roman = s ? new RegExp(`^${escapeRe(s.name)}\\s+(I{1,2})$`, "i").exec(text) : null;
      if (s && roman) {
        variant = text;
        courseGroup = "";
        courses = [roman[1]!.length];
        mode = "intro";
        resetKnowledgeCursor();
      } else {
        startSubject(text);
      }
      continue;
    }
    if (!s) continue;

    if (key === "competencias específicas") {
      mode = "competences";
      continue;
    }
    if (key === "criterios de evaluación") {
      mode = "criteria";
      continue;
    }
    if (key === "saberes básicos") {
      mode = "knowledge";
      resetKnowledgeCursor();
      continue;
    }
    if (cls === "centro_cursiva") {
      courseGroup = text;
      courses = coursesFromLabel(text);
      if (!courses.length) warn(`agrupación sin cursos reconocibles: «${text}»`);
      resetKnowledgeCursor();
      continue;
    }
    if (cls === "centro_redonda") {
      // Variantes dentro de la materia (p. ej., «MATEMÁTICAS A»).
      variant = titleCaseIfUpper(text);
      courseGroup = "";
      courses = [];
      resetKnowledgeCursor();
      continue;
    }

    // --- Contenido ----------------------------------------------------------
    if (mode === "intro") {
      s.introduction = [s.introduction, text].filter(Boolean).join("\n\n");
    } else if (mode === "competences") {
      const m = /^(\d{1,2})\.\s+(.+)$/.exec(text);
      if (m) {
        comp = { number: Number(m[1]), statement: m[2]!, description: "", descriptors: [] };
        if (s.competences.some((c) => c.number === comp!.number)) {
          warn(`competencia específica ${comp.number} repetida`);
        }
        s.competences.push(comp);
      } else if (comp && DESCRIPTOR_LINE.test(text)) {
        comp.descriptors = [...text.matchAll(/\b([A-Z]{2,6}\d{1,2}(?:\.\d)?)\b/g)].map(
          (d) => d[1]!,
        );
      } else if (comp) {
        comp.description = [comp.description, text].filter(Boolean).join("\n\n");
      } else {
        s.introduction = [s.introduction, text].filter(Boolean).join("\n\n");
      }
    } else if (mode === "criteria") {
      if (/^Competencia específica \d{1,2}\.?$/.test(text)) continue;
      const m = /^(\d{1,2})\.(\d{1,2})\.?\s+(.+)$/.exec(text);
      if (m) {
        const c: Criterion = {
          code: `${Number(m[1])}.${Number(m[2])}`,
          competence: Number(m[1]),
          text: m[3]!,
          courseGroup,
          variant,
          courses,
        };
        s.criteria.push(c);
      } else {
        warn(`línea no reconocida en criterios: «${text.slice(0, 80)}»`);
      }
    } else {
      const item = (
        level: KnowledgeItem["level"],
        code: string | null,
        t: string,
      ): KnowledgeItem => ({
        level,
        code,
        text: t,
        courseGroup,
        variant,
        courses,
        children: [],
      });
      // Bloques «A.» o, en Latín y Griego, «I.», «II.»…
      const block = /^([A-Z]|I{1,3}|IV|VI{0,3})\.\s+(.+)$/.exec(text);
      const sub = /^(\d{1,2})\.(\d{1,2})\.?\s+(.+)$/.exec(text);
      const section = /^(\d{1,2})\.\s+(.+)$/.exec(text);
      const bullet = /^[−–\-•·]\s*(.+)$/.exec(text);
      const deepest = lastL3 ?? lastL2 ?? lastL1;
      const child = (parent: KnowledgeItem, t: string) =>
        parent.children.push(
          item(Math.min(parent.level + 1, 4) as KnowledgeItem["level"], null, t),
        );
      if (block) {
        lastL1 = item(1, block[1]!, stripFinalPeriod(block[2]!));
        lastL2 = lastL3 = undefined;
        s.knowledge.push(lastL1);
      } else if (sub && lastL2) {
        lastL3 = item(3, `${lastL2.code}.${Number(sub[2])}`, stripFinalPeriod(sub[3]!));
        lastL2.children.push(lastL3);
      } else if (section && lastL1) {
        lastL2 = item(2, `${lastL1.code}.${Number(section[1])}`, stripFinalPeriod(section[2]!));
        lastL3 = undefined;
        lastL1.children.push(lastL2);
      } else if (bullet && deepest) {
        child(deepest, bullet[1]!);
      } else if (deepest?.code && !deepest.children.length && !deepest.description) {
        // Texto explicativo tras un título (Lengua Castellana: «B. Comunicación.»,
        // «1. Lectura autónoma.»).
        deepest.description = text;
      } else if (deepest) {
        child(deepest, text);
        warn(`saber sin marca reconocida, añadido como elemento: «${text.slice(0, 80)}»`);
      } else {
        warn(`saber fuera de bloque: «${text.slice(0, 80)}»`);
      }
    }
  }

  for (const subj of subjects) {
    const all = new Set<number>();
    for (const c of subj.criteria) c.courses.forEach((n) => all.add(n));
    subj.courses = [...all].sort((a, b) => a - b);
    if (!subj.competences.length) warnings.push(`${subj.name}: sin competencias específicas`);
    if (!subj.criteria.length) warnings.push(`${subj.name}: sin criterios de evaluación`);
    if (!subj.knowledge.length) warnings.push(`${subj.name}: sin saberes básicos`);
    for (const c of subj.criteria) {
      if (!subj.competences.some((k) => k.number === c.competence)) {
        warnings.push(`${subj.name}: criterio ${c.code} sin competencia ${c.competence}`);
      }
    }
  }
  void stage;
  return subjects;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
