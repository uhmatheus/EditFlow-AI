
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const videoInput = $("videoInput");
  const referenceInput = $("referenceInput");
  const videoName = $("videoName");
  const referenceName = $("referenceName");
  const videoPreview = $("videoPreview");
  const startBtn = $("startBtn");
  const statusMessage = $("statusMessage");
  const analysisSection = $("analysisSection");
  const analysisReport = $("analysisReport");
  const projectsList = $("projectsList");

  let selectedVideo = null;
  let referenceVideo = null;
  let videoObjectUrl = null;
  let projects = [];
  let isAnalyzing = false;

  function updateStatus(message) {
    statusMessage.textContent = message;
  }

  function validateFile(file) {
    if (!file) return "Selecione um arquivo.";

    if (!file.type.startsWith("video/")) {
      return "O arquivo selecionado não parece ser um vídeo.";
    }

    if (file.size > 500 * 1024 * 1024) {
      return "O limite de tamanho para análise é de 500 MB.";
    }

    return null;
  }

  function clearPreview() {
    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
      videoObjectUrl = null;
    }

    videoPreview.pause();
    videoPreview.removeAttribute("src");
    videoPreview.load();
    videoPreview.hidden = true;
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) element.className = className;

    if (text !== undefined && text !== null) {
      element.textContent = text;
    }

    return element;
  }

  function addReportSection(title) {
    const section = createElement("div", "report-section");
    section.appendChild(createElement("h3", "", title));
    analysisReport.appendChild(section);
    return section;
  }

  function addReportText(section, text) {
    section.appendChild(createElement("p", "", text));
  }

  function addReportList(section, items) {
    const list = createElement("ul");

    items.forEach(item => {
      const text = typeof item === "string"
        ? item
        : item.text || "";

      list.appendChild(createElement("li", "", text));
    });

    section.appendChild(list);
  }

  function addMetric(section, label, value) {
    const line = createElement("p", "report-metric");
    const strong = createElement("strong", "", `${label}: `);

    line.appendChild(strong);
    line.appendChild(document.createTextNode(String(value)));
    section.appendChild(line);
  }

  function renderMainAnalysis(result) {
    const section = addReportSection("1. Análise do vídeo principal");

    addMetric(section, "Duração", result.formattedDuration);
    addMetric(section, "Quadros analisados", result.framesAnalyzed);
    addMetric(
      section,
      "Mudanças visuais detectadas",
      result.metrics.cutCount
    );
    addMetric(
      section,
      "Duração média dos planos",
      `${result.metrics.averageShotLength.toFixed(1)} segundos`
    );
    addMetric(section, "Ritmo estimado", result.metrics.pace);

    const audioSection = addReportSection("2. Análise de áudio");

    if (!result.audio.available) {
      addReportText(
        audioSection,
        `Análise de áudio indisponível: ${result.audio.reason}`
      );
    } else {
      addMetric(
        audioSection,
        "Possíveis períodos de silêncio",
        result.audio.silencePeriods.length
      );

      addMetric(
        audioSection,
        "Picos de áudio detectados",
        result.audio.peaks.length
      );

      if (result.audio.silencePeriods.length) {
        addReportText(audioSection, "Possíveis silêncios:");

        addReportList(
          audioSection,
          result.audio.silencePeriods.map(period =>
            `${period.formattedStart} até ${period.formattedEnd} (${period.duration.toFixed(1)} s)`
          )
        );
      }

      if (result.audio.peaks.length) {
        addReportText(audioSection, "Picos de áudio:");

        addReportList(
          audioSection,
          result.audio.peaks.slice(0, 8).map(peak =>
            `${peak.formattedTime} — intensidade relativa de ${peak.intensity}%`
          )
        );
      }
    }

    const highlightsSection = addReportSection("3. Possíveis destaques");

    if (!result.highlights.length) {
      addReportText(
        highlightsSection,
        "Nenhum destaque foi identificado."
      );
    } else {
      addReportList(
        highlightsSection,
        result.highlights.map(item =>
          `Possível momento interessante em ${item.formattedTime}. Pontuação heurística: ${item.score}/100.`
        )
      );
    }

    const scenesSection = addReportSection("4. Mudanças visuais");

    if (!result.sceneChanges.length) {
      addReportText(
        scenesSection,
        "Nenhuma mudança visual relevante foi detectada."
      );
    } else {
      addReportList(
        scenesSection,
        result.sceneChanges.map(scene =>
          `Possível mudança em ${scene.formattedTime}. Intensidade visual: ${scene.intensity}.`
        )
      );
    }
  }

  function renderReferenceAnalysis(result) {
    const section = addReportSection("5. Análise do vídeo de referência");

    addMetric(section, "Duração", result.formattedDuration);
    addMetric(section, "Quadros analisados", result.framesAnalyzed);
    addMetric(section, "Mudanças visuais", result.metrics.cutCount);
    addMetric(
      section,
      "Duração média dos planos",
      `${result.metrics.averageShotLength.toFixed(1)} segundos`
    );
    addMetric(section, "Ritmo estimado", result.metrics.pace);
    addMetric(
      section,
      "Mudanças visuais por minuto",
      result.metrics.cutsPerMinute.toFixed(1)
    );

    addReportText(
      section,
      "Esta análise procura identificar o ritmo visual da referência. Ela ainda não identifica automaticamente todos os efeitos, zooms ou transições."
    );
  }

  function renderComparison(comparison) {
    const section = addReportSection("6. Comparação entre os vídeos");

    addReportText(section, comparison.comparison);
    addReportText(section, comparison.recommendation);

    addMetric(
      section,
      "Diferença média entre os planos",
      `${comparison.difference > 0 ? "+" : ""}${comparison.difference.toFixed(1)} segundos`
    );

    addReportText(section, "Plano de adaptação:");
    addReportList(section, comparison.suggestions);
    addReportText(section, comparison.note);
  }

  function renderEditPlan(result) {
    const section = addReportSection("7. Plano inicial de edição");

    if (!result.editPlan.suggestions.length) {
      addReportText(section, "Ainda não há sugestões de edição.");
      return;
    }

    addReportList(section, result.editPlan.suggestions);

    addReportText(
      section,
      "As sugestões de silêncio podem ser revisadas na seção Cortes inteligentes."
    );
  }

  function renderLimitations(result) {
    const section = addReportSection("8. Limitações");

    addReportList(section, result.limitations);

    addReportText(
      section,
      "As sugestões são estimativas e precisam ser conferidas antes da exportação."
    );
  }

  function renderAnalysis(mainResult, referenceResult, comparison) {
    analysisReport.innerHTML = "";

    renderMainAnalysis(mainResult);

    if (referenceResult && comparison) {
      renderReferenceAnalysis(referenceResult);
      renderComparison(comparison);
    } else {
      const section = addReportSection("5. Referência de edição");
      addReportText(
        section,
        "Nenhum vídeo de referência foi selecionado. A análise principal foi realizada normalmente."
      );
    }

    renderEditPlan(mainResult);
    renderLimitations(mainResult);

    analysisSection.hidden = false;

    analysisSection.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  function renderProjects() {
    projectsList.innerHTML = "";

    if (!projects.length) {
      projectsList.appendChild(
        createElement(
          "p",
          "empty-message",
          "Nenhum projeto analisado nesta sessão."
        )
      );
      return;
    }

    projects.slice().reverse().forEach(project => {
      const card = createElement("div", "project-card");

      card.appendChild(createElement("h3", "", project.name));

      card.appendChild(
        createElement(
          "p",
          "",
          `Duração: ${project.duration}`
        )
      );

      card.appendChild(
        createElement(
          "p",
          "",
          project.referenceDuration
            ? `Referência: ${project.referenceDuration} · Ritmo: ${project.referencePace}`
            : "Análise realizada sem vídeo de referência."
        )
      );

      projectsList.appendChild(card);
    });
  }

  videoInput.addEventListener("change", () => {
    const file = videoInput.files && videoInput.files[0];
    if (!file) return;

    const error = validateFile(file);

    if (error) {
      selectedVideo = null;
      videoName.textContent = error;
      clearPreview();

      if (window.EditFlowEditor) {
        window.EditFlowEditor.clearAnalysis();
      }

      return;
    }

    selectedVideo = file;
    clearPreview();

    videoObjectUrl = URL.createObjectURL(file);
    videoPreview.src = videoObjectUrl;
    videoPreview.hidden = false;
    videoName.textContent = file.name;

    analysisSection.hidden = true;

    if (window.EditFlowEditor) {
      window.EditFlowEditor.clearAnalysis();
    }

    updateStatus(
      "Vídeo principal carregado. Você já pode iniciar a análise."
    );
  });

  referenceInput.addEventListener("change", () => {
    const file = referenceInput.files && referenceInput.files[0];

    if (!file) {
      referenceVideo = null;
      referenceName.textContent = "Nenhuma referência selecionada";
      return;
    }

    const error = validateFile(file);

    if (error) {
      referenceVideo = null;
      referenceName.textContent = error;
      return;
    }

    referenceVideo = file;
    referenceName.textContent = file.name;

    updateStatus(
      "Referência carregada. Ela será comparada com o vídeo principal."
    );
  });

  startBtn.addEventListener("click", async () => {
    if (isAnalyzing) return;

    if (!window.EditFlowAnalyzer) {
      updateStatus("Erro: módulo de análise não foi carregado.");
      return;
    }

    if (!selectedVideo) {
      updateStatus("Selecione primeiro o vídeo principal.");
      return;
    }

    isAnalyzing = true;
    startBtn.disabled = true;
    startBtn.textContent = "Analisando...";
    analysisSection.hidden = true;

    if (window.EditFlowEditor) {
      window.EditFlowEditor.clearAnalysis();
    }

    try {
      updateStatus("Etapa 1/2: analisando o vídeo principal...");

      const mainResult =
        await window.EditFlowAnalyzer.analyzeVideo(
          selectedVideo,
          (progress, message) => {
            updateStatus(
              `Vídeo principal: ${Math.round(progress)}% — ${message}`
            );
          }
        );

      let referenceResult = null;
      let comparison = null;

      if (referenceVideo) {
        updateStatus("Etapa 2/2: analisando a referência...");

        referenceResult =
          await window.EditFlowAnalyzer.analyzeReference(
            referenceVideo,
            (progress, message) => {
              updateStatus(
                `Referência: ${Math.round(progress)}% — ${message}`
              );
            }
          );

        comparison =
          window.EditFlowAnalyzer.compareStyles(
            mainResult,
            referenceResult
          );
      }

      renderAnalysis(
        mainResult,
        referenceResult,
        comparison
      );

      if (window.EditFlowEditor) {
        window.EditFlowEditor.setAnalysisResult(mainResult);
      }

      projects.push({
        name: selectedVideo.name,
        duration: mainResult.formattedDuration,
        referenceDuration: referenceResult
          ? referenceResult.formattedDuration
          : "",
        referencePace: referenceResult
          ? referenceResult.metrics.pace
          : "",
        date: new Date().toISOString()
      });

      renderProjects();

      updateStatus(
        referenceResult
          ? "Análise concluída! Confira os resultados e as sugestões de cortes."
          : "Análise concluída! A referência é opcional; confira os resultados."
      );

    } catch (error) {
      console.error("Erro no EditFlow:", error);

      updateStatus(
        `Não foi possível concluir a análise: ${error.message || "erro desconhecido."}`
      );
    } finally {
      isAnalyzing = false;
      startBtn.disabled = false;
      startBtn.textContent = "✦ Analisar vídeo";
    }
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js")
        .then(registration => registration.update())
        .catch(error => {
          console.warn(
            "Service Worker não foi registrado:",
            error
          );
        });
    });
  }

  window.addEventListener("beforeunload", () => {
    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
    }
  });

  renderProjects();
})();
