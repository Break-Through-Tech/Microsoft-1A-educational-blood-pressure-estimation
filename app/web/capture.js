
import { captureFace, faceCamera } from "./face-camera.js";
import { setupMessages } from "./face-messages.js";
import { createFaceOverlay } from "./face-overlay.js";
import { waitForFaceReady } from "./face-preview.js";
import { prepareFaceSession } from "./face-session.js";
import { captureFinger, estimatePressure, fingerCamera } from "./finger.js";
import { estimateLocalPressure } from "./local-bp.js";
import { readPpgWindow } from "./ppg-file.js";
import { drawWaveform } from "./pulse-chart.js";

const video = document.querySelector("#camera");
const preview = document.querySelector("#preview");
const drawFace = createFaceOverlay(document.querySelector("#sample-areas"));
const modes = document.querySelector("#modes");
const faceInstructions = document.querySelector("#face-instructions");
const fingerInstructions = document.querySelector("#finger-instructions");
const ppgInputs = document.querySelector("#ppg-inputs");
const ppgFile = document.querySelector("#ppg-file");
const ppgRate = document.querySelector("#ppg-rate");
const button = document.querySelector("#start");
const cancelButton = document.querySelector("#cancel");
const progress = document.querySelector("#progress");
const status = document.querySelector("#status");
const reading = document.querySelector("#reading");
const chart = document.querySelector("#pulse-chart");
const canvas = chart.querySelector("canvas");
const privacy = document.querySelector("#capture-privacy");
const pressurePanel = document.querySelector("#face-pressure");
const pressureButton = document.querySelector("#estimate-face");
const pressureStatus = document.querySelector("#face-pressure-status");
const pressureReading = document.querySelector("#face-pressure-reading");
const duration = 30;
const maxFileBytes = 8 * 1024 * 1024;
let pressureSamples;
let pressureRequest;
let active;

function selectedMode() {
  return modes.querySelector(":checked").value;
}

function clearResult() {
  pressureRequest?.abort();
  pressureRequest = undefined;
  pressureSamples = undefined;
  pressurePanel.hidden = true;
  pressureStatus.textContent = "";
  pressureReading.textContent = "";
  reading.hidden = true;
  reading.textContent = "";
  chart.hidden = true;
}

function showMode() {
  const mode = selectedMode();
  faceInstructions.hidden = mode !== "face";
  fingerInstructions.hidden = mode !== "finger";
  ppgInputs.hidden = mode !== "ppg";
  if (mode === "ppg") {
    button.textContent = "Estimate blood pressure";
    privacy.textContent = "Your CSV and pulse data stay on this device. The first estimate may take a minute to load the model.";
  } else if (mode === "face") {
    button.textContent = "Open camera";
    privacy.textContent = "Face video and pulse data stay on your device. FacePhys and BP run in your browser.";
  } else {
    button.textContent = "Start finger capture";
    privacy.textContent = "Only brightness samples and timestamps go to the demo server. Camera video stays on your phone.";
  }
}

function resetControls() {
  modes.disabled = false;
  ppgInputs.disabled = false;
  button.disabled = false;
  cancelButton.hidden = true;
  progress.hidden = true;
  preview.hidden = true;
  showMode();
}

function stopCamera(run) {
  run.stream?.getTracks().forEach(track => track.stop());
  if (video.srcObject === run.stream) video.srcObject = null;
}

function showReading(value, label) {
  reading.setAttribute("aria-label", label);
  reading.textContent = value;
  reading.hidden = false;
}

function showPulse(pulse) {
  chart.hidden = !pulse?.waveform.length;
  if (!chart.hidden) drawWaveform(canvas, pulse.waveform);
  if (!pulse || pulse.bpm === null) reading.hidden = true;
  else showReading(`${pulse.bpm} bpm`, "Estimated heart rate");
}

function showProgress(elapsed) {
  progress.hidden = false;
  progress.value = elapsed;
}

function setFaceSetup(run, state, frame, measure) {
  drawFace(frame.regions, frame.colors);
  const ready = state === "ready";
  button.textContent = "Measure pulse";
  button.disabled = !ready;
  run.measure = ready ? measure : undefined;
  const message = ready && run.faceSession.manual
    ? "Align your face with the guide, then tap Measure pulse."
    : setupMessages[state];
  if (status.textContent !== message) status.textContent = message;
}

