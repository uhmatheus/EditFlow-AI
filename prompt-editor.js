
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
    <p>Descreva o resultado que deseja. O EditFlow monta um plano e configura a edição.</p>

    <textarea id="efPromptText" rows="5"
      placeholder="Ex.: Faça um Shorts vertical, zoom 1.2x, velocidade 1.5x, cores mais vivas e comece no segundo 3."></textarea>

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

    <p class="status" id="efPromptStatus">Escreva como deseja que o vídeo fique.</p>
    <p class="small-note">
      O interpretador reconhece ajustes de imagem, formato, velocidade, zoom,
      duração, áudio e alguns efeitos. Ele usa regras locais, não uma IA generativa.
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
      display:block;width:100%;min-height:120px;padding:14px;
      margin:12px 0;color:white;background:#171724;
      border:1px solid #39334d;border-radius:12px;
      font:inherit;resize:vertical;box-sizing:border-box;
    }
    .ef-prompt-result {
      margin-top:16px;padding:14px;border:1px solid #514078;
      border-radius:12px;background:#171321;
    }
    .ef-prompt-result li { margin:8px 0;line-height:1.4; }
    #efPromptNotice { color:#d9c7ff;font-size:13px;line-height:1.5; }
  `;
  document.head.appendChild(style);

  let currentPlan = null;

  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[×]/g, "x")
      .replace(/\s+/g, " ")
      .trim();
  }

  function numberFrom(match) {
    if (!match) return null;
    const value = Number(String(match[1]).replace(",", "."));
    return Number.isFinite(value) ? value : null;
  }

  function firstNumber(text, patterns) {
    for (const pattern of patterns) {
      const match = text.match(pattern);
      const value = numberFrom(match);
      if (value !== null) return value;
    }
    return null;
  }

  function parsePrompt(raw) {
    const text = normalize(raw);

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
    const unsupported = [];

    // Formato
    if (/\b(9:16|vertical|shorts|reels|tiktok)\b/.test(text)) {
      settings.aspect = "9:16";
      actions.push("Formato vertical 9:16");
    } else if (/\b(16:9|horizontal|paisagem|youtube normal)\b/.test(text)) {
      settings.aspect = "16:9";
      actions.push("Formato horizontal 16:9");
    } else if (/\b(quadrado|1:1)\b/.test(text)) {
      settings.aspect = "1:1";
      actions.push("Formato quadrado 1:1");
    } else if (/\b(formato original|manter formato)\b/.test(text)) {
      settings.aspect = "original";
      actions.push("Manter formato original");
    }

    // Velocidade
    let speed = firstNumber(text, [
      /(?:velocidade|acelere|acelerar|rapidez|speed)\s*(?:para|em|de|:)?\s*([0-9]+(?:[.,][0-9]+)?)\s*x?/,
      /([0-9]+(?:[.,][0-9]+)?)\s*x\s*(?:de velocidade|mais rapido|mais devagar)/
    ]);

    if (speed === null) {
      const matches = [...text.matchAll(/([0-9]+(?:[.,][0-9]+)?)\s*x\b/g)];
      const speedMatch = matches.find(match => {
        const before = text.slice(Math.max(0, match.index - 18), match.index);
        return !/\bzoom\s*$/.test(before);
      });
      if (speedMatch) speed = Number(speedMatch[1].replace(",", "."));
    }

    if (speed !== null) {
      settings.speed = Math.max(0.5, Math.min(2, speed));
      actions.push(`Velocidade ${settings.speed}x`);
    } else if (/\b(camera lenta|mais devagar|mais lento|devagar)\b/.test(text)) {
      settings.speed = 0.5;
      actions.push("Câmera lenta 0,5x");
    } else if (/\b(muito rapido|mais rapido|acelerado|acelere|rapido)\b/.test(text)) {
      settings.speed = 1.5;
      actions.push("Velocidade aumentada para 1,5x");
    } else if (/\b(velocidade normal|voltar ao normal)\b/.test(text)) {
      settings.speed = 1;
      actions.push("Velocidade normal 1x");
    }

    // Zoom: primeiro verifica pedidos para remover o zoom.
    if (/\b(sem zoom|remover zoom|zoom normal|nao aproximar|nao dar zoom)\b/.test(text)) {
      settings.zoom = 1;
      actions.push("Sem zoom adicional");
    } else {
      const zoom = firstNumber(text, [
        /zoom\s*(?:de|para|em|:)?\s*([0-9]+(?:[.,][0-9]+)?)\s*x?/
      ]);

      if (zoom !== null) {
        settings.zoom = Math.max(1, Math.min(1.5, zoom));
        actions.push(`Zoom central ${settings.zoom.toFixed(2)}x`);
      } else if (/\b(aproxime|aproximar|mais perto|dar zoom|zoom)\b/.test(text)) {
        settings.zoom = 1.2;
        actions.push("Zoom central 1,2x");
      }
    }

    // Intervalo do vídeo
    const range = text.match(
      /(?:de|do segundo)\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:s|segundos?)?\s*(?:ate|a)\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:s|segundos?)?/
    );

    if (range) {
      settings.start = Math.max(0, Number(range[1].replace(",", ".")));
      settings.end = Math.max(0, Number(range[2].replace(",", ".")));
      actions.push(`Trecho de ${settings.start}s até ${settings.end}s`);
    } else {
      const start = firstNumber(text, [
        /(?:comecar|comece|inicio|iniciar|a partir do segundo|do segundo)\s*(?:no|em)?\s*([0-9]+(?:[.,][0-9]+)?)/
      ]);
      const end = firstNumber(text, [
        /(?:terminar|termine|finalizar|final|ate o segundo|cortar no segundo)\s*([0-9]+(?:[.,][0-9]+)?)/
      ]);

      if (start !== null) {
        settings.start = Math.max(0, start);
        actions.push(`Começar em ${settings.start} segundos`);
      }
      if (end !== null) {
        settings.end = Math.max(0, end);
        actions.push(`Terminar em ${settings.end} segundos`);
      }
    }

    // Brilho
    if (/\b(mais claro|clarear|aumentar brilho|mais iluminado)\b/.test(text)) {
      settings.brightness = 0.08;
      actions.push("Aumentar brilho");
    } else if (/\b(mais escuro|escurecer|diminuir brilho)\b/.test(text)) {
      settings.brightness = -0.08;
      actions.push("Diminuir brilho");
    } else if (/\b(brilho normal|brilho original)\b/.test(text)) {
      settings.brightness = 0;
      actions.push("Brilho original");
    }

    // Contraste
    if (/\b(mais contraste|contraste alto|contraste forte)\b/.test(text)) {
      settings.contrast = 1.2;
      actions.push("Aumentar contraste");
    } else if (/\b(menos contraste|contraste suave)\b/.test(text)) {
      settings.contrast = 0.85;
      actions.push("Diminuir contraste");
    } else if (/\b(contraste normal|contraste original)\b/.test(text)) {
      settings.contrast = 1;
      actions.push("Contraste original");
    }

    // Saturação
    if (/\b(mais vivo|cores vivas|mais colorido|aumentar saturacao)\b/.test(text)) {
      settings.saturation = 1.4;
      actions.push("Aumentar saturação");
    } else if (/\b(menos saturacao|cores suaves|menos colorido|dessaturar)\b/.test(text)) {
      settings.saturation = 0.7;
      actions.push("Reduzir saturação");
    } else if (/\b(saturacao normal|cores originais)\b/.test(text)) {
      settings.saturation = 1;
      actions.push("Saturação original");
    }

    // Espelhamento
    if (/\b(nao espelhar|nao espelhe|sem espelhamento|nao inverter horizontalmente)\b/.test(text)) {
      settings.mirror = false;
      actions.push("Manter vídeo sem espelhamento");
    } else if (/\b(espelhar|espelhado|inverter horizontalmente)\b/.test(text)) {
      settings.mirror = true;
      actions.push("Espelhar horizontalmente");
    }

    // Reversão
    if (/\b(nao inverter|nao colocar ao contrario|nao reproduzir ao contrario)\b/.test(text)) {
      settings.reverse = false;
      actions.push("Manter reprodução normal");
    } else if (/\b(de tras para frente|ao contrario|reverso|inverter o video)\b/.test(text)) {
      settings.reverse = true;
      actions.push("Reproduzir ao contrário");
    }

    // Redução de ruído
    if (/\b(sem reducao de ruido|nao reduzir ruido)\b/.test(text)) {
      settings.denoise = false;
      actions.push("Redução de ruído desativada");
    } else if (/\b(reduzir ruido|tirar ruido|limpar audio|remover chiado|diminuir chiado)\b/.test(text)) {
      settings.denoise = true;
      actions.push("Reduzir ruído visual e chiado do áudio");
    }

    // Fade
    if (/\b(sem fade|sem transicao de audio)\b/.test(text)) {
      settings.fade = 0;
      actions.push("Fade de áudio desativado");
    } else if (/\b(fade|transicao de audio|audio suave|entrada suave|saida suave)\b/.test(text)) {
      settings.fade = 1;
      actions.push("Fade de áudio de 1 segundo");
    }

    // Recursos disponíveis em outras áreas do aplicativo
    if (/\b(silencio|silencios|pausas|pausa)\b/.test(text)) {
      unsupported.push("Cortes de silêncio: revise e aplique na seção Cortes inteligentes.");
    }
    if (/\b(legenda|legendas|transcricao|subtitulo)\b/.test(text)) {
      unsupported.push("Legendas: gere ou edite no Studio e use o botão de exportar MP4 com legendas.");
    }
    if (/\b(musica|trilha sonora|som de fundo)\b/.test(text)) {
      unsupported.push("Música: selecione o arquivo na Central de edição. Ela substitui o áudio original.");
    }
    if (/\b(dividir|separar em duas partes|extrair audio)\b/.test(text)) {
      unsupported.push("Dividir vídeo e extrair áudio: use o seletor de ferramentas da Central de edição.");
    }
    if (/\b(transicao|transicoes|efeito|efeitos|memes|batida|sincronizar com a musica)\b/.test(text)) {
      unsupported.push("Transições, memes e sincronização automática com batidas ainda não são aplicados pelo interpretador.");
    }

    if (!actions.length && !unsupported.length) {
      return {
        settings, actions, unsupported,
        error: "Não reconheci ajustes compatíveis. Tente pedir formato, velocidade, zoom, brilho, contraste ou saturação."
      };
    }

    if (settings.start !== null && settings.end !== null && settings.end <= settings.start) {
      return {
        settings, actions, unsupported,
        error: "O segundo final precisa ser maior que o segundo inicial."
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

    if (!parsed.actions.length) {
      const item = document.createElement("li");
      item.textContent = "Nenhum ajuste automático reconhecido.";
      plan.appendChild(item);
    }

    notice.textContent = parsed.unsupported.length
      ? parsed.unsupported.join(" ")
      : "Os ajustes reconhecidos serão enviados para a Central de edição.";

    apply.disabled = !parsed.actions.length;
    apply.hidden = !parsed.actions.length;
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
    status.textContent = currentPlan.actions.length
      ? "Plano criado. Confira antes de aplicar."
      : "Confira as orientações abaixo para usar as ferramentas disponíveis.";
  });

  apply.addEventListener("click", () => {
    if (!currentPlan || !currentPlan.actions.length) return;

    const file = $("videoInput")?.files?.[0];
    if (!file) {
      status.textContent = "Importe um vídeo primeiro.";
      return;
    }

    const s = currentPlan.settings;

    const setValue = (id, value, eventName = "change") => {
      const element = $(id);
      if (!element || value === null) return;
      element.value = String(value);
      element.dispatchEvent(new Event(eventName, { bubbles: true }));
    };

    setValue("efMode", "edit");
    setValue("efAspect", s.aspect);
    setValue("efSpeed", s.speed);
    setValue("efZoom", s.zoom, "input");
    setValue("efStart", s.start);
    setValue("efEnd", s.end);
    setValue("efBrightness", s.brightness, "input");
    setValue("efContrast", s.contrast, "input");
    setValue("efSaturation", s.saturation, "input");
    setValue("efFade", s.fade);

    if (s.mirror !== null && $("efMirror")) $("efMirror").checked = s.mirror;
    if (s.reverse !== null && $("efReverse")) $("efReverse").checked = s.reverse;
    if (s.denoise !== null && $("efDenoise")) $("efDenoise").checked = s.denoise;

    $("efMode")?.dispatchEvent(new Event("change", { bubbles: true }));

    status.textContent = "Configurações aplicadas. Iniciando exportação...";
    $("efProcess")?.click();
  });
})();
