(() => {
  "use strict";
  // آدرس Worker را پس از انتشار، در مرحله بعد اینجا قرار می‌دهیم.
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

  function status(message) { $("record-status").textContent = message; }
  function setBusy(value) {
    busy = value;
    $("transcribe-file").disabled = value || !selectedFile;
    $("record-button").disabled = value || (recorder && recorder.state === "recording");
  }

  async function sendAudio(blob, filename) {
    if (API_BASE_URL === "PASTE_WORKER_URL_HERE") {
      status("آدرس Worker هنوز در script.js ثبت نشده است. ابتدا Worker را منتشر می‌کنیم.");
      return;
    }
    if (blob.size > 8 * 1024 * 1024) {
      status("حجم فایل بیشتر از ۸ مگابایت است. فایل کوتاه‌تری انتخاب کن.");
      return;
    }
    const form = new FormData();
    form.append("audio", blob, filename || "recording.webm");
    form.append("language", $("speech-language").value);
    setBusy(true);
    status("صدا در حال ارسال و تبدیل به متن است؛ کمی صبر کن...");
    try {
      const response = await fetch(API_BASE_URL.replace(/\/$/, "") + "/api/transcribe", {
        method: "POST",
        body: form
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `خطای سرور (${response.status})`);
      $("speech-result").value = data.text || "";
      status(data.text ? "تبدیل انجام شد. متن را بازبینی کن." : "متنی از صدا تشخیص داده نشد.");
    } catch (error) {
      status("تبدیل انجام نشد: " + (error.message || "خطای ارتباط با سرور"));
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
    if (selectedFile) sendAudio(selectedFile, selectedFile.name);
  });

  $("record-button").addEventListener("click", async () => {
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      $("record-label").textContent = "در حال آماده‌سازی...";
      status("ضبط تمام شد؛ فایل برای تبدیل ارسال می‌شود.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      status("ضبط صدا در این مرورگر پشتیبانی نمی‌شود. مرورگر به‌روز و اتصال HTTPS را امتحان کن.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
        .find(type => MediaRecorder.isTypeSupported(type));
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recordedChunks = [];
      recorder.ondataavailable = event => { if (event.data.size) recordedChunks.push(event.data); };
      recorder.onerror = () => status("هنگام ضبط خطایی رخ داد.");
      recorder.onstop = async () => {
        const blob = new Blob(recordedChunks, { type: recorder.mimeType || "audio/webm" });
        stream.getTracks().forEach(track => track.stop());
        $("record-label").textContent = "شروع ضبط";
        $("record-button").classList.remove("recording");
        $("record-button").disabled = false;
        await sendAudio(blob, "microphone-recording.webm");
      };
      recorder.start();
      $("record-label").textContent = "پایان ضبط";
      $("record-button").classList.add("recording");
      status("در حال ضبط... پس از پایان صحبت، دکمه را دوباره بزن.");
    } catch (error) {
      status(error.name === "NotAllowedError"
        ? "اجازه میکروفون داده نشد. مجوز میکروفون مرورگر را فعال کن."
        : "دسترسی به میکروفون ممکن نیست: " + error.message);
    }
  });

  $("copy-speech").addEventListener("click", async () => {
    const value = $("speech-result").value;
    if (!value.trim()) { status("هنوز متنی برای کپی وجود ندارد."); return; }
    try {
      await navigator.clipboard.writeText(value);
      status("متن کپی شد.");
    } catch {
      $("speech-result").select();
      status("متن انتخاب شد؛ گزینه کپی را بزن.");
    }
  });

  let voices = [];
  function loadVoices() {
    if (!("speechSynthesis" in window)) return;
    const previous = $("voice-select").value;
    voices = speechSynthesis.getVoices();
    $("voice-select").innerHTML = '<option value="">صدای پیش‌فرض دستگاه</option>';
    voices.forEach((voice, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `${voice.name} (${voice.lang})`;
      $("voice-select").appendChild(option);
    });
    if (previous && voices[Number(previous)]) $("voice-select").value = previous;
  }
  if ("speechSynthesis" in window) {
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  } else {
    $("speak-button").disabled = true;
    $("read-status").textContent = "این مرورگر قابلیت خواندن متن را ندارد.";
  }

  $("speak-button").addEventListener("click", () => {
    if (!("speechSynthesis" in window)) return;
    const value = $("read-text").value.trim();
    if (!value) { $("read-status").textContent = "اول متن را وارد کن."; return; }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(value);
    utterance.lang = $("read-language").value;
    const index = $("voice-select").value;
    if (index !== "" && voices[Number(index)]) utterance.voice = voices[Number(index)];
    utterance.onstart = () => $("read-status").textContent = "در حال پخش صدا...";
    utterance.onend = () => $("read-status").textContent = "پخش تمام شد.";
    utterance.onerror = () => $("read-status").textContent = "پخش صدا با خطا روبه‌رو شد.";
    speechSynthesis.speak(utterance);
  });
  $("pause-button").addEventListener("click", () => {
    if ("speechSynthesis" in window && speechSynthesis.speaking) {
      speechSynthesis.pause();
      $("read-status").textContent = "پخش موقتاً متوقف شد.";
    }
  });
  $("stop-button").addEventListener("click", () => {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    $("read-status").textContent = "پخش متوقف شد.";
  });
})();
