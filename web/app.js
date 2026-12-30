const exifrModule =
  "https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/full.esm.mjs";
const $ = (id) => document.getElementById(id);
let photos = [],
  audioBuffer = null,
  audioContext,
  worker,
  movieURL,
  musicURL;
let thumbs = [],
  busy = false,
  audioRevision = 0,
  photoSelectionRevision = 0;
const defaults = {
  vehicle: "subway",
  photo_size: 0.15,
  line_color: "#1D4ED8",
  sleep_adjustment: true,
  compression: 0.5,
  timezone: "America/New_York",
};
const showError = (message) => {
  $("error").textContent = message;
  $("error").hidden = false;
};
function updateSummary() {
  $("summary-title").textContent = $("title").value.trim() || "New York";
  $("summary-subtitle").textContent =
    $("subtitle").value.trim() || "October 2026";
  $("summary-photos").textContent = photos.length
    ? `${photos.length} photos`
    : "Waiting for photos";
  $("photo-count").textContent = photos.length
    ? `${photos.length} photos selected`
    : "No photos selected";
  $("photo-size-value").textContent = `${$("photo-size").value}%`;
  $("color-swatch").style.background = $("line-color").value;
  updateEstimate();
}
function updateEstimate(accepted) {
  const count = accepted ?? photos.length;
  const duration = audioBuffer?.duration;
  $("summary-duration").textContent = duration
    ? `${duration.toFixed(1)} seconds`
    : "Demo music";
  if (count && duration) {
    $("pacing-value").textContent =
      `About ${(duration / count).toFixed(1)} seconds per photo`;
    $("pacing-detail").textContent =
      `${duration.toFixed(1)}-second soundtrack ÷ ${count} ${accepted === undefined ? "selected" : "accepted"} photos. ${accepted === undefined ? "Capture-time metadata is checked when you generate." : ""}`;
  } else {
    $("pacing-value").textContent = photos.length
      ? "Choose playable music to estimate pacing"
      : "Choose photos to see your pacing estimate";
    $("pacing-detail").textContent =
      "The soundtrack sets the total video length.";
  }
}
function drawPhotos() {
  thumbs.forEach(URL.revokeObjectURL);
  thumbs = [];
  $("photo-list").replaceChildren();
  photos.slice(0, 12).forEach((file, index) => {
    const tile = document.createElement("div");
    tile.className = "photo-thumb";
    const img = document.createElement("img");
    img.alt = file.name;
    img.src = URL.createObjectURL(file);
    thumbs.push(img.src);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${file.name}`);
    remove.onclick = () => {
      photos.splice(index, 1);
      drawPhotos();
    };
    tile.append(img, remove);
    $("photo-list").append(tile);
  });
  if (photos.length > 12) {
    const more = document.createElement("span");
    more.className = "photo-extra";
    more.textContent = `+${photos.length - 12} more`;
    $("photo-list").append(more);
  }
  updateSummary();
}
function showPhotoError(message) {
  const error = $("photo-error");
  error.textContent = message + " Your previous selection is unchanged.";
  error.hidden = false;
  error.className = "notice error";
  $("drop-zone").setAttribute("aria-invalid", "true");
  $("photos").value = "";
  $("photo-library").value = "";
  error.focus({ preventScroll: true });
  error.scrollIntoView({ behavior: "instant", block: "center" });
}
function showPhotoWarning(message) {
  const error = $("photo-error");
  error.textContent = message;
  error.hidden = false;
  error.className = "notice";
  $("drop-zone").removeAttribute("aria-invalid");
  error.scrollIntoView({ behavior: "instant", block: "center" });
}
async function filterPhotosByLocation(files) {
  const exifr = (await import(exifrModule)).default;
  const checked = await Promise.all(
    files.map(async (file) => {
      try {
        const location = await exifr.gps(file);
        const { latitude, longitude } = location || {};
        return {
          file,
          valid:
            Number.isFinite(latitude) &&
            Number.isFinite(longitude) &&
            Math.abs(latitude) <= 85.05112878 &&
            Math.abs(longitude) <= 180,
          unreadable: false,
        };
      } catch {
        return { file, valid: false, unreadable: true };
      }
    }),
  );
  return {
    valid: checked.filter((item) => item.valid).map((item) => item.file),
    unreadable: checked.filter((item) => item.unreadable).length,
  };
}
async function selectPhotos(files) {
  if (busy) return;
  const revision = ++photoSelectionRevision;
  const list = Array.from(files);
  if (!list.length) return;
  if (list.length > 60)
    return showPhotoError(
      `You selected ${list.length} photos. The limit is 60; please choose fewer photos.`,
    );
  const totalMB =
    list.reduce((sum, file) => sum + file.size, 0) / (1024 * 1024);
  if (totalMB > 200)
    return showPhotoError(
      `Your photos total ${totalMB.toFixed(1)} MB. The limit is 200 MB; please choose smaller or fewer photos.`,
    );
  if (list.some((file) => !/\.(jpe?g|png|tiff?)$/i.test(file.name)))
    return showPhotoError("Please choose JPEG, PNG, or TIFF photos.");
  let locationCheck;
  try {
    locationCheck = await filterPhotosByLocation(list);
  } catch {
    if (revision !== photoSelectionRevision) return;
    return showPhotoError(
      "Could not load the location checker. Check your connection and try again.",
    );
  }
  if (revision !== photoSelectionRevision) return;
  $("photos").value = "";
  $("photo-library").value = "";
  if (!locationCheck.valid.length)
    return showPhotoError(
      "No selected photo has readable, valid GPS location tags. Choose original photos with embedded location data.",
    );
  $("photo-error").hidden = true;
  $("photo-error").className = "notice error";
  $("drop-zone").removeAttribute("aria-invalid");
  photos = locationCheck.valid;
  $("error").hidden = true;
  drawPhotos();
  const skipped = list.length - photos.length;
  if (skipped) {
    const unreadable =
      locationCheck.unreadable > 0
        ? ` ${locationCheck.unreadable} could not be read.`
        : "";
    showPhotoWarning(
      `Skipped ${skipped} photo${skipped === 1 ? "" : "s"} without valid GPS coordinates.${unreadable}`,
    );
  }
}
async function decodeMusic(file) {
  const revision = ++audioRevision;
  audioBuffer = null;
  updateEstimate();
  try {
    if (file && file.size > 30 * 1024 * 1024)
      throw new Error("Choose a music file smaller than 30 MB.");
    audioContext ||= new AudioContext({ sampleRate: 48000 });
    const bytes = file
      ? await file.arrayBuffer()
      : await fetch("assets/default-music.mp3").then((response) => {
          if (!response.ok)
            throw new Error(
              "Could not load the demo music. Check your connection.",
            );
          return response.arrayBuffer();
        });
    const decoded = await audioContext.decodeAudioData(bytes);
    if (
      !Number.isFinite(decoded.duration) ||
      decoded.duration < 1 ||
      decoded.duration > 180
    )
      throw new Error("Choose music between 1 second and 3 minutes long.");
    if (decoded.numberOfChannels > 2)
      throw new Error("Please choose a mono or stereo soundtrack.");
    if (revision !== audioRevision) return;
    audioBuffer = decoded;
    if (musicURL) URL.revokeObjectURL(musicURL);
    musicURL = file ? URL.createObjectURL(file) : null;
    $("music-preview").src = musicURL || "assets/default-music.mp3";
    updateEstimate();
  } catch (error) {
    if (revision === audioRevision) showError(`Music: ${error.message}`);
  }
}
const zones =
  typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : [
        "America/New_York",
        "America/Chicago",
        "America/Denver",
        "America/Los_Angeles",
        "Europe/London",
        "Europe/Paris",
        "Asia/Tokyo",
        "Asia/Taipei",
        "Australia/Sydney",
      ];
for (const zone of [...new Set(["America/New_York", "UTC", ...zones])]) {
  const option = document.createElement("option");
  option.value = zone;
  option.textContent = zone.replaceAll("_", " ").replaceAll("/", " / ");
  $("timezone").append(option);
}
$("timezone").value = defaults.timezone;
$("reset-settings").onclick = () => {
  $("vehicle").value = defaults.vehicle;
  $("photo-size").value = defaults.photo_size * 100;
  $("line-color").value = defaults.line_color;
  $("sleep").value = String(defaults.sleep_adjustment);
  $("compression").value = String(defaults.compression);
  $("timezone").value = defaults.timezone;
  updateSummary();
};
$("project-form").addEventListener("input", updateSummary);
$("photos").onchange = (event) => selectPhotos(event.target.files);
$("photo-library").onchange = (event) => selectPhotos(event.target.files);
$("choose-library").onclick = () => {
  if (!busy) $("photo-library").click();
};
$("drop-zone").onkeydown = (event) => {
  if (["Enter", " "].includes(event.key)) {
    event.preventDefault();
    $("photos").click();
  }
};
for (const type of ["dragover", "dragleave", "drop"])
  $("drop-zone").addEventListener(type, (event) => {
    event.preventDefault();
    if (busy) return;
    $("drop-zone").classList.toggle("drag-over", type === "dragover");
    if (type === "drop") selectPhotos(event.dataTransfer.files);
  });
$("use-demo").onclick = async () => {
  $("use-demo").disabled = true;
  try {
    const response = await fetch("assets/demo-photos.json");
    if (!response.ok) throw new Error("Could not load the sample photos.");
    const names = await response.json();
    const files = await Promise.all(
      names.map(async (name) => {
        const response = await fetch(
          `assets/demo-photos/${encodeURIComponent(name)}`,
        );
        if (!response.ok) throw new Error("Could not load a sample photo.");
        return new File([await response.blob()], name, { type: "image/jpeg" });
      }),
    );
    selectPhotos(files);
  } catch (error) {
    showError(error.message);
  } finally {
    $("use-demo").disabled = false;
  }
};
$("music-source").onchange = () => {
  const upload = $("music-source").value === "upload";
  $("music-upload").hidden = !upload;
  if (upload) {
    ++audioRevision;
    audioBuffer = null;
    updateEstimate();
    $("music-preview").removeAttribute("src");
    $("music-preview").load();
    if ($("music").files[0]) decodeMusic($("music").files[0]);
  } else decodeMusic();
};
$("music").onchange = () => {
  if ($("music").files[0]) decodeMusic($("music").files[0]);
};
function setBusy(value) {
  busy = value;
  $("editor").disabled = value;
  $("cancel").hidden = !value;
  $("drop-zone").tabIndex = value ? -1 : 0;
}
function setProgress(value, label, detail) {
  $("progress").value = value;
  $("progress-label").textContent = label;
  $("progress-detail").textContent = detail;
  $("progress-percent").textContent = `${Math.floor(value)}%`;
}
$("cancel").onclick = () => {
  worker?.terminate();
  worker = null;
  setBusy(false);
  setProgress(
    $("progress").value,
    "Generation cancelled",
    "Your inputs are kept. You can try again.",
  );
};
$("project-form").onsubmit = async (event) => {
  event.preventDefault();
  if (busy) return;
  $("error").hidden = true;
  $("photo-issues").hidden = true;
  if (photos.length < 2)
    return showError(
      "Choose at least two original photos with GPS locations and different capture times.",
    );
  if (!audioBuffer)
    return showError(
      "Wait for the soundtrack to load, or choose a playable music file.",
    );
  if (
    !globalThis.VideoEncoder ||
    !globalThis.AudioEncoder ||
    !globalThis.OffscreenCanvas
  )
    return showError(
      "Please use a recent desktop Chrome or Edge browser to generate videos.",
    );
  setBusy(true);
  $("progress-section").hidden = false;
  setProgress(0, "Getting ready", "Checking browser video support");
  $("progress-section").scrollIntoView({ behavior: "smooth", block: "center" });
  if (movieURL) {
    URL.revokeObjectURL(movieURL);
    movieURL = null;
  }
  $("result").hidden = true;
  $("result-video").removeAttribute("src");
  $("result-video").load();
  worker?.terminate();
  worker = new Worker(new URL("worker.js", import.meta.url), {
    type: "module",
  });
  const fail = (message) => {
    worker?.terminate();
    worker = null;
    setBusy(false);
    setProgress(
      $("progress").value,
      "Let’s try that again",
      "Update your inputs or check the message below.",
    );
    showError(message);
  };
  worker.onerror = (event) =>
    fail(
      event.message ||
        "The browser worker could not start. Check your connection and try again.",
    );
  worker.onmessage = ({ data }) => {
    if (data.type === "progress")
      setProgress(data.value, data.label, data.detail);
    if (data.type === "metadata") {
      updateEstimate(data.accepted);
      const panel = $("photo-issues");
      panel.replaceChildren();
      const line = document.createElement("p");
      line.textContent = `${data.accepted} photos accepted${data.skipped ? `; ${data.skipped} skipped` : ""}.`;
      panel.append(line);
      for (const issue of data.issues) {
        const item = document.createElement("div");
        item.textContent = `${issue.name}: ${issue.reason}`;
        panel.append(item);
      }
      panel.hidden = false;
    }
    if (data.type === "error") fail(data.message);
    if (data.type === "done") {
      const blob = new Blob([data.buffer], { type: "video/mp4" });
      movieURL = URL.createObjectURL(blob);
      $("result-video").src = movieURL;
      $("download").href = movieURL;
      const name =
        ($("title").value.trim() || "New York")
          .normalize("NFKD")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 70) || "travel";
      $("download").download = `${name}.mp4`;
      $("result-details").textContent =
        `${data.seconds.toFixed(1)} seconds · ${(blob.size / 1024 / 1024).toFixed(1)} MB`;
      $("result").hidden = false;
      setProgress(100, "Your movie is ready", "Watch it below or save a copy.");
      setBusy(false);
      worker.terminate();
      worker = null;
      $("result").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  const channels = Array.from(
    { length: audioBuffer.numberOfChannels },
    (_, i) => new Float32Array(audioBuffer.getChannelData(i)),
  );
  worker.postMessage(
    {
      photos,
      settings: {
        title: $("title").value,
        subtitle: $("subtitle").value,
        vehicle: $("vehicle").value,
        photo_size: Number($("photo-size").value) / 100,
        line_color: $("line-color").value,
        sleep_adjustment: $("sleep").value === "true",
        compression: Number($("compression").value),
        timezone: $("timezone").value,
      },
      audio: {
        channels,
        sampleRate: audioBuffer.sampleRate,
        duration: audioBuffer.duration,
      },
    },
    channels.map((c) => c.buffer),
  );
};
if (!globalThis.VideoEncoder || !globalThis.AudioEncoder) {
  $("compatibility").hidden = false;
  $("compatibility").textContent =
    "You can explore the demo here. To create an MP4 with sound, open this page in a recent desktop Chrome or Edge browser.";
}
updateSummary();
decodeMusic();
