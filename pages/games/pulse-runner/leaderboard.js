// The publishable key identifies the project. Access is restricted by the
// database grants in supabase/migrations, including auth.uid() for writes.
const leaderboard = (() => {
  const url = "https://vflttitaimvmefijtibh.supabase.co";
  const publishableKey = "sb_publishable_Zi4AUerpeqZ8g3qbe0qTVw_EEMa4rGp";
  const dialog = document.querySelector("#scores");
  const form = dialog.querySelector("#post-run");
  const input = dialog.querySelector("#pilot-name");
  const postStatus = dialog.querySelector("#post-status");
  const boardStatus = dialog.querySelector("#board-status");
  const rows = dialog.querySelector("#ranking");
  const refresh = dialog.querySelector("#refresh-scores");
  const periods = dialog.querySelectorAll("[data-period]");
  const runKey = "thunder-wing-runs-v1";
  const number = new Intl.NumberFormat("en-US");
  const date = new Intl.DateTimeFormat("en", {month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  let period = "all";
  let current;
  let posting = false;
  let loading;
  let sdk;
  let persisted = true;

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch { return false; }
  }

  const saved = read(runKey, []);
  const runs = Array.isArray(saved) ? saved.filter(run =>
    run && typeof run.id === "string" && Number.isInteger(run.score) &&
    Number.isInteger(run.wave) && Number.isFinite(run.time) && Number.isInteger(run.ms)
  ).slice(0,10) : [];

  // Record once after the final simulation tick. Never upload in the background.
  function record(score, wave, elapsed) {
    if (score <= 0) return;
    const id = crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),
      b => b.toString(16).padStart(2, "0")).join("");
    runs.unshift({id,score,wave,ms:Math.round(elapsed*1000),time:Date.now()});
    runs.splice(10);
    persisted = write(runKey, runs);
  }

  function status(message, isError = false) {
    postStatus.textContent = message;
    postStatus.classList.toggle("error", isError);
  }

  input.oninput = () => {
    if (postStatus.classList.contains("error") && persisted) status("");
  };

  function chooseRun(run) {
    current = run;
    form.hidden = !run;
    status(persisted ? "" : "Device storage unavailable. Keep this page open to post.", !persisted);
    if (!run) return;
    dialog.querySelector("#run-score").textContent = number.format(run.score) + " pts";
    dialog.querySelector("#run-wave").textContent = "Wave " + run.wave;
    input.value = run.pending || read("thunder-wing-pilot", "");
    dialog.scrollTop = 0;
  }

  function renderRows(entries, device) {
    rows.replaceChildren();
    entries.forEach((entry,index) => {
      const row = document.createElement("li");
      const rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = device ? "·" : index + 1;
      const name = document.createElement("div");
      name.className = "pilot";
      name.textContent = device ? (entry.posted ? entry.nickname : "On device") : entry.nickname;
      const detail = document.createElement("span");
      detail.textContent = "Wave " + entry.wave + " · " + date.format(new Date(device ? entry.time : entry.achieved_at));
      name.append(detail);
      const points = document.createElement("strong");
      points.textContent = number.format(entry.score);
      row.append(rank,name,points);
      if (device && !entry.posted && !posting && current !== entry) {
        const button = document.createElement("button");
        button.textContent = "Select";
        button.type = "button";
        button.onclick = () => {
          chooseRun(entry);
          renderRows(runs,true);
          input.focus();
        };
        row.append(button);
      }
      rows.append(row);
    });
  }

  async function showBoard(next = period) {
    loading?.abort();
    period = next;
    const device = period === "device";
    periods.forEach(button => button.setAttribute("aria-pressed", button.dataset.period === period));
    dialog.querySelector("#board-caption").textContent = device ? "Last 10 scored runs on this device" : "Global top 10";
    dialog.querySelector("#board-note").textContent = device
      ? "Scores are private until you post them."
      : "Best score per pilot. Days start at 00:00 UTC and weeks start Monday. Ranks use the submission date.";
    refresh.hidden = device;
    rows.replaceChildren();
    if (device) {
      boardStatus.textContent = runs.length ? "" : "Finish a flight with points to see it here.";
      renderRows(runs,true);
      return;
    }
    const request = new AbortController();
    loading = request;
    const timer = setTimeout(() => request.abort(), 9000);
    boardStatus.textContent = "Loading scores…";
    const cacheKey = "thunder-wing-board-" + period;
    try {
      // Viewing scores does not create a player or transmit a session token.
      const response = await fetch(url + "/rest/v1/rpc/thunder_top", {
        method:"POST", signal:request.signal,
        headers:{apikey:publishableKey, "Content-Type":"application/json"},
        body:JSON.stringify({p_period:period})
      });
      if (!response.ok) throw new Error("Leaderboard unavailable");
      const list = await response.json();
      if (request !== loading || period !== next || !dialog.open) return;
      renderRows(list,false);
      write(cacheKey, {time:Date.now(),list});
      boardStatus.textContent = list.length ? "" : "No scores yet. Be the first to post a flight.";
    } catch {
      if (request !== loading || period !== next || !dialog.open) return;
      const cached = read(cacheKey, null);
      boardStatus.textContent = "Unable to refresh. You can still play and save scores on this device.";
      if (cached && Array.isArray(cached.list) && cached.list.length) {
        boardStatus.textContent = "Showing results saved " + date.format(cached.time) + ".";
        renderRows(cached.list,false);
      }
    } finally {
      clearTimeout(timer);
    }
  }

  // The Supabase client loads only when the player chooses to post.
  function client() {
    if (sdk) return sdk;
    sdk = new Promise((resolve,reject) => {
      const script = document.createElement("script");
      script.src = "../../../assets/vendor/supabase/supabase-2.121.0.js";
      script.onerror = () => reject(new Error("Client unavailable"));
      script.onload = resolve;
      document.head.appendChild(script);
    }).then(() => window.supabase.createClient(url, publishableKey, {
        auth:{storageKey:"thunder-wing-session",detectSessionInUrl:false,autoRefreshToken:false},
        global:{fetch:(resource,init) => fetch(resource,{...init,signal:AbortSignal.timeout(10000)})}
    })).catch(error => {
      sdk = null;
      throw error;
    });
    return sdk;
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (posting || !current || current.posted) return;
    const run = current;
    const nickname = input.value.trim().normalize("NFC");
    if (!/^[\p{L}\p{N} ._-]{1,16}$/u.test(nickname)) {
      status("Use 1–16 letters, numbers, spaces, dots, hyphens or underscores.",true);
      input.focus();
      return;
    }
    if (!navigator.onLine) return status("Offline. Reconnect to post your score.",true);
    posting = true;
    run.pending = nickname;
    persisted = write(runKey,runs);
    form.querySelector("button").disabled = input.disabled = true;
    if (period === "device") renderRows(runs,true);
    status("Posting score…");
    try {
      const db = await client();
      const {data,error} = await db.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        const login = await db.auth.signInAnonymously();
        if (login.error) throw login.error;
      }
      const result = await db.rpc("thunder_submit", {
        p_nickname:nickname, p_run_id:run.id, p_score:run.score,
        p_wave:run.wave, p_elapsed_ms:run.ms
      });
      if (result.error || result.data !== true) throw result.error;
      run.posted = true;
      run.nickname = nickname;
      delete run.pending;
      persisted = write(runKey,runs);
      write("thunder-wing-pilot",nickname);
      chooseRun(null);
      status("Score posted. Only your best result counts in each period.");
    } catch (error) {
      let message = "Could not post. Try again when connected.";
      if (error?.code === "22023") message = "Invalid result or previously posted run. Try another flight.";
      if (error?.code === "P0001" || error?.status === 429) message = "Too many requests. Wait a moment and try again.";
      status(message,true);
    } finally {
      posting = false;
      form.querySelector("button").disabled = input.disabled = false;
      if (dialog.open) showBoard();
    }
  };

  function open(includeLatest) {
    if (dialog.open) return;
    if (!posting) chooseRun(includeLatest && !runs[0]?.posted ? runs[0] : null);
    dialog.showModal();
    showBoard(navigator.onLine ? "all" : "device");
  }

  periods.forEach(button => { button.onclick = () => showBoard(button.dataset.period); });
  refresh.onclick = () => showBoard();
  function close() {
    dialog.close();
    loading?.abort();
    canvas.focus({preventScroll:true});
    render();
  }
  dialog.querySelector("#close-scores").onclick = close;
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("click", event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom)) close();
  });
  return {open,record, isOpen:() => dialog.open, canPost:() => !!runs[0] && !runs[0].posted};
})();
