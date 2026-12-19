
(() => {
  "use strict";

  const API_BASE_URL = "https://ava-voice-api.ryysymhmd580.workers.dev";
  const $ = (id) => document.getElementById(id);

  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(t => {
        const active = t === tab;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      });
      $("speech-panel").hidden = tab.dataset.panel !== "speech-panel";
      $("read-panel").hidden = tab.dataset.panel !== "read-panel";
    });
  });

  let selectedFile = null;
  let recorder = null;
  let recordedChunks = [];
  let busy = false;

  function status(message) {
    $("record-status").textContent = message;
  }

  function setBusy(value) {
    busy = value;
    $("transcribe-file").disabled = value || !selectedFile;
    $("record-button").disabled =
      value || (recorder && recorder.state === "recording");
  }

  async function sendAudio(blob, filename) {
    if (blob.size > 8 * 1024 * 1024) {
      status("حجم فایل بیشتر از ۸ مگابایت است.");
      return;
    }

    const form = new FormData();
    form.append("audio", blob, filename || "recording.webm");
    form.append("language", $("speech-language").value);

    setBusy(true);
    status("صدا در حال تبدیل به متن است...");

    try {
      const response = await fetch(API_BASE_URL + "/api/transcribe", {
        method: "POST",
        body: form
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `خطای سرور (${response.status})`);
      }

      $("speech-result").value = data.text || "";
      status(data.text
        ? "تبدیل انجام شد. متن را بازبینی کن."
        : "متنی از صدا تشخیص داده نشد.");

    } catch (error) {
      status("تبدیل انجام نشد: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  $("audio-file").addEventListener("change", event => {
    selectedFile = event.target.files?.[0] || null;

    $("file-name").textContent = selectedFile
      ? `${selectedFile.name} — ${(selectedFile.size / 1024 / 1024).toFixed(2)} MB`
      : "";

    $("transcribe-file").disabled = !selectedFile || busy;
  });

  $("transcribe-file").addEventListener("click", () => {
    if (selectedFile) {
      sendAudio(selectedFile, selectedFile.name);
    }
  });

  $("record-button").addEventListener("click", async () => {
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      $("record-label").textContent = "در حال آماده‌سازی...";
      status("ضبط تمام شد؛ فایل برای تبدیل ارسال می‌شود.");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      status("ضبط صدا در این مرورگر پشتیبانی نمی‌شود.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const mime = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus"
      ].find(type => MediaRecorder.isTypeSupported(type));

      recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);

      recordedChunks = [];

      recorder.ondataavailable = event => {
        if (event.data.size) recordedChunks.push(event.data);
      };

      recorder.onerror = () => status("هنگام ضبط خطایی رخ داد.");

      recorder.onstop = async () => {
        const blob = new Blob(recordedChunks, {
          type: recorder.mimeType || "audio/webm"
        });

        stream.getTracks().forEach(track => track.stop());

        $("record-label").textContent = "شروع ضبط";
        $("record-button").classList.remove("recording");

        await sendAudio(blob, "microphone-recording.webm");
      };

      recorder.start();

      $("record-label").textContent = "پایان ضبط";
      $("record-button").classList.add("recording");

      status("در حال ضبط... پس از پایان صحبت، دکمه را دوباره بزن.");

    } catch (error) {
      status(error.name === "NotAllowedError"
        ? "اجازه میکروفون داده نشد."
        : "دسترسی به میکروفون ممکن نیست: " + error.message);
    }
  });

  $("copy-speech").addEventListener("click", async () => {
    const value = $("speech-result").value;

    if (!value.trim()) {
      status("هنوز متنی برای کپی وجود ندارد.");
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      status("متن کپی شد.");
    } catch {
      $("speech-result").select();
      status("متن انتخاب شد؛ گزینه کپی را بزن.");
    }
  });

  // صدای انگلیسی مرورگر
  let voices = [];

  function loadVoices() {
    if (!("speechSynthesis" in window)) return;

    const previous = $("voice-select").value;
    voices = speechSynthesis.getVoices();

    $("voice-select").innerHTML =
      '<option value="">صدای پیش‌فرض دستگاه</option>';

    voices.forEach((voice, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `${voice.name} (${voice.lang})`;
      $("voice-select").appendChild(option);
    });

    if (previous && voices[Number(previous)]) {
      $("voice-select").value = previous;
    }
  }

  if ("speechSynthesis" in window) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }

  // پخش صدای فارسی Cilla
  let currentAudio = null;
  let currentAudioUrl = null;
  let playbackId = 0;

  function clearAudio() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.src = "";
      currentAudio = null;
    }

    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }
  }

  async function playPersian(text) {
    const thisPlayback = ++playbackId;

    if ("speechSynthesis" in window) {
      speechSynthesis.cancel();
    }

    clearAudio();

    $("read-status").textContent = "در حال ساخت صدای فارسی...";

    try {
      const response = await fetch(API_BASE_URL + "/api/tts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text: text,
          voice_id: "parisa"
        })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `خطای سرور (${response.status})`);
      }

      const blob = await response.blob();

      if (thisPlayback !== playbackId) return;

      currentAudioUrl = URL.createObjectURL(blob);
      currentAudio = new Audio(currentAudioUrl);

      currentAudio.onended = () => {
        if (thisPlayback === playbackId) {
          $("read-status").textContent = "پخش تمام شد.";
          clearAudio();
        }
      };

      currentAudio.onerror = () => {
        if (thisPlayback === playbackId) {
          $("read-status").textContent = "خطا در پخش صدای فارسی.";
          clearAudio();
        }
      };

      await currentAudio.play();

      if (thisPlayback === playbackId) {
        $("read-status").textContent = "در حال پخش صدای فارسی...";
      }

    } catch (error) {
      if (thisPlayback === playbackId) {
        $("read-status").textContent = "خطا: " + error.message;
      }
    }
  }

  // دکمه خواندن متن
  $("speak-button").addEventListener("click", () => {
    const value = $("read-text").value.trim();

    if (!value) {
      $("read-status").textContent = "اول متن را وارد کن.";
      return;
    }

    const language = $("read-language").value;

    // فارسی با Cilla
    if (language.startsWith("fa")) {
      playPersian(value);
      return;
    }

    // انگلیسی با صدای خود مرورگر
    playbackId++;
    clearAudio();

    if (!("speechSynthesis" in window)) {
      $("read-status").textContent = "خواندن متن در این مرورگر پشتیبانی نمی‌شود.";
      return;
    }

    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = language;

    const index = $("voice-select").value;

    if (index !== "" && voices[Number(index)]) {
      utterance.voice = voices[Number(index)];
    }

    utterance.onstart = () => {
      $("read-status").textContent = "در حال پخش صدا...";
    };

    utterance.onend = () => {
      $("read-status").textContent = "پخش تمام شد.";
    };

    utterance.onerror = () => {
      $("read-status").textContent = "پخش صدا با خطا روبه‌رو شد.";
    };

    speechSynthesis.speak(utterance);
  });

  // توقف موقت
  $("pause-button").addEventListener("click", () => {
    if (currentAudio && !currentAudio.paused) {
      currentAudio.pause();
      $("read-status").textContent = "پخش موقتاً متوقف شد.";
    } else if ("speechSynthesis" in window && speechSynthesis.speaking) {
      speechSynthesis.pause();
      $("read-status").textContent = "پخش موقتاً متوقف شد.";
    }
  });

  // توقف کامل
  $("stop-button").addEventListener("click", () => {
    playbackId++;

    if ("speechSynthesis" in window) {
      speechSynthesis.cancel();
    }

    clearAudio();

    $("read-status").textContent = "پخش متوقف شد.";
  });

})();
