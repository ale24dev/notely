import { marked, Renderer } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github.css";

marked.setOptions({ gfm: true, breaks: true });

/// Renderiza Markdown saneado dentro de `target`. Si se pasa
/// `onToggleTask`, las casillas `- [ ]` quedan habilitadas y al marcarlas
/// se invoca con su índice (el n-ésimo checkbox del documento).
export function renderMarkdown(
  target: HTMLElement,
  content: string,
  onToggleTask?: (index: number) => void,
): void {
  const renderer = new Renderer();
  const taskAttribute = `data-task-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
  let taskIndex = 0;
  if (onToggleTask) {
    renderer.checkbox = (token) =>
      Renderer.prototype.checkbox(token).replace("<input ", `<input ${taskAttribute}="${taskIndex++}" `);
  }
  const html = marked.parse(content, { renderer }) as string;
  // Igual que el regex por defecto de DOMPurify, más el esquema notely:
  // con el que la app sirve las imágenes pegadas.
  target.innerHTML = DOMPurify.sanitize(html, {
    ALLOWED_URI_REGEXP:
      /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|notely):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  });

  if (onToggleTask) {
    const boxes = target.querySelectorAll<HTMLInputElement>(`input[${taskAttribute}]`);
    boxes.forEach((box) => {
      const index = Number(box.getAttribute(taskAttribute));
      box.disabled = false;
      box.addEventListener("change", () => onToggleTask(index));
    });
  }

  for (const block of target.querySelectorAll<HTMLElement>("pre code")) {
    hljs.highlightElement(block);
  }
}

function taskState(content: string, index: number): boolean | undefined {
  let current = 0;
  let checked: boolean | undefined;
  marked.walkTokens(marked.lexer(content), (token) => {
    if (token.type === "list_item" && token.task && current++ === index) {
      checked = token.checked;
    }
  });
  return checked;
}

export function toggleTaskInContent(content: string, index: number): string | null {
  const candidates = [...content.matchAll(/(?:[-*+]|\d{1,9}[.)])[ \t]+\[[ xX]\](?=[ \t])/g)]
    .map((match) => match.index! + match[0].length - 2);
  let low = 0;
  let high = candidates.length;
  // Marked decide qué candidatos son tareas. Cambiar solo el estado de las
  // casillas hasta el punto medio permite ubicar la tarea en el texto.
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    let start = 0;
    const probe = candidates.map((offset, position) => {
      const part = content.slice(start, offset) + (position <= mid ? "x" : " ");
      start = offset + 1;
      return part;
    }).join("") + content.slice(start);
    const checked = taskState(probe, index);
    if (checked === undefined) return null;
    if (checked) high = mid;
    else low = mid + 1;
  }
  const offset = candidates[low];
  if (offset === undefined) return null;
  const toggled = content[offset] === " " ? "x" : " ";
  const updated = content.slice(0, offset) + toggled + content.slice(offset + 1);
  const before = taskState(content, index);
  const after = taskState(updated, index);
  return before !== undefined && after === !before ? updated : null;
}
