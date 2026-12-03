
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
    if (element) element.textContent = message;
  }

  function setProgress(bar, value) {
    if (!bar) return;
    bar.style.width = `${Math.max(0, Math.min(100, value))}%`;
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
    const match = String(fileName || "").match(/\.([a-zA-Z0-9]{1,5})$/);
    return match ? match[1].toLowerCase() : "mp4";
  }

  function getQuality() {
    return exportQuality && exportQuality.value === "1080" ? "1080" : "720";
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
    if (
      !analysisResult ||
      !analysisResult.audio ||
      !analysisResult.audio.available
    ) {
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
        `${item.duration.toFixed(1)} segundos · revise antes de remover`;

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
        "A análise de áudio não ficou disponível. A análise visual continua funcionando, mas não há sugestões automáticas de silêncio.";
      smartCutsList.innerHTML = "";
      smartExportBtn.disabled = true;
      smartExportStatus.textContent =
        "A análise de áudio não está disponível para este vídeo.";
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

    smartExportStatus.textContent = suggestions.length
      ? "Sugestões prontas. Revise os períodos antes de aplicar."
      : "Nenhum silêncio longo foi encontrado para sugerir cortes.";
  }

  function updateCurrentVideo(file) {
    currentVideo = file || null;
    clearManualDownload();
    clearSmartDownload();

    if (!file) {
      setStatus(exportStatus, "Nenhum vídeo selecionado.");
      clearAnalysis();
      return;
    }

    if (!file.type.startsWith("video/")) {
      currentVideo = null;
      setStatus(exportStatus, "Esse arquivo não parece ser um vídeo.");
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      currentVideo = null;
      setStatus(
        exportStatus,
        "Para esta versão, escolha um vídeo de até 100 MB para exportação."
      );
      return;
    }

    const updateDuration = () => {
      if (!Number.isFinite(videoPreview.duration)) return;

      cutStart.max = videoPreview.duration;
      cutEnd.max = videoPreview.duration;

      if (Number(cutEnd.value) <= 0) {
        cutEnd.value = Math.min(10, videoPreview.duration).toFixed(1);
      }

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
  }

  videoInput.addEventListener("change", () => {
    const file = videoInput.files && videoInput.files[0];
    updateCurrentVideo(file);
  });

  videoPreview.addEventListener("loadedmetadata", () => {
    if (!currentVideo || !Number.isFinite(videoPreview.duration)) return;

    cutStart.max = videoPreview.duration;
    cutEnd.max = videoPreview.duration;

    if (Number(cutEnd.value) <= 0) {
      cutEnd.value = Math.min(10, videoPreview.duration).toFixed(1);
    }
  });

  async function prepareEngine(statusElement) {
    if (!window.EditFlowFFmpeg) {
      throw new Error("O motor de exportação não foi carregado.");
    }

    setStatus(statusElement, "Preparando o motor FFmpeg...");
    await window.EditFlowFFmpeg.load();
  }

  async function safelyDelete(names) {
    if (!window.EditFlowFFmpeg || !window.EditFlowFFmpeg.loaded) return;

    for (const name of names) {
      try {
        await window.EditFlowFFmpeg.deleteFile(name);
      } catch (error) {
        // A limpeza não deve interromper a exportação.
      }
    }
  }

  function attachProgress(bar, statusElement, prefix) {
    const handler = data => {
      if (data && Number.isFinite(data.progress)) {
        const percent = Math.round(data.progress * 100);
        setProgress(bar, percent);
        setStatus(statusElement, `${prefix}: ${percent}%`);
      }
    };

    window.EditFlowFFmpeg.on("progress", handler);
    return handler;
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

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end <= start ||
      end > duration
    ) {
      setStatus(exportStatus, "Confira os tempos de início e fim do corte.");
      return;
    }

    if (duration > 60 || currentVideo.size > 100 * 1024 * 1024) {
      setStatus(
        exportStatus,
        "Esta versão aceita exportação de vídeos de até 60 segundos e 100 MB."
      );
      return;
    }

    clearManualDownload();
    setManualBusy(true);
    progressTrack.hidden = false;
    setProgress(progressBar, 0);

    const inputName = `manual-input.${safeExtension(currentVideo.name)}`;
    const outputName = "editflow-manual.mp4";
    let progressHandler = null;

    try {
      await prepareEngine(exportStatus);

      setStatus(exportStatus, "Carregando vídeo na memória...");
      await window.EditFlowFFmpeg.writeFile(inputName, currentVideo);

      const args = [
        "-i", inputName,
        "-ss", start.toFixed(3),
        "-t", (end - start).toFixed(3),
        "-map", "0:v:0",
        "-map", "0:a:0?",
        "-vf", `scale=-2:${getQuality()},setsar=1`,
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "28",
        "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        "-b:a", "96k",
        "-movflags", "+faststart",
        outputName
      ];

      progressHandler = attachProgress(
        progressBar,
        exportStatus,
        "Exportando"
      );

      setStatus(exportStatus, "Exportando o corte manual...");
      await window.EditFlowFFmpeg.exec(args, 120000);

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
      if (progressHandler && window.EditFlowFFmpeg) {
        window.EditFlowFFmpeg.off("progress", progressHandler);
      }

      await safelyDelete([inputName, outputName]);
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

  function buildSmartFilter(segments, hasAudio, height) {
    const filters = [];
    const concatInputs = [];

    segments.forEach((segment, index) => {
      const start = segment.start.toFixed(3);
      const end = segment.end.toFixed(3);

      filters.push(
        `[0:v:0]trim=start=${start}:end=${end},` +
        `setpts=PTS-STARTPTS,` +
        `scale=-2:${height},setsar=1,fps=30,format=yuv420p[v${index}]`
      );

      if (hasAudio) {
        filters.push(
          `[0:a:0]atrim=start=${start}:end=${end},` +
          `asetpts=PTS-STARTPTS,` +
          `aresample=44100,` +
          `aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo[a${index}]`
        );

        // O concat exige vídeo e áudio intercalados por segmento.
        concatInputs.push(`[v${index}][a${index}]`);
      } else {
        concatInputs.push(`[v${index}]`);
      }
    });

    filters.push(
      `${concatInputs.join("")}` +
      `concat=n=${segments.length}:v=1:a=${hasAudio ? 1 : 0}` +
      `[outv]${hasAudio ? "[outa]" : ""}`
    );

    return filters.join(";");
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

    if (
      analysisResult.duration > 60 ||
      currentVideo.size > 100 * 1024 * 1024
    ) {
      setStatus(
        smartExportStatus,
        "Esta versão aceita cortes inteligentes em vídeos de até 60 segundos e 100 MB."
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
    let progressHandler = null;

    try {
      await prepareEngine(smartExportStatus);

      setStatus(smartExportStatus, "Carregando vídeo na memória...");
      await window.EditFlowFFmpeg.writeFile(inputName, currentVideo);

      const hasAudio = Boolean(
        analysisResult.audio && analysisResult.audio.available
      );

      const filter = buildSmartFilter(
        keepSegments,
        hasAudio,
        getQuality()
      );

      const args = [
        "-i", inputName,
        "-filter_complex", filter,
        "-map", "[outv]"
      ];

      if (hasAudio) {
        args.push("-map", "[outa]");
      }

      args.push(
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "28",
        "-pix_fmt", "yuv420p"
      );

      if (hasAudio) {
        args.push(
          "-c:a", "aac",
          "-b:a", "96k",
          "-ac", "2",
          "-ar", "44100"
        );
      }

      args.push(
        "-threads", "1",
        "-movflags", "+faststart",
        outputName
      );

      progressHandler = attachProgress(
        smartProgressBar,
        smartExportStatus,
        "Aplicando cortes"
      );

      setStatus(
        smartExportStatus,
        `Processando ${keepSegments.length} trechos em uma única operação...`
      );

      await window.EditFlowFFmpeg.exec(args, 180000);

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
      if (progressHandler && window.EditFlowFFmpeg) {
        window.EditFlowFFmpeg.off("progress", progressHandler);
      }

      await safelyDelete([inputName, outputName]);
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
