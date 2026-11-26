import { closeSync, mkdirSync, openSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { getLocalApplicationPortfolio, listApplications, listModelInquiries } from "./application-store.mjs";

/** @param {Uint8Array[]} files @param {string} directory */
function exportPortfolioPhotos(files, directory) {
  const output = resolve(directory);
  mkdirSync(output, { mode: 0o700 });
  const createdFiles = [];
  const fileNames = files.map((_, index) => `${String(index + 1).padStart(2, "0")}.webp`);
  try {
    for (const [index, data] of files.entries()) {
      const path = join(output, fileNames[index]);
      const descriptor = openSync(path, "wx", 0o600);
      createdFiles.push(path);
      try {
        writeFileSync(descriptor, data);
      } finally {
        closeSync(descriptor);
      }
    }
  } catch (error) {
    for (const file of createdFiles) unlinkSync(file);
    rmdirSync(output);
    throw error;
  }
  return { output, fileNames };
}

/** @param {string} [id] @param {string} [directory] */
function showPortfolio(id, directory) {
  if (!id) {
    console.error("Укажите номер заявки: portfolio <номер> [новый каталог].");
    process.exitCode = 1;
    return;
  }
  const snapshot = getLocalApplicationPortfolio(id, Boolean(directory));
  if (!snapshot) {
    console.error("Портфолио для этой заявки не найдено.");
    process.exitCode = 1;
    return;
  }
  const result = { id, ...snapshot.portfolio };
  if (!directory) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  const exported = exportPortfolioPhotos(snapshot.files, directory);
  console.log(JSON.stringify({
    ...result,
    directory: exported.output,
    photos: result.photos.map((photo, index) => ({ ...photo, fileName: exported.fileNames[index] })),
  }, null, 2));
}

try {
  const [mode, id, directory] = process.argv.slice(2);
  if (mode === "portfolio") showPortfolio(id, directory);
  else console.log(JSON.stringify(mode === "models" ? listModelInquiries() : listApplications(), null, 2));
} catch (error) {
  if (error?.code === "EEXIST") {
    console.error("Каталог для фотографий уже существует. Укажите новый каталог.");
  } else {
    console.error("Не удалось прочитать заявки или сохранить файлы. Проверьте RUNWAY_DATA_DIR и права доступа.");
  }
  process.exitCode = 1;
}
