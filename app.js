const DEFAULT_DURATION_MS = 30_000;
const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const clock = document.querySelector("#clock");
const time = document.querySelector("#time");
const status = document.querySelector("#status");
const progress = document.querySelector("#progress");
const heading = document.querySelector("#title");
const toggle = document.querySelector("#toggle");
const reset = document.querySelector("#reset");
const durationOptions = document.querySelectorAll(".duration-option");

let state = "ready";
let durationMs = DEFAULT_DURATION_MS;
let remainingMs = durationMs;
let deadline = 0;
let animationFrame = 0;
let completionTimer = 0;
let audioContext;

progress.style.strokeDasharray = CIRCUMFERENCE;
progress.style.strokeDashoffset = 0;

function ensureAudio() {
  audioContext ??= new AudioContext();
  if (audioContext.state === "suspended") audioContext.resume();
}

function ding() {
  ensureAudio();
  const now = audioContext.currentTime;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.45, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
  gain.connect(audioContext.destination);

  for (const [frequency, volume] of [[880, 1], [1320, 0.28], [1760, 0.12]]) {
    const oscillator = audioContext.createOscillator();
    const harmonicGain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    harmonicGain.gain.value = volume;
    oscillator.connect(harmonicGain).connect(gain);
    oscillator.start(now);
    oscillator.stop(now + 1.2);
  }
}

function render() {
  const shownSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(shownSeconds / 60);
  const seconds = shownSeconds % 60;
  time.textContent = `${minutes}:${String(seconds).padStart(2, "0")}`;
  progress.style.strokeDashoffset = CIRCUMFERENCE * (1 - remainingMs / durationMs);
  clock.classList.toggle("finished", state === "finished");

  status.textContent = {
    ready: "Ready",
    running: "Speaking",
    paused: "Paused",
    finished: "Time's up",
  }[state];

  toggle.textContent = state === "running" ? "Pause" : state === "finished" ? "Start again" : "Start";
  document.title = `${time.textContent} · Standup Timer`;
}

function finish() {
  if (state !== "running") return;
  cancelAnimationFrame(animationFrame);
  clearTimeout(completionTimer);
  animationFrame = 0;
  completionTimer = 0;
  remainingMs = 0;
  state = "finished";
  render();
  ding();
}

function tick() {
  remainingMs = Math.max(0, deadline - performance.now());
  if (remainingMs === 0) {
    finish();
    return;
  }

  render();
  animationFrame = requestAnimationFrame(tick);
}

function start() {
  ensureAudio();
  if (state === "finished") remainingMs = durationMs;
  state = "running";
  deadline = performance.now() + remainingMs;
  completionTimer = setTimeout(finish, remainingMs);
  animationFrame = requestAnimationFrame(tick);
  render();
}

function pause() {
  cancelAnimationFrame(animationFrame);
  clearTimeout(completionTimer);
  remainingMs = Math.max(0, deadline - performance.now());
  animationFrame = 0;
  completionTimer = 0;
  state = remainingMs === 0 ? "finished" : "paused";
  render();
}

function resetTimer() {
  cancelAnimationFrame(animationFrame);
  clearTimeout(completionTimer);
  animationFrame = 0;
  completionTimer = 0;
  remainingMs = durationMs;
  state = "ready";
  render();
}

function selectDuration(option) {
  const selectedDurationMs = Number(option.dataset.seconds) * 1000;
  if (selectedDurationMs === durationMs) return;

  durationMs = selectedDurationMs;
  heading.textContent = `Your ${option.dataset.seconds} seconds`;
  for (const durationOption of durationOptions) {
    durationOption.setAttribute("aria-pressed", String(durationOption === option));
  }
  resetTimer();
}

toggle.addEventListener("click", () => state === "running" ? pause() : start());
for (const option of durationOptions) {
  option.addEventListener("click", () => selectDuration(option));
}
reset.addEventListener("click", resetTimer);
document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat || event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  state === "running" ? pause() : start();
});

render();
