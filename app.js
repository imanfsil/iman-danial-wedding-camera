
/*************************************************
 * IMAN & DANIAL WEDDING CAMERA
 * CAMERA ENGINE — VERSION 1.1
 *************************************************/

// DOM ELEMENTS
const video = document.getElementById("cameraPreview");
const canvas = document.getElementById("captureCanvas");
const ctx = canvas.getContext("2d");

const startButton = document.getElementById("startCamera");
const captureButton = document.getElementById("captureButton");
const switchButton = document.getElementById("switchCamera");
const flashButton = document.getElementById("flashButton");
const galleryButton = document.getElementById("galleryButton");
const galleryInput = document.getElementById("galleryInput");

const previewSection = document.getElementById("previewSection");
const mediaPreview = document.getElementById("mediaPreview");
const compressionStatus = document.getElementById("compressionStatus");
const statusMessage = document.getElementById("statusMessage");

const photoCount = document.getElementById("photoCount");
const videoCount = document.getElementById("videoCount");

const placeholder = document.getElementById("cameraPlaceholder");

// STATE
let cameraStream = null;
let facingMode = "environment";
let currentStyle = "original";
let currentMode = "photo";
let capturedFile = null;

let recorder = null;
let recordedChunks = [];
let recording = false;
let recordingTimer = null;

let torchEnabled = false;

let uploadedPhotos = 0;
let uploadedVideos = 0;

// CAMERA FILTERS
const FILTERS = {
  original: "none",
  ccd: "contrast(1.12) saturate(1.18) brightness(1.05)",
  film: "contrast(0.92) saturate(0.82) sepia(0.15)",
  instax: "brightness(1.12) contrast(0.88) saturate(0.78)",
  polaroid: "sepia(0.18) saturate(0.82) contrast(0.9)",
  bw: "grayscale(1) contrast(1.08)",
  lomo: "contrast(1.25) saturate(1.45)",
  vintage: "sepia(0.2) brightness(1.05) saturate(0.75)"
};


/*************************************************
 * CAMERA INITIALISATION
 *************************************************/

async function startCamera() {
  try {
    stopCamera();

    if (!navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera API unavailable");
    }

    // iPhone Safari video compatibility
    video.muted = true;
    video.autoplay = true;
    video.playsInline = true;

    video.setAttribute("muted", "");
    video.setAttribute("autoplay", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");

    video.style.display = "block";
    video.style.visibility = "visible";

    statusMessage.textContent = "Opening camera...";

    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    });

    video.srcObject = cameraStream;

    // Wait for the camera video dimensions
    await new Promise((resolve, reject) => {
      if (video.readyState >= 1 && video.videoWidth > 0) {
        resolve();
        return;
      }

      video.onloadedmetadata = () => resolve();

      video.onerror = () => {
        reject(new Error("Unable to load camera preview"));
      };
    });

    await video.play();

    // Hide placeholder only after video is ready
    if (placeholder) {
      placeholder.hidden = true;
      placeholder.style.display = "none";
    }

    applyLiveFilter();

    statusMessage.textContent =
      "Camera ready. Capture your memory!";

  } catch (error) {
    console.error("Camera error:", error);

    stopCamera();

    if (placeholder) {
      placeholder.hidden = false;
      placeholder.style.display = "";
    }

    statusMessage.textContent =
      "Unable to open camera. Please check camera permission and try again.";
  }
}


/*************************************************
 * STOP CAMERA
 *************************************************/

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }

  video.pause();
  video.srcObject = null;

  torchEnabled = false;
}


/*************************************************
 * CAMERA SWITCH
 *************************************************/

async function switchCamera() {
  facingMode =
    facingMode === "environment" ? "user" : "environment";

  await startCamera();
}


/*************************************************
 * LIVE CAMERA FILTERS
 *************************************************/

function applyLiveFilter() {
  const filter = FILTERS[currentStyle] || "none";

  video.style.filter = filter;

  const cameraLabel = document.getElementById("cameraLabel");

  if (cameraLabel) {
    cameraLabel.textContent = currentStyle.toUpperCase();
  }
}


