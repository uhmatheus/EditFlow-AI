
(() => {
  "use strict";

  const CONFIG = {
    maxDuration: 600,
    maxAudioFileSize: 35 * 1024 * 1024,
    sceneThreshold: 46,
    minimumSceneDistance: 2.5,
    minimumSilence: 1.0,
    audioWindowSeconds: 0.5
  };

  function formatTime(seconds) {
    const value = Math.max(0, Math.floor(seconds || 0));
    const minutes = Math.floor(value / 60);
    const remaining = value % 60;
    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  }

  function reportProgress(callback, value, message) {
    if (typeof callback === "function") {
      callback(Math.max(0, Math.min(100, value)), message || "");
    }
  }

  function waitForMetadata(video) {
    return new Promise((resolve, reject) => {
      if (video.readyState >= 1 && Number.isFinite(video.duration)) {
        resolve();
        return;
      }

      const onLoaded = () => {
        cleanup();
        resolve();
      };

      const onError = () => {
        cleanup();
        reject(new Error("Não foi possível abrir o vídeo. Verifique o formato."));
      };

      const cleanup = () => {
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onError);
      };

      video.addEventListener("loadedmetadata", onLoaded, { once: true });
      video.addEventListener("error", onError, { once: true });
    });
  }

  function seekVideo(video, time) {
    return new Promise((resolve, reject) => {
      const target = Math.min(
        Math.max(0, time),
        Math.max(0, video.duration - 0.05)
      );

      if (Math.abs(video.currentTime - target) < 0.03) {
        resolve();
        return;
      }

      const onSeeked = () => {
        cleanup();
        resolve();
      };

      const onError = () => {
        cleanup();
        reject(new Error("Erro ao percorrer os quadros do vídeo."));
      };

      const cleanup = () => {
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("error", onError);
      };

      video.addEventListener("seeked", onSeeked, { once: true });
      video.addEventListener("error", onError, { once: true });

      try {
        video.currentTime = target;
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  }

  function compareFrames(previous, current) {
    if (!previous || !current || previous.length !== current.length) {
      return 0;
    }

    let difference = 0;
    let samples = 0;

    for (let i = 0; i < current.length; i += 32) {
      const r = Math.abs(current[i] - previous[i]);
      const g = Math.abs(current[i + 1] - previous[i + 1]);
      const b = Math.abs(current[i + 2] - previous[i + 2]);

      difference += (r + g + b) / 3;
      samples++;
    }

    return samples ? difference / samples : 0;
  }

  async function analyzeVisual(
    file,
    onProgress,
    progressStart = 0,
    progressEnd = 100
  ) {
    const video = document.createElement("video");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {
      willReadFrequently: true
    });

    if (!context) {
      throw new Error(
        "Não foi possível iniciar a análise visual neste navegador."
      );
    }

    const objectUrl = URL.createObjectURL(file);

    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    canvas.width = 48;
    canvas.height = 27;

    try {
      await waitForMetadata(video);

      const duration = video.duration;

      if (!Number.isFinite(duration) || duration <= 0) {
        throw new Error("A duração do vídeo não pôde ser identificada.");
      }

      if (duration > CONFIG.maxDuration) {
        throw new Error("O limite de duração é de 10 minutos.");
      }

      const interval = duration <= 30
        ? 0.75
        : duration <= 180
          ? 1.5
          : 2.5;

      const sampleTimes = [];

      for (let time = 0.2; time < duration - 0.1; time += interval) {
        sampleTimes.push(time);
      }

      if (sampleTimes.length === 0) {
        sampleTimes.push(Math.max(0, duration / 2));
      }

      const samples = [];
      const sceneChanges = [];
      let previousFrame = null;
      let lastSceneTime = -CONFIG.minimumSceneDistance;

      for (let i = 0; i < sampleTimes.length; i++) {
        const time = sampleTimes[i];

        await seekVideo(video, time);

        try {
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
        } catch (error) {
          continue;
        }

        const frame = context.getImageData(
          0,
          0,
          canvas.width,
          canvas.height
        ).data;

        let difference = 0;

        if (previousFrame) {
          difference = compareFrames(previousFrame, frame);
        }

        samples.push({
          time,
          change: difference
        });

        if (
          previousFrame &&
          difference >= CONFIG.sceneThreshold &&
          time - lastSceneTime >= CONFIG.minimumSceneDistance
        ) {
          sceneChanges.push({
            time,
            formattedTime: formatTime(time),
            intensity: Math.round(difference)
          });

          lastSceneTime = time;
        }

        previousFrame = new Uint8ClampedArray(frame);

        const progress = progressStart +
          ((i + 1) / sampleTimes.length) *
          (progressEnd - progressStart);

        reportProgress(
          onProgress,
          progress,
          `Analisando imagens: ${i + 1}/${sampleTimes.length}`
        );
      }

      return {
        duration,
        formattedDuration: formatTime(duration),
        framesAnalyzed: samples.length,
        samples,
        sceneChanges,
        sceneCount: sceneChanges.length,
        samplingInterval: interval
      };
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
    }
  }

  function calculateRms(channel, start, end) {
    let sum = 0;
    let count = 0;

    for (let i = start; i < end; i += 4) {
      const sample = channel[i];
      sum += sample * sample;
      count++;
    }

    return count ? Math.sqrt(sum / count) : 0;
  }

  function percentile(values, fraction) {
    if (!values.length) return 0;

    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.min(
      sorted.length - 1,
      Math.floor((sorted.length - 1) * fraction)
    );

    return sorted[index];
  }

  async function analyzeAudio(file, onProgress) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      return {
        available: false,
        reason: "Este navegador não oferece suporte à análise de áudio."
      };
    }

    if (file.size > CONFIG.maxAudioFileSize) {
      return {
        available: false,
        reason:
          "O arquivo é grande demais para analisar o áudio com segurança neste celular."
      };
    }

    let audioContext;

    try {
      reportProgress(onProgress, 70, "Preparando análise de áudio...");

      audioContext = new AudioContextClass();

      const buffer = await file.arrayBuffer();
      const audioBuffer = await audioContext.decodeAudioData(buffer);

      const channelCount = audioBuffer.numberOfChannels;
      const channels = [];

      for (let channelIndex = 0; channelIndex < channelCount; channelIndex++) {
        channels.push(audioBuffer.getChannelData(channelIndex));
      }

      const sampleRate = audioBuffer.sampleRate;
      const windowSeconds = CONFIG.audioWindowSeconds;
      const samplesPerWindow = Math.max(
        1,
        Math.floor(sampleRate * windowSeconds)
      );

      const totalSamples = audioBuffer.length;
      const levels = [];

      for (
        let start = 0;
        start < totalSamples;
        start += samplesPerWindow
      ) {
        const end = Math.min(
          start + samplesPerWindow,
          totalSamples
        );

        let combinedPower = 0;

        channels.forEach(channel => {
          const rms = calculateRms(channel, start, end);
          combinedPower += rms * rms;
        });

        const rms = Math.sqrt(combinedPower / channels.length);

        levels.push({
          time: start / sampleRate,
          rms
        });
      }

      const values = levels.map(item => item.rms);

      const maximum = Math.max(0, ...values);
      const noiseFloor = percentile(values, 0.15);

      /*
       * Limite adaptativo:
       * - não depende de um único volume fixo;
       * - funciona melhor com áudio baixo;
       * - evita classificar todo um áudio quieto como silêncio;
       * - usa um piso pequeno para ruído digital.
       */
      const relativeThreshold = maximum * 0.08;
      const noiseThreshold = noiseFloor * 2.5;

      const threshold = Math.max(
        0.0008,
        Math.min(
          Math.max(0.002, noiseThreshold),
          Math.max(0.0008, relativeThreshold)
        )
      );

      const peakThreshold = maximum * 0.75;

      const peaks = levels.filter(item =>
        maximum > 0 && item.rms >= peakThreshold
      );

      const silencePeriods = [];
      let silenceStart = null;

      levels.forEach((item, index) => {
        const isSilent = item.rms < threshold;

        if (isSilent && silenceStart === null) {
          silenceStart = item.time;
        }

        const isLast = index === levels.length - 1;

        if ((!isSilent || isLast) && silenceStart !== null) {
          const end = isSilent
            ? Math.min(
                audioBuffer.duration,
                item.time + windowSeconds
              )
            : item.time;

          const length = end - silenceStart;

          if (length >= CONFIG.minimumSilence) {
            silencePeriods.push({
              start: silenceStart,
              end,
              duration: length,
              formattedStart: formatTime(silenceStart),
              formattedEnd: formatTime(end)
            });
          }

          silenceStart = null;
        }
      });

      reportProgress(onProgress, 88, "Áudio analisado.");

      return {
        available: true,
        duration: audioBuffer.duration,
        levels,
        peaks: peaks.slice(0, 20).map(item => ({
          time: item.time,
          formattedTime: formatTime(item.time),
          intensity: maximum > 0
            ? Math.round((item.rms / maximum) * 100)
            : 0
        })),
        silencePeriods,
        peakLevel: maximum,
        silenceThreshold: threshold,
        noiseFloor
      };

    } catch (error) {
      console.warn("Análise de áudio indisponível:", error);

      return {
        available: false,
        reason:
          "Não foi possível decodificar o áudio deste arquivo. A análise visual ainda pode ser utilizada."
      };
    } finally {
      if (audioContext && audioContext.state !== "closed") {
        try {
          await audioContext.close();
        } catch (error) {
          // O navegador pode já ter encerrado o contexto.
        }
      }
    }
  }

  function calculateShotMetrics(visual) {
    const duration = visual.duration || 0;

    const cuts = (visual.sceneChanges || [])
      .map(item => item.time)
      .filter(time => time > 0 && time < duration)
      .sort((a, b) => a - b);

    const boundaries = [0, ...cuts, duration];
    const shotLengths = [];

    for (let i = 1; i < boundaries.length; i++) {
      const length = boundaries[i] - boundaries[i - 1];

      if (length > 0.2) {
        shotLengths.push(length);
      }
    }

    const average = shotLengths.length
      ? shotLengths.reduce((sum, value) => sum + value, 0) /
        shotLengths.length
      : duration;

    const sorted = [...shotLengths].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);

    const median = sorted.length
      ? sorted.length % 2
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2
      : duration;

    const cutsPerMinute = duration > 0
      ? (cuts.length / duration) * 60
      : 0;

    let pace = "Moderado";

    if (average < 2.5) {
      pace = "Muito acelerado";
    } else if (average < 4.5) {
      pace = "Acelerado";
    } else if (average > 8) {
      pace = "Lento";
    }

    return {
      cutCount: cuts.length,
      shotCount: shotLengths.length,
      averageShotLength: average,
      medianShotLength: median,
      cutsPerMinute,
      pace,
      shotLengths
    };
  }

  function findHighlights(visual, audio) {
    const candidates = [];

    (visual.samples || []).forEach(sample => {
      const visualScore = Math.min(100, sample.change * 1.5);
      let audioScore = 0;

      if (audio && audio.available && audio.levels.length) {
        const nearest = audio.levels.reduce((best, current) => {
          return Math.abs(current.time - sample.time) <
            Math.abs(best.time - sample.time)
            ? current
            : best;
        }, audio.levels[0]);

        const maxRms = audio.peakLevel || 1;

        audioScore = maxRms > 0
          ? Math.min(100, (nearest.rms / maxRms) * 100)
          : 0;
      }

      const rawScore = audio && audio.available
        ? visualScore * 0.45 + audioScore * 0.55
        : visualScore;

      candidates.push({
        time: sample.time,
        formattedTime: formatTime(sample.time),
        rawScore
      });
    });

    candidates.sort((a, b) => b.rawScore - a.rawScore);

    const selected = [];

    for (const candidate of candidates) {
      if (
        selected.every(item =>
          Math.abs(item.time - candidate.time) >= 5
        )
      ) {
        selected.push(candidate);
      }

      if (selected.length >= 5) break;
    }

    const highest = Math.max(
      1,
      ...selected.map(item => item.rawScore)
    );

    return selected
      .map(item => ({
        time: item.time,
        formattedTime: item.formattedTime,
        score: Math.round(
          30 + (item.rawScore / highest) * 65
        )
      }))
      .sort((a, b) => a.time - b.time);
  }

  function createMainEditPlan(visual, audio, highlights) {
    const suggestions = [];

    visual.sceneChanges.forEach(scene => {
      suggestions.push({
        type: "scene",
        time: scene.time,
        formattedTime: scene.formattedTime,
        text:
          `Possível mudança visual em ${scene.formattedTime}. Confira se existe um corte real.`
      });
    });

    if (audio && audio.available) {
      audio.silencePeriods.forEach(period => {
        suggestions.push({
          type: "silence",
          time: period.start,
          formattedTime: period.formattedStart,
          text:
            `Possível silêncio de ${period.duration.toFixed(1)} segundos entre ${period.formattedStart} e ${period.formattedEnd}.`
        });
      });
    }

    highlights.forEach(item => {
      suggestions.push({
        type: "highlight",
        time: item.time,
        formattedTime: item.formattedTime,
        text:
          `Possível destaque em ${item.formattedTime}. Pontuação heurística: ${item.score}/100.`
      });
    });

    return {
      suggestions,
      automaticCutsApplied: false,
      exportReady: false
    };
  }

  async function analyzeVideo(file, onProgress) {
    if (!file) {
      throw new Error("Nenhum vídeo principal foi selecionado.");
    }

    reportProgress(
      onProgress,
      2,
      "Iniciando análise do vídeo principal..."
    );

    const visual = await analyzeVisual(
      file,
      onProgress,
      2,
      65
    );

    reportProgress(onProgress, 68, "Analisando áudio...");

    const audio = await analyzeAudio(file, onProgress);
    const highlights = findHighlights(visual, audio);
    const metrics = calculateShotMetrics(visual);
    const editPlan = createMainEditPlan(
      visual,
      audio,
      highlights
    );

    reportProgress(onProgress, 100, "Análise principal concluída.");

    return {
      duration: visual.duration,
      formattedDuration: visual.formattedDuration,
      framesAnalyzed: visual.framesAnalyzed,
      sceneChanges: visual.sceneChanges,
      scenes: visual.sceneChanges,
      audio,
      highlights,
      metrics,
      editPlan,
      method: "Análise visual e análise local de áudio",
      limitations: [
        "Mudanças visuais não garantem que houve uma troca de cena.",
        "Picos de áudio não significam necessariamente momentos importantes.",
        "A pontuação de destaque é uma estimativa, não uma compreensão semântica.",
        "As sugestões precisam ser revisadas antes de aplicar cortes."
      ]
    };
  }

  async function analyzeReference(file, onProgress) {
    if (!file) {
      throw new Error("Nenhum vídeo de referência foi selecionado.");
    }

    reportProgress(
      onProgress,
      0,
      "Analisando estilo da referência..."
    );

    const visual = await analyzeVisual(
      file,
      onProgress,
      0,
      100
    );

    const metrics = calculateShotMetrics(visual);

    return {
      duration: visual.duration,
      formattedDuration: visual.formattedDuration,
      framesAnalyzed: visual.framesAnalyzed,
      sceneChanges: visual.sceneChanges,
      metrics,
      method: "Análise visual de ritmo e mudanças de imagem"
    };
  }

  function compareStyles(main, reference) {
    const mainMetrics = main.metrics;
    const referenceMetrics = reference.metrics;

    const difference =
      mainMetrics.averageShotLength -
      referenceMetrics.averageShotLength;

    const absoluteDifference = Math.abs(difference);

    let comparison =
      "Os ritmos médios estão relativamente próximos.";

    if (difference > 1.5) {
      comparison =
        "O vídeo principal tem planos mais longos que a referência.";
    } else if (difference < -1.5) {
      comparison =
        "O vídeo principal tem planos mais curtos que a referência.";
    }

    let recommendation;

    if (referenceMetrics.averageShotLength < 2.5) {
      recommendation =
        "A referência sugere um ritmo muito acelerado. Priorize cortes curtos nos momentos em que o conteúdo permitir.";
    } else if (referenceMetrics.averageShotLength < 4.5) {
      recommendation =
        "A referência sugere um ritmo acelerado. Experimente alternar planos curtos com momentos de destaque.";
    } else if (referenceMetrics.averageShotLength > 8) {
      recommendation =
        "A referência sugere planos mais longos. Preserve momentos importantes e evite cortes excessivos.";
    } else {
      recommendation =
        "A referência sugere um ritmo moderado. Combine cortes pontuais com momentos de maior duração.";
    }

    const suggestions = [
      comparison,
      recommendation,
      `Referência: aproximadamente ${referenceMetrics.averageShotLength.toFixed(1)} segundos por plano.`,
      `Vídeo principal: aproximadamente ${mainMetrics.averageShotLength.toFixed(1)} segundos por plano.`,
      `A referência apresenta cerca de ${referenceMetrics.cutsPerMinute.toFixed(1)} mudanças visuais por minuto.`,
      `O vídeo principal apresenta cerca de ${mainMetrics.cutsPerMinute.toFixed(1)} mudanças visuais por minuto.`
    ];

    return {
      comparison,
      recommendation,
      difference,
      absoluteDifference,
      mainMetrics,
      referenceMetrics,
      suggestions,
      note:
        "As mudanças detectadas são estimativas visuais. Movimentos de câmera, animações e mudanças de iluminação podem ser confundidos com cortes."
    };
  }

  window.EditFlowAnalyzer = {
    analyzeVideo,
    analyzeReference,
    compareStyles,
    formatTime
  };
})();
