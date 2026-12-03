
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const videoInput = $("videoInput");
  const videoPreview = $("videoPreview");
  const cutStart = $("cutStart");
  const cutEnd = $("cutEnd");
  const exportQuality = $("exportQuality");
  const exportBtn = $("exportBtn");
  const exportStatus = $("exportStatus");
  const progressTrack = $("exportProgressTrack");
  const progressBar = $("exportProgressBar");
  const downloadLink = $("downloadLink");

  let currentVideo = null;
  let outputUrl = null;
  let isExporting = false;

  function status(message) {
    exportStatus.textContent = message;
  }

  function progress(value) {
    const percent = Math.max(0, Math.min(100, value));
    progressBar.style.width = `${percent}%`;
  }

  function clearDownload() {
    if (outputUrl) {
      URL.revokeObjectURL(outputUrl);
      outputUrl = null;
    }

    downloadLink.hidden = true;
    downloadLink.removeAttribute("href");
  }

  function safeExtension(fileName) {
    const match = fileName.match(/\.([a-zA-Z0-9]{1,5})$/);
    return match ? match[1].toLowerCase() : "mp4";
  }

  function setBusy(busy) {
    isExporting = busy;
    exportBtn.disabled = busy;
    exportBtn.textContent = busy ? "Processando..." : "✦ Exportar corte";
  }

  videoInput.addEventListener("change", () => {
    const file = videoInput.files && videoInput.files[0];

    currentVideo = null;
    clearDownload();

    if (!file) return;

    if (!file.type.startsWith("video/")) {
      status("Esse arquivo não parece ser um vídeo.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      status("Para este primeiro teste, escolha um vídeo de até 100 MB.");
      return;
    }

    currentVideo = file;

    const updateDuration = () => {
      if (!Number.isFinite(videoPreview.duration)) return;

      cutStart.max = videoPreview.duration;
      cutEnd.max = videoPreview.duration;
      cutEnd.value = Math.min(10, videoPreview.duration).toFixed(1);

      status(
        `Vídeo pronto. Duração: ${videoPreview.duration.toFixed(1)} segundos.`
      );
    };

    if (videoPreview.readyState >= 1) {
      updateDuration();
    } else {
      videoPreview.addEventListener("loadedmetadata", updateDuration, {
        once: true
      });
    }
  });

  videoPreview.addEventListener("loadedmetadata", () => {
    if (!currentVideo || !Number.isFinite(videoPreview.duration)) return;

    cutStart.max = videoPreview.duration;
    cutEnd.max = videoPreview.duration;

    if (Number(cutEnd.value) <= 0) {
      cutEnd.value = Math.min(10, videoPreview.duration).toFixed(1);
    }
  });

  async function exportVideo() {
    if (isExporting) return;

    if (!currentVideo) {
      status("Importe um vídeo antes de exportar.");
      return;
    }

    if (!window.EditFlowFFmpeg) {
      status("O motor de exportação não foi carregado.");
      return;
    }

    const start = Number(cutStart.value);
    const end = Number(cutEnd.value);
    const duration = videoPreview.duration;

    if (!Number.isFinite(duration)) {
      status("Não foi possível identificar a duração do vídeo.");
      return;
    }

    if (!Number.isFinite(start) || !Number.isFinite(end) ||
        start < 0 || end <= start || end > duration) {
      status("Confira os tempos de início e fim do corte.");
      return;
    }

    if (duration > 60) {
      status("Este teste aceita vídeos de até 60 segundos.");
      return;
    }

    if (currentVideo.size > 100 * 1024 * 1024) {
      status("Este teste aceita arquivos de até 100 MB.");
      return;
    }

    clearDownload();
    setBusy(true);
    progressTrack.hidden = false;
    progress(0);

    const inputExtension = safeExtension(currentVideo.name);
    const inputName = `input.${inputExtension}`;
    const outputName = "editflow-export.mp4";

    try {
      status("Preparando o motor de exportação. Na primeira vez, o download pode demorar.");

      await window.EditFlowFFmpeg.load();

      status("Carregando o vídeo na memória...");
      await window.EditFlowFFmpeg.writeFile(inputName, currentVideo);

      const quality = exportQuality.value;
      const args = [
        "-ss", start.toFixed(2),
        "-i", inputName,
        "-t", (end - start).toFixed(2),
        "-vf", `scale=-2:${quality}`,
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "28",
        "-c:a", "aac",
        "-b:a", "96k",
        "-movflags", "+faststart",
        "-pix_fmt", "yuv420p",
        outputName
      ];

      const progressHandler = data => {
        if (data && Number.isFinite(data.progress)) {
          progress(data.progress * 100);
          status(`Exportando vídeo: ${Math.round(data.progress * 100)}%`);
        }
      };

      window.EditFlowFFmpeg.on("progress", progressHandler);

      try {
        status("Exportando o vídeo. Não feche esta página...");
        await window.EditFlowFFmpeg.exec(args, 120000);
      } finally {
        window.EditFlowFFmpeg.off("progress", progressHandler);
      }

      status("Preparando o arquivo final...");
      const outputData = await window.EditFlowFFmpeg.readFile(outputName);

      const blob = new Blob([outputData], {
        type: "video/mp4"
      });

      outputUrl = URL.createObjectURL(blob);

      downloadLink.href = outputUrl;
      downloadLink.download = "EditFlow-corte.mp4";
      downloadLink.hidden = false;

      progress(100);
      status("Exportação concluída! Seu vídeo está pronto para baixar.");

      await window.EditFlowFFmpeg.deleteFile(inputName);
      await window.EditFlowFFmpeg.deleteFile(outputName);

    } catch (error) {
      console.error("Erro na exportação:", error);

      status(
        `Falha na exportação: ${error.message || "erro desconhecido."}`
      );

    } finally {
      setBusy(false);
    }
  }

  exportBtn.addEventListener("click", exportVideo);

  window.addEventListener("beforeunload", () => {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
  });
})();