/*************************************************
 * FILTER SELECTION
 *************************************************/

document.querySelectorAll(".style-option").forEach(button => {
  button.addEventListener("click", () => {
    currentStyle = button.dataset.style;

    document.querySelectorAll(".style-option").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    applyLiveFilter();
  });
});


/*************************************************
 * PHOTO CAPTURE
 *************************************************/

async function capturePhoto() {
  if (!cameraStream || !video.videoWidth) {
    statusMessage.textContent = "Please open the camera first.";
    return;
  }

  if (uploadedPhotos >= 10) {
    statusMessage.textContent = "You have reached your photo limit.";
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

  const blob = await canvasToBlob(canvas, "image/jpeg", 0.85);

  if (!blob) {
    statusMessage.textContent = "Unable to capture photo. Please try again.";
    return;
  }

  capturedFile = new File(
    [blob],
    "wedding-photo-" + Date.now() + ".jpg",
    { type: "image/jpeg" }
  );

  showPreview(capturedFile);

  compressionStatus.textContent =
    "Photo captured. Ready for compression.";
}


/*************************************************
 * CANVAS TO BLOB
 *************************************************/

function canvasToBlob(canvas, type, quality) {
  return new Promise(resolve => {
    canvas.toBlob(resolve, type, quality);
  });
}


/*************************************************
 * PHOTO COMPRESSION
 *************************************************/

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

  outputContext.filter = "none";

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

  do {
    blob = await canvasToBlob(output, "image/jpeg", quality);
    quality -= 0.07;
  } while (
    blob &&
    blob.size > 1.5 * 1024 * 1024 &&
    quality >= 0.4
  );

  if (!blob || blob.size > 1.5 * 1024 * 1024) {
    throw new Error("Photo is still larger than 1.5MB.");
  }

  return blob;
}


/*************************************************
 * VIDEO RECORDING
 *************************************************/

async function startRecording() {
  if (!cameraStream) {
    await startCamera();
  }

  if (!cameraStream) return;

  if (uploadedVideos >= 1) {
    statusMessage.textContent =
      "You have already used your video allowance.";
    return;
  }

  if (!window.MediaRecorder) {
    statusMessage.textContent =
      "Video recording is not supported in this browser.";
    return;
  }

  const mimeType = [
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm"
  ].find(type => MediaRecorder.isTypeSupported(type));

  if (!mimeType) {
    statusMessage.textContent =
      "Video recording is not supported in this browser.";
    return;
  }

  recordedChunks = [];

  try {
    recorder = new MediaRecorder(cameraStream, { mimeType });

    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    recorder.onstop = async () => {
      clearTimeout(recordingTimer);

      const blob = new Blob(recordedChunks, {
        type: mimeType
      });

      const extension = mimeType.includes("mp4") ? "mp4" : "webm";

      capturedFile = new File(
        [blob],
        "wedding-video-" + Date.now() + "." + extension,
        { type: mimeType }
      );

      showPreview(capturedFile);

      compressionStatus.textContent =
        "Recording complete. Video compression is not yet implemented.";
    };

    recorder.start();

    recording = true;

    statusMessage.textContent =
      "Recording... maximum 15 seconds.";

    recordingTimer = setTimeout(() => {
      if (recording) {
        stopRecording();
      }
    }, 15000);

  } catch (error) {
    console.error("Recording error:", error);

    statusMessage.textContent =
      "Unable to start video recording.";
  }
}


/*************************************************
 * STOP RECORDING
 *************************************************/

function stopRecording() {
  if (recordingTimer) {
    clearTimeout(recordingTimer);
    recordingTimer = null;
  }

  if (recorder && recorder.state !== "inactive") {
    recorder.stop();
  }

  recording = false;
}


/*************************************************
 * MEDIA PREVIEW
 *************************************************/

function showPreview(file) {
  mediaPreview.innerHTML = "";

  const url = URL.createObjectURL(file);

  if (file.type.startsWith("image/")) {
    const img = document.createElement("img");

    img.src = url;
    img.alt = "Captured wedding photo";

    mediaPreview.appendChild(img);

  } else {
    const previewVideo = document.createElement("video");

    previewVideo.src = url;
    previewVideo.controls = true;
    previewVideo.playsInline = true;

    mediaPreview.appendChild(previewVideo);
  }

  previewSection.hidden = false;
}


