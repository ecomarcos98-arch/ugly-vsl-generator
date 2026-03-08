import { useState, useRef, useCallback, useEffect } from "react";

// ============================================================
// UGLY VSL GENERATOR - MVP
// ============================================================

// --- Constants ---
const FONT_URL = "https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,400;0,600;0,700;0,800;1,400;1,600;1,700&display=swap";

const STOCK_IMAGES = [
  "💰", "📈", "🎯", "🔥", "💎", "🏆", "⚡", "🚀", "💡", "✅",
  "🔑", "💪", "📊", "🎓", "💼", "🌟", "⭐", "🏅", "📱", "💻"
];

// Background patterns for dynamic slides
const BG_PATTERNS = [
  { type: "gradient", value: "linear-gradient(135deg, #f5f7fa 0%, #e4e8ec 100%)" },
  { type: "gradient", value: "linear-gradient(135deg, #fff9e6 0%, #fff3cc 100%)" },
  { type: "gradient", value: "linear-gradient(135deg, #e8f4fd 0%, #d1e9f6 100%)" },
  { type: "gradient", value: "linear-gradient(135deg, #fde8e8 0%, #f6d1d1 100%)" },
  { type: "gradient", value: "linear-gradient(135deg, #e8fde8 0%, #d1f6d1 100%)" },
  { type: "solid", value: "#ffffff" },
];

// Words that should be auto-highlighted in red
const POWER_WORDS_ES = [
  "gratis", "free", "dinero", "money", "secreto", "secret", "exclusivo", "exclusive",
  "garantía", "guarantee", "limitado", "limited", "ahora", "now", "hoy", "today",
  "nuevo", "new", "descubre", "discover", "increíble", "incredible", "poderoso",
  "powerful", "resultados", "results", "probado", "proven", "éxito", "success",
  "rápido", "fast", "fácil", "easy", "nunca", "never", "siempre", "always",
  "mejor", "best", "peor", "worst", "peligro", "danger", "error", "mistake",
  "oportunidad", "opportunity", "transformar", "transform", "revolucionario",
  "millones", "miles", "ganancias", "profit", "invertir", "invest",
  "urgente", "urgent", "atención", "attention", "cuidado", "warning",
  "impactante", "shocking", "verdad", "truth", "mentira", "lie",
  "rico", "rich", "pobre", "poor", "libertad", "freedom", "esclavitud",
  "problema", "problem", "solución", "solution", "método", "method",
  "sistema", "system", "estrategia", "strategy", "técnica", "technique",
  "100%", "200%", "300%", "500%", "1000%", "$", "€", "USD",
];

const POWER_WORDS_SET = new Set(POWER_WORDS_ES.map(w => w.toLowerCase()));

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

function parseSlideText(line) {
  // Parse markdown-like syntax:
  // *word* = red (important)
  // **word** = bold
  // _word_ = italic
  // __word__ = underline
  // ***word*** = red + bold
  // Combinations supported
  
  const tokens = [];
  let remaining = line.trim();
  
  // Regex to find marked-up tokens
  const regex = /(\*{1,3})(.*?)\1|(__)(.*?)\3|(_)(.*?)\5/g;
  let lastIndex = 0;
  let match;
  
  const tempStr = remaining;
  
  while ((match = regex.exec(tempStr)) !== null) {
    // Add plain text before this match
    if (match.index > lastIndex) {
      const plainText = tempStr.substring(lastIndex, match.index);
      tokens.push(...tokenizePlain(plainText));
    }
    
    const marker = match[1] || match[3] || match[5];
    const content = match[2] || match[4] || match[6];
    
    let style = {};
    if (marker === "*") style = { color: "#cc0000" }; // red
    if (marker === "**") style = { fontWeight: "bold" };
    if (marker === "***") style = { color: "#cc0000", fontWeight: "bold" };
    if (marker === "__") style = { textDecoration: "underline" };
    if (marker === "_") style = { fontStyle: "italic" };
    
    tokens.push({ text: content, style, manual: true });
    lastIndex = match.index + match[0].length;
  }
  
  // Add remaining plain text
  if (lastIndex < tempStr.length) {
    const plainText = tempStr.substring(lastIndex);
    tokens.push(...tokenizePlain(plainText));
  }
  
  return tokens;
}

