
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

  const smartCutsEmpty = $("smartCutsEmpty");
  const smartCutsList = $("smartCutsList");
  const smartCutsSummary = $("smartCutsSummary");
  const smartExportBtn = $("smartExportBtn");
  const smartExportStatus = $("smartExportStatus");
  const smartProgressTrack = $("smartProgressTrack");
  const smartProgressBar = $("smartProgressBar");
  const smartDownloadLink = $("smartDownloadLink");

  let currentVideo = null;
  let outputUrl = null;
  let smartOutputUrl = null;
  let isManualExporting = false;
  let isSmartExporting = false;
  let analysisResult = null;
  let suggestions = [];

  function setStatus(element, message) {
    element.textContent = message;
  }

  function setProgress(bar, value) {
    const percent = Math.max(0, Math.min(100, value));
    bar.style.width = `${percent}%`;
  }

  function revokeUrl(url) {
    if (url) URL.revokeObjectURL(url);
  }

  function clearManualDownload() {
    revokeUrl(outputUrl);
    outputUrl = null;
    downloadLink.hidden = true;
    downloadLink.removeAttribute("href");
  }

  function clearSmartDownload() {
    revokeUrl(smartOutputUrl);
    smartOutputUrl = null;
    smartDownloadLink.hidden = true;
    smartDownloadLink.removeAttribute("href");
  }

  function safeExtension(fileName) {
    const match = fileName.match(/\.([a-zA-Z0-9]{1,5})$/);
    return match ? match[1].toLowerCase() : "mp4";
  }

  function getQuality() {
    return exportQuality.value === "1080" ? "1080" : "720";
  }

  function setManualBusy(busy) {
    isManualExporting = busy;
    exportBtn.disabled = busy;
    exportBtn.textContent = busy
      ? "Processando..."
      : "✦ Exportar corte manual";
  }

  function setSmartBusy(busy) {
    isSmartExporting = busy;
    smartExportBtn.disabled = busy || !analysisResult;
    smartExportBtn.textContent = busy
      ? "Aplicando cortes..."
      : "✦ Aplicar cortes selecionados";
  }

  function getSelectedSuggestions() {
    return suggestions.filter(item => item.selected);
  }

  function updateSmartSummary() {
    if (!analysisResult || !analysisResult.audio ||
        !analysisResult.audio.available) {
      smartCutsSummary.hidden = true;
      smartExportBtn.disabled = true;
      return;
    }

    const selected = getSelectedSuggestions();
    const totalSeconds = selected.reduce(
      (sum, item) => sum + item.duration,
      0
    );

    smartCutsSummary.hidden = false;
    smartCutsSummary.textContent =
      `${selected.length} de ${suggestions.length} cortes selecionados · ` +
      `${totalSeconds.toFixed(1)} segundos serão removidos aproximadamente.`;

    smartExportBtn.disabled =
      isSmartExporting || !currentVideo || selected.length === 0;
  }

  function renderSuggestions() {
    smartCutsList.innerHTML = "";

    if (!suggestions.length) {
      smartCutsEmpty.hidden = false;
      smartCutsEmpty.textContent =
        "Nenhum período de silêncio longo foi identificado. Não há cortes automáticos para revisar.";
      smartCutsSummary.hidden = true;
      smartExportBtn.disabled = true;
      return;
    }

    smartCutsEmpty.hidden = true;

    suggestions.forEach((item, index) => {
      const card = document.createElement("label");
      card.className = "smart-cut-card";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = item.selected;
      checkbox.disabled = isSmartExporting;
      checkbox.addEventListener("change", () => {
        item.selected = checkbox.checked;
        updateSmartSummary();
      });

      const content = document.createElement("span");
      content.className = "smart-cut-content";

      const heading = document.createElement("strong");
      heading.textContent = `Possível silêncio ${index + 1}`;

      const time = document.createElement("span");
      time.className = "smart-cut-time";
      time.textContent =
        `${item.start.toFixed(1)}s até ${item.end.toFixed(1)}s`;

      const duration = document.createElement("small");
      duration.textContent =
        `${item.duration.toFixed(1)} segundos · sugerido para remoção`;

      content.appendChild(heading);
      content.appendChild(time);
      content.appendChild(duration);

      card.appendChild(checkbox);
      card.appendChild(content);
      smartCutsList.appendChild(card);
    });

    updateSmartSummary();
  }

  function clearAnalysis() {
    analysisResult = null;
    suggestions = [];
    smartCutsList.innerHTML = "";
    smartCutsEmpty.hidden = false;
    smartCutsEmpty.textContent =
      "Analise um vídeo para receber sugestões de cortes.";
    smartCutsSummary.hidden = true;
    smartExportBtn.disabled = true;
    smartExportStatus.textContent = "Aguardando análise do vídeo.";
    clearSmartDownload();
  }

  function setAnalysisResult(result) {
    analysisResult = result;
    suggestions = [];

    clearSmartDownload();

    if (!result || !result.audio || !result.audio.available) {
      smartCutsEmpty.hidden = false;
      smartCutsEmpty.textContent =
        "A análise de áudio não ficou disponível para este vídeo. Não é possível sugerir cortes de silêncio.";
      smartCutsList.innerHTML = "";
      smartExportBtn.disabled = true;
      smartExportStatus.textContent =
        "Tente analisar um vídeo compatível com áudio.";
      return;
    }

    const duration = Number(result.duration) || 0;
    const periods = result.audio.silencePeriods || [];

    suggestions = periods
      .filter(period => {
        const start = Math.max(0, Number(period.start));
        const end = Math.min(duration, Number(period.end));
        return Number.isFinite(start) &&
          Number.isFinite(end) &&
          end - start >= 1.2;
      })
      .slice(0, 8)
      .map(period => {
        const start = Math.max(0, Number(period.start));
        const end = Math.min(duration, Number(period.end));

        return {
          start,
          end,
          duration: end - start,
          selected: true
        };
      });

    renderSuggestions();

    if (suggestions.length) {
      smartExportStatus.textContent =
        "Sugestões prontas. Revise os períodos antes de aplicar.";
    } else {
      smartExportStatus.textContent =
        "Nenhum silêncio longo foi encontrado para sugerir cortes.";
    }
  }

  videoInput.addEventListener("change", () => {
    const file = videoInput.files && videoInput.files[0];

    currentVideo = null;
    clearManualDownload();
    clearSmartDownload();

    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setStatus(exportStatus, "Esse arquivo não parece ser um vídeo.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setStatus(
        exportStatus,
        "Para os testes de exportação, escolha um vídeo de até 100 MB."
      );
      return;
    }

    currentVideo = file;

    const updateDuration = () => {
      if (!Number.isFinite(videoPreview.duration)) return;

      cutStart.max = videoPreview.duration;
      cutEnd.max = videoPreview.duration;
      cutEnd.value = Math.min(10, videoPreview.duration).toFixed(1);

      setStatus(
        exportStatus,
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

    clearAnalysis();
  });

  videoPreview.addEventListener("loadedmetadata", () => {
    if (!currentVideo || !Number.isFinite(videoPreview.duration)) return;

    cutStart.max = videoPreview.duration;
    cutEnd.max = videoPreview.duration;

    if (Number(cutEnd.value) <= 0) {
      cutEnd.value = Math.min(10, videoPreview.duration).toFixed(1);
    }
  });

  async function prepareEngine() {
    if (!window.EditFlowFFmpeg) {
      throw new Error("O motor de exportação não foi carregado.");
    }

    setStatus(exportStatus, "Preparando o motor FFmpeg...");
    await window.EditFlowFFmpeg.load();
  }

  async function exportManual() {
    if (isManualExporting || isSmartExporting) return;

    if (!currentVideo) {
      setStatus(exportStatus, "Importe um vídeo antes de exportar.");
      return;
    }

    const start = Number(cutStart.value);
    const end = Number(cutEnd.value);
    const duration = videoPreview.duration;

    if (!Number.isFinite(duration)) {
      setStatus(exportStatus, "Não foi possível identificar a duração do vídeo.");
      return;
    }

    if (!Number.isFinite(start) || !Number.isFinite(end) ||
        start < 0 || end <= start || end > duration) {
      setStatus(exportStatus, "Confira os tempos de início e fim do corte.");
      return;
    }

    if (duration > 60 || currentVideo.size > 100 * 1024 * 1024) {
      setStatus(
        exportStatus,
        "Este teste aceita vídeos de até 60 segundos e 100 MB."
      );
      return;
    }

    clearManualDownload();
    setManualBusy(true);
    progressTrack.hidden = false;
    setProgress(progressBar, 0);

    const inputName = `manual-input.${safeExtension(currentVideo.name)}`;
    const outputName = "editflow-manual.mp4";

    try {
      await prepareEngine();

      setStatus(exportStatus, "Carregando vídeo na memória...");
      await window.EditFlowFFmpeg.writeFile(inputName, currentVideo);

      const args = [
        "-ss", start.toFixed(2),
        "-i", inputName,
        "-t", (end - start).toFixed(2),
        "-map", "0:v:0",
        "-map", "0:a?",
        "-vf", `scale=-2:${getQuality()}`,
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
          setProgress(progressBar, data.progress * 100);
          setStatus(
            exportStatus,
            `Exportando: ${Math.round(data.progress * 100)}%`
          );
        }
      };

      window.EditFlowFFmpeg.on("progress", progressHandler);

      try {
        await window.EditFlowFFmpeg.exec(args, 120000);
      } finally {
        window.EditFlowFFmpeg.off("progress", progressHandler);
      }

      const outputData = await window.EditFlowFFmpeg.readFile(outputName);
      outputUrl = URL.createObjectURL(
        new Blob([outputData], { type: "video/mp4" })
      );

      downloadLink.href = outputUrl;
      downloadLink.download = "EditFlow-corte-manual.mp4";
      downloadLink.hidden = false;

      setProgress(progressBar, 100);
      setStatus(exportStatus, "Exportação manual concluída!");

    } catch (error) {
      console.error("Erro na exportação manual:", error);
      setStatus(
        exportStatus,
        `Falha na exportação: ${error.message || "erro desconhecido."}`
      );
    } finally {
      await window.EditFlowFFmpeg.deleteFile(inputName);
      await window.EditFlowFFmpeg.deleteFile(outputName);
      setManualBusy(false);
    }
  }

  function buildKeepSegments(duration, selectedCuts) {
    const removals = selectedCuts
      .map(item => ({
        start: Math.max(0, item.start + 0.15),
        end: Math.min(duration, item.end - 0.15)
      }))
      .filter(item => item.end > item.start)
      .sort((a, b) => a.start - b.start);

    const merged = [];

    removals.forEach(item => {
      const last = merged[merged.length - 1];

      if (last && item.start <= last.end + 0.1) {
        last.end = Math.max(last.end, item.end);
      } else {
        merged.push({ ...item });
      }
    });

    const keep = [];
    let cursor = 0;

    merged.forEach(item => {
      if (item.start - cursor >= 0.25) {
        keep.push({ start: cursor, end: item.start });
      }
      cursor = Math.max(cursor, item.end);
    });

    if (duration - cursor >= 0.25) {
      keep.push({ start: cursor, end: duration });
    }

    return keep.filter(item => item.end - item.start >= 0.25);
  }

  async function exportSmart() {
    if (isSmartExporting || isManualExporting) return;

    if (!currentVideo) {
      setStatus(smartExportStatus, "Importe o vídeo principal primeiro.");
      return;
    }

    if (!analysisResult) {
      setStatus(smartExportStatus, "Analise o vídeo antes de aplicar os cortes.");
      return;
    }

    if (!analysisResult.audio || !analysisResult.audio.available) {
      setStatus(
        smartExportStatus,
        "A análise de áudio não está disponível para este vídeo."
      );
      return;
    }

    if (analysisResult.duration > 60 ||
        currentVideo.size > 100 * 1024 * 1024) {
      setStatus(
        smartExportStatus,
        "Este teste aceita vídeos de até 60 segundos e 100 MB."
      );
      return;
    }

    const selected = getSelectedSuggestions();

    if (!selected.length) {
      setStatus(
        smartExportStatus,
        "Selecione pelo menos um corte sugerido."
      );
      return;
    }

    const keepSegments = buildKeepSegments(
      analysisResult.duration,
      selected
    );

    if (!keepSegments.length) {
      setStatus(
        smartExportStatus,
        "Os cortes selecionados removeriam praticamente todo o vídeo."
      );
      return;
    }

    if (keepSegments.length > 9) {
      setStatus(
        smartExportStatus,
        "Há muitos trechos para esta versão. Desmarque alguns cortes."
      );
      return;
    }

    clearSmartDownload();
    setSmartBusy(true);
    smartProgressTrack.hidden = false;
    setProgress(smartProgressBar, 0);

    const inputName = `smart-input.${safeExtension(currentVideo.name)}`;
    const outputName = "editflow-smart-final.mp4";
    const listName = "editflow-list.txt";
    const segmentNames = keepSegments.map(
      (_, index) => `editflow-part-${index}.mp4`
    );

    try {
      setStatus(smartExportStatus, "Preparando o motor de edição...");
      await window.EditFlowFFmpeg.load();

      setStatus(smartExportStatus, "Carregando vídeo na memória...");
      await window.EditFlowFFmpeg.writeFile(inputName, currentVideo);

      for (let i = 0; i < keepSegments.length; i++) {
        const segment = keepSegments[i];
        const segmentName = segmentNames[i];

        setStatus(
          smartExportStatus,
          `Gerando trecho ${i + 1} de ${keepSegments.length}...`
        );

        const args = [
          "-ss", segment.start.toFixed(3),
          "-i", inputName,
          "-t", (segment.end - segment.start).toFixed(3),
          "-map", "0:v:0",
          "-map", "0:a?",
          "-vf", `scale=-2:${getQuality()}`,
          "-c:v", "libx264",
          "-preset", "ultrafast",
          "-crf", "28",
          "-c:a", "aac",
          "-b:a", "96k",
          "-pix_fmt", "yuv420p",
          "-reset_timestamps", "1",
          segmentName
        ];

        await window.EditFlowFFmpeg.exec(args, 120000);

        setProgress(
          smartProgressBar,
          ((i + 1) / (keepSegments.length + 1)) * 90
        );
      }

      const listContent = segmentNames
        .map(name => `file '${name}'`)
        .join("\n");

      await window.EditFlowFFmpeg.writeFile(
        listName,
        new Blob([listContent], { type: "text/plain" })
      );

      setStatus(
        smartExportStatus,
        "Unindo os trechos em um único vídeo..."
      );

      await window.EditFlowFFmpeg.exec([
        "-f", "concat",
        "-safe", "0",
        "-i", listName,
        "-c", "copy",
        "-movflags", "+faststart",
        outputName
      ], 120000);

      setStatus(smartExportStatus, "Preparando o vídeo final...");

      const outputData = await window.EditFlowFFmpeg.readFile(outputName);

      smartOutputUrl = URL.createObjectURL(
        new Blob([outputData], { type: "video/mp4" })
      );

      smartDownloadLink.href = smartOutputUrl;
      smartDownloadLink.download = "EditFlow-cortes-inteligentes.mp4";
      smartDownloadLink.hidden = false;

      setProgress(smartProgressBar, 100);

      const originalDuration = analysisResult.duration;
      const finalDuration = keepSegments.reduce(
        (sum, item) => sum + item.end - item.start,
        0
      );

      setStatus(
        smartExportStatus,
        `Pronto! Duração estimada: ${finalDuration.toFixed(1)}s ` +
        `(antes: ${originalDuration.toFixed(1)}s). Confira o resultado.`
      );

    } catch (error) {
      console.error("Erro nos cortes inteligentes:", error);

      setStatus(
        smartExportStatus,
        `Não foi possível aplicar os cortes: ${error.message || "erro desconhecido."}`
      );
    } finally {
      await window.EditFlowFFmpeg.deleteFile(inputName);
      await window.EditFlowFFmpeg.deleteFile(outputName);
      await window.EditFlowFFmpeg.deleteFile(listName);

      for (const name of segmentNames) {
        await window.EditFlowFFmpeg.deleteFile(name);
      }

      setSmartBusy(false);
      renderSuggestions();
    }
  }

  exportBtn.addEventListener("click", exportManual);
  smartExportBtn.addEventListener("click", exportSmart);

  window.EditFlowEditor = {
    setAnalysisResult,
    clearAnalysis
  };

  window.addEventListener("beforeunload", () => {
    revokeUrl(outputUrl);
    revokeUrl(smartOutputUrl);
  });
})();
