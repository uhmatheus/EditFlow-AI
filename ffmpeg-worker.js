
"use strict";

const CORE_URL =
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js";

let ffmpegCore = null;
let isLoading = false;

function send(id, type, data, transfer = []) {
  self.postMessage(
    { id, type, data },
    transfer
  );
}

async function loadCore(id) {
  if (ffmpegCore) {
    send(id, "LOAD", true);
    return;
  }

  if (isLoading) {
    throw new Error(
      "O núcleo do FFmpeg já está sendo carregado. Tente novamente."
    );
  }

  isLoading = true;

  try {
    importScripts(CORE_URL);

    if (typeof self.createFFmpegCore !== "function") {
      throw new Error(
        "Não foi possível carregar o núcleo do FFmpeg."
      );
    }

    const wasmURL = CORE_URL.replace(/\.js$/, ".wasm");
    const workerURL = CORE_URL.replace(/\.js$/, ".worker.js");

    const mainScriptUrlOrBlob =
      `${CORE_URL}#${btoa(JSON.stringify({
        wasmURL,
        workerURL
      }))}`;

    ffmpegCore = await self.createFFmpegCore({
      mainScriptUrlOrBlob
    });

    ffmpegCore.setLogger(data => {
      self.postMessage({
        type: "LOG",
        data
      });
    });

    ffmpegCore.setProgress(data => {
      self.postMessage({
        type: "PROGRESS",
        data
      });
    });

    send(id, "LOAD", true);
  } catch (error) {
    ffmpegCore = null;
    throw error;
  } finally {
    isLoading = false;
  }
}

self.onmessage = async event => {
  const { id, type, data } = event.data || {};

  try {
    if (type === "LOAD") {
      await loadCore(id);
      return;
    }

    if (!ffmpegCore) {
      throw new Error(
        "O FFmpeg ainda não foi carregado."
      );
    }

    if (type === "WRITE_FILE") {
      const bytes = new Uint8Array(data.bytes);

      ffmpegCore.FS.writeFile(
        data.path,
        bytes
      );

      send(id, type, true);
      return;
    }

    if (type === "EXEC") {
      const timeout = Number(data.timeout);

      if (
        Number.isFinite(timeout) &&
        timeout > 0 &&
        typeof ffmpegCore.setTimeout === "function"
      ) {
        ffmpegCore.setTimeout(timeout);
      }

      const args = Array.isArray(data.args)
        ? data.args
        : [];

      const exitCode = ffmpegCore.exec(...args);

      if (typeof ffmpegCore.reset === "function") {
        ffmpegCore.reset();
      }

      send(
        id,
        type,
        Number.isFinite(exitCode)
          ? exitCode
          : ffmpegCore.ret
      );

      return;
    }

    if (type === "READ_FILE") {
      const result = ffmpegCore.FS.readFile(data.path);

      // Copia o buffer para transferir somente os bytes do arquivo.
      const copy = new Uint8Array(result);

      send(
        id,
        type,
        copy,
        [copy.buffer]
      );

      return;
    }

    if (type === "DELETE_FILE") {
      try {
        ffmpegCore.FS.unlink(data.path);
      } catch (error) {
        // O arquivo pode já ter sido removido.
      }

      send(id, type, true);
      return;
    }

    throw new Error(
      `Comando desconhecido: ${type}`
    );

  } catch (error) {
    try {
      if (ffmpegCore && typeof ffmpegCore.reset === "function") {
        ffmpegCore.reset();
      }
    } catch (resetError) {
      // Mantém o erro original.
    }

    send(
      id,
      "ERROR",
      error && error.message
        ? error.message
        : String(error)
    );
  }
};