async function start() {
  const run = { controller: new AbortController(), face: selectedMode() === "face" };
  const { signal } = run.controller;
  active = run;
  clearResult();
  modes.disabled = true;
  button.disabled = true;
  cancelButton.hidden = false;
  progress.value = 0;
  status.textContent = "Requesting camera access…";

  try {
    if (!navigator.mediaDevices?.getUserMedia || !video.requestVideoFrameCallback) {
      throw new Error("Open the HTTPS link in a current browser with camera access.");
    }
    const direction = run.face ? faceCamera : fingerCamera;
    run.stream = await navigator.mediaDevices.getUserMedia({
      video: { ...direction, width: { ideal: 640 }, frameRate: { ideal: 30 } },
      audio: false,
    });
    signal.throwIfAborted();
    const track = run.stream.getVideoTracks()[0];
    if (run.face) preview.hidden = false;
    video.srcObject = run.stream;
    await video.play();
    signal.throwIfAborted();

    if (run.face) {
      drawFace({}, {});
      status.textContent = "Preparing face tracking…";
      run.faceSession = await prepareFaceSession(signal);
      signal.throwIfAborted();
      await waitForFaceReady(video, track, signal, run.faceSession,
        (state, frame, measure) => setFaceSetup(run, state, frame, measure));
      signal.throwIfAborted();
      status.textContent = "Hold still and look at the camera.";
      const { pulse, pressure } = await captureFace(video, track, signal, duration, run.faceSession, (time, frame) => {
        showProgress(time);
        drawFace(frame.regions, frame.colors);
        const message = frame.issue ? setupMessages[frame.issue] : "Hold still and look at the camera.";
        if (status.textContent !== message) status.textContent = message;
      }, showPulse);
      if (!pulse) {
        clearResult();
        throw new Error("No steady pulse detected. Face a steady light and keep still, then try again.");
      }
      showPulse(pulse);
      status.textContent = "Estimated heart rate";
      pressureSamples = pressure;
      pressurePanel.hidden = false;
      pressureButton.hidden = !pressure;
      pressureButton.disabled = false;
      if (!pressure) pressureStatus.textContent = "Try another scan in steady light for blood pressure.";
    } else {
      const payload = await captureFinger(video, track, signal, duration, message => {
        status.textContent = message;
      }, showProgress);
      stopCamera(run);
      status.textContent = "Estimating blood pressure…";
      const result = await estimatePressure(payload, signal);
      status.textContent = "Estimated blood pressure";
      showReading(`${result.sbp} / ${result.dbp} mmHg`, "Estimated blood pressure");
    }
  } catch (error) {
    if (active === run) {
      clearResult();
      status.textContent = cameraError(error, run.face);
    }
  } finally {
    stopCamera(run);
    run.faceSession?.close();
    if (active === run) {
      active = undefined;
      resetControls();
    }
  }
}

async function estimateFromFile() {
  clearResult();
  const file = ppgFile.files[0];
  if (!file || file.size > maxFileBytes) {
    status.textContent = file ? "Choose a CSV file under 8 MB." : "Choose a PPG waveform CSV first.";
    return;
  }
  const sampleRate = ppgRate.valueAsNumber;
  const run = { controller: new AbortController() };
  const { signal } = run.controller;
  active = run;
  modes.disabled = true;
  ppgInputs.disabled = true;
  button.disabled = true;
  cancelButton.hidden = false;
  status.textContent = "Reading the CSV…";

  try {
    const contents = await file.text();
    signal.throwIfAborted();
    const samples = readPpgWindow(contents, sampleRate);
    const visible = samples.slice(-7 * sampleRate);
    const center = (Math.min(...visible) + Math.max(...visible)) / 2;
    drawWaveform(canvas, visible.map(value => value - center), sampleRate);
    chart.hidden = false;
    status.textContent = "Estimating blood pressure…";
    const { sbp, dbp } = await estimateLocalPressure(samples, signal, sampleRate);
    signal.throwIfAborted();
    status.textContent = "Experimental systolic / diastolic estimate";
    showReading(`${sbp} / ${dbp} mmHg`, "Estimated blood pressure from PPG file");
  } catch (error) {
    if (active === run) status.textContent = error.message;
  } finally {
    if (active === run) {
      active = undefined;
      resetControls();
    }
  }
}

function cameraError(error, face) {
  if (error.name === "NotAllowedError") return "Allow camera access for this site, then try again.";
  if (error.name === "NotFoundError" || error.name === "OverconstrainedError") {
    return face ? "Connect a webcam and try again." : "Finger mode needs a rear camera and flash. Try Face mode.";
  }
  if (error.name === "NotReadableError") return "Close other apps using the camera, then try again.";
  return error.message;
}

function cancel() {
  if (!active) return;
  const run = active;
  active = undefined;
  run.controller.abort();
  stopCamera(run);
  clearResult();
  resetControls();
  status.textContent = "Capture stopped.";
}

modes.addEventListener("change", () => {
  showMode();
  clearResult();
  status.textContent = "";
});
button.addEventListener("click", () => {
  if (active?.measure) {
    const measure = active.measure;
    active.measure = undefined;
    button.disabled = true;
    measure();
  } else if (!active) {
    if (selectedMode() === "ppg") void estimateFromFile();
    else void start();
  }
});
pressureButton.addEventListener("click", async () => {
  if (!pressureSamples || pressureRequest) return;
  const request = new AbortController();
  pressureRequest = request;
  pressureButton.disabled = true;
  pressureStatus.textContent = "Estimating blood pressure…";
  try {
    const { sbp, dbp } = await estimateLocalPressure(pressureSamples, request.signal);
    if (pressureRequest !== request) return;
    pressureReading.textContent = `${sbp} / ${dbp} mmHg`;
    pressureStatus.textContent = "Experimental systolic / diastolic estimate";
    pressureButton.hidden = true;
  } catch {
    if (pressureRequest === request) {
      pressureStatus.textContent = "Try another scan in steady light for blood pressure.";
    }
  } finally {
    if (pressureRequest === request) {
      pressureRequest = undefined;
      pressureButton.disabled = false;
    }
  }
});
for (const input of [ppgFile, ppgRate]) {
  input.addEventListener("change", () => {
    if (active) return;
    clearResult();
    status.textContent = "";
  });
}
cancelButton.addEventListener("click", cancel);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancel();
});
window.addEventListener("pagehide", cancel);
showMode();
