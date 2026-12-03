
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const studio = $("editflowStudio");
  const srtButton = $("efExportSrt");

  if (!studio || !srtButton) return;

  const button = document.createElement("button");
  button.className = "primary";
  button.type = "button";
  button.textContent = "🎬 Exportar MP4 com legendas gravadas";
  button.style.marginTop = "12px";

  const progress = document.createElement("div");
  progress.className = "progress-track";
  progress.hidden = true;

  const bar = document.createElement("div");
  bar.className = "progress-bar";
  progress.appendChild(bar);

  const status = document.createElement("p");
  status.className = "status";
  status.textContent = "Pronto para gravar as legendas no vídeo.";

  srtButton.after(button, progress, status);

  let exporting = false;

  function parseTime(value) {
    const match = value.match(
      /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/
    );

    if (!match) return NaN;

    return (
      Number(match[1]) * 3600 +
      Number(match[2]) * 60 +
      Number(match[3]) +
      Number(match[4]) / 1000
    );
  }

  function getCaptions() {
    return Array.from(
      studio.querySelectorAll(".ef-caption-item")
    ).map(card => {
      const heading = card.querySelector("strong");
      const text = card.querySelector("p");

      if (!heading || !text) return null;

      const times = heading.textContent.split("→").map(v => v.trim());

      if (times.length !== 2) return null;

      return {
        start: parseTime(times[0]),
        end: parseTime(times[1]),
        text: text.textContent.trim()
      };
    }).filter(item =>
      item &&
      Number.isFinite(item.start) &&
      Number.isFinite(item.end) &&
      item.end > item.start &&
      item.text
    );
  }

  function updateStatus(message) {
    status.textContent = message;
  }

  async function safeDelete(ffmpeg, filename) {
    try {
      await ffmpeg.deleteFile(filename);
    } catch (error) {
      // Arquivo pode não existir se a etapa anterior falhou.
    }
  }

  function makeCaptionImage(text, width) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = 220;

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      throw new Error("Não foi possível criar a imagem da legenda.");
    }

    const fontSize = Math.max(26, Math.round(width * 0.043));
    const lineHeight = Math.round(fontSize * 1.2);
    const maxWidth = width * 0.88;

    ctx.font = `900 ${fontSize}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";

    const words = text.split(/\s+/);
    const lines = [];
    let current = "";

    words.forEach(word => {
      const test = current ? `${current} ${word}` : word;

      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    });

    if (current) lines.push(current);

    const visibleLines = lines.slice(0, 3);
    const totalHeight = visibleLines.length * lineHeight;
    const startY = (canvas.height - totalHeight) / 2 + lineHeight / 2;

    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    visibleLines.forEach((line, index) => {
      const y = startY + index * lineHeight;

      ctx.strokeStyle = "#000000";
      ctx.lineWidth = Math.max(5, fontSize * 0.16);
      ctx.strokeText(line, width / 2, y, maxWidth);

      ctx.fillStyle = "#ffffff";
      ctx.fillText(line, width / 2, y, maxWidth);
    });

    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Falha ao criar imagem da legenda."));
      }, "image/png");
    });
  }

  async function exportVideo() {
    if (exporting) return;

    const input = $("videoInput");
    const file = input?.files?.[0];
    const preview = $("efPreview");

    if (!file || !preview || !preview.videoWidth) {
      updateStatus("Importe um vídeo e aguarde a prévia carregar.");
      return;
    }

    const captions = getCaptions();

    if (!captions.length) {
      updateStatus("Gere ou adicione legendas antes de exportar.");
      return;
    }

    if (file.size > 100 * 1024 * 1024 || preview.duration > 60) {
      updateStatus("Esta exportação aceita vídeos de até 60 segundos e 100 MB.");
      return;
    }

    if (captions.length > 25) {
      updateStatus("Limite de 25 legendas por exportação nesta versão.");
      return;
    }

    if (!window.EditFlowFFmpeg) {
      updateStatus("O processador de vídeo não foi encontrado.");
      return;
    }

    exporting = true;
    button.disabled = true;
    button.textContent = "⏳ Gravando legendas...";
    progress.hidden = false;
    bar.style.width = "0%";

    const ffmpeg = window.EditFlowFFmpeg;
    const extension = (file.name.split(".").pop() || "mp4")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "mp4";

    const inputName = `caption-source.${extension}`;
    const outputName = "EditFlow-legendas-gravadas.mp4";
    const imageNames = [];
    let progressHandler = null;

    try {
      updateStatus("Carregando processador de vídeo...");
      await ffmpeg.load();

      await safeDelete(ffmpeg, inputName);
      await safeDelete(ffmpeg, outputName);

      updateStatus("Importando vídeo...");
      await ffmpeg.writeFile(inputName, file);

      const width = Math.floor(preview.videoWidth / 2) * 2;
      const filters = [
        "[0:v:0]scale=trunc(iw/2)*2:trunc(ih/2)*2[base]"
      ];

      let previous = "base";

      for (let i = 0; i < captions.length; i++) {
        updateStatus(`Preparando legenda ${i + 1} de ${captions.length}...`);

        const imageName = `ef-caption-${i}.png`;
        await safeDelete(ffmpeg, imageName);

        const imageBlob = await makeCaptionImage(
          captions[i].text,
          width
        );

        await ffmpeg.writeFile(imageName, imageBlob);
        imageNames.push(imageName);

        const next = `caption${i}`;

        filters.push(
          `[${previous}][${i + 1}:v]` +
          `overlay=0:H-h-70:` +
          `enable='between(t,${captions[i].start.toFixed(3)},${captions[i].end.toFixed(3)})'` +
          `[${next}]`
        );

        previous = next;
      }

      const args = ["-i", inputName];

      imageNames.forEach(name => {
        args.push(
          "-loop", "1",
          "-framerate", "30",
          "-i", name
        );
      });

      args.push(
        "-filter_complex", filters.join(";"),
        "-map", `[${previous}]`,
        "-map", "0:a?",
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "26",
        "-pix_fmt", "yuv420p",
        "-threads", "1",
        "-c:a", "aac",
        "-b:a", "128k",
        "-movflags", "+faststart",
        "-shortest",
        "-y",
        outputName
      );

      progressHandler = data => {
        const ratio = Number(data?.progress);

        if (Number.isFinite(ratio)) {
          bar.style.width =
            `${Math.max(0, Math.min(100, ratio * 100))}%`;
        }
      };

      ffmpeg.on("progress", progressHandler);

      updateStatus("Renderizando vídeo com legendas gravadas. Não feche esta página...");

      await ffmpeg.exec(args, 180000);

      updateStatus("Preparando arquivo final...");

      const output = await ffmpeg.readFile(outputName);
      const blob = new Blob([output], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = "EditFlow-video-com-legendas.mp4";
      link.textContent = "⬇ Baixar vídeo com legendas";
      link.className = "download-button";
      link.style.display = "block";

      status.after(link);

      bar.style.width = "100%";
      updateStatus("Vídeo pronto! As legendas agora fazem parte da imagem.");

      link.addEventListener("click", () => {
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }, { once: true });

    } catch (error) {
      console.error("Erro ao gravar legendas:", error);
      updateStatus(
        `Falha na exportação: ${error.message || "erro desconhecido"}. Tente um vídeo menor.`
      );
    } finally {
      if (progressHandler) {
        try {
          ffmpeg.off("progress", progressHandler);
        } catch (error) {
          // A exportação pode ter falhado antes do registro do evento.
        }
      }

      await safeDelete(ffmpeg, inputName);
      await safeDelete(ffmpeg, outputName);

      for (const name of imageNames) {
        await safeDelete(ffmpeg, name);
      }

      exporting = false;
      button.disabled = false;
      button.textContent = "🎬 Exportar MP4 com legendas gravadas";
    }
  }

  button.addEventListener("click", exportVideo);
})();
