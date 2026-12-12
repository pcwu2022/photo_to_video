/* Python draws every frame; JavaScript only bridges browser files and codecs. */
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v0.29.3/full/pyodide.mjs";
import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  AudioSampleSource,
  AudioSample,
  canEncodeVideo,
  canEncodeAudio,
} from "https://cdn.jsdelivr.net/npm/mediabunny@1.66.7/dist/bundles/mediabunny.min.mjs";

let python;
let tileCount = 0;
const progress = (value, label, detail = "") =>
  postMessage({ type: "progress", value, label, detail });
// Worker-only synchronous bridge used by the unchanged Python map planner.
globalThis.fetchMapTile = (url) => {
  const request = new XMLHttpRequest();
  request.open("GET", url, false);
  request.responseType = "arraybuffer";
  try {
    request.send();
  } catch {
    throw new Error(
      "Could not load the map. Check your connection and try again.",
    );
  }
  if (request.status !== 200)
    throw new Error(
      `Map download failed (${request.status}). Please try again later.`,
    );
  tileCount++;
  progress(
    18 + (14 * tileCount) / (tileCount + 100),
    "Gathering your map",
    `${tileCount} map tiles loaded`,
  );
  return new Uint8Array(request.response);
};
async function checkedFetch(url) {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Could not load ${url} (${response.status}).`);
  return response;
}
async function initialize() {
  if (python) return;
  progress(
    2,
    "Getting the studio ready",
    "Downloading Python. The first visit takes a little longer.",
  );
  python = await loadPyodide({ stdout: console.log, stderr: console.warn });
  progress(5, "Getting the studio ready", "Loading photo and geography tools");
  await python.loadPackage(["pillow", "pyproj", "tqdm", "tzdata"]);
  const zip = await (await checkedFetch("assets/renderer.zip")).arrayBuffer();
  python.unpackArchive(zip, "zip", { extractDir: "/app" });
  python.runPython("import sys; sys.path.insert(0, '/app')");
  const bridge = await (await checkedFetch("browser.py")).text();
  python.runPython(bridge);
}
async function generate({ photos, settings, audio }) {
  if (
    !(await canEncodeVideo("avc", {
      width: 1920,
      height: 1080,
      frameRate: 30,
    })) ||
    !(await canEncodeAudio("aac", {
      numberOfChannels: audio.channels.length,
      sampleRate: audio.sampleRate,
    }))
  ) {
    throw new Error(
      "This browser cannot encode an MP4 with sound. Try the latest desktop Chrome or Edge.",
    );
  }
  await initialize();
  python.runPython("reset_project()");
  for (let i = 0; i < photos.length; i++) {
    const file = photos[i];
    const name = `${String(i + 1).padStart(3, "0")}${file.name.slice(file.name.lastIndexOf(".")).toLowerCase()}`;
    python.FS.writeFile(
      `/project/photos/${name}`,
      new Uint8Array(await file.arrayBuffer()),
    );
  }
  progress(
    12,
    "Finding your moments",
    "Reading capture times and GPS locations",
  );
  const prepare = python.globals.get("prepare");
  let metadata;
  try {
    metadata = JSON.parse(prepare(JSON.stringify(settings), audio.duration));
  } finally {
    prepare.destroy();
  }
  postMessage({ type: "metadata", ...metadata });
  tileCount = 0;
  progress(
    18,
    "Planning your journey",
    "Building the route and preparing map tiles",
  );
  const canvas = new OffscreenCanvas(metadata.width, metadata.height);
  const context = canvas.getContext("2d", { alpha: false });
  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });
  const video = new CanvasSource(canvas, { codec: "avc", bitrate: 8_000_000 });
  const sound = new AudioSampleSource({ codec: "aac", bitrate: 192_000 });
  output.addVideoTrack(video, { frameRate: metadata.fps });
  output.addAudioTrack(sound);
  await output.start();
  const nextFrame = python.globals.get("next_frame");
  let index = 0;
  try {
    while (true) {
      const frame = nextFrame();
      if (frame == null) break;
      try {
        const buffer = frame.getBuffer("u8");
        try {
          const pixels = new Uint8ClampedArray(
            buffer.data.buffer,
            buffer.data.byteOffset,
            buffer.data.byteLength,
          );
          context.putImageData(
            new ImageData(pixels, metadata.width, metadata.height),
            0,
            0,
          );
        } finally {
          buffer.release();
        }
      } finally {
        frame.destroy();
      }
      await video.add(index / metadata.fps, 1 / metadata.fps);
      index++;
      if (index % 3 === 0 || index === metadata.frames) {
        progress(
          33 + (61 * index) / metadata.frames,
          "Bringing your journey to life",
          `Frame ${index} of ${metadata.frames}`,
        );
      }
    }
    video.close();
    progress(95, "Adding the soundtrack", "Finishing your MP4");
    // Feed short planar PCM chunks, keeping encoder queues bounded.
    const length = audio.channels[0].length;
    for (let start = 0; start < length; start += audio.sampleRate) {
      const end = Math.min(length, start + audio.sampleRate);
      const pcm = new Float32Array((end - start) * audio.channels.length);
      audio.channels.forEach((channel, i) =>
        pcm.set(channel.subarray(start, end), i * (end - start)),
      );
      const sample = new AudioSample({
        data: pcm,
        format: "f32-planar",
        numberOfChannels: audio.channels.length,
        sampleRate: audio.sampleRate,
        timestamp: start / audio.sampleRate,
      });
      try {
        await sound.add(sample);
      } finally {
        sample.close();
      }
    }
    sound.close();
    await output.finalize();
    const buffer = target.buffer;
    postMessage(
      { type: "done", buffer, frames: index, seconds: index / metadata.fps },
      [buffer],
    );
  } catch (error) {
    await output.cancel();
    throw error;
  } finally {
    nextFrame.destroy();
    python.runPython("reset_project()");
  }
}
self.onmessage = async ({ data }) => {
  try {
    await generate(data);
  } catch (error) {
    console.error(error);
    const lines = (error.message || String(error)).trim().split("\n");
    const message = lines
      .at(-1)
      .replace(/^(?:[\w.]*Error|JsException):\s*/, "");
    postMessage({ type: "error", message });
  }
};
