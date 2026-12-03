
(() => {
  "use strict";

  let worker = null;
  let nextId = 1;
  let loaded = false;

  const pending = new Map();

  const listeners = {
    log: [],
    progress: []
  };

  function notify(event, data) {
    if (!listeners[event]) return;

    listeners[event].forEach(callback => {
      try {
        callback(data);
      } catch (error) {
        console.warn(`Erro em listener ${event}:`, error);
      }
    });
  }

  function rejectPending(error) {
    pending.forEach(task => task.reject(error));
    pending.clear();
  }

  function ensureWorker() {
    if (worker) return;

    worker = new Worker("./ffmpeg-worker.js");

    worker.onmessage = event => {
      const message = event.data || {};

      if (message.type === "LOG") {
        notify("log", message.data);
        return;
      }

      if (message.type === "PROGRESS") {
        notify("progress", message.data);
        return;
      }

      const task = pending.get(message.id);
      if (!task) return;

      pending.delete(message.id);

      if (message.type === "ERROR") {
        task.reject(
          new Error(message.data || "Erro no processamento do vídeo.")
        );
      } else {
        task.resolve(message.data);
      }
    };

    worker.onerror = event => {
      const error = new Error(
        event.message || "Falha ao iniciar o processador de vídeo."
      );

      rejectPending(error);

      if (worker) {
        worker.terminate();
        worker = null;
      }

      loaded = false;
    };

    worker.onmessageerror = () => {
      const error = new Error(
        "O processador retornou uma resposta inválida."
      );

      rejectPending(error);

      if (worker) {
        worker.terminate();
        worker = null;
      }

      loaded = false;
    };
  }

  function send(type, data = {}, transfer = []) {
    ensureWorker();

    return new Promise((resolve, reject) => {
      const id = nextId++;

      pending.set(id, { resolve, reject });

      try {
        worker.postMessage(
          { id, type, data },
          transfer
        );
      } catch (error) {
        pending.delete(id);
        reject(error);
      }
    });
  }

  const api = {
    get loaded() {
      return loaded;
    },

    async load() {
      if (loaded) return true;

      await send("LOAD");
      loaded = true;

      return true;
    },

    async writeFile(path, file) {
      if (!loaded) {
        throw new Error(
          "Carregue o FFmpeg antes de importar o arquivo."
        );
      }

      const buffer = await file.arrayBuffer();

      await send(
        "WRITE_FILE",
        { path, bytes: buffer },
        [buffer]
      );
    },

    async exec(args, timeout = -1) {
      if (!loaded) {
        throw new Error("O FFmpeg ainda não foi carregado.");
      }

      if (!Array.isArray(args) || !args.length) {
        throw new Error("Os parâmetros de exportação estão vazios.");
      }

      const result = await send("EXEC", {
        args,
        timeout
      });

      if (result !== 0) {
        throw new Error(
          `O FFmpeg terminou com o código ${result}.`
        );
      }

      return result;
    },

    async readFile(path) {
      if (!loaded) {
        throw new Error("O FFmpeg ainda não foi carregado.");
      }

      return send("READ_FILE", { path });
    },

    async deleteFile(path) {
      if (!loaded) return;

      try {
        await send("DELETE_FILE", { path });
      } catch (error) {
        // Arquivos inexistentes não devem interromper a limpeza.
      }
    },

    on(event, callback) {
      if (
        listeners[event] &&
        typeof callback === "function" &&
        !listeners[event].includes(callback)
      ) {
        listeners[event].push(callback);
      }
    },

    off(event, callback) {
      if (!listeners[event]) return;

      listeners[event] = listeners[event].filter(
        item => item !== callback
      );
    },

    terminate() {
      if (worker) {
        worker.terminate();
      }

      worker = null;
      loaded = false;

      rejectPending(
        new Error("Processamento interrompido.")
      );
    }
  };

  window.EditFlowFFmpeg = api;
})();
