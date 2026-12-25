"use client";

class UltronAudioController {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private speaking = false;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private animRaf = 0;

  stop() {
    this.speaking = false;
    cancelAnimationFrame(this.animRaf);
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  isSpeaking() {
    return this.speaking;
  }

  async speak(params: {
    text: string;
    voiceId?: string;
    lang?: string;
    provider?: "auto" | "elevenlabs" | "browser";
    onStart?: () => void;
    onLevel?: (level: number) => void;
    onEnd?: () => void;
  }): Promise<"elevenlabs" | "browser" | "error"> {
    this.stop();
    const { text, voiceId, lang = "en-IN", provider = "auto", onStart, onLevel, onEnd } = params;
    if (!text.trim()) {
      onEnd?.();
      return "browser";
    }

    if (provider !== "browser") {
      try {
        const res = await fetch("/api/voice/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voiceId }),
        });
        if (res.ok && res.headers.get("content-type")?.includes("audio")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          this.objectUrl = url;
          const audio = new Audio(url);
          audio.crossOrigin = "anonymous";
          this.audio = audio;
          this.speaking = true;

          // Connect Web Audio analyser for live waveform reactivity
          if (onLevel && typeof window !== "undefined" && "AudioContext" in window) {
            try {
              this.audioCtx = this.audioCtx || new AudioContext();
              const src = this.audioCtx.createMediaElementSource(audio);
              this.analyser = this.audioCtx.createAnalyser();
              this.analyser.fftSize = 64;
              src.connect(this.analyser);
              this.analyser.connect(this.audioCtx.destination);
              const bins = new Uint8Array(this.analyser.frequencyBinCount);
              const tick = () => {
                if (!this.speaking || !this.analyser) return;
                this.analyser.getByteFrequencyData(bins);
                const avg = bins.reduce((a, b) => a + b, 0) / bins.length;
                onLevel(Math.min(1, avg / 140));
                this.animRaf = requestAnimationFrame(tick);
              };
              tick();
            } catch {
              // Fallback without analyser
            }
          }

          onStart?.();
          await new Promise<void>((resolve) => {
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            audio.play().catch(() => resolve());
          });
          this.stop();
          onLevel?.(0);
          onEnd?.();
          return "elevenlabs";
        }
      } catch {
        // Fall through to browser speech synthesis
      }
    }

    // Compatible browser speech synthesis fallback
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      return new Promise((resolve) => {
        const clean = text
          .replace(/```[\s\S]*?```/g, " code block omitted ")
          .replace(/[#*_`~>]+/g, " ")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .slice(0, 1800);
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = lang === "auto" ? "en-IN" : lang;
        utter.rate = 0.98;
        utter.pitch = 0.88;
        const voices = window.speechSynthesis.getVoices();
        const match =
          voices.find((v) => v.lang.toLowerCase().startsWith(utter.lang.slice(0, 2).toLowerCase())) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("en"));
        if (match) utter.voice = match;

        this.speaking = true;
        onStart?.();
        let fakeTick = 0;
        const timer = setInterval(() => {
          if (!this.speaking) {
            clearInterval(timer);
            return;
          }
          fakeTick += 0.35;
          onLevel?.(0.32 + Math.abs(Math.sin(fakeTick)) * 0.55);
        }, 80);

        utter.onend = () => {
          clearInterval(timer);
          this.speaking = false;
          onLevel?.(0);
          onEnd?.();
          resolve("browser");
        };
        utter.onerror = () => {
          clearInterval(timer);
          this.speaking = false;
          onLevel?.(0);
          onEnd?.();
          resolve("error");
        };
        window.speechSynthesis.speak(utter);
      });
    }

    onEnd?.();
    return "error";
  }
}

export const ultronAudio = new UltronAudioController();
