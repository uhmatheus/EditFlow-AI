
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const editor = $("editflowTools");

  if (!editor) return;

  const section = document.createElement("section");
  section.className = "editor-section";
  section.id = "editflowPrompt";

  section.innerHTML = `
    <div class="section-kicker">EDITFLOW AI · PROMPT EDITOR</div>
    <h2>🧠 Edite escrevendo</h2>
    <p>Descreva como você quer seu vídeo. O EditFlow interpreta o pedido e configura a edição.</p>

    <textarea
      id="efPromptText"
      rows="5"
      placeholder="Ex.: Transforme em vídeo vertical para Shorts, coloque zoom de 1.2x, acelere para 1.5x, aumente um pouco a saturação e deixe mais claro."
    ></textarea>

    <button class="primary" id="efInterpretPrompt" type="button">
      ✦ Interpretar meu pedido
    </button>

    <div id="efPromptResult" class="ef-prompt-result" hidden>
      <h3>Plano de edição</h3>
      <ul id="efPromptPlan"></ul>
      <p id="efPromptNotice"></p>
      <button class="primary" id="efApplyPrompt" type="button">
        ✓ Aplicar edição e exportar
      </button>
    </div>

    <p class="status" id="efPromptStatus">
      Escreva como deseja que o vídeo fique.
    </p>

    <p class="small-note">
      Esta primeira versão interpreta comandos de formato, velocidade, zoom,
      brilho, contraste, saturação, espelhamento, reversão, redução de ruído,
      fade e duração do trecho.
    </p>
  `;

  editor.after(section);

  const input = $("efPromptText");
  const interpret = $("efInterpretPrompt");
  const result = $("efPromptResult");
  const plan = $("efPromptPlan");
  const notice = $("efPromptNotice");
  const status = $("efPromptStatus");
  const apply = $("efApplyPrompt");

  const style = document.createElement("style");
  style.textContent = `
    #efPromptText {
      display: block;
      width: 100%;
      min-height: 120px;
      padding: 14px;
      margin: 12px 0;
      color: white;
      background: #171724;
      border: 1px solid #39334d;
      border-radius: 12px;
      font: inherit;
      resize: vertical;
      box-sizing: border-box;
    }

    .ef-prompt-result {
      margin-top: 16px;
      padding: 14px;
      border: 1px solid #514078;
      border-radius: 12px;
      background: #171321;
    }

    .ef-prompt-result li {
      margin: 8px 0;
      line-height: 1.4;
    }

    #efPromptNotice {
      color: #d9c7ff;
      font-size: 13px;
    }
  `;
  document.head.appendChild(style);

  let currentPlan = null;

  function findNumber(text, patterns) {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) {
        const value = Number(match[1].replace(",", "."));
        if (Number.isFinite(value)) return value;
      }
    }
    return null;
  }

  function parsePrompt(raw) {
    const text = raw.toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[×]/g, "x");

    const settings = {
      aspect: null,
      speed: null,
      zoom: null,
      start: null,
      end: null,
      brightness: null,
      contrast: null,
      saturation: null,
      mirror: null,
      reverse: null,
      denoise: null,
      fade: null
    };

    const actions = [];

    if (
      /\b(9:16|vertical|shorts|reels|tiktok)\b/.test(text)
    ) {
      settings.aspect = "9:16";
      actions.push("Formato vertical 9:16 para Shorts/Reels/TikTok");
    } else if (
      /\b(16:9|horizontal|paisagem)\b/.test(text)
    ) {
      settings.aspect = "16:9";
      actions.push("Formato horizontal 16:9");
    } else if (
      /\b(quadrado|1:1)\b/.test(text)
    ) {
      settings.aspect = "1:1";
      actions.push("Formato quadrado 1:1");
    }

    const explicitSpeed = findNumber(text, [
      /(?:velocidade|acelere|acelerar|rapidez|speed)[^0-9]{0,15}([0-9]+(?:[.,][0-9]+)?)\s*x?/,
      /([0-9]+(?:[.,][0-9]+)?)\s*x/
    ]);

    if (explicitSpeed !== null) {
      settings.speed = Math.max(0.5, Math.min(2, explicitSpeed));
      actions.push(`Velocidade ${settings.speed}x`);
    } else if (/\b(camera lenta|em camera lenta|mais devagar|devagar)\b/.test(text)) {
      settings.speed = 0.5;
      actions.push("Câmera lenta 0,5x");
    } else if (/\b(muito rapido|mais rapido|acelere|acelerado|rapido)\b/.test(text)) {
      settings.speed = 1.5;
      actions.push("Velocidade aumentada para 1,5x");
    }

    const zoom = findNumber(text, [
      /zoom[^0-9]{0,12}([0-9]+(?:[.,][0-9]+)?)\s*x?/
    ]);

    if (zoom !== null) {
      settings.zoom = Math.max(1, Math.min(1.5, zoom));
      actions.push(`Zoom central ${settings.zoom.toFixed(2)}x`);
    } else if (/\b(aproxime|aproximar|mais perto|zoom)\b/.test(text)) {
      settings.zoom = 1.2;
      actions.push("Zoom central 1,2x");
    }

    const start = findNumber(text, [
      /(?:comecar|comeca|inicio|a partir do segundo|do segundo)\s*([0-9]+(?:[.,][0-9]+)?)/,
      /de\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:s|segundos?)\s*(?:ate|a)\s*[0-9]/
    ]);

    const end = findNumber(text, [
      /(?:terminar|termine|finalizar|ate o segundo|ate)\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:s|segundos?)?/
    ]);

    if (start !== null) {
      settings.start = Math.max(0, start);
      actions.push(`Começar em ${settings.start} segundos`);
    }

    if (end !== null) {
      settings.end = Math.max(0, end);
      actions.push(`Terminar em ${settings.end} segundos`);
    }

    if (/\b(mais claro|clarear|aumentar brilho|mais iluminado)\b/.test(text)) {
      settings.brightness = 0.08;
      actions.push("Aumentar brilho");
    } else if (/\b(mais escuro|escurecer|diminuir brilho)\b/.test(text)) {
      settings.brightness = -0.08;
      actions.push("Diminuir brilho");
    }

    if (/\b(mais contraste|contraste alto|contraste forte)\b/.test(text)) {
      settings.contrast = 1.2;
      actions.push("Aumentar contraste");
    } else if (/\b(menos contraste|contraste suave)\b/.test(text)) {
      settings.contrast = 0.85;
      actions.push("Diminuir contraste");
    }

    if (/\b(mais vivo|cores vivas|mais colorido|aumentar saturacao)\b/.test(text)) {
      settings.saturation = 1.4;
      actions.push("Aumentar saturação das cores");
    } else if (/\b(menos saturacao|cores suaves|menos colorido)\b/.test(text)) {
      settings.saturation = 0.7;
      actions.push("Reduzir saturação");
    }

    if (/\b(espelhar|espelhado|inverter horizontalmente)\b/.test(text)) {
      settings.mirror = true;
      actions.push("Espelhar horizontalmente");
    }

    if (/\b(de tras para frente|ao contrario|reverso|inverter o video)\b/.test(text)) {
      settings.reverse = true;
      actions.push("Reproduzir ao contrário");
    }

    if (/\b(reduzir ruido|tirar ruido|limpar audio|melhorar audio|remover chiado)\b/.test(text)) {
      settings.denoise = true;
      actions.push("Reduzir ruído de imagem e chiado de áudio");
    }

    if (/\b(fade|transicao de audio|audio suave|entrada suave|saida suave)\b/.test(text)) {
      settings.fade = 1;
      actions.push("Fade de áudio de 1 segundo");
    }

    const unsupported = [];

    if (/\b(silencio|silencios|pausas|pausa)\b/.test(text)) {
      unsupported.push("Corte automático de silêncios ainda precisa ser aplicado separadamente na ferramenta Cortes inteligentes.");
    }

    if (/\b(legenda|legendas|transcricao)\b/.test(text)) {
      unsupported.push("As legendas são geradas no Studio e gravadas pelo botão próprio de exportação.");
    }

    if (/\b(musica|trilha sonora|som de fundo)\b/.test(text)) {
      unsupported.push("Para adicionar música, selecione o arquivo na opção de música da Central de edição.");
    }

    if (/\b(transicao|transicoes|efeito|efeitos|memes|cortes automaticos)\b/.test(text)) {
      unsupported.push("Transições, efeitos e cortes criativos ainda não são interpretados por este motor.");
    }

    if (!actions.length) {
      return {
        settings,
        actions,
        unsupported,
        error: "Não reconheci nenhum ajuste compatível. Tente especificar formato, velocidade, zoom, brilho, contraste ou saturação."
      };
    }

    return { settings, actions, unsupported };
  }

  function showPlan(parsed) {
    plan.innerHTML = "";

    parsed.actions.forEach(action => {
      const item = document.createElement("li");
      item.textContent = "✓ " + action;
      plan.appendChild(item);
    });

    notice.textContent = parsed.unsupported.length
      ? parsed.unsupported.join(" ")
      : "Todos os ajustes reconhecidos serão aplicados na exportação.";

    result.hidden = false;
  }

  interpret.addEventListener("click", () => {
    const prompt = input.value.trim();

    if (!prompt) {
      status.textContent = "Escreva como deseja editar o vídeo.";
      return;
    }

    currentPlan = parsePrompt(prompt);

    if (currentPlan.error) {
      result.hidden = true;
      status.textContent = currentPlan.error;
      return;
    }

    showPlan(currentPlan);
    status.textContent = "Plano criado. Confira os ajustes antes de aplicar.";
  });

  apply.addEventListener("click", () => {
    if (!currentPlan) return;

    const file = $("videoInput")?.files?.[0];

    if (!file) {
      status.textContent = "Importe um vídeo primeiro.";
      return;
    }

    const s = currentPlan.settings;

    if (s.aspect) $("efAspect").value = s.aspect;
    if (s.speed !== null) $("efSpeed").value = String(s.speed);
    if (s.zoom !== null) $("efZoom").value = String(s.zoom);
    if (s.brightness !== null) $("efBrightness").value = String(s.brightness);
    if (s.contrast !== null) $("efContrast").value = String(s.contrast);
    if (s.saturation !== null) $("efSaturation").value = String(s.saturation);

    if (s.start !== null) $("efStart").value = s.start;
    if (s.end !== null) $("efEnd").value = s.end;

    if (s.mirror !== null) $("efMirror").checked = s.mirror;
    if (s.reverse !== null) $("efReverse").checked = s.reverse;
    if (s.denoise !== null) $("efDenoise").checked = s.denoise;
    if (s.fade !== null) $("efFade").value = String(s.fade);

    $("efZoom").dispatchEvent(new Event("input"));
    $("efBrightness").dispatchEvent(new Event("input"));
    $("efContrast").dispatchEvent(new Event("input"));
    $("efSaturation").dispatchEvent(new Event("input"));

    status.textContent = "Configurações aplicadas. Iniciando exportação...";
    $("efProcess").click();
  });
})();
