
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
    <div class="section-kicker">EDITFLOW AI · STUDIO 3.0</div>
    <h2>🎬 Prévia e legendas</h2>
    <p>Confira o vídeo e crie legendas sincronizadas.</p>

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

    <h3>📝 Criador de legendas</h3>
    <p>Adicione cada frase e defina quando ela aparece.</p>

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
      A prévia mostra as legendas sobre o vídeo, mas o arquivo SRT é exportado separadamente.
      A gravação permanente das legendas no MP4 será uma próxima etapa.
    </p>
  `;

  editor.after(studio);

  const preview = $("efPreview");
  const overlay = $("efSubtitlePreview");
  const status = $("efStudioStatus");
  const captionList = $("efCaptionList");

  let videoUrl = null;
  let captions = [];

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
  `;

  document.head.appendChild(style);

  function setStatus(message) {
    status.textContent = message;
  }

  function loadVideo() {
    const file = videoInput.files && videoInput.files[0];

    if (!file) {
      setStatus("Importe um vídeo para começar.");
      return;
    }

    if (videoUrl) URL.revokeObjectURL(videoUrl);

    videoUrl = URL.createObjectURL(file);
    preview.src = videoUrl;
    preview.load();

    captions = [];
    renderCaptions();

    setStatus("Vídeo carregado na prévia.");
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

  window.addEventListener("beforeunload", () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
  });

  renderCaptions();
})();
