
/*************************************************
 * IMAN & DANIAL WEDDING CAMERA
 * COMPLETE FRONTEND CAMERA ENGINE
 *************************************************/

document.addEventListener("DOMContentLoaded", () => {

  const $ = id => document.getElementById(id);

  const video = $("cameraPreview");
  const canvas = $("captureCanvas");
  const ctx = canvas.getContext("2d");

  const placeholder = $("cameraPlaceholder");
  const status = $("statusMessage");
  const previewSection = $("previewSection");
  const mediaPreview = $("mediaPreview");
  const compressionStatus = $("compressionStatus");

  const startButton = $("startCamera");
  const captureButton = $("captureButton");
  const switchButton = $("switchCamera");
  const flashButton = $("flashButton");
  const galleryButton = $("galleryButton");
  const galleryInput = $("galleryInput");
  const recordButton = $("recordButton");

  const photoCount = $("photoCount");
  const videoCount = $("videoCount");

  const FILTERS = {
    original: "none",
    ccd: "contrast(1.12) saturate(1.18) brightness(1.05)",
    film: "contrast(.92) saturate(.82) sepia(.15)",
    instax: "brightness(1.12) contrast(.88) saturate(.78)",
    polaroid: "sepia(.18) saturate(.82) contrast(.9)",
    bw: "grayscale(1) contrast(1.08)",
    lomo: "contrast(1.25) saturate(1.45)",
    vintage: "sepia(.2) brightness(1.05) saturate(.75)"
  };

  let stream = null;
  let facingMode = "environment";
  let currentStyle = "original";
  let currentMode = "photo";
  let capturedFile = null;
  let recorder = null;
  let recordedChunks = [];
  let recording = false;
  let recordingTimer = null;
  let torchEnabled = false;
  let previewUrl = null;

  // Prototype counters only; not server-verified.
  let photoTotal = 0;
  let videoTotal = 0;


  /***********************************************
   * STATUS
   ***********************************************/

  function setStatus(message) {
    status.textContent = message;
  }


  /***********************************************
   * CAMERA
   ***********************************************/

  async function startCamera() {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera API is unavailable.");
      }

      stopCamera();

      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;

      video.setAttribute("muted", "");
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      video.setAttribute("autoplay", "");

      setStatus("Opening camera...");

      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });

      video.srcObject = stream;

      await video.play();

      if (placeholder) {
        placeholder.hidden = true;
      }

      applyFilter();

      setStatus("Camera ready. Capture your memory!");

    } catch (error) {
      console.error("Camera error:", error);

      stopCamera();

      if (placeholder) {
        placeholder.hidden = false;
      }

      setStatus(
        "Camera could not start. Please check permission and try again."
      );
    }
  }


  function stopCamera() {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }

    video.pause();
    video.srcObject = null;
    torchEnabled = false;
  }


  async function switchCamera() {
    facingMode =
      facingMode === "environment" ? "user" : "environment";

    await startCamera();
  }


  /***********************************************
   * FILTERS
   ***********************************************/

  function applyFilter() {
    video.style.filter = FILTERS[currentStyle] || "none";

    $("cameraLabel").textContent =
      currentStyle.toUpperCase();
  }


  document.querySelectorAll(".style-option").forEach(button => {
    button.addEventListener("click", () => {
      currentStyle = button.dataset.style;

      document.querySelectorAll(".style-option").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      applyFilter();
    });
  });


  /***********************************************
   * PHOTO CAPTURE
   ***********************************************/

  async function capturePhoto() {
    if (!stream || !video.videoWidth) {
      setStatus("Please open the camera first.");
      return;
    }

    if (photoTotal >= 10) {
      setStatus("Photo limit reached in this prototype.");
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    ctx.filter = FILTERS[currentStyle] || "none";

    ctx.drawImage(
      video,
      0,
      0,
      canvas.width,
      canvas.height
    );

    ctx.filter = "none";

    const blob = await canvasToBlob(
      canvas,
      "image/jpeg",
      0.9
    );

    if (!blob) {
      setStatus("Unable to capture photo.");
      return;
    }

    capturedFile = new File(
      [blob],
      `wedding-photo-${Date.now()}.jpg`,
      { type: "image/jpeg" }
    );

    showPreview(capturedFile);

    compressionStatus.textContent =
      "Photo captured. Review before saving.";

    setStatus("Photo captured successfully.");
  }


  function canvasToBlob(sourceCanvas, type, quality) {
    return new Promise(resolve => {
      sourceCanvas.toBlob(resolve, type, quality);
    });
  }


  /***********************************************
   * PHOTO COMPRESSION
   ***********************************************/

  async function compressPhoto(file) {
    const image = await createImageBitmap(file);

    const maxDimension = 2048;

    const scale = Math.min(
      1,
      maxDimension / Math.max(image.width, image.height)
    );

    const output = document.createElement("canvas");

    output.width = Math.round(image.width * scale);
    output.height = Math.round(image.height * scale);

    const outputContext = output.getContext("2d");

    outputContext.drawImage(
      image,
      0,
      0,
      output.width,
      output.height
    );

    image.close();

    let quality = 0.82;
    let blob = null;

    while (quality >= 0.4) {
      blob = await canvasToBlob(
        output,
        "image/jpeg",
        quality
      );

      if (blob && blob.size <= 1.5 * 1024 * 1024) {
        return blob;
      }

      quality -= 0.07;
    }

    throw new Error("Photo exceeds the 1.5MB target.");
  }


  /***********************************************
   * VIDEO RECORDING
   ***********************************************/

  async function startRecording() {
    if (!stream) {
      await startCamera();
    }

    if (!stream) return;

    if (videoTotal >= 1) {
      setStatus("Video allowance used in this prototype.");
      return;
    }

    if (!window.MediaRecorder) {
      setStatus("Video recording is not supported here.");
      return;
    }

    const mimeType = [
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm"
    ].find(type => MediaRecorder.isTypeSupported(type));

    if (!mimeType) {
      setStatus("No supported video format was found.");
      return;
    }

    recordedChunks = [];

    try {
      recorder = new MediaRecorder(stream, { mimeType });

      recorder.ondataavailable = event => {
        if (event.data?.size) {
          recordedChunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunks, {
          type: mimeType
        });

        const extension =
          mimeType.includes("mp4") ? "mp4" : "webm";

        capturedFile = new File(
          [blob],
          `wedding-video-${Date.now()}.${extension}`,
          { type: mimeType }
        );

        showPreview(capturedFile);

        compressionStatus.textContent =
          "Video recorded. Review before saving.";

        setStatus("Video recording completed.");
      };

      recorder.start();

      recording = true;

      recordButton.textContent = "Stop";
      setStatus("Recording... maximum 15 seconds.");

      recordingTimer = setTimeout(() => {
        if (recording) stopRecording();
      }, 15000);

    } catch (error) {
      console.error(error);
      setStatus("Unable to start video recording.");
    }
  }


  function stopRecording() {
    if (recordingTimer) {
      clearTimeout(recordingTimer);
      recordingTimer = null;
    }

    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }

    recording = false;
    recordButton.textContent = "Record";
  }


  /***********************************************
   * PREVIEW
   ***********************************************/

  function showPreview(file) {
    clearPreviewUrl();

    mediaPreview.innerHTML = "";

    previewUrl = URL.createObjectURL(file);

    if (file.type.startsWith("image/")) {
      const image = document.createElement("img");

      image.src = previewUrl;
      image.alt = "Wedding photo preview";

      mediaPreview.appendChild(image);

    } else {
      const previewVideo = document.createElement("video");

      previewVideo.src = previewUrl;
      previewVideo.controls = true;
      previewVideo.playsInline = true;

      mediaPreview.appendChild(previewVideo);
    }

    previewSection.hidden = false;
  }


  function clearPreviewUrl() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
  }


  $("retakeButton").addEventListener("click", () => {
    capturedFile = null;

    clearPreviewUrl();

    mediaPreview.innerHTML = "";
    previewSection.hidden = true;

    setStatus("Ready for another capture.");
  });


  /***********************************************
   * GALLERY IMPORT
   ***********************************************/

  galleryButton.addEventListener("click", () => {
    galleryInput.click();
  });


  galleryInput.addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    if (
      !file.type.startsWith("image/") &&
      !file.type.startsWith("video/")
    ) {
      setStatus("Please select an image or video.");
      galleryInput.value = "";
      return;
    }

    if (file.type.startsWith("image/") && photoTotal >= 10) {
      setStatus("Photo limit reached in this prototype.");
      galleryInput.value = "";
      return;
    }

    if (file.type.startsWith("video/") && videoTotal >= 1) {
      setStatus("Video limit reached in this prototype.");
      galleryInput.value = "";
      return;
    }

    capturedFile = file;

    showPreview(file);

    compressionStatus.textContent =
      "File selected. Review before saving.";

    setStatus("Gallery file selected.");

    galleryInput.value = "";
  });


  /***********************************************
   * PHOTO / VIDEO MODE
   ***********************************************/

  document.querySelectorAll(".mode").forEach(button => {
    button.addEventListener("click", () => {
      currentMode = button.dataset.mode;

      document.querySelectorAll(".mode").forEach(item => {
        item.classList.toggle("active", item === button);
      });

      captureButton.setAttribute(
        "aria-label",
        currentMode === "photo" ? "Capture photo" : "Record video"
      );

      setStatus(
        currentMode === "photo"
          ? "Photo mode selected."
          : "Video mode selected."
      );
    });
  });


  /***********************************************
   * CAPTURE BUTTON
   ***********************************************/

  captureButton.addEventListener("click", () => {
    if (currentMode === "photo") {
      capturePhoto();
    } else {
      if (recording) {
        stopRecording();
      } else {
        startRecording();
      }
    }
  });


  recordButton.addEventListener("click", () => {
    if (recording) {
      stopRecording();
    } else {
      startRecording();
    }
  });


  /***********************************************
   * FLASH / TORCH
   ***********************************************/

  flashButton.addEventListener("click", async () => {
    if (!stream) {
      setStatus("Open the camera first.");
      return;
    }

    const track = stream.getVideoTracks()[0];

    if (!track || typeof track.getCapabilities !== "function") {
      setStatus("Torch is not supported on this device.");
      return;
    }

    const capabilities = track.getCapabilities();

    if (!capabilities.torch) {
      setStatus("Torch is not supported on this device.");
      return;
    }

    torchEnabled = !torchEnabled;

    try {
      await track.applyConstraints({
        advanced: [{ torch: torchEnabled }]
      });

      flashButton.style.opacity =
        torchEnabled ? "1" : "0.6";

    } catch (error) {
      torchEnabled = false;
      setStatus("Unable to control torch.");
    }
  });


  /***********************************************
   * SAVE MEMORY — LOCAL DOWNLOAD ONLY
   ***********************************************/

  $("saveButton").addEventListener("click", async () => {
    if (!capturedFile) {
      setStatus("Please capture or select a memory first.");
      return;
    }

    try {
      let fileToSave = capturedFile;

      if (capturedFile.type.startsWith("image/")) {
        fileToSave = new File(
          [await compressPhoto(capturedFile)],
          `iman-danial-photo-${Date.now()}.jpg`,
          { type: "image/jpeg" }
        );
      }

      const url = URL.createObjectURL(fileToSave);

      const link = document.createElement("a");
      link.href = url;
      link.download = fileToSave.name;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 30000);

      if (fileToSave.type.startsWith("image/")) {
        photoTotal++;
      } else {
        videoTotal++;
      }

      updateCounters();

      setStatus(
        "Download initiated. Please check your device."
      );

    } catch (error) {
      console.error(error);
      setStatus("Unable to prepare this file for download.");
    }
  });


  /***********************************************
   * COUNTERS
   ***********************************************/

  function updateCounters() {
    photoCount.textContent = `${photoTotal} / 10`;
    videoCount.textContent = `${videoTotal} / 1`;
  }


  /***********************************************
   * BUTTON INITIALISATION
   ***********************************************/

  startButton.addEventListener("click", startCamera);
  switchButton.addEventListener("click", switchCamera);


  /***********************************************
   * CLEANUP
   ***********************************************/

  window.addEventListener("pagehide", () => {
    if (recording) stopRecording();
    stopCamera();
    clearPreviewUrl();
  });

  updateCounters();

});
