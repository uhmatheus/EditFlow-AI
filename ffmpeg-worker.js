
"use strict";

const CORE_URL = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js";

let ffmpegCore = null;

function send(id, type, data, transfer = []) {
  self.postMessage({ id, type, data }, transfer);
}

async function loadCore(id) {
  if (ffmpegCore) {
    send(id, "LOAD", true);
    return;
  }

  importScripts(CORE_URL);

  if (typeof self.createFFmpegCore !== "function") {
    throw new Error("Não foi possível carregar o núcleo do FFmpeg.");
  }

  const wasmURL = CORE_URL.replace(/\.js$/, ".wasm");
  const workerURL = CORE_URL.replace(/\.js$/, ".worker.js");
  const mainScriptUrlOrBlob = `${CORE_URL}#${btoa(JSON.stringify({ wasmURL, workerURL }))}`;

  ffmpegCore = await self.createFFmpegCore({ mainScriptUrlOrBlob });

  ffmpegCore.setLogger(data => {
    self.postMessage({ type: "LOG", data });
  });

  ffmpegCore.setProgress(data => {
    self.postMessage({ type: "PROGRESS", data });
  });

  send(id, "LOAD", true);
}

self.onmessage = async event => {
  const { id, type, data } = event.data || {};

  try {
    if (type === "LOAD") {
      await loadCore(id);
      return;
    }

    if (!ffmpegCore) {
      throw new Error("O FFmpeg ainda não foi carregado.");
    }

    if (type === "WRITE_FILE") {
      ffmpegCore.FS.writeFile(data.path, new Uint8Array(data.bytes));
      send(id, type, true);
      return;
    }

    if (type === "EXEC") {
      ffmpegCore.setTimeout(data.timeout || -1);
      ffmpegCore.exec(...data.args);
      const exitCode = ffmpegCore.ret;
      ffmpegCore.reset();
      send(id, type, exitCode);
      return;
    }

    if (type === "READ_FILE") {
      const result = ffmpegCore.FS.readFile(data.path);
      send(id, type, result, [result.buffer]);
      return;
    }

    if (type === "DELETE_FILE") {
      ffmpegCore.FS.unlink(data.path);
      send(id, type, true);
      return;
    }

    throw new Error(`Comando desconhecido: ${type}`);
  } catch (error) {
    send(id, "ERROR", error && error.message ? error.message : String(error));
  }
};
