const REFRESH = 14000;
const FRESH_FOR = 20000;
const REQUEST_LIMIT = 8000;

export function confirmedCount(value, httpStatus) {
  if (!value || (value.ok !== true && httpStatus !== 409) ||
    !Number.isSafeInteger(value.joined) || !Number.isSafeInteger(value.capacity) ||
    !Number.isSafeInteger(value.available) || ![20, 25].includes(value.capacity) || value.joined < 12 || typeof value.enrollmentOpen !== 'boolean' ||
    value.available !== value.capacity - value.joined || value.available < 0 ||
    (value.available === 0 && value.enrollmentOpen) || (httpStatus === 409 && value.available !== 0)) return null;
  return { joined: value.joined, capacity: value.capacity, available: value.available, enrollmentOpen: value.enrollmentOpen };
}

export function createWaitlist({ api, render, fetcher = fetch, clock = Date.now,
  setTimer = setTimeout, clearTimer = clearTimeout }) {
  let active = false, visibleForm = false, snapshot = null, lastAt = 0, nextTimer, expiryTimer, flight = null;
  let message = '', state = api ? 'checking' : 'unavailable';
  function show() {
    const live = !!snapshot && active && clock() - lastAt < FRESH_FOR;
    render({ count: live ? snapshot : null, live, state, message, submitting: flight?.method === 'POST',
      canJoin: live && !['checking','unavailable'].includes(state) && snapshot.enrollmentOpen && snapshot.available > 0 && visibleForm && !flight });
  }
  function timersOff() { clearTimer(nextTimer); clearTimer(expiryTimer); }
  function resetPoll() {
    clearTimer(nextTimer);
    if (api && active) nextTimer = setTimer(() => void refresh(), REFRESH);
  }
  function observe(data) {
    snapshot = data; lastAt = clock(); state = 'ready';
    clearTimer(expiryTimer);
    expiryTimer = setTimer(() => { snapshot = null; state = 'checking'; show(); }, FRESH_FOR);
  }
  function detachFlight() {
    const old = flight;
    if (old) { flight = null; clearTimer(old.limit); old.abort.abort(); }
    return old?.method;
  }
  async function run(method, form) {
    const round = { method, abort: new AbortController(), limit: null };
    flight = round;
    round.limit = setTimer(() => {
      if (flight !== round) return;
      detachFlight();
      state = 'unavailable';
      snapshot = null;
      if (method === 'POST') message = 'We couldn’t confirm the submission. Check availability before trying again.';
      show(); resetPoll();
    }, REQUEST_LIMIT);
    show();
    try {
      const res = await fetcher(api + (method === 'POST' ? '/api/join' : '/api/count'), {
        method, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: round.abort.signal,
        ...(form ? { body: new URLSearchParams(form) } : {})
      });
      if (flight !== round || !active) return false;
      const valid = res.ok || (method === 'POST' && res.status === 409);
      if (!valid) {
        if(method==='POST'&&res.status===423){snapshot=null;state='checking';message='Waitlist enrollment is paused.';return false;}
        if (method === 'POST' && (res.status === 400 || res.status === 429)) {
          message = res.status === 429 ? 'Too many attempts. Try again in a few minutes.' : 'Check your email address and try again.';
          return false;
        }
        throw Error('unavailable');
      }
      const data = await res.json();
      if (flight !== round || !active) return false;
      const count = confirmedCount(data,res.status);
      if (!count) throw Error('unconfirmed');
      observe(count);
      if (method === 'POST') {
        message = res.status === 409 ? 'The waitlist is full. No place was added.' :
          data.alreadyListed === true ? 'You’re already on the waitlist.' : 'Request received. We’ll email you if your place is approved.';
        return res.ok;
      }
      return true;
    } catch {
      if (flight === round) {
        snapshot = null; state = 'unavailable';
        if (method === 'POST') message = 'We couldn’t confirm the submission. Check availability before trying again.';
      }
      return false;
    } finally {
      if (flight === round) {
        clearTimer(round.limit); flight = null; show(); resetPoll();
      }
    }
  }
  function refresh() {
    if (!api || !active || flight) return Promise.resolve(false);
    return run('GET');
  }
  function visibility({ sectionVisible, formVisible, documentVisible }) {
    const wasActive = active;
    const wasFormVisible = visibleForm;
    active = Boolean(sectionVisible && documentVisible);
    visibleForm = Boolean(formVisible && documentVisible);
    if ((!active && wasActive) || (wasFormVisible && !visibleForm && flight?.method === 'POST')) {
      timersOff();
      if (detachFlight() === 'POST') message = 'Submission wasn’t confirmed. Check availability before trying again.';
      snapshot = null; state = api ? 'checking' : 'unavailable';
      if (active) void refresh();
    } else if (active && !wasActive && api) {
      state = 'checking';
      void refresh();
    }
    show();
  }
  function submit({email,website}) {
    if (!api || !active || !visibleForm || !snapshot?.enrollmentOpen || snapshot.available === 0 || clock() - lastAt >= FRESH_FOR || flight) {
      return Promise.resolve(false);
    }
    message = ''; clearTimer(nextTimer);
    return run('POST',{email,website});
  }
  show();
  return { visibility, refresh, submit };
}