function tokenizePlain(text) {
  // Split plain text into words and auto-detect power words
  const words = text.split(/(\s+)/);
  return words.map(word => {
    const cleanWord = word.replace(/[.,!?;:¿¡'"()]/g, "").toLowerCase();
    const isPowerWord = POWER_WORDS_SET.has(cleanWord);
    
    // Check if it looks like a number/percentage/money
    const isNumber = /^\$?\€?\d+[\d,.]*%?$/.test(word.trim());
    
    if (isPowerWord || isNumber) {
      return { text: word, style: { color: "#cc0000", fontWeight: "bold" }, manual: false };
    }
    return { text: word, style: {} };
  });
}

function getSlideBackground(index, total) {
  // Every ~8-12 slides, use a subtle background variation
  const usePattern = (index % 10 === 3) || (index % 10 === 7);
  if (usePattern && index > 0) {
    const patternIdx = Math.floor(index / 10) % BG_PATTERNS.length;
    return BG_PATTERNS[patternIdx];
  }
  return { type: "solid", value: "#ffffff" };
}

function getSlideEmoji(index, total) {
  // Add subtle emoji decoration to some slides
  if (index % 15 === 5 || index % 15 === 12) {
    const emojiIdx = Math.floor(index / 15) % STOCK_IMAGES.length;
    return STOCK_IMAGES[emojiIdx];
  }
  return null;
}

// ============================================================
// WHISPER TRANSCRIPTION
// ============================================================

async function transcribeAudio(audioFile, apiKey, onProgress) {
  onProgress("Preparando audio para transcripción...");
  
  const formData = new FormData();
  formData.append("file", audioFile);
  formData.append("model", "whisper-1");
  formData.append("response_format", "verbose_json");
  formData.append("timestamp_granularities[]", "word");
  formData.append("language", "es");
  
  onProgress("Enviando audio a Whisper API...");
  
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
    },
    body: formData,
  });
  
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `API error: ${response.status}`);
  }
  
  onProgress("Procesando transcripción...");
  const data = await response.json();
  return data;
}

// ============================================================
// SLIDE-AUDIO MATCHING
// ============================================================

