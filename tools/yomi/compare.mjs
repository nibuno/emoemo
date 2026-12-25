// 自作モデルと、比較用の既存モデル（LexiBit-Yomi・chibi-yomi）の正解率を測る。
//
//   node tools/yomi/compare.mjs <モデル.bin> <表記と読みの TSV> [既存モデルのフォルダ] [--errors]
//
// 既存モデルのフォルダの用意は README.md を参照。省くと自作モデルだけを測る。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { createYomiReader } from "../../src/utils/yomi.ts";

const [modelPath, casesPath, othersPath] = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const showErrors = process.argv.includes("--errors");
const toKatakana = (text) =>
  text.replace(/[ぁ-ゖ]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 0x60));
const toArrayBuffer = (bytes) => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

const reader = createYomiReader(toArrayBuffer(gunzipSync(readFileSync(modelPath))));
const systems = { own: (text) => reader.read(text) ?? "" };

if (othersPath) {
  const folder = resolve(othersPath);
  const resolveFrom = createRequire(join(folder, "package.json"));
  const load = async (name) => import(pathToFileURL(resolveFrom.resolve(name)).href);
  const file = (name) => new Uint8Array(readFileSync(join(folder, name)));

  const { loadLexiBit } = await load("chibi-runtime-lexibit");
  const lexibit = await loadLexiBit({ dictionary: file("dictionary.lyx"), model: file("standard.lbq") });
  // 自作モデルと条件を揃え、漢字を含む単語だけを読みに置き換える
  systems.lexibit = (text) => {
    const chars = Array.from(text.normalize("NFKC"));
    let result = "";
    let position = 0;
    for (const { start, end, reading } of lexibit.read(chars.join("")).tokens) {
      const surface = chars.slice(start, end).join("");
      result += chars.slice(position, start).join("") + (/\p{Script=Han}/u.test(surface) && reading ? reading : surface);
      position = end;
    }
    return result + chars.slice(position).join("");
  };

  const chibi = await load("chibi-runtime/yomi");
  const words = readFileSync(join(folder, "words.tsv"), "utf8");
  const yomi = await chibi.load(file("yomi.gguf"), { words });
  // 単語の区切りを返さないので、文全体の読みを使う。助詞の「は」は「ワ」になる
  systems.chibi = (text) => JSON.parse(yomi.read(text.normalize("NFKC"))).reading;
}

const cases = readFileSync(casesPath, "utf8").trim().split(/\r?\n/).map((line) => line.split("\t"));
for (const [name, read] of Object.entries(systems)) {
  const begin = performance.now();
  const answers = cases.map(([text]) => toKatakana(read(text)));
  const time = (performance.now() - begin) / cases.length;
  const errors = cases.flatMap(([text, reading], i) =>
    answers[i] === toKatakana(reading) ? [] : [`${text}→${answers[i]}`]);
  const correct = cases.length - errors.length;
  console.log(`${name}: ${correct}/${cases.length} (${(100 * correct / cases.length).toFixed(1)}%) ${time.toFixed(2)}ms`);
  if (showErrors) console.log(`  ${errors.join(" ")}`);
}
