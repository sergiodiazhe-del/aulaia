import { describe, expect, it } from "vitest";
import { getBlock, items } from "./boe.js";
import { applyCourses, fixDescriptorRefs } from "./dataset.js";
import { coursesFromLabel, parseKeyCompetences, parseSubjects, slugify } from "./parse.js";
import type { KeyCompetence, Subject } from "./types.js";

/** Construye un bloque XML con la forma del BOE consolidado. */
function block(id: string, body: string): string {
  return `<documento><texto><bloque id="${id}" tipo="parte"><version id_norma="BOE-A-2022-4975" fecha_publicacion="20220330">${body}</version></bloque></texto></documento>`;
}
const p = (cls: string, text: string) => `<p class="${cls}">${text}</p>`;

describe("utilidades", () => {
  it("interpreta las agrupaciones de cursos", () => {
    expect(coursesFromLabel("Cursos de primero a tercero")).toEqual([1, 2, 3]);
    expect(coursesFromLabel("Cursos primero y segundo")).toEqual([1, 2]);
    expect(coursesFromLabel("Cursos tercero y cuarto")).toEqual([3, 4]);
    expect(coursesFromLabel("Cuarto curso")).toEqual([4]);
  });

  it("genera códigos sin tildes ni espacios", () => {
    expect(slugify("Educación Plástica, Visual y Audiovisual")).toBe(
      "educacion-plastica-visual-y-audiovisual",
    );
  });
});

describe("competencias clave", () => {
  it("lee descriptores, incluidos los subdivididos en una misma celda", () => {
    const xml = block(
      "ai",
      p("centro_negrita", "Competencia personal, social y de aprender a aprender (CPSAA)") +
        p("parrafo", "Descripción de la competencia.") +
        p("parrafo", "Descriptores operativos") +
        `<table><tr><td><p>CPSAA1. Al completar la etapa…</p></td><td><p>CPSAA1.1 Fortalece el optimismo.</p><p>CPSAA1.2 Desarrolla una personalidad autónoma.</p></td></tr>` +
        `<tr><td><p>CPSAA2. Otro.</p></td><td><p>CPSAA2. Adopta hábitos saludables.</p></td></tr></table>`,
    );
    const [kc] = parseKeyCompetences(items(getBlock(xml, "ai")));
    expect(kc).toMatchObject({ code: "CPSAA", description: "Descripción de la competencia." });
    expect(kc!.descriptors).toEqual([
      { code: "CPSAA1.1", text: "Fortalece el optimismo." },
      { code: "CPSAA1.2", text: "Desarrolla una personalidad autónoma." },
      { code: "CPSAA2", text: "Adopta hábitos saludables." },
    ]);
  });
});

describe("materias", () => {
  const xml = block(
    "ai-2",
    p("centro_negrita", "Matemáticas") +
      p("parrafo", "Introducción ficticia.") +
      p("parrafo_2", "Competencias específicas") +
      p("parrafo", "1. Resolver problemas.") +
      p("parrafo", "Descripción de la competencia.") +
      p(
        "parrafo",
        "Esta competencia específica se conecta con los siguientes descriptores: STEM1, CPSAA1.1, CCEC3.",
      ) +
      p("centro_redonda", "Criterios de evaluación") +
      p("centro_cursiva", "Cursos de primero a tercero") +
      p("parrafo_2", "Competencia específica 1.") +
      p("parrafo", "1.1 Interpretar problemas.") +
      p("parrafo_2", "Saberes básicos") +
      p("parrafo_2", "A. Sentido numérico.") +
      p("parrafo_2", "Texto explicativo del bloque.") +
      p("parrafo_2", "1. Conteo.") +
      p("parrafo_2", "1.1 Subapartado.") +
      p("parrafo", "− Elemento del subapartado.") +
      p("nota_pie", "Redactado conforme a la corrección de errores.") +
      p("centro_redonda", "MATEMÁTICAS A") +
      p("centro_redonda", "Criterios de evaluación") +
      p("parrafo", "1.1 Reformular problemas."),
  );
  const warnings: string[] = [];
  const [s] = parseSubjects(items(getBlock(xml, "ai-2")), "ESO", warnings);

  it("separa introducción, competencias y descriptores", () => {
    expect(s!.introduction).toBe("Introducción ficticia.");
    expect(s!.competences).toEqual([
      {
        number: 1,
        statement: "Resolver problemas.",
        description: "Descripción de la competencia.",
        descriptors: ["STEM1", "CPSAA1.1", "CCEC3"],
      },
    ]);
  });

  it("asigna cursos y variantes a los criterios", () => {
    expect(s!.criteria.map((c) => [c.code, c.variant, c.courses])).toEqual([
      ["1.1", "", [1, 2, 3]],
      ["1.1", "Matemáticas A", []],
    ]);
  });

  it("construye el árbol de saberes e ignora las notas al pie", () => {
    const [a] = s!.knowledge;
    expect(a).toMatchObject({
      level: 1,
      code: "A",
      text: "Sentido numérico",
      description: "Texto explicativo del bloque.",
    });
    const [a1] = a!.children;
    expect(a1).toMatchObject({ level: 2, code: "A.1", text: "Conteo" });
    expect(a1!.children[0]).toMatchObject({ level: 3, code: "A.1.1", text: "Subapartado" });
    expect(a1!.children[0]!.children).toMatchObject([
      { level: 4, code: null, text: "Elemento del subapartado." },
    ]);
    expect(warnings).toEqual([]);
  });

  it("completa con el articulado los cursos que el anexo no indica", () => {
    const copy = structuredClone(s!) as Subject;
    applyCourses("ESO", copy, []);
    expect(copy.criteria.map((c) => c.courses)).toEqual([[1, 2, 3], [4]]);
    expect(copy.courses).toEqual([1, 2, 3, 4]);
    expect(copy.coursesSource).toBe("RD 217/2022, art. 9.1.e");
  });
});

describe("referencias a descriptores", () => {
  const kcs: KeyCompetence[] = [
    { code: "CCEC", name: "", description: "", descriptors: [{ code: "CCEC3", text: "" }] },
  ];
  const subject = (codes: string[]): Subject => ({
    code: "musica",
    name: "Música",
    courses: [],
    introduction: "",
    competences: [{ number: 3, statement: "", description: "", descriptors: codes }],
    criteria: [],
    knowledge: [],
  });

  it("corrige solo las erratas inequívocas y aparta las dudosas", () => {
    const s = subject(["CCE3", "XYZ9", "CCEC3"]);
    const warnings: string[] = [];
    fixDescriptorRefs("ESO", kcs, [s], warnings);
    expect(s.competences[0]!.descriptors).toEqual(["CCEC3"]);
    expect(s.competences[0]!.unresolvedDescriptors).toEqual(["XYZ9"]);
    expect(warnings).toHaveLength(2);
  });

  it("en Bachillerato no corrige «CCE3», que podría ser CCEC3.1 o CCEC3.2", () => {
    const s = subject(["CCE3"]);
    fixDescriptorRefs("BACH", kcs, [s], []);
    expect(s.competences[0]!.unresolvedDescriptors).toEqual(["CCE3"]);
  });
});
