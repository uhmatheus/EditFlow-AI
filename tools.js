
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const input = $("videoInput");
  if (!input) return;

  const section = $("editflowTools") || document.createElement("section");
  section.className = "editor-section";
  section.id = "editflowTools";

  section.innerHTML = `
    <div class="section-kicker">EDITFLOW AI · ESTÚDIO</div>
    <h2>🎛️ Central de edição 2.0</h2>
    <p>Mais ferramentas para editar seu vídeo em um só lugar.</p>

    <label for="efMode">O que deseja fazer?</label>
    <select id="efMode">
      <option value="edit">Editar vídeo completo</option>
      <option value="split">Dividir vídeo em duas partes</option>
      <option value="audio">Extrair áudio em M4A</option>
    </select>

    <div id="efEditOptions">
      <label for="efAspect">Formato</label>
      <select id="efAspect">
        <option value="original">Original</option>
        <option value="9:16">Vertical 9:16 · Shorts</option>
        <option value="16:9">Horizontal 16:9</option>
        <option value="1:1">Quadrado 1:1</option>
      </select>

      <label for="efZoom">Zoom: <span id="efZoomValue">1.00x</span></label>
      <input id="efZoom" type="range" min="1" max="1.5" step="0.05" value="1">

      <label for="efSpeed">Velocidade</label>
      <select id="efSpeed">
        <option value="0.5">0,5x · Câmera lenta</option>
        <option value="0.75">0,75x</option>
        <option value="1" selected>1x · Normal</option>
        <option value="1.25">1,25x</option>
        <option value="1.5">1,5x</option>
        <option value="2">2x · Rápido</option>
      </select>

      <label for="efStart">Começar em (segundos)</label>
      <input id="efStart" type="number" min="0" step="0.1" value="0">

      <label for="efEnd">Terminar em (segundos, 0 = final)</label>
      <input id="efEnd" type="number" min="0" step="0.1" value="0">

      <label for="efBrightness">Brilho: <span id="efBrightnessValue">0</span></label>
      <input id="efBrightness" type="range" min="-0.2" max="0.2" step="0.02" value="0">

      <label for="efContrast">Contraste: <span id="efContrastValue">1.00</span></label>
      <input id="efContrast" type="range" min="0.7" max="1.5" step="0.05" value="1">

      <label for="efSaturation">Saturação: <span id="efSaturationValue">1.00</span></label>
      <input id="efSaturation" type="range" min="0" max="2" step="0.1" value="1">

      <label class="checkbox-label">
        <input type="checkbox" id="efMirror">
        Espelhar vídeo horizontalmente
      </label>

      <label class="checkbox-label">
        <input type="checkbox" id="efReverse">
        Reproduzir vídeo ao contrário
      </label>

      <label class="checkbox-label">
        <input type="checkbox" id="efDenoise">
        Reduzir ruído visual e chiado do áudio
      </label>

      <label for="efFade">Fade de áudio (segundos)</label>
      <select id="efFade">
        <option value="0">Desativado</option>
        <option value="1">1 segundo</option>
        <option value="2">2 segundos</option>
        <option value="3">3 segundos</option>
      </select>

      <label for="efMusic">Adicionar música (opcional)</label>
      <input id="efMusic" type="file" accept="audio/*">
      <p class="small-note">A música adicionada substitui o áudio original e será repetida se for mais curta que o vídeo.</p>
    </div>

    <div id="efSplitOptions" hidden>
      <label for="efSplitAt">Dividir em qual segundo?</label>
      <input id="efSplitAt" type="number" min="0.1" step="0.1" value="10">
      <p class="small-note">Serão gerados dois vídeos: do início até o ponto escolhido e do ponto escolhido até o final.</p>
    </div>

    <div id="efAudioOptions" hidden>
      <p class="small-note">Extrai o áudio original do vídeo e salva em um arquivo M4A.</p>
    </div>

    <button class="primary" id="efProcess" type="button">✦ Processar vídeo</button>

    <div class="progress-track" id="efProgressTrack" hidden>
      <div class="progress-bar" id="efProgressBar"></div>
    </div>

    <p class="status" id="efStatus">Importe um vídeo para começar.</p>
    <div id="efDownloads"></div>

    <p class="small-note">
      Limite: 100 MB e 60 segundos por vídeo. O processamento acontece no celular e pode demorar.
    </p>
  `;

  const anchor = $("smartCutsEmpty")?.closest("section");

  if (!section.parentNode) {
    if (anchor) anchor.after(section);
    else input.closest("section")?.after(section);
  }

  const mode = $("efMode");
  const editOptions = $("efEditOptions");
  const splitOptions = $("efSplitOptions");
  const audioOptions = $("efAudioOptions");
  const process = $("efProcess");
  const status = $("efStatus");
  const track = $("efProgressTrack");
  const bar = $("efProgressBar");
  const downloads = $("efDownloads");

  let busy = false;
  let outputUrls = [];

  function message(value) {
    status.textContent = value;
  }

  function progress(value) {
    bar.style.width = Math.max(0, Math.min(100, value)) + "%";
  }

  function clearDownloads() {
    outputUrls.forEach(url => URL.revokeObjectURL(url));
    outputUrls = [];
    downloads.innerHTML = "";
  }

  function addDownload(bytes, filename, label, type = "video/mp4") {
    const url = URL.createObjectURL(
      new Blob([bytes], { type })
    );

    outputUrls.push(url);

    const link = document.createElement("a");
    link.className = "download-button";
    link.href = url;
    link.download = filename;
    link.textContent = label;

    downloads.appendChild(link);
  }

  function extension(name) {
    const match = String(name || "").match(/\.([a-z0-9]{1,5})$/i);
    return match ? match[1].toLowerCase() : "mp4";
  }

  function updateMode() {
    editOptions.hidden = mode.value !== "edit";
    splitOptions.hidden = mode.value !== "split";
    audioOptions.hidden = mode.value !== "audio";

    process.textContent =
      mode.value === "audio" ? "♫ Extrair áudio" :
      mode.value === "split" ? "✂️ Dividir vídeo" :
      "✦ Aplicar edição e exportar";
  }

  mode.addEventListener("change", updateMode);

  const sliders = [
    ["efZoom", "efZoomValue", value => Number(value).toFixed(2) + "x"],
    ["efBrightness", "efBrightnessValue", value => Number(value).toFixed(2)],
    ["efContrast", "efContrastValue", value => Number(value).toFixed(2)],
    ["efSaturation", "efSaturationValue", value => Number(value).toFixed(2)]
  ];

  sliders.forEach(([inputId, outputId, format]) => {
    $(inputId).addEventListener("input", event => {
      $(outputId).textContent = format(event.target.value);
    });
  });

  function getDuration(file) {
    return new Promise((resolve, reject) => {
      const temp = document.createElement("video");
      const url = URL.createObjectURL(file);

      temp.preload = "metadata";

      temp.onloadedmetadata = () => {
        const duration = temp.duration;
        URL.revokeObjectURL(url);

        if (!Number.isFinite(duration)) {
          reject(new Error("Não consegui identificar a duração do vídeo."));
        } else {
          resolve(duration);
        }
      };

      temp.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Não foi possível ler esse vídeo."));
      };

      temp.src = url;
    });
  }

  async function prepareEngine(file, name) {
    const engine = window.EditFlowFFmpeg;

    if (!engine) {
      throw new Error("Motor FFmpeg não encontrado. Atualize a página.");
    }

    await engine.load();
    await engine.writeFile(name, file);

    return engine;
  }

  function watchProgress(engine) {
    const handler = data => {
      if (data && Number.isFinite(data.progress)) {
        progress(data.progress * 100);
        message("Processando: " + Math.round(data.progress * 100) + "%");
      }
    };

    engine.on("progress", handler);
    return handler;
  }

  function aspectFilter(aspect) {
    if (aspect === "9:16") {
      return "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280";
    }

    if (aspect === "16:9") {
      return "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720";
    }

    if (aspect === "1:1") {
      return "scale=720:720:force_original_aspect_ratio=increase,crop=720:720";
    }

    return "scale=-2:720";
  }

  async function runEdit(engine, inputName, outputName, duration) {
    const speed = Number($("efSpeed").value);
    const start = Number($("efStart").value) || 0;
    const endInput = Number($("efEnd").value) || duration;

    if (![0.5, 0.75, 1, 1.25, 1.5, 2].includes(speed)) {
      throw new Error("Velocidade de edição inválida.");
    }

    if (start < 0 || endInput <= start || endInput > duration) {
      throw new Error("Confira os tempos de início e fim.");
    }

    const clipDuration = endInput - start;
    const finalDuration = clipDuration / speed;
    const filters = [];

    const zoom = Number($("efZoom").value);

    if (zoom > 1) {
      const z = zoom.toFixed(2);

      filters.push(
        "crop=iw/" + z +
        ":ih/" + z +
        ":(iw-iw/" + z + ")/2" +
        ":(ih-ih/" + z + ")/2"
      );
    }

    filters.push(aspectFilter($("efAspect").value));

    if ($("efMirror").checked) {
      filters.push("hflip");
    }

    filters.push(
      "eq=brightness=" + Number($("efBrightness").value).toFixed(2) +
      ":contrast=" + Number($("efContrast").value).toFixed(2) +
      ":saturation=" + Number($("efSaturation").value).toFixed(2)
    );

    if ($("efDenoise").checked) {
      filters.push("hqdn3d=1.5:1.5:6:6");
    }

    if ($("efReverse").checked) {
      filters.push("reverse");
    }

    if (speed !== 1) {
      filters.push("setpts=PTS/" + speed);
    }

    filters.push("setsar=1", "fps=30", "format=yuv420p");

    const audio = $("efMusic").files[0];
    const args = [];
    let musicName = null;

    if (start > 0) args.push("-ss", String(start));

    args.push("-i", inputName);

    if (audio) {
      musicName = "ef-music." + extension(audio.name);
      await engine.writeFile(musicName, audio);

      // Repete a música quando ela for menor que a edição.
      args.push("-stream_loop", "-1", "-i", musicName);
    }

    args.push(
      "-t", String(finalDuration),
      "-vf", filters.join(","),
      "-map", "0:v:0"
    );

    const audioFilters = [];
    const fade = Number($("efFade").value);

    if (audio) {
      args.push("-map", "1:a:0");
    } else {
      args.push("-map", "0:a:0?");
    }

    if (!audio && $("efReverse").checked) {
      audioFilters.push("areverse");
    }

    if (!audio && speed !== 1) {
      audioFilters.push("atempo=" + speed);
    }

    if (!audio && $("efDenoise").checked) {
      audioFilters.push("afftdn=nf=-25");
    }

    if (fade > 0) {
      const safeFade = Math.min(fade, finalDuration / 2);

      audioFilters.push("afade=t=in:st=0:d=" + safeFade);
      audioFilters.push(
        "afade=t=out:st=" +
        Math.max(0, finalDuration - safeFade) +
        ":d=" + safeFade
      );
    }

    if (audioFilters.length) {
      args.push("-af", audioFilters.join(","));
    }

    args.push(
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-crf", "27",
      "-pix_fmt", "yuv420p",
      "-threads", "1",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      outputName
    );

    try {
      await engine.exec(args, 180000);
      return await engine.readFile(outputName);
    } finally {
      if (musicName) {
        try {
          await engine.deleteFile(musicName);
        } catch (error) {
          console.warn("Não foi possível limpar o arquivo de música:", error);
        }
      }
    }
  }

  async function runSplit(engine, inputName, duration, splitAt) {
    if (splitAt <= 0 || splitAt >= duration) {
      throw new Error("Escolha um ponto de divisão entre o início e o final.");
    }

    const outputs = [
      {
        start: 0,
        length: splitAt,
        name: "editflow-parte-1.mp4"
      },
      {
        start: splitAt,
        length: duration - splitAt,
        name: "editflow-parte-2.mp4"
      }
    ];

    for (let i = 0; i < outputs.length; i++) {
      const part = outputs[i];

      message("Criando parte " + (i + 1) + " de 2...");

      await engine.exec([
        "-ss", String(part.start),
        "-i", inputName,
        "-t", String(part.length),
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "27",
        "-pix_fmt", "yuv420p",
        "-threads", "1",
        "-c:a", "aac",
        "-b:a", "128k",
        "-movflags", "+faststart",
        part.name
      ], 180000);

      const bytes = await engine.readFile(part.name);

      addDownload(
        bytes,
        part.name,
        "Baixar parte " + (i + 1)
      );

      await engine.deleteFile(part.name);
      progress((i + 1) * 50);
    }
  }

  async function runAudio(engine, inputName) {
    message("Extraindo áudio...");

    const outputName = "editflow-audio.m4a";

    await engine.exec([
      "-i", inputName,
      "-vn",
      "-c:a", "aac",
      "-b:a", "192k",
      outputName
    ], 180000);

    const bytes = await engine.readFile(outputName);

    addDownload(
      bytes,
      "EditFlow-audio.m4a",
      "Baixar áudio extraído",
      "audio/mp4"
    );

    await engine.deleteFile(outputName);
  }

  process.addEventListener("click", async () => {
    if (busy) return;

    const file = input.files && input.files[0];

    if (!file) {
      message("Importe um vídeo primeiro.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      message("O limite é 100 MB.");
      return;
    }

    busy = true;
    process.disabled = true;
    track.hidden = false;
    progress(0);
    clearDownloads();

    const inputName = "ef-input." + extension(file.name);
    let engine = null;
    let handler = null;

    try {
      message("Verificando duração do vídeo...");
      const duration = await getDuration(file);

      if (duration > 60) {
        throw new Error("O limite desta ferramenta é 60 segundos.");
      }

      engine = await prepareEngine(file, inputName);
      handler = watchProgress(engine);

      if (mode.value === "audio") {
        await runAudio(engine, inputName);
      } else if (mode.value === "split") {
        await runSplit(
          engine,
          inputName,
          duration,
          Number($("efSplitAt").value)
        );
      } else {
        message("Aplicando suas configurações...");

        const bytes = await runEdit(
          engine,
          inputName,
          "editflow-editado.mp4",
          duration
        );

        addDownload(
          bytes,
          "EditFlow-editado.mp4",
          "Baixar vídeo editado"
        );

        await engine.deleteFile("editflow-editado.mp4");
      }

      progress(100);
      message("Concluído! Confira os arquivos antes de publicar.");

    } catch (error) {
      console.error("EditFlow 2.0:", error);
      message("Erro: " + (error.message || "falha no processamento."));

    } finally {
      if (engine) {
        if (handler) engine.off("progress", handler);

        try {
          await engine.deleteFile(inputName);
        } catch (error) {
          console.warn("Limpeza do vídeo temporário:", error);
        }
      }

      busy = false;
      process.disabled = false;
      updateMode();
    }
  });

  input.addEventListener("change", () => {
    clearDownloads();
    message(
      input.files && input.files[0]
        ? "Vídeo carregado. Escolha uma ferramenta."
        : "Importe um vídeo para começar."
    );
  });

  window.addEventListener("beforeunload", clearDownloads);

  updateMode();
})();
