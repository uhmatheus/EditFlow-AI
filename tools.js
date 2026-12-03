(() => {
  "use strict";
  
  const $ = id => document.getElementById(id);
  const input = $("videoInput");
  if (!input) return;
  
  const section = document.createElement("section");
  section.className = "editor-section";
  section.id = "editflowTools";
  
  section.innerHTML = `
    <div class="section-kicker">EDITFLOW AI · FERRAMENTAS</div>
    <h2>🎛️ Central de edição</h2>
    <p>Combine enquadramento, zoom, limpeza de imagem e trilha sonora em uma única exportação.</p>

    <label for="efAspect">Formato do vídeo</label>
    <select id="efAspect">
      <option value="original">Manter formato original</option>
      <option value="9:16">Vertical 9:16 · Shorts / Reels / TikTok</option>
      <option value="16:9">Horizontal 16:9 · YouTube</option>
      <option value="1:1">Quadrado 1:1</option>
    </select>

    <label for="efZoom">Zoom central: <span id="efZoomValue">1.00x</span></label>
    <input id="efZoom" type="range" min="1" max="1.5" step="0.05" value="1">

    <label class="checkbox-label">
      <input type="checkbox" id="efDenoise">
      Reduzir ruído visual e chiado do áudio
    </label>

    <label for="efMusic">Música de fundo (opcional)</label>
    <input id="efMusic" type="file" accept="audio/*">

    <p class="small-note">Ao adicionar música, ela substituirá o áudio original. Sem música, o áudio original será mantido.</p>

    <button class="primary" id="efProcess" type="button">✦ Aplicar ferramentas e exportar</button>

    <div class="progress-track" id="efProgressTrack" hidden>
      <div class="progress-bar" id="efProgressBar"></div>
    </div>

    <p class="status" id="efStatus">Importe um vídeo para liberar as ferramentas.</p>
    <a class="download-button" id="efDownload" hidden>Baixar vídeo editado</a>

    <p class="small-note">Nesta versão: até 60 segundos e 100 MB por exportação. O processamento é local e pode demorar no celular.</p>
  `;
  
  const anchor = $("smartCutsEmpty")?.closest("section");
  
  if (anchor && anchor.parentNode) {
    anchor.parentNode.insertBefore(section, anchor.nextSibling);
  } else {
    input.closest("section")?.after(section);
  }
  
  const zoom = $("efZoom");
  const zoomValue = $("efZoomValue");
  const music = $("efMusic");
  const process = $("efProcess");
  const status = $("efStatus");
  const track = $("efProgressTrack");
  const bar = $("efProgressBar");
  const download = $("efDownload");
  
  let outputUrl = null;
  let busy = false;
  
  zoom.addEventListener("input", () => {
    zoomValue.textContent = Number(zoom.value).toFixed(2) + "x";
  });
  
  function message(text) {
    status.textContent = text;
  }
  
  function progress(value) {
    bar.style.width = Math.max(0, Math.min(100, value)) + "%";
  }
  
  function cleanOutput() {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    
    outputUrl = null;
    download.hidden = true;
    download.removeAttribute("href");
  }
  
  function extension(name) {
    const match = String(name || "").match(/\.([a-z0-9]{1,5})$/i);
    return match ? match[1].toLowerCase() : "mp4";
  }
  
  process.addEventListener("click", async () => {
    if (busy) return;
    
    const video = input.files && input.files[0];
    const audio = music.files && music.files[0];
    const preview = $("videoPreview");
    
    if (!video) {
      return message("Importe um vídeo primeiro.");
    }
    
    if (!video.type.startsWith("video/")) {
      return message("Arquivo de vídeo inválido.");
    }
    
    if (video.size > 100 * 1024 * 1024) {
      return message("O limite desta ferramenta é 100 MB.");
    }
    
    if (preview && Number.isFinite(preview.duration) && preview.duration > 60) {
      return message("O limite desta ferramenta é 60 segundos.");
    }
    
    if (audio && !audio.type.startsWith("audio/")) {
      return message("Escolha um arquivo de áudio válido.");
    }
    
    busy = true;
    process.disabled = true;
    process.textContent = "Processando...";
    track.hidden = false;
    progress(0);
    cleanOutput();
    
    const engine = window.EditFlowFFmpeg;
    const inputName = "ef-tools-input." + extension(video.name);
    const musicName = "ef-tools-music." + extension(audio && audio.name);
    const outputName = "editflow-ferramentas.mp4";
    
    let progressHandler = null;
    
    try {
      if (!engine) {
        throw new Error("Motor FFmpeg não encontrado. Atualize a página.");
      }
      
      message("Preparando o processador...");
      await engine.load();
      
      message("Carregando arquivos na memória...");
      await engine.writeFile(inputName, video);
      
      if (audio) {
        await engine.writeFile(musicName, audio);
      }
      
      const aspect = $("efAspect").value;
      const factor = Number(zoom.value);
      
      let geometry;
      
      if (aspect === "9:16") {
        geometry = "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280";
      } else if (aspect === "16:9") {
        geometry = "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720";
      } else if (aspect === "1:1") {
        geometry = "scale=720:720:force_original_aspect_ratio=increase,crop=720:720";
      } else {
        geometry = "scale=-2:720";
      }
      
      const filters = [];
      
      if (factor > 1) {
        const z = factor.toFixed(2);
        
        filters.push(
          "crop=iw/" + z +
          ":ih/" + z +
          ":(iw-iw/" + z + ")/2" +
          ":(ih-ih/" + z + ")/2"
        );
      }
      
      filters.push(geometry);
      
      if ($("efDenoise").checked) {
        filters.push("hqdn3d=1.5:1.5:6:6");
      }
      
      filters.push("setsar=1", "fps=30", "format=yuv420p");
      
      const args = ["-i", inputName];
      
      if (audio) {
        args.push("-i", musicName);
      }
      
      args.push(
        "-vf",
        filters.join(","),
        "-map",
        "0:v:0"
      );
      
      if (audio) {
        args.push(
          "-map", "1:a:0",
          "-shortest",
          "-c:a", "aac",
          "-b:a", "128k"
        );
      } else {
        args.push(
          "-map", "0:a:0?",
          "-c:a", "aac",
          "-b:a", "96k"
        );
        
        if ($("efDenoise").checked) {
          args.push("-af", "afftdn=nf=-25");
        }
      }
      
      args.push(
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "27",
        "-pix_fmt", "yuv420p",
        "-threads", "1",
        "-movflags", "+faststart",
        outputName
      );
      
      progressHandler = data => {
        if (data && Number.isFinite(data.progress)) {
          progress(data.progress * 100);
          message("Exportando vídeo: " + Math.round(data.progress * 100) + "%");
        }
      };
      
      engine.on("progress", progressHandler);
      
      message("Aplicando ferramentas e exportando...");
      await engine.exec(args, 180000);
      
      const bytes = await engine.readFile(outputName);
      
      outputUrl = URL.createObjectURL(
        new Blob([bytes], { type: "video/mp4" })
      );
      
      download.href = outputUrl;
      download.download = "EditFlow-video-editado.mp4";
      download.hidden = false;
      
      progress(100);
      message("Exportação concluída! Confira o vídeo antes de publicar.");
      
    } catch (error) {
      console.error("EditFlow tools:", error);
      message("Falha: " + (error.message || "erro desconhecido"));
      
    } finally {
      if (progressHandler && engine) {
        engine.off("progress", progressHandler);
      }
      
      if (engine && engine.loaded) {
        await engine.deleteFile(inputName);
        await engine.deleteFile(musicName);
        await engine.deleteFile(outputName);
      }
      
      busy = false;
      process.disabled = false;
      process.textContent = "✦ Aplicar ferramentas e exportar";
    }
  });
  
  input.addEventListener("change", () => {
    cleanOutput();
    
    message(
      input.files && input.files[0] ?
      "Vídeo carregado. Configure as ferramentas e exporte." :
      "Importe um vídeo para liberar as ferramentas."
    );
  });
  
  window.addEventListener("beforeunload", cleanOutput);
})();