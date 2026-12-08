import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const file = ts.createSourceFile("main.ts", source, ts.ScriptTarget.Latest, true);
const historyNames = new Set([
  "EditorSnapshot", "resetHistory", "recordChange", "undo", "redo",
  "applyHistory", "firstDiffIndex", "addTagToNote", "removeTagFromNote",
]);
const historyState = new Set(["undoStack", "redoStack", "historyValue", "lastSnapshot"]);
const historySource = file.statements.filter((statement) =>
  historyNames.has(statement.name?.text) ||
  statement.declarationList?.declarations.some(({ name }) => historyState.has(name.getText(file))) ||
  statement.getText(file).startsWith('editor.addEventListener("input"'),
).map((statement) => statement.getText(file)).join("\n");

const fixture = ts.transpile(`
  let time = 1000;
  const Date = { now: () => time };
  let footerTags = [], previewMode = false, onInput;
  const editor = {
    value: "Nota", selectionStart: 0, selectionEnd: 0, focus() {},
    addEventListener(_, callback) { onInput = callback; },
  };
  const currentNoteTags = () => footerTags;
  const extractTags = () => [];
  function scheduleSave() {}
  function renderEditorTags() {}
  ${historySource}
  resetHistory();
  ({
    addTag: () => addTagToNote("canción"),
    removeTag: () => removeTagFromNote("canción"),
    undo, redo,
    type(text) { time += 100; editor.value += text; onInput(); },
    body: () => editor.value,
    tags: () => footerTags,
  });
`);

test("typing after adding or removing a footer tag undoes separately", () => {
  const editor = runInNewContext(fixture);
  editor.addTag();
  editor.type("!");
  editor.undo();
  assert.equal(editor.body(), "Nota");
  assert.deepEqual([...editor.tags()], ["canción"]);

  editor.removeTag();
  editor.type("?");
  editor.undo();
  assert.equal(editor.body(), "Nota");
  assert.deepEqual([...editor.tags()], []);
  editor.undo();
  assert.deepEqual([...editor.tags()], ["canción"]);
});

test("typing immediately after redoing a tag starts a new undo group", () => {
  const editor = runInNewContext(fixture);
  editor.addTag();
  editor.undo();
  assert.deepEqual([...editor.tags()], []);
  editor.redo();
  assert.deepEqual([...editor.tags()], ["canción"]);
  editor.type("!");
  editor.type("?");
  editor.undo();
  assert.equal(editor.body(), "Nota");
  assert.deepEqual([...editor.tags()], ["canción"]);
  editor.undo();
  assert.deepEqual([...editor.tags()], []);
});

test("typing immediately after undoing a tag starts a new undo group", () => {
  const editor = runInNewContext(fixture);
  editor.type("!");
  editor.addTag();
  editor.undo();
  assert.deepEqual([...editor.tags()], []);
  editor.type("?");
  editor.undo();
  assert.equal(editor.body(), "Nota!");
  assert.deepEqual([...editor.tags()], []);
  editor.undo();
  assert.equal(editor.body(), "Nota");
});
