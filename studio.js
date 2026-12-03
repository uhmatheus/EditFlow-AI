
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const videoInput = $("videoInput");
  const editor = $("editflowTools");

  if (!videoInput || !editor) return;

  const studio = document.createElement("section");
  studio.className = "editor-section";
  studio.id = "editflowStudio";

  studio.innerHTML = `
    <div class="section-kicker">EDITFLOW AI · STUDIO 4.0</div>
    <h2>🎬 Prévia e legendas</h2>
    <p>Visualize o vídeo, gere legendas automáticas e ajuste tudo manualmente.</p>

    <div class="ef-preview">
      <video id="efPreview" controls playsinline></video>
      <div id="efSubtitlePreview"></div>
    </div>

    <label for="efPreviewSpeed">Velocidade da prévia</label>
    <select id="efPreviewSpeed">
      <option value="0.5">0,5x</option>
      <option value="1" selected>1x</option>
      <option value="1.5">1,5x</option>
      <option value="2">2x</option>
    </select>

    <label for="efPreviewBrightness">Brilho</label>
    <input id="efPreviewBrightness" type="range" min="50" max="150" value="100">

    <label for="efPreviewContrast">Contraste</label>
    <input id="efPreviewContrast" type="range" min="50" max="150" value="100">

    <label class="checkbox-label">
      <input type="checkbox" id="efPreviewMirror">
      Espelhar prévia
    </label>

    <hr class="ef-divider">

    <h3>🤖 Legendas automáticas</h3>
    <p>O EditFlow reconhece a fala do vídeo e cria legendas sincronizadas em português e outros idiomas.</p>

    <button class="primary" id="efAutoCaption" type="button">
      ✦ Gerar legendas automaticamente
    </button>

    <p class="status" id="efAutoStatus">
      Importe um vídeo para começar.
    </p>

    <p class="small-note">
      No primeiro uso, será necessário baixar o modelo de reconhecimento de voz.
      O processamento acontece no aparelho e pode demorar.
    </p>

    <hr class="ef-divider">

    <h3>📝 Editor manual de legendas</h3>
    <p>Edite as frases reconhecidas ou adicione novas legendas.</p>

    <label for="efCaptionStart">Início (segundos)</label>
    <input id="efCaptionStart" type="number" min="0" step="0.1" value="0">

    <label for="efCaptionEnd">Fim (segundos)</label>
    <input id="efCaptionEnd" type="number" min="0.1" step="0.1" value="2">

    <label for="efCaptionText">Texto da legenda</label>
    <textarea id="efCaptionText" rows="3" placeholder="Digite sua legenda..."></textarea>

    <button class="primary" id="efAddCaption" type="button">
      ＋ Adicionar legenda
    </button>

    <div id="efCaptionList"></div>

    <button class="primary" id="efExportSrt" type="button">
      ↓ Exportar legendas SRT
    </button>

    <p class="status" id="efStudioStatus">
      Importe um vídeo para começar.
    </p>

    <p class="small-note">
      O arquivo SRT é exportado separadamente.Use o botão de exportação abaixo para gravar permanentemente as legendas no MP4.
    </p>
  `;

  editor.after(studio);

  const preview = $("efPreview");
  const overlay = $("efSubtitlePreview");
  const status = $("efStudioStatus");
  const autoStatus = $("efAutoStatus");
  const captionList = $("efCaptionList");
  const autoButton = $("efAutoCaption");

  let videoUrl = null;
  let captions = [];
  let transcriberPromise = null;

  const style = document.createElement("style");
  style.textContent = `
    .ef-preview {
      position: relative;
      width: 100%;
      overflow: hidden;
      border-radius: 12px;
      background: #000;
      margin: 16px 0;
    }

    .ef-preview video {
      display: block;
      width: 100%;
      max-height: 420px;
      margin: 0;
      object-fit: contain;
    }

    #efSubtitlePreview {
      position: absolute;
      left: 5%;
      right: 5%;
      bottom: 13%;
      text-align: center;
      color: white;
      font-size: clamp(17px, 5vw, 27px);
      font-weight: 900;
      line-height: 1.2;
      text-shadow: 2px 2px 3px #000, -1px -1px 3px #000;
      pointer-events: none;
      overflow-wrap: anywhere;
    }

    #efCaptionText {
      width: 100%;
      padding: 12px;
      background: #1d1d2b;
      border: 1px solid #292638;
      border-radius: 10px;
      color: white;
      font: inherit;
      resize: vertical;
    }

    .ef-divider {
      border: 0;
      border-top: 1px solid #292638;
      margin: 24px 0;
    }

    .ef-caption-item {
      padding: 12px;
      margin-top: 10px;
      border: 1px solid #292638;
      border-radius: 10px;
      background: #1d1d2b;
    }

    .ef-caption-item strong {
      display: block;
      color: #c4b5fd;
      font-size: 13px;
      margin-bottom: 5px;
    }

    .ef-caption-item p {
      color: white;
      font-size: 13px;
      overflow-wrap: anywhere;
    }

    .ef-caption-item button {
      margin-top: 9px;
      padding: 7px 12px;
      border: 1px solid #7048c9;
      border-radius: 8px;
      background: #292044;
      color: white;
    }

    #efExportSrt {
      margin-top: 16px;
    }

    #efAutoCaption:disabled {
      opacity: 0.6;
      cursor: wait;
    }
  `;

  document.head.appendChild(style);

  function setStatus(message) {
    status.textContent = message;
  }

  function setAutoStatus(message) {
    autoStatus.textContent = message;
  }

  function loadVideo() {
    const file = videoInput.files && videoInput.files[0];

    if (!file) {
      setStatus("Importe um vídeo para começar.");
      setAutoStatus("Importe um vídeo para começar.");
      preview.removeAttribute("src");
      preview.load();
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);

    videoUrl = URL.createObjectURL(file);
    preview.src = videoUrl;
    preview.load();

    captions = [];
    renderCaptions();

    setStatus("Vídeo carregado na prévia.");
    setAutoStatus("Vídeo pronto para gerar legendas.");
  }

  videoInput.addEventListener("change", loadVideo);

  $("efPreviewSpeed").addEventListener("change", event => {
    preview.playbackRate = Number(event.target.value);
  });

  function updatePreviewFilters() {
    const brightness = $("efPreviewBrightness").value;
    const contrast = $("efPreviewContrast").value;
    const mirror = $("efPreviewMirror").checked;

    preview.style.filter =
      `brightness(${brightness}%) contrast(${contrast}%)`;

    preview.style.transform = mirror ? "scaleX(-1)" : "none";
  }

  $("efPreviewBrightness").addEventListener("input", updatePreviewFilters);
  $("efPreviewContrast").addEventListener("input", updatePreviewFilters);
  $("efPreviewMirror").addEventListener("change", updatePreviewFilters);

  function updateSubtitle() {
    const time = preview.currentTime;

    const active = captions.find(item =>
      time >= item.start && time <= item.end
    );

    overlay.textContent = active ? active.text : "";
  }

  preview.addEventListener("timeupdate", updateSubtitle);
  preview.addEventListener("seeked", updateSubtitle);

  function renderCaptions() {
    captionList.innerHTML = "";

    if (!captions.length) {
      captionList.textContent = "Nenhuma legenda adicionada ainda.";
      captionList.className = "small-note";
      return;
    }

    captionList.className = "";

    captions.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "ef-caption-item";

      const heading = document.createElement("strong");
      heading.textContent =
        `${formatTime(item.start)} → ${formatTime(item.end)}`;

      const text = document.createElement("p");
      text.textContent = item.text;

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Excluir";
      button.addEventListener("click", () => {
        captions.splice(index, 1);
        renderCaptions();
        updateSubtitle();
      });

      card.append(heading, text, button);
      captionList.appendChild(card);
    });
  }

  function formatTime(seconds) {
    const total = Math.max(0, Math.round(seconds * 1000));
    const hours = Math.floor(total / 3600000);
    const minutes = Math.floor((total % 3600000) / 60000);
    const secs = Math.floor((total % 60000) / 1000);
    const ms = total % 1000;

    return (
      String(hours).padStart(2, "0") + ":" +
      String(minutes).padStart(2, "0") + ":" +
      String(secs).padStart(2, "0") + "," +
      String(ms).padStart(3, "0")
    );
  }

  function resampleAudio(input, originalRate, targetRate) {
    if (originalRate === targetRate) return input;

    const ratio = originalRate / targetRate;
    const newLength = Math.floor(input.length / ratio);
    const output = new Float32Array(newLength);

    for (let i = 0; i < newLength; i++) {
      const position = i * ratio;
      const left = Math.floor(position);
      const right = Math.min(left + 1, input.length - 1);
      const fraction = position - left;

      output[i] =
        input[left] * (1 - fraction) +
        input[right] * fraction;
    }

    return output;
  }

  async function getTranscriber() {
    if (transcriberPromise) return transcriberPromise;

    transcriberPromise = (async () => {
      setAutoStatus("Preparando o reconhecimento de voz...");

      const transformers = await import(
        "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2"
      );

      transformers.env.allowLocalModels = false;
      transformers.env.useBrowserCache = true;

      const transcriber = await transformers.pipeline(
        "automatic-speech-recognition",
        "Xenova/whisper-tiny",
        {
          quantized: true,
          progress_callback: data => {
            if (data && data.status === "progress") {
              const percent = Number(data.progress);

              if (Number.isFinite(percent)) {
                setAutoStatus(
                  `Baixando modelo de voz: ${Math.round(percent)}%`
                );
              }
            } else if (data && data.status === "done") {
              setAutoStatus("Modelo carregado.");
            }
          }
        }
      );

      return transcriber;
    })();

    try {
      return await transcriberPromise;
    } catch (error) {
      transcriberPromise = null;
      throw error;
    }
  }

  async function extractAudio(file) {
    const ffmpeg = window.EditFlowFFmpeg;

    if (!ffmpeg) {
      throw new Error("O processador de vídeo não foi encontrado.");
    }

    setAutoStatus("Preparando o áudio do vídeo...");

    await ffmpeg.load();

    const extension =
      (file.name.split(".").pop() || "mp4")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "mp4";

    const inputName = `ef-caption-input.${extension}`;
    const outputName = "ef-caption-audio.wav";

    try {
      await ffmpeg.writeFile(inputName, file);

      setAutoStatus("Extraindo áudio para reconhecimento...");

      await ffmpeg.exec([
        "-i", inputName,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        "-c:a", "pcm_s16le",
        "-y", outputName
      ]);

      const bytes = await ffmpeg.readFile(outputName);
      return new Blob([bytes], { type: "audio/wav" });
    } finally {
      await ffmpeg.deleteFile(inputName);
      await ffmpeg.deleteFile(outputName);
    }
  }

  async function decodeAudio(blob) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("Este navegador não suporta processamento de áudio.");
    }

    const context = new AudioContextClass();

    try {
      const buffer = await blob.arrayBuffer();
      const decoded = await context.decodeAudioData(buffer.slice(0));

      const mono = decoded.getChannelData(0);
      return resampleAudio(mono, decoded.sampleRate, 16000);
    } finally {
      await context.close();
    }
  }

  function convertChunks(result, duration) {
    const source = Array.isArray(result.chunks) ? result.chunks : [];

    if (!source.length) {
      const text = String(result.text || "").trim();

      return text
        ? [{ start: 0, end: duration, text }]
        : [];
    }

    const output = [];

    source.forEach((chunk, index) => {
      const text = String(chunk.text || "").trim();
      if (!text) return;

      const timestamp = chunk.timestamp || [];
      let start = Number(timestamp[0]);
      let end = Number(timestamp[1]);

      if (!Number.isFinite(start)) {
        start = index === 0 ? 0 : output[output.length - 1].end;
      }

      if (!Number.isFinite(end) || end <= start) {
        end = Math.min(duration, start + 2.5);
      }

      start = Math.max(0, Math.min(start, duration));
      end = Math.max(start + 0.1, Math.min(end, duration));

      if (end > start) {
        output.push({ start, end, text });
      }
    });

    return output;
  }

  async function generateAutomaticCaptions() {
    const file = videoInput.files && videoInput.files[0];

    if (!file) {
      setAutoStatus("Importe um vídeo primeiro.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setAutoStatus("O vídeo precisa ter até 100 MB.");
      return;
    }

    if (!Number.isFinite(preview.duration) || preview.duration <= 0) {
      setAutoStatus("Aguarde o vídeo carregar completamente e tente novamente.");
      return;
    }

    if (preview.duration > 120) {
      setAutoStatus("Para proteger o desempenho do celular, use vídeos de até 2 minutos.");
      return;
    }

    if (
      captions.length &&
      !window.confirm("As legendas atuais serão substituídas pelas legendas automáticas. Continuar?")
    ) {
      return;
    }

    autoButton.disabled = true;
    autoButton.textContent = "⏳ Gerando legendas...";

    try {
      const audioBlob = await extractAudio(file);
      const audio = await decodeAudio(audioBlob);

      if (!audio.length) {
        throw new Error("Não foi possível encontrar áudio neste vídeo.");
      }

      const transcriber = await getTranscriber();

      setAutoStatus("Reconhecendo a fala. Isso pode demorar no celular...");

      const result = await transcriber(audio, {
        sampling_rate: 16000,
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true
      });

      const generated = convertChunks(result, preview.duration);

      if (!generated.length) {
        setAutoStatus("Nenhuma fala foi reconhecida neste vídeo.");
        return;
      }

      captions = generated.sort((a, b) => a.start - b.start);
      renderCaptions();
      updateSubtitle();

      setAutoStatus(
        `${captions.length} legendas geradas! Revise os textos e os tempos antes de exportar.`
      );

      setStatus("Legendas automáticas prontas.");
    } catch (error) {
      console.error("Erro nas legendas automáticas:", error);

      setAutoStatus(
        `Não foi possível gerar as legendas: ${error.message || "erro desconhecido"}. Tente novamente com um vídeo menor.`
      );
    } finally {
      autoButton.disabled = false;
      autoButton.textContent = "✦ Gerar legendas automaticamente";
    }
  }

  autoButton.addEventListener("click", generateAutomaticCaptions);

  $("efAddCaption").addEventListener("click", () => {
    const start = Number($("efCaptionStart").value);
    const end = Number($("efCaptionEnd").value);
    const text = $("efCaptionText").value.trim();

    if (!preview.src) {
      setStatus("Importe um vídeo primeiro.");
      return;
    }

    if (!text) {
      setStatus("Digite o texto da legenda.");
      return;
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end > preview.duration
    ) {
      setStatus("Confira o início e o fim da legenda.");
      return;
    }

    captions.push({ start, end, text });
    captions.sort((a, b) => a.start - b.start);

    $("efCaptionText").value = "";
    $("efCaptionStart").value = end.toFixed(1);
    $("efCaptionEnd").value = Math.min(
      preview.duration,
      end + 2
    ).toFixed(1);

    renderCaptions();
    updateSubtitle();

    setStatus("Legenda adicionada!");
  });

  $("efExportSrt").addEventListener("click", () => {
    if (!captions.length) {
      setStatus("Adicione pelo menos uma legenda.");
      return;
    }

    const content = captions.map((item, index) => {
      return (
        (index + 1) + "\n" +
        formatTime(item.start) + " --> " +
        formatTime(item.end) + "\n" +
        item.text
      );
    }).join("\n\n");

    const blob = new Blob(
      ["\uFEFF" + content + "\n"],
      { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "EditFlow-legendas.srt";
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setStatus("Arquivo SRT criado!");
  });

  const oldCaptionNote = $("captionsToggle")
    ?.closest(".settings-section")
    ?.querySelector(".small-note");

  if (oldCaptionNote) {
    oldCaptionNote.textContent =
      "Gere legendas automáticas no Studio 4.0 após importar seu vídeo.";
  }

  window.addEventListener("beforeunload", () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  });

  renderCaptions();
})();
