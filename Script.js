(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const requiredIds = [
    "speech-panel", "read-panel", "speech-language", "record-button",
    "record-label", "record-status", "speech-result", "audio-file",
    "audio-preview", "file-name", "copy-speech", "read-language",
    "voice-select", "read-text", "speak-button", "pause-button",
    "stop-button", "read-status"
  ];

  const missing = requiredIds.filter((id) => !$(id));
  if (missing.length) {
    console.error("آوا: عناصر لازم در صفحه پیدا نشدند:", missing);
    return;
  }

  // جابه‌جایی بین دو ابزار
  const tabs = Array.from(document.querySelectorAll(".tab"));
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.panel;
      if (target !== "speech-panel" && target !== "read-panel") return;

      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle("active", active);
        item.setAttribute("aria-selected", String(active));
      });

      $("speech-panel").hidden = target !== "speech-panel";
      $("read-panel").hidden = target !== "read-panel";
    });
  });

  // تبدیل گفتار زنده به متن
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recordButton = $("record-button");
  const resultBox = $("speech-result");
  let recognition = null;
  let isRecording = false;
  let recognitionError = "";

  function setRecording(active) {
    isRecording = active;
    recordButton.classList.toggle("recording", active);
    recordButton.setAttribute("aria-pressed", String(active));
    $("record-label").textContent = active ? "پایان ضبط" : "شروع صحبت";
  }

  if (!Recognition) {
    recordButton.disabled = true;
    $("record-status").textContent =
      "مرورگر فعلی از تشخیص گفتار زنده پشتیبانی نمی‌کند. با مرورگر سازگار دیگری امتحان کن.";
  } else {
    try {
      recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        recognitionError = "";
        setRecording(true);
        $("record-status").textContent = "در حال شنیدن... واضح و نزدیک میکروفون صحبت کن.";
      };

      recognition.onresult = (event) => {
        let finalText = resultBox.dataset.finalText || "";
        let interimText = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result && result[0] ? result[0].transcript : "";
          if (result.isFinal) {
            finalText += transcript.trim() + " ";
          } else {
            interimText += transcript;
          }
        }

        resultBox.dataset.finalText = finalText;
        resultBox.value = finalText + interimText;
      };

      recognition.onerror = (event) => {
        const messages = {
          "not-allowed": "اجازه دسترسی به میکروفون داده نشد. مجوز میکروفون مرورگر را بررسی کن.",
          "service-not-allowed": "سرویس تشخیص گفتار اجازه اجرا ندارد.",
          "no-speech": "صدایی تشخیص داده نشد. دوباره صحبت کن.",
          "network": "ارتباط شبکه با سرویس تشخیص گفتار برقرار نشد.",
          "audio-capture": "میکروفون پیدا نشد یا در دسترس نیست.",
          "aborted": "فرایند تشخیص گفتار متوقف شد."
        };
        recognitionError = messages[event.error] || ("خطا در تشخیص گفتار: " + event.error);
        $("record-status").textContent = recognitionError;
      };

      recognition.onend = () => {
        setRecording(false);
        if (recognitionError) {
          $("record-status").textContent = recognitionError;
        } else {
          $("record-status").textContent = "ضبط پایان یافت. متن را بازبینی کن.";
        }
      };
    } catch (error) {
      recognition = null;
      recordButton.disabled = true;
      $("record-status").textContent = "راه‌اندازی تشخیص گفتار در این مرورگر ممکن نشد.";
      console.error("آوا: راه‌اندازی تشخیص گفتار ناموفق بود.", error);
    }
  }

  recordButton.addEventListener("click", () => {
    if (!recognition) return;

    if (isRecording) {
      try {
        recognition.stop();
        $("record-status").textContent = "در حال پایان دادن به ضبط...";
      } catch (error) {
        setRecording(false);
        $("record-status").textContent = "توقف ضبط انجام نشد. صفحه را تازه‌سازی و دوباره امتحان کن.";
        console.error(error);
      }
      return;
    }

    recognition.lang = $("speech-language").value;
    resultBox.dataset.finalText = resultBox.value.trim()
      ? resultBox.value.trim() + " "
      : "";
    recognitionError = "";

    try {
      recognition.start();
      $("record-status").textContent = "در حال آماده‌سازی میکروفون...";
    } catch (error) {
      $("record-status").textContent =
        "شروع ضبط ممکن نشد. اگر همین الان ضبط را متوقف کرده‌ای، چند لحظه صبر کن و دوباره بزن.";
      console.error("آوا: شروع تشخیص گفتار ناموفق بود.", error);
    }
  });

  // انتخاب و پخش فایل صوتی (این بخش فایل را به متن تبدیل نمی‌کند)
  let currentAudioUrl = null;
  $("audio-file").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (file.type && !file.type.startsWith("audio/")) {
      $("file-name").textContent = "این فایل صوتی نیست؛ لطفاً یک فایل صوتی انتخاب کن.";
      event.target.value = "";
      return;
    }

    if (currentAudioUrl) {
      URL.revokeObjectURL(currentAudioUrl);
      currentAudioUrl = null;
    }

    currentAudioUrl = URL.createObjectURL(file);
    $("audio-preview").src = currentAudioUrl;
    $("audio-preview").hidden = false;
    $("file-name").textContent =
      file.name + " — فایل انتخاب شد و آماده پخش است؛ تبدیل آن به متن هنوز فعال نیست.";
  });

  window.addEventListener("beforeunload", () => {
    if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
  });

  // کپی متن تشخیص داده شده
  $("copy-speech").addEventListener("click", async () => {
    const value = resultBox.value;
    if (!value.trim()) {
      $("record-status").textContent = "هنوز متنی برای کپی وجود ندارد.";
      return;
    }

    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(value);
      $("record-status").textContent = "متن کپی شد.";
    } catch (error) {
      resultBox.focus();
      resultBox.select();
      $("record-status").textContent =
        "کپی خودکار در این مرورگر در دسترس نیست؛ متن انتخاب شد، آن را کپی کن.";
    }
  });

  // تبدیل متن به گفتار
  const synthesisSupported =
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function";

  const speakButton = $("speak-button");
  const pauseButton = $("pause-button");
  const stopButton = $("stop-button");
  let voices = [];

  function loadVoices() {
    if (!synthesisSupported) return;

    voices = window.speechSynthesis.getVoices();
    const select = $("voice-select");
    const previous = select.value;

    select.replaceChildren();
    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "صدای پیش‌فرض دستگاه";
    select.appendChild(defaultOption);

    voices.forEach((voice, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = voice.name + " (" + voice.lang + ")";
      select.appendChild(option);
    });

    if (previous !== "" && voices[Number(previous)]) {
      select.value = previous;
    }
  }

  if (synthesisSupported) {
    loadVoices();
    window.speechSynthesis.addEventListener
      ? window.speechSynthesis.addEventListener("voiceschanged", loadVoices)
      : (window.speechSynthesis.onvoiceschanged = loadVoices);
  } else {
    $("read-status").textContent =
      "مرورگر یا دستگاه فعلی قابلیت خواندن متن با صدا را پشتیبانی نمی‌کند.";
    speakButton.disabled = true;
    pauseButton.disabled = true;
    stopButton.disabled = true;
  }

  speakButton.addEventListener("click", () => {
    if (!synthesisSupported) return;

    const text = $("read-text").value.trim();
    if (!text) {
      $("read-status").textContent = "اول متن را وارد کن.";
      return;
    }

    try {
      const synthesis = window.speechSynthesis;
      synthesis.cancel();

      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = $("read-language").value;

      const voiceValue = $("voice-select").value;
      const voiceIndex = voiceValue === "" ? -1 : Number(voiceValue);
      if (Number.isInteger(voiceIndex) && voiceIndex >= 0 && voices[voiceIndex]) {
        utterance.voice = voices[voiceIndex];
      }

      utterance.onstart = () => {
        $("read-status").textContent = "در حال پخش صدا...";
      };
      utterance.onend = () => {
        $("read-status").textContent = "پخش تمام شد.";
      };
      utterance.onerror = (event) => {
        $("read-status").textContent =
          event.error === "canceled" || event.error === "interrupted"
            ? "پخش متوقف شد."
            : "پخش صدا با خطا روبه‌رو شد. صدای دیگری انتخاب یا دوباره امتحان کن.";
      };

      synthesis.speak(utterance);
      $("read-status").textContent = "درخواست پخش ثبت شد...";
    } catch (error) {
      $("read-status").textContent = "شروع پخش صدا ممکن نشد.";
      console.error("آوا: پخش متن ناموفق بود.", error);
    }
  });

  pauseButton.addEventListener("click", () => {
    if (!synthesisSupported) return;

    const synthesis = window.speechSynthesis;
    if (synthesis.paused) {
      synthesis.resume();
      $("read-status").textContent = "ادامه پخش...";
      pauseButton.textContent = "توقف موقت";
    } else if (synthesis.speaking) {
      synthesis.pause();
      $("read-status").textContent = "پخش موقتاً متوقف شد.";
      pauseButton.textContent = "ادامه پخش";
    } else {
      $("read-status").textContent = "فعلاً صدایی در حال پخش نیست.";
    }
  });

  stopButton.addEventListener("click", () => {
    if (synthesisSupported) {
      window.speechSynthesis.cancel();
      pauseButton.textContent = "توقف موقت";
    }
    $("read-status").textContent = "پخش متوقف شد.";
  });
})();
    
