import type { ShootDestination, ShootFormat } from "./schemas";

/**
 * Monta um conteúdo de captação a partir de uma demanda do quadro de Conteúdos.
 * Lê a descrição no formato que a equipe já usa:
 *   linha de resumo (Post 8 de 21 · SEX 18/12 · Produto · Reels/feed)
 *   MATERIAL: Gravação 15 e 16/12
 *   A IDEIA / POR QUE FAZER / ROTEIRO / LEGENDA / VALORES ... (títulos em maiúsculas)
 * O roteiro vai inteiro (menos a legenda); os tópicos do ROTEIRO viram o checklist.
 */

export interface TaskForShoot {
  id: string;
  title: string;
  description: string;
}

export interface ItemFromTask {
  destination: ShootDestination;
  format: ShootFormat;
  title: string;
  script: string;
  scenes: { text: string; done: boolean }[];
  notes: string;
  source_task_id: string;
}

interface Section {
  name: string; // título em maiúsculas, sem acento-normalização ("ROTEIRO · som real")
  lines: string[];
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Título de seção: linha curta, sem tópico, com as letras em maiúsculas (ex.: "A IDEIA", "ROTEIRO · som real"). */
function isHeading(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 60 || /^[-*•]/.test(t) || t.includes(":")) return false;
  const head = t.split(/[·(]/)[0].trim();
  const letters = head.replace(/[^A-Za-zÀ-ÿ]/g, "");
  return letters.length >= 3 && head === head.toUpperCase();
}

function sections(description: string): { intro: string[]; list: Section[] } {
  const intro: string[] = [];
  const list: Section[] = [];
  for (const raw of description.replace(/\r\n/g, "\n").split("\n")) {
    if (isHeading(raw)) list.push({ name: raw.trim(), lines: [] });
    else if (list.length) list[list.length - 1].lines.push(raw);
    else intro.push(raw);
  }
  return { intro, list };
}

const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/;
const STORY_LINE = /^\s*story\s*\d+\s*[·:-]/i;

// "Texto na tela: ..." é da edição, não é algo para gravar
const EDIT_ONLY = /^texto(\s+na\s+tela)?\s*:/i;

/** Tópicos de um bloco de texto que viram cenas do checklist. */
function bullets(lines: string[], stories: boolean): string[] {
  return lines
    .filter((l) => BULLET.test(l) || (stories && STORY_LINE.test(l)))
    .map((l) => l.replace(BULLET, "").trim())
    .filter((l) => l && !EDIT_ONLY.test(l));
}

/** Linhas do primeiro bloco (até a primeira linha em branco); o resto costuma ser observação. */
function firstBlock(lines: string[]): string[] {
  const out: string[] = [];
  for (const l of lines) {
    const t = l.trim();
    if (t) out.push(t);
    else if (out.length) break;
  }
  return out;
}

/**
 * Checklist do que gravar:
 * - tópicos das seções ROTEIRO e TAKES (TAKES DE APOIO incluído; linhas soltas de TAKES também contam);
 * - ROTEIRO só com fala, sem tópicos, vira "Fala do roteiro";
 * - Stories: linhas "Story N ·" e as linhas das seções de stories (ex.: SEMANA DE STORIES);
 * - sem nada disso, os tópicos da descrição inteira.
 */
function checklist(list: Section[], description: string, stories: boolean): string[] {
  const out: string[] = [];
  for (const s of list) {
    const name = norm(s.name);
    const isRoteiro = name.startsWith("roteiro");
    const isTakes = name.startsWith("takes");
    const isStories = stories && name.includes("stories");
    if (!isRoteiro && !isTakes && !isStories) continue;
    const found = bullets(s.lines, stories);
    if (found.length) out.push(...found);
    else if (isTakes || isStories) out.push(...firstBlock(s.lines).filter((l) => !EDIT_ONLY.test(l)));
    else if (s.lines.some((l) => l.trim() && !EDIT_ONLY.test(l.trim()))) out.push("Fala do roteiro");
  }
  if (stories) out.unshift(...bullets(description.split("\n"), true).filter((l) => STORY_LINE.test(l) && !out.includes(l)));
  return out.length ? out : bullets(description.split("\n"), stories);
}

export function detectFormat(title: string, description: string): { destination: ShootDestination; format: ShootFormat } {
  const firstLine = description.split("\n")[0] ?? "";
  const t = norm(`${title} ${firstLine}`);
  if (/\bstor(y|ies)\b/.test(t)) return { destination: "stories", format: "stories" };
  if (t.includes("carrossel")) return { destination: "feed", format: "carrossel" };
  if (/\bestatic/.test(t)) return { destination: "feed", format: "estatico" };
  if (/\breels?\b/.test(t)) return { destination: "feed", format: "reels" };
  if (/\byt\b|youtube|video longo/.test(t)) return { destination: "feed", format: "video" };
  return { destination: "feed", format: "reels" };
}

/** Diz se a demanda ainda precisa de gravação (pela linha MATERIAL ou por citar gravação). */
export function needsShoot(description: string): boolean {
  const material = description.split("\n").find((l) => /^\s*material\s*:/i.test(l));
  const text = norm(material ?? "");
  if (material) return /grava|captac|filma/.test(text) && !/ja gravad|pronto|ja esta/.test(text);
  return false;
}

export function taskToItem(task: TaskForShoot): ItemFromTask {
  const description = task.description ?? "";
  const { destination, format } = detectFormat(task.title, description);
  const { intro, list } = sections(description);

  // roteiro: tudo menos a legenda (a legenda não ajuda na hora de gravar)
  const kept = list.filter((s) => !/^LEGENDA/.test(s.name));
  const script = [intro.join("\n").trim(), ...kept.map((s) => `${s.name}\n${s.lines.join("\n").trim()}`)]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 10000);

  const stories = destination === "stories";
  const scenes = checklist(list, description, stories);

  return {
    destination,
    format,
    title: task.title.trim().slice(0, 160) || "Conteúdo",
    script,
    scenes: scenes.slice(0, 60).map((text) => ({ text: text.slice(0, 200), done: false })),
    notes: "",
    source_task_id: task.id,
  };
}
