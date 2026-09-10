const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const clock = document.querySelector("#clock");
const time = document.querySelector("#time");
const status = document.querySelector("#status");
const progress = document.querySelector("#progress");
const heading = document.querySelector("#title");
const toggle = document.querySelector("#toggle");
const reset = document.querySelector("#reset");
const sound = document.querySelector("#sound");
const presence = document.querySelector("#presence");
const durationOptions = document.querySelectorAll(".duration-option");
const actor = crypto.randomUUID();

let state = TimerState.initial();
let animationFrame = 0;
let completionTimer = 0;
let shouldDing = false;
let audioContext;
let collaboration;
let connectionGeneration = 0;

progress.style.strokeDasharray = CIRCUMFERENCE;
progress.style.strokeDashoffset = 0;

async function ensureAudio() {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === "suspended") await audioContext.resume();
    sound.textContent = audioContext.state === "running" ? "Sound enabled" : "Enable sound";
    sound.disabled = audioContext.state === "running";
  } catch (error) {
    sound.textContent = "Sound unavailable";
    console.warn("Could not enable timer audio", error);
  }
}

function ding() {
  if (audioContext?.state !== "running") return;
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

function tick() {
  cancelAnimationFrame(animationFrame);
  clearTimeout(completionTimer);
  animationFrame = 0;
  completionTimer = 0;
  const now = Date.now();
  const remainingMs = TimerState.remaining(state, now);
  const phase = TimerState.phase(state, now);
  const shownSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(shownSeconds / 60);
  const seconds = shownSeconds % 60;
  time.textContent = `${minutes}:${String(seconds).padStart(2, "0")}`;
  progress.style.strokeDashoffset = CIRCUMFERENCE * (1 - remainingMs / state.durationMs);
  clock.classList.toggle("finished", phase === "finished");
  status.textContent = {
    ready: "Ready",
    running: "Speaking",
    paused: "Paused",
    finished: "Time's up",
  }[phase];
  toggle.textContent = phase === "running" ? "Pause" : phase === "finished" ? "Start again" : "Start";
  heading.textContent = `Your ${state.durationMs / 1000} seconds`;
  for (const option of durationOptions) {
    option.setAttribute("aria-pressed", String(Number(option.dataset.seconds) * 1000 === state.durationMs));
  }
  document.title = `${time.textContent} · Standup Timer`;

  if (phase === "running") {
    animationFrame = requestAnimationFrame(tick);
    completionTimer = setTimeout(tick, remainingMs);
  } else if (shouldDing) {
    shouldDing = false;
    if (phase === "finished") ding();
  }
}

function applyState(next) {
  state = next;
  shouldDing = TimerState.phase(state, Date.now()) === "running";
  tick();
}

function dispatch(command) {
  void ensureAudio();
  applyState(TimerState.change(state, command, actor, Date.now()));
  collaboration?.publish(state);
}

async function connect() {
  const generation = ++connectionGeneration;
  presence.textContent = "Connecting to shared room…";
  try {
    const { joinRoom } = await import("https://esm.sh/trystero@0.25.4");
    if (generation !== connectionGeneration) return;
    const onError = (error) => {
      presence.textContent = "Sync interrupted · timer works locally";
      console.warn("Timer collaboration unavailable", error);
    };
    const room = joinRoom(
      { appId: `standup-timer:${location.host}` },
      "site-wide-v1",
      { onJoinError: onError },
    );
    collaboration = connectCollaboration(room, {
      getState: () => state,
      receiveState(incoming) {
        const merged = TimerState.merge(state, incoming);
        if (merged !== state) {
          applyState(merged);
          collaboration.publish(state);
        }
      },
      onPeers(count) {
        presence.textContent = count
          ? `${count + 1} connected · shared timer`
          : "Only you connected · looking for peers";
      },
      onError,
    });
  } catch (error) {
    if (generation !== connectionGeneration) return;
    presence.textContent = "Sharing unavailable · timer works locally";
    console.warn("Could not connect to shared timer", error);
  }
}

toggle.addEventListener("click", () => dispatch({ type: "toggle" }));
reset.addEventListener("click", () => dispatch({ type: "reset" }));
sound.addEventListener("click", ensureAudio);
for (const option of durationOptions) {
  option.addEventListener("click", () => {
    const durationMs = Number(option.dataset.seconds) * 1000;
    if (durationMs !== state.durationMs) dispatch({ type: "duration", durationMs });
  });
}
document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat || event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  dispatch({ type: "toggle" });
});
document.addEventListener("visibilitychange", tick);
window.addEventListener("pagehide", () => {
  connectionGeneration++;
  collaboration?.close();
  collaboration = undefined;
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    tick();
    void connect();
  }
});

tick();
void connect();