function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[*_\[\](){}<>]/g, "")
    .replace(/[.,!?;:¿¡'"—–\-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchSlidesToTranscription(slides, transcription) {
  const words = transcription.words || [];
  if (!words.length) return slides.map((s, i) => ({ ...s, startTime: 0, endTime: 0 }));
  
  const totalDuration = words[words.length - 1].end || 0;
  
  // Build a string of all transcribed words with their indices
  const transcribedWords = words.map(w => normalizeText(w.word));
  
  // For each slide, find where its text appears in the transcription
  const matchedSlides = [];
  let searchStartIdx = 0;
  
  for (let i = 0; i < slides.length; i++) {
    const slideText = normalizeText(slides[i].rawText);
    const slideWords = slideText.split(/\s+/).filter(w => w.length > 0);
    
    if (slideWords.length === 0) {
      matchedSlides.push({ ...slides[i], startTime: 0, endTime: 0, matched: false });
      continue;
    }
    
    // Try to find the best match starting from searchStartIdx
    let bestMatchIdx = -1;
    let bestMatchScore = 0;
    
    // Search window: from current position to some reasonable range ahead
    const searchEnd = Math.min(searchStartIdx + slideWords.length * 3 + 50, transcribedWords.length);
    
    for (let j = searchStartIdx; j < searchEnd; j++) {
      let matchCount = 0;
      let totalChecked = 0;
      
      for (let k = 0; k < slideWords.length && (j + k) < transcribedWords.length; k++) {
        totalChecked++;
        if (slideWords[k] === transcribedWords[j + k]) {
          matchCount++;
        } else if (transcribedWords[j + k] && 
                   (slideWords[k].includes(transcribedWords[j + k]) || 
                    transcribedWords[j + k].includes(slideWords[k]))) {
          matchCount += 0.5; // Partial match
        }
      }
      
      const score = totalChecked > 0 ? matchCount / slideWords.length : 0;
      if (score > bestMatchScore && score > 0.3) {
        bestMatchScore = score;
        bestMatchIdx = j;
      }
    }
    
    if (bestMatchIdx >= 0) {
      const startTime = words[bestMatchIdx]?.start || 0;
      const endIdx = Math.min(bestMatchIdx + slideWords.length - 1, words.length - 1);
      const endTime = words[endIdx]?.end || startTime + 2;
      
      matchedSlides.push({ ...slides[i], startTime, endTime, matched: true });
      searchStartIdx = bestMatchIdx + Math.max(1, Math.floor(slideWords.length * 0.5));
    } else {
      // Fallback: interpolate based on position
      const ratio = i / slides.length;
      const startTime = ratio * totalDuration;
      const nextRatio = (i + 1) / slides.length;
      const endTime = nextRatio * totalDuration;
      
      matchedSlides.push({ ...slides[i], startTime, endTime, matched: false });
    }
  }
  
  // Fix timing: ensure slides don't overlap and fill gaps
  for (let i = 0; i < matchedSlides.length - 1; i++) {
    if (matchedSlides[i + 1].startTime <= matchedSlides[i].startTime) {
      matchedSlides[i + 1].startTime = matchedSlides[i].endTime;
    }
    // Extend current slide to next slide's start
    matchedSlides[i].endTime = matchedSlides[i + 1].startTime;
  }
  
  // Last slide extends to end of audio
  if (matchedSlides.length > 0) {
    matchedSlides[matchedSlides.length - 1].endTime = totalDuration;
  }
  
  return matchedSlides;
}

// ============================================================
// CANVAS RENDERING
// ============================================================

function renderSlideToCanvas(ctx, slide, width, height) {
  const bg = getSlideBackground(slide.index, slide.total);
  
  // Background
  if (bg.type === "gradient") {
    // Parse gradient - simplified, just use white
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    
    // Add subtle gradient overlay
    const grad = ctx.createLinearGradient(0, 0, width, height);
    if (bg.value.includes("f5f7fa")) {
      grad.addColorStop(0, "rgba(245,247,250,0.5)");
      grad.addColorStop(1, "rgba(228,232,236,0.5)");
    } else if (bg.value.includes("fff9e6")) {
      grad.addColorStop(0, "rgba(255,249,230,0.5)");
      grad.addColorStop(1, "rgba(255,243,204,0.5)");
    } else if (bg.value.includes("e8f4fd")) {
      grad.addColorStop(0, "rgba(232,244,253,0.5)");
      grad.addColorStop(1, "rgba(209,233,246,0.5)");
    } else {
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(1, "rgba(240,240,240,0.3)");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = bg.value;
    ctx.fillRect(0, 0, width, height);
  }
  
  // Subtle border/frame on some slides
  if (slide.index % 12 === 6) {
    ctx.strokeStyle = "rgba(200, 0, 0, 0.1)";
    ctx.lineWidth = 4;
    ctx.strokeRect(40, 40, width - 80, height - 80);
  }
  
  // Emoji decoration
  const emoji = getSlideEmoji(slide.index, slide.total);
  if (emoji) {
    ctx.font = `${Math.floor(height * 0.15)}px sans-serif`;
    ctx.globalAlpha = 0.08;
    ctx.fillText(emoji, width * 0.75, height * 0.25);
    ctx.globalAlpha = 1;
  }
  
  // Parse and render text
  const tokens = slide.tokens || parseSlideText(slide.rawText);
  
  // Calculate font size based on text length
  const textLength = slide.rawText.replace(/[*_]/g, "").length;
  let baseFontSize;
  if (textLength < 20) baseFontSize = Math.floor(height * 0.08);
  else if (textLength < 50) baseFontSize = Math.floor(height * 0.06);
  else if (textLength < 100) baseFontSize = Math.floor(height * 0.045);
  else baseFontSize = Math.floor(height * 0.035);
  
  // Render tokens as flowing text centered on canvas
  const padding = width * 0.1;
  const maxWidth = width - padding * 2;
  
  // Build lines
  const lines = [];
  let currentLine = [];
  let currentLineWidth = 0;
  
  for (const token of tokens) {
    const weight = token.style?.fontWeight === "bold" ? "700" : "400";
    const italic = token.style?.fontStyle === "italic" ? "italic " : "";
    ctx.font = `${italic}${weight} ${baseFontSize}px "Open Sans", sans-serif`;
    
    const tokenWidth = ctx.measureText(token.text).width;
    
    if (currentLineWidth + tokenWidth > maxWidth && currentLine.length > 0) {
      lines.push([...currentLine]);
      currentLine = [token];
      currentLineWidth = tokenWidth;
    } else {
      currentLine.push(token);
      currentLineWidth += tokenWidth;
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);
  
  // Calculate total text height
  const lineHeight = baseFontSize * 1.5;
  const totalTextHeight = lines.length * lineHeight;
  let startY = (height - totalTextHeight) / 2 + baseFontSize;
  
  // Draw each line centered
  for (const line of lines) {
    // Calculate line width for centering
    let lineWidth = 0;
    for (const token of line) {
      const weight = token.style?.fontWeight === "bold" ? "700" : "400";
      const italic = token.style?.fontStyle === "italic" ? "italic " : "";
      ctx.font = `${italic}${weight} ${baseFontSize}px "Open Sans", sans-serif`;
      lineWidth += ctx.measureText(token.text).width;
    }
    
    let x = (width - lineWidth) / 2;
    
    for (const token of line) {
      const weight = token.style?.fontWeight === "bold" ? "700" : "400";
      const italic = token.style?.fontStyle === "italic" ? "italic " : "";
      ctx.font = `${italic}${weight} ${baseFontSize}px "Open Sans", sans-serif`;
      
      // Underline
      if (token.style?.textDecoration === "underline") {
        const w = ctx.measureText(token.text).width;
        ctx.fillStyle = token.style?.color || "#1a1a1a";
        ctx.fillRect(x, startY + 4, w, 2);
      }
      
      ctx.fillStyle = token.style?.color || "#1a1a1a";
      ctx.fillText(token.text, x, startY);
      x += ctx.measureText(token.text).width;
    }
    
    startY += lineHeight;
  }
}

// ============================================================
// VIDEO EXPORT
// ============================================================

async function exportVideo(slides, audioFile, width, height, onProgress) {
  return new Promise(async (resolve, reject) => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      
      // Create audio element to get duration
      const audioUrl = URL.createObjectURL(audioFile);
      const audio = new Audio(audioUrl);
      
      await new Promise((res) => {
        audio.addEventListener("loadedmetadata", res);
        audio.load();
      });
      
      const duration = audio.duration;
      
      // Use MediaRecorder with canvas stream
      const stream = canvas.captureStream(30); // 30 fps
      
      // Add audio track
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaElementSource(audio);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      source.connect(audioCtx.destination);
      
      dest.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp9,opus",
        videoBitsPerSecond: 5000000,
      });
      
      const chunks = [];
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        URL.revokeObjectURL(audioUrl);
        resolve(blob);
      };
      
      // Start recording
      mediaRecorder.start(100);
      audio.currentTime = 0;
      audio.play();
      
      // Render loop
      let currentSlideIdx = 0;
      const renderFrame = () => {
        const currentTime = audio.currentTime;
        const progress = Math.min(100, Math.floor((currentTime / duration) * 100));
        onProgress(`Exportando: ${progress}% (${width}x${height})`);
        
        // Find current slide
        while (currentSlideIdx < slides.length - 1 && 
               currentTime >= slides[currentSlideIdx + 1].startTime) {
          currentSlideIdx++;
        }
        
        // Render current slide
        if (slides[currentSlideIdx]) {
          renderSlideToCanvas(ctx, slides[currentSlideIdx], width, height);
        }
        
        if (!audio.ended && !audio.paused) {
          requestAnimationFrame(renderFrame);
        } else {
          // Ensure we capture the last frame
          setTimeout(() => {
            mediaRecorder.stop();
            audioCtx.close();
          }, 500);
        }
      };
      
      renderFrame();
      
    } catch (err) {
      reject(err);
    }
  });
}