export function mountWaitlist(doc = document, win = window) {
  const section = doc.querySelector('#waitlist[data-wl-api]');
  const banner = doc.querySelector('#gm-waitlist-banner');
  if (!section || !banner) return;
  let api = null;
  try {
    const candidate = new URL(section.dataset.wlApi);
    if (candidate.protocol === 'https:' && candidate.origin === candidate.href.replace(/\/$/,'') && !candidate.username && !candidate.password) api=candidate.origin;
  } catch {}
  const form = section.querySelector('form'), email = form.querySelector('[type=email]'), button = form.querySelector('button');
  const meter = section.querySelector('progress'), feedback = form.querySelector('[role=status]');
  const counts = doc.querySelectorAll('[data-wl-count]'), live = doc.querySelectorAll('[data-wl-live]');
  const ctl = createWaitlist({ api, render(view) {
    const countText = view.count ? `${view.count.joined} of ${view.count.capacity} joined · ${view.count.available} ${view.count.available === 1 ? 'place' : 'places'} left` :
      !api ? 'Preview only' : view.state==='unavailable' ? 'Check back for open places' : 'Checking availability…';
    counts.forEach(node => { if(node.textContent!==countText)node.textContent=countText; });
    live.forEach(node => { node.hidden = !view.live; });
    meter.hidden = !view.count;
    if (view.count) { meter.max = view.count.capacity; meter.value = view.count.joined; }
    button.disabled = !view.canJoin;
    email.disabled = !view.canJoin && !view.submitting;
    if (feedback.textContent !== view.message) feedback.textContent = view.message;
    button.textContent = !api ? 'Waitlist preview' : view.submitting ? 'Checking your place…' : view.count?.available === 0 ? 'Waitlist full' : view.count?.enrollmentOpen === false ? 'Waitlist paused' : 'Join the waitlist';
  }});
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const args=new FormData(form);
    if(await ctl.submit({email:String(args.get('email')||''),website:String(args.get('website')||'')})) form.reset();
  });
  const shown = new Set();
  function sync() { ctl.visibility({ sectionVisible:shown.size>0, formVisible:shown.has(section), documentVisible:!doc.hidden }); }
  const observer = new win.IntersectionObserver(entries => {
    for(const item of entries) if(item.isIntersecting)shown.add(item.target); else shown.delete(item.target);
    sync();
  }, {threshold:0});
  observer.observe(banner); observer.observe(section);
  doc.addEventListener('visibilitychange',sync);
  win.addEventListener('pagehide',()=>{ctl.visibility({ sectionVisible:false, formVisible:false, documentVisible:false });});
  win.addEventListener('pageshow',sync);
}
if (typeof document !== 'undefined' && typeof window?.IntersectionObserver === 'function') mountWaitlist();