/*************************************************
 * RETAKE PHOTO OR VIDEO
 *************************************************/

document.getElementById("retakeButton").addEventListener("click", () => {
  capturedFile = null;

  mediaPreview.innerHTML = "";

  previewSection.hidden = true;

  statusMessage.textContent =
    "Ready for another capture.";
});


/*************************************************
 * GALLERY IMPORT
 *************************************************/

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
    statusMessage.textContent =
      "Please select a photo or video.";

    galleryInput.value = "";
    return;
  }

  if (file.type.startsWith("video/")) {
    if (uploadedVideos >= 1) {
      statusMessage.textContent =
        "You have reached your video limit.";

      galleryInput.value = "";
      return;
    }

  } else if (uploadedPhotos >= 10) {
    statusMessage.textContent =
      "You have reached your photo limit.";

    galleryInput.value = "";
    return;
  }

  capturedFile = file;

  showPreview(file);

  compressionStatus.textContent =
    "Imported file. Ready for processing.";

  galleryInput.value = "";
});


/*************************************************
 * PHOTO / VIDEO MODE
 *************************************************/

document.querySelectorAll(".mode").forEach(button => {
  button.addEventListener("click", () => {
    currentMode = button.dataset.mode;

    document.querySelectorAll(".mode").forEach(item => {
      item.classList.remove("active");
    });

    button.classList.add("active");

    statusMessage.textContent =
      currentMode === "photo"
        ? "Photo mode selected."
        : "Video mode selected.";
  });
});


/*************************************************
 * CAPTURE BUTTON
 *************************************************/

captureButton.addEventListener("click", () => {
  if (currentMode === "photo") {
    capturePhoto();

  } else {
    if (!recording) {
      startRecording();
    } else {
      stopRecording();
    }
  }
});


/*************************************************
 * RECORD BUTTON
 *************************************************/

document.getElementById("recordButton").addEventListener("click", () => {
  if (recording) {
    stopRecording();
  } else {
    startRecording();
  }
});


/*************************************************
 * FLASH / TORCH
 *************************************************/

flashButton.addEventListener("click", async () => {
  if (!cameraStream) {
    statusMessage.textContent = "Open the camera first.";
    return;
  }

  const track = cameraStream.getVideoTracks()[0];

  if (!track || typeof track.getCapabilities !== "function") {
    statusMessage.textContent =
      "Torch is not supported on this device.";
    return;
  }

  const capabilities = track.getCapabilities();

  if (!capabilities.torch) {
    statusMessage.textContent =
      "Torch is not supported on this device.";
    return;
  }

  torchEnabled = !torchEnabled;

  try {
    await track.applyConstraints({
      advanced: [{ torch: torchEnabled }]
    });

    flashButton.style.opacity = torchEnabled ? "1" : "0.6";

  } catch (error) {
    torchEnabled = false;

    statusMessage.textContent =
      "Unable to control torch on this device.";
  }
});


/*************************************************
 * CAMERA BUTTONS
 *************************************************/

startButton.addEventListener("click", startCamera);

switchButton.addEventListener("click", switchCamera);


/*************************************************
 * COUNTERS
 *************************************************/

function updateCounters() {
  photoCount.textContent = uploadedPhotos + " / 10";
  videoCount.textContent = uploadedVideos + " / 1";
}

updateCounters();


/*************************************************
 * CLEANUP
 *************************************************/

window.addEventListener("pagehide", () => {
  stopCamera();
});

/* CAMERA PREVIEW FIX — iPHONE SAFARI */

#cameraPreview {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  position: relative;
  z-index: 1;
  background: transparent;
  -webkit-transform: translateZ(0);
}

#cameraPlaceholder[hidden] {
  display: none !important;
}

#cameraPlaceholder {
  z-index: 2;
}

/* Hide placeholder when camera is active */
#cameraPlaceholder[style*="display: none"] {
  display: none !important;
}