// ============================================================
// MAIN APP COMPONENT
// ============================================================

const STEPS = ["upload", "processing", "preview", "export"];

export default function UglyVSLGenerator() {
  // State
  const [step, setStep] = useState("upload");
  const [apiKey, setApiKey] = useState("");
  const [audioFile, setAudioFile] = useState(null);
  const [scriptText, setScriptText] = useState("");
  const [slides, setSlides] = useState([]);
  const [matchedSlides, setMatchedSlides] = useState([]);
  const [progressMsg, setProgressMsg] = useState("");
  const [error, setError] = useState("");
  const [currentPreviewSlide, setCurrentPreviewSlide] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [exportProgress, setExportProgress] = useState("");
  const [exportedBlobs, setExportedBlobs] = useState({});
  const [isExporting, setIsExporting] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  
  const audioRef = useRef(null);
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const fontLoadedRef = useRef(false);
  
  // Load Open Sans font
  useEffect(() => {
    const link = document.createElement("link");
    link.href = FONT_URL;
    link.rel = "stylesheet";
    document.head.appendChild(link);
    
    // Wait for font to load
    document.fonts.ready.then(() => {
      fontLoadedRef.current = true;
    });
  }, []);
  
  // Parse script into slides
  const parseScript = useCallback((text) => {
    const lines = text.split("\n").filter(l => l.trim().length > 0);
    return lines.map((line, i) => ({
      index: i,
      total: lines.length,
      rawText: line.trim(),
      tokens: parseSlideText(line.trim()),
    }));
  }, []);
  
  // Handle process button
  const handleProcess = async () => {
    if (!apiKey || !audioFile || !scriptText.trim()) {
      setError("Necesitás completar los 3 campos: API key, audio y guión.");
      return;
    }
    
    setError("");
    setStep("processing");
    
    try {
      // Parse slides
      const parsedSlides = parseScript(scriptText);
      setSlides(parsedSlides);
      setProgressMsg(`${parsedSlides.length} diapositivas detectadas. Transcribiendo audio...`);
      
      // Transcribe
      const transcription = await transcribeAudio(audioFile, apiKey, setProgressMsg);
      setProgressMsg("Sincronizando slides con audio...");
      
      // Match
      const matched = matchSlidesToTranscription(parsedSlides, transcription);
      setMatchedSlides(matched);
      
      const matchedCount = matched.filter(s => s.matched).length;
      setProgressMsg(`¡Listo! ${matchedCount}/${matched.length} slides sincronizadas correctamente.`);
      
      // Move to preview
      setTimeout(() => setStep("preview"), 1500);
      
    } catch (err) {
      setError(`Error: ${err.message}`);
      setStep("upload");
    }
  };
  
  // Preview playback
  const renderCurrentSlide = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || matchedSlides.length === 0) return;
    
    const ctx = canvas.getContext("2d");
    const slide = matchedSlides[currentPreviewSlide];
    if (slide) {
      renderSlideToCanvas(ctx, slide, canvas.width, canvas.height);
    }
  }, [matchedSlides, currentPreviewSlide]);
  
  useEffect(() => {
    renderCurrentSlide();
  }, [renderCurrentSlide]);
  
  const handlePlayPause = () => {
    const audio = audioRef.current;
    if (!audio) return;
    
    if (isPlaying) {
      audio.pause();
      cancelAnimationFrame(animFrameRef.current);
      setIsPlaying(false);
    } else {
      audio.play();
      setIsPlaying(true);
      
      const tick = () => {
        const t = audio.currentTime;
        // Find current slide
        let idx = 0;
        for (let i = 0; i < matchedSlides.length; i++) {
          if (t >= matchedSlides[i].startTime) idx = i;
          else break;
        }
        setCurrentPreviewSlide(idx);
        if (!audio.paused && !audio.ended) {
          animFrameRef.current = requestAnimationFrame(tick);
        } else {
          setIsPlaying(false);
        }
      };
      tick();
    }
  };
  
  const handleExport = async (w, h, label) => {
    setIsExporting(true);
    setExportProgress(`Iniciando export ${label}...`);
    
    try {
      const blob = await exportVideo(matchedSlides, audioFile, w, h, setExportProgress);
      setExportedBlobs(prev => ({ ...prev, [label]: blob }));
      setExportProgress(`${label} exportado!`);
    } catch (err) {
      setError(`Error exportando: ${err.message}`);
    }
    
    setIsExporting(false);
  };
  
  const downloadBlob = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };
  
  // Format time
  const fmt = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  // ============================================================
  // RENDER
  // ============================================================
  
  return (
    <div style={{
      minHeight: "100vh",
      background: "#0a0a0a",
      color: "#e0e0e0",
      fontFamily: "'Open Sans', sans-serif",
      padding: "0",
    }}>
      {/* Header */}
      <div style={{
        background: "linear-gradient(180deg, #1a1a1a 0%, #0a0a0a 100%)",
        borderBottom: "1px solid #222",
        padding: "20px 32px",
        display: "flex",
        alignItems: "center",
        gap: "16px",
      }}>
        <div style={{
          width: "40px",
          height: "40px",
          background: "#cc0000",
          borderRadius: "8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "20px",
          fontWeight: "800",
          color: "white",
        }}>V</div>
        <div>
          <h1 style={{ margin: 0, fontSize: "20px", fontWeight: "700", color: "#fff", letterSpacing: "-0.5px" }}>
            Ugly VSL Generator
          </h1>
          <p style={{ margin: 0, fontSize: "12px", color: "#666", marginTop: "2px" }}>
            Audio + Guión → Video sincronizado en minutos
          </p>
        </div>
        
        {/* Step indicator */}
        <div style={{ marginLeft: "auto", display: "flex", gap: "8px", alignItems: "center" }}>
          {STEPS.map((s, i) => (
            <div key={s} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                background: step === s ? "#cc0000" : STEPS.indexOf(step) > i ? "#333" : "#1a1a1a",
                border: step === s ? "2px solid #ff3333" : "2px solid #333",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "11px",
                fontWeight: "700",
                color: step === s ? "#fff" : "#666",
                transition: "all 0.3s",
              }}>
                {STEPS.indexOf(step) > i ? "✓" : i + 1}
              </div>
              {i < STEPS.length - 1 && (
                <div style={{ width: "24px", height: "1px", background: "#333" }} />
              )}
            </div>
          ))}
        </div>
      </div>
      
      <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "32px 24px" }}>
        
        {/* ERROR */}
        {error && (
          <div style={{
            background: "rgba(204,0,0,0.1)",
            border: "1px solid #cc0000",
            borderRadius: "8px",
            padding: "12px 16px",
            marginBottom: "24px",
            color: "#ff6666",
            fontSize: "14px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}>
            <span style={{ fontSize: "18px" }}>⚠️</span>
            {error}
            <button onClick={() => setError("")} style={{
              marginLeft: "auto", background: "none", border: "none", color: "#ff6666", 
              cursor: "pointer", fontSize: "16px",
            }}>×</button>
          </div>
        )}
        
        {/* ======================== STEP: UPLOAD ======================== */}
        {step === "upload" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            
            {/* API Key */}
            <div style={{
              background: "#111",
              border: "1px solid #222",
              borderRadius: "12px",
              padding: "20px",
            }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", color: "#999", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>
                🔑 OpenAI API Key
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  type={showApiKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-..."
                  style={{
                    flex: 1,
                    background: "#0a0a0a",
                    border: "1px solid #333",
                    borderRadius: "8px",
                    padding: "10px 14px",
                    color: "#fff",
                    fontSize: "14px",
                    fontFamily: "monospace",
                    outline: "none",
                  }}
                />
                <button
                  onClick={() => setShowApiKey(!showApiKey)}
                  style={{
                    background: "#1a1a1a",
                    border: "1px solid #333",
                    borderRadius: "8px",
                    padding: "10px 14px",
                    color: "#999",
                    cursor: "pointer",
                    fontSize: "13px",
                  }}
                >
                  {showApiKey ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              <p style={{ margin: "8px 0 0", fontSize: "11px", color: "#555" }}>
                Tu key se usa directamente desde el browser. No se almacena en ningún servidor.
              </p>
            </div>
            
            {/* Audio Upload */}
            <div style={{
              background: "#111",
              border: `1px solid ${audioFile ? "#2a5a2a" : "#222"}`,
              borderRadius: "12px",
              padding: "20px",
            }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", color: "#999", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>
                🎙️ Audio MP3
              </label>
              <input
                type="file"
                accept=".mp3,audio/mpeg"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                style={{ color: "#999", fontSize: "14px" }}
              />
              {audioFile && (
                <p style={{ margin: "8px 0 0", fontSize: "13px", color: "#4a9" }}>
                  ✅ {audioFile.name} ({(audioFile.size / (1024 * 1024)).toFixed(1)} MB)
                </p>
              )}
            </div>
            
            {/* Script */}
            <div style={{
              background: "#111",
              border: "1px solid #222",
              borderRadius: "12px",
              padding: "20px",
            }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "700", color: "#999", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>
                📝 Guión (1 línea = 1 diapositiva)
              </label>
              <textarea
                value={scriptText}
                onChange={(e) => setScriptText(e.target.value)}
                placeholder={`¿Querés *ganar más dinero*?\nEntonces escuchá esto...\nPorque lo que te voy a contar va a **cambiar tu vida**\nEste _sistema secreto_ genera __resultados reales__`}
                rows={14}
                style={{
                  width: "100%",
                  background: "#0a0a0a",
                  border: "1px solid #333",
                  borderRadius: "8px",
                  padding: "14px",
                  color: "#ddd",
                  fontSize: "14px",
                  fontFamily: "'Open Sans', sans-serif",
                  lineHeight: "1.8",
                  resize: "vertical",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "8px" }}>
                <p style={{ margin: 0, fontSize: "11px", color: "#555" }}>
                  Formato: <code style={{ color: "#999" }}>*rojo*</code> · <code style={{ color: "#999" }}>**negrita**</code> · <code style={{ color: "#999" }}>_itálica_</code> · <code style={{ color: "#999" }}>__subrayado__</code> · <code style={{ color: "#999" }}>***rojo+negrita***</code>
                </p>
                <p style={{ margin: 0, fontSize: "13px", color: "#666" }}>
                  {scriptText.split("\n").filter(l => l.trim()).length} slides
                </p>
              </div>
            </div>
            
            {/* Process Button */}
            <button
              onClick={handleProcess}
              disabled={!apiKey || !audioFile || !scriptText.trim()}
              style={{
                background: (!apiKey || !audioFile || !scriptText.trim()) ? "#333" : "#cc0000",
                color: (!apiKey || !audioFile || !scriptText.trim()) ? "#666" : "#fff",
                border: "none",
                borderRadius: "12px",
                padding: "16px 32px",
                fontSize: "16px",
                fontWeight: "700",
                cursor: (!apiKey || !audioFile || !scriptText.trim()) ? "not-allowed" : "pointer",
                transition: "all 0.2s",
                letterSpacing: "0.5px",
              }}
            >
              🚀 Generar VSL
            </button>
          </div>
        )}
        
        {/* ======================== STEP: PROCESSING ======================== */}
        {step === "processing" && (
          <div style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "400px",
            gap: "24px",
          }}>
            <div style={{
              width: "64px",
              height: "64px",
              border: "4px solid #222",
              borderTopColor: "#cc0000",
              borderRadius: "50%",
              animation: "spin 1s linear infinite",
            }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <p style={{ fontSize: "16px", color: "#ccc", textAlign: "center", maxWidth: "500px" }}>
              {progressMsg}
            </p>
          </div>
        )}
        
        {/* ======================== STEP: PREVIEW ======================== */}
        {step === "preview" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            
            {/* Canvas Preview */}
            <div style={{
              background: "#111",
              border: "1px solid #222",
              borderRadius: "12px",
              padding: "20px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
            }}>
              <canvas
                ref={canvasRef}
                width={960}
                height={540}
                style={{
                  width: "100%",
                  maxWidth: "960px",
                  borderRadius: "8px",
                  border: "1px solid #333",
                }}
              />
              
              {/* Audio element */}
              {audioFile && (
                <audio
                  ref={audioRef}
                  src={URL.createObjectURL(audioFile)}
                  onEnded={() => setIsPlaying(false)}
                />
              )}
              
              {/* Controls */}
              <div style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                marginTop: "16px",
                width: "100%",
                maxWidth: "960px",
              }}>
                <button
                  onClick={handlePlayPause}
                  style={{
                    background: "#cc0000",
                    border: "none",
                    borderRadius: "50%",
                    width: "44px",
                    height: "44px",
                    color: "#fff",
                    fontSize: "18px",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {isPlaying ? "⏸" : "▶️"}
                </button>
                
                <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
                  <input
                    type="range"
                    min={0}
                    max={matchedSlides.length - 1}
                    value={currentPreviewSlide}
                    onChange={(e) => {
                      const idx = parseInt(e.target.value);
                      setCurrentPreviewSlide(idx);
                      if (audioRef.current) {
                        audioRef.current.currentTime = matchedSlides[idx].startTime;
                      }
                    }}
                    style={{ width: "100%", accentColor: "#cc0000" }}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#666" }}>
                    <span>Slide {currentPreviewSlide + 1} / {matchedSlides.length}</span>
                    <span>
                      {matchedSlides[currentPreviewSlide] && fmt(matchedSlides[currentPreviewSlide].startTime)}
                      {" → "}
                      {matchedSlides[currentPreviewSlide] && fmt(matchedSlides[currentPreviewSlide].endTime)}
                    </span>
                    <span style={{ color: matchedSlides[currentPreviewSlide]?.matched ? "#4a9" : "#a94" }}>
                      {matchedSlides[currentPreviewSlide]?.matched ? "✅ matched" : "⚠️ interpolated"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            
            {/* Slide list */}
            <div style={{
              background: "#111",
              border: "1px solid #222",
              borderRadius: "12px",
              padding: "16px",
              maxHeight: "300px",
              overflowY: "auto",
            }}>
              <p style={{ margin: "0 0 12px", fontSize: "13px", fontWeight: "700", color: "#999", textTransform: "uppercase", letterSpacing: "1px" }}>
                Timeline de slides
              </p>
              {matchedSlides.map((slide, i) => (
                <div
                  key={i}
                  onClick={() => {
                    setCurrentPreviewSlide(i);
                    if (audioRef.current) audioRef.current.currentTime = slide.startTime;
                  }}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "6px",
                    marginBottom: "4px",
                    background: i === currentPreviewSlide ? "rgba(204,0,0,0.15)" : "transparent",
                    border: i === currentPreviewSlide ? "1px solid rgba(204,0,0,0.3)" : "1px solid transparent",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    fontSize: "13px",
                    transition: "all 0.15s",
                  }}
                >
                  <span style={{ color: "#555", fontFamily: "monospace", fontSize: "11px", minWidth: "30px" }}>
                    {String(i + 1).padStart(3, "0")}
                  </span>
                  <span style={{ color: "#666", fontFamily: "monospace", fontSize: "11px", minWidth: "50px" }}>
                    {fmt(slide.startTime)}
                  </span>
                  <span style={{
                    color: slide.matched ? "#ccc" : "#a94",
                    flex: 1,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}>
                    {slide.rawText.replace(/[*_]/g, "")}
                  </span>
                  <span style={{ fontSize: "10px", color: slide.matched ? "#4a9" : "#a94" }}>
                    {slide.matched ? "✓" : "~"}
                  </span>
                </div>
              ))}
            </div>
            
            {/* Export section */}
            <div style={{
              background: "#111",
              border: "1px solid #222",
              borderRadius: "12px",
              padding: "20px",
            }}>
              <p style={{ margin: "0 0 16px", fontSize: "13px", fontWeight: "700", color: "#999", textTransform: "uppercase", letterSpacing: "1px" }}>
                Exportar Video
              </p>
              
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <button
                  onClick={() => handleExport(1920, 1080, "1920x1080")}
                  disabled={isExporting}
                  style={{
                    background: isExporting ? "#333" : "#1a1a1a",
                    border: "1px solid #444",
                    borderRadius: "8px",
                    padding: "12px 20px",
                    color: isExporting ? "#666" : "#fff",
                    cursor: isExporting ? "not-allowed" : "pointer",
                    fontSize: "14px",
                    fontWeight: "600",
                  }}
                >
                  📐 Export 1920×1080 (Horizontal)
                </button>
                
                <button
                  onClick={() => handleExport(1080, 1440, "1080x1440")}
                  disabled={isExporting}
                  style={{
                    background: isExporting ? "#333" : "#1a1a1a",
                    border: "1px solid #444",
                    borderRadius: "8px",
                    padding: "12px 20px",
                    color: isExporting ? "#666" : "#fff",
                    cursor: isExporting ? "not-allowed" : "pointer",
                    fontSize: "14px",
                    fontWeight: "600",
                  }}
                >
                  📱 Export 1080×1440 (Vertical)
                </button>
              </div>
              
              {exportProgress && (
                <p style={{ margin: "12px 0 0", fontSize: "13px", color: "#ccc" }}>
                  {exportProgress}
                </p>
              )}
              
              {/* Download buttons */}
              <div style={{ display: "flex", gap: "12px", marginTop: "12px", flexWrap: "wrap" }}>
                {Object.entries(exportedBlobs).map(([label, blob]) => (
                  <button
                    key={label}
                    onClick={() => downloadBlob(blob, `ugly-vsl-${label}.webm`)}
                    style={{
                      background: "#cc0000",
                      border: "none",
                      borderRadius: "8px",
                      padding: "12px 20px",
                      color: "#fff",
                      cursor: "pointer",
                      fontSize: "14px",
                      fontWeight: "700",
                    }}
                  >
                    ⬇️ Descargar {label} ({(blob.size / (1024 * 1024)).toFixed(1)} MB)
                  </button>
                ))}
              </div>
            </div>
            
            {/* Back button */}
            <button
              onClick={() => { setStep("upload"); setMatchedSlides([]); }}
              style={{
                background: "none",
                border: "1px solid #333",
                borderRadius: "8px",
                padding: "10px 20px",
                color: "#666",
                cursor: "pointer",
                fontSize: "13px",
                alignSelf: "flex-start",
              }}
            >
              ← Volver a editar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
