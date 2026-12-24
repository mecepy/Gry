/* ==========================================================================
   MECEPY GRY — Uniwersalny Silnik Gier Solo (SDK: window.GameEngine v2.0)
   Moduły: Math2D, Tween, Pool, Events, Cards, Grid, ProcGen (RNG/Noise/Maps),
           Physics (2D/SpatialHash/Raycast), Shader (WebGL), Lighting2D,
           Camera, Particles, Canvas, AI (A* / FlowField / Steering), FSM,
           Input (Buffer/Gamepad/Joystick), Loop (TimeScale/Hitstop),
           History, Storage (Rangi + Odznaki), Theme, FX, Stage
   Zero zależności zewnętrznych · Zero emoji · Pełna wsteczna zgodność v1.x
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'mecepy_gry_data_v1';

  const registry = new Map(); // id -> game module definition
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function sfx() { return window.GameSound || null; }
  function art() { return window.GameArt || null; }
  function ranksApi() { return window.MecepyRanks || null; }
  function badgesApi() { return window.MecepyBadges || null; }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(rem).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatDurationShort(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s < 60) return `${s}s`;
    const mins = Math.floor(s / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
  }

  function localDateKey(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function diffCalendarDays(prevKey, nextKey) {
    if (!prevKey || !nextKey) return null;
    const a = String(prevKey).split('-').map(Number);
    const b = String(nextKey).split('-').map(Number);
    if (a.length !== 3 || b.length !== 3) return null;
    const utcA = Date.UTC(a[0], a[1] - 1, a[2]);
    const utcB = Date.UTC(b[0], b[1] - 1, b[2]);
    return Math.round((utcB - utcA) / 86400000);
  }

  function isReducedMotion() {
    if (document.documentElement.dataset.reduceMotion === 'on') return true;
    try {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  // =========================================================================
  // 1. REJESTR MODUŁÓW GIER (gra-*.js)
  // =========================================================================
  function register(id, definition) {
    const key = String(id || '').trim().toLowerCase();
    if (!key || !definition || typeof definition.mount !== 'function') {
      throw new Error('GameEngine.register wymaga poprawnego id oraz funkcji mount(ctx).');
    }
    registry.set(key, definition);
    window.dispatchEvent(new CustomEvent('mg:game-registered', { detail: { id: key } }));
    return definition;
  }

  function getModule(id) {
    return registry.get(String(id || '').trim().toLowerCase()) || null;
  }

  function hasModule(id) {
    return registry.has(String(id || '').trim().toLowerCase());
  }

  function listRegistered() {
    return Array.from(registry.keys());
  }

  // =========================================================================
  // 2. MODUŁ MATEMATYCZNY I WEKTORY 2D (GameEngine.Math2D)
  // =========================================================================
  const TAU = Math.PI * 2;
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const EPSILON = 1e-6;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function invLerp(a, b, v) {
    if (Math.abs(b - a) < EPSILON) return 0;
    return (v - a) / (b - a);
  }

  function remap(v, inMin, inMax, outMin, outMax, clamped = false) {
    let t = invLerp(inMin, inMax, v);
    if (clamped) t = clamp(t, 0, 1);
    return lerp(outMin, outMax, t);
  }

  // Niezależna od FPS interpolacja wykładnicza (idealna pod kamerę i ruch)
  function damp(a, b, lambda, dt) {
    return lerp(a, b, 1 - Math.exp(-lambda * Math.max(0, dt)));
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp(invLerp(edge0, edge1, x), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smootherstep(edge0, edge1, x) {
    const t = clamp(invLerp(edge0, edge1, x), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function wrap(v, min, max) {
    const range = max - min;
    if (range <= 0) return min;
    return ((((v - min) % range) + range) % range) + min;
  }

  function approach(cur, target, maxDelta) {
    if (cur < target) return Math.min(cur + maxDelta, target);
    if (cur > target) return Math.max(cur - maxDelta, target);
    return target;
  }

  function approx(a, b, eps = EPSILON) {
    return Math.abs(a - b) <= eps;
  }

  function normalizeAngle(rad) {
    return wrap(rad, -Math.PI, Math.PI);
  }

  function angleDiff(fromRad, toRad) {
    return normalizeAngle(toRad - fromRad);
  }

  function lerpAngle(fromRad, toRad, t) {
    return fromRad + angleDiff(fromRad, toRad) * t;
  }

  function bezierQuad(p0, p1, p2, t, out) {
    const u = 1 - t;
    const uu = u * u;
    const tt = t * t;
    const ut2 = 2 * u * t;
    if (typeof p0 === 'number') {
      return uu * p0 + ut2 * p1 + tt * p2;
    }
    const res = out || { x: 0, y: 0 };
    res.x = uu * p0.x + ut2 * p1.x + tt * p2.x;
    res.y = uu * p0.y + ut2 * p1.y + tt * p2.y;
    return res;
  }

  function bezierCubic(p0, p1, p2, p3, t, out) {
    const u = 1 - t;
    const uu = u * u;
    const uuu = uu * u;
    const tt = t * t;
    const ttt = tt * t;
    const c1 = 3 * uu * t;
    const c2 = 3 * u * tt;
    if (typeof p0 === 'number') {
      return uuu * p0 + c1 * p1 + c2 * p2 + ttt * p3;
    }
    const res = out || { x: 0, y: 0 };
    res.x = uuu * p0.x + c1 * p1.x + c2 * p2.x + ttt * p3.x;
    res.y = uuu * p0.y + c1 * p1.y + c2 * p2.y + ttt * p3.y;
    return res;
  }

  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  // Operacje na wektorach 2D (opcjonalny parametr `out` eliminuje alokacje GC)
  const Vec2 = Object.freeze({
    create: (x = 0, y = 0) => ({ x, y }),
    clone: (v) => ({ x: v.x, y: v.y }),
    set(out, x, y) { out.x = x; out.y = y; return out; },
    add(a, b, out) {
      const r = out || { x: 0, y: 0 };
      r.x = a.x + b.x; r.y = a.y + b.y;
      return r;
    },
    sub(a, b, out) {
      const r = out || { x: 0, y: 0 };
      r.x = a.x - b.x; r.y = a.y - b.y;
      return r;
    },
    scale(v, s, out) {
      const r = out || { x: 0, y: 0 };
      r.x = v.x * s; r.y = v.y * s;
      return r;
    },
    mul(a, b, out) {
      const r = out || { x: 0, y: 0 };
      r.x = a.x * b.x; r.y = a.y * b.y;
      return r;
    },
    lenSq: (v) => v.x * v.x + v.y * v.y,
    len: (v) => Math.hypot(v.x, v.y),
    distSq: (a, b) => {
      const dx = a.x - b.x; const dy = a.y - b.y;
      return dx * dx + dy * dy;
    },
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    norm(v, out) {
      const r = out || { x: 0, y: 0 };
      const l = Math.hypot(v.x, v.y);
      if (l > EPSILON) { r.x = v.x / l; r.y = v.y / l; }
      else { r.x = 0; r.y = 0; }
      return r;
    },
    limit(v, maxLen, out) {
      const r = out || { x: v.x, y: v.y };
      const lSq = v.x * v.x + v.y * v.y;
      if (lSq > maxLen * maxLen && lSq > EPSILON) {
        const s = maxLen / Math.sqrt(lSq);
        r.x = v.x * s; r.y = v.y * s;
      } else {
        r.x = v.x; r.y = v.y;
      }
      return r;
    },
    dot: (a, b) => a.x * b.x + a.y * b.y,
    cross: (a, b) => a.x * b.y - a.y * b.x,
    perp(v, out) {
      const r = out || { x: 0, y: 0 };
      const x = -v.y; const y = v.x;
      r.x = x; r.y = y;
      return r;
    },
    rotate(v, rad, out) {
      const r = out || { x: 0, y: 0 };
      const c = Math.cos(rad); const s = Math.sin(rad);
      const x = v.x * c - v.y * s;
      const y = v.x * s + v.y * c;
      r.x = x; r.y = y;
      return r;
    },
    angle: (v) => Math.atan2(v.y, v.x),
    fromAngle(rad, len = 1, out) {
      const r = out || { x: 0, y: 0 };
      r.x = Math.cos(rad) * len;
      r.y = Math.sin(rad) * len;
      return r;
    },
    lerp(a, b, t, out) {
      const r = out || { x: 0, y: 0 };
      r.x = a.x + (b.x - a.x) * t;
      r.y = a.y + (b.y - a.y) * t;
      return r;
    },
    reflect(v, normal, out) {
      const r = out || { x: 0, y: 0 };
      const d2 = 2 * (v.x * normal.x + v.y * normal.y);
      r.x = v.x - d2 * normal.x;
      r.y = v.y - d2 * normal.y;
      return r;
    },
    project(a, b, out) {
      const r = out || { x: 0, y: 0 };
      const bSq = b.x * b.x + b.y * b.y;
      if (bSq < EPSILON) { r.x = 0; r.y = 0; return r; }
      const s = (a.x * b.x + a.y * b.y) / bSq;
      r.x = b.x * s; r.y = b.y * s;
      return r;
    }
  });

  const Math2D = Object.freeze({
    PI: Math.PI,
    TAU,
    DEG2RAD,
    RAD2DEG,
    EPSILON,
    clamp,
    lerp,
    invLerp,
    remap,
    damp,
    smoothstep,
    smootherstep,
    wrap,
    approach,
    approx,
    degToRad: (d) => d * DEG2RAD,
    radToDeg: (r) => r * RAD2DEG,
    normalizeAngle,
    angleDiff,
    lerpAngle,
    bezierQuad,
    bezierCubic,
    catmullRom,
    Vec2
  });

  // =========================================================================
  // 3. SILNIK ANIMACJI TWEEN I KRZYWE EASING (GameEngine.Tween)
  // =========================================================================
  function easeOutBounce(t) {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) { t -= 1.5 / d1; return n1 * t * t + 0.75; }
    if (t < 2.5 / d1) { t -= 2.25 / d1; return n1 * t * t + 0.9375; }
    t -= 2.625 / d1;
    return n1 * t * t + 0.984375;
  }

  const EASING = Object.freeze({
    linear:     (t) => t,
    inQuad:     (t) => t * t,
    outQuad:    (t) => 1 - (1 - t) * (1 - t),
    inOutQuad:  (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    inCubic:    (t) => t * t * t,
    outCubic:   (t) => 1 - Math.pow(1 - t, 3),
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    inQuart:    (t) => t * t * t * t,
    outQuart:   (t) => 1 - Math.pow(1 - t, 4),
    inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
    inSine:     (t) => 1 - Math.cos((t * Math.PI) / 2),
    outSine:    (t) => Math.sin((t * Math.PI) / 2),
    inOutSine:  (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    inExpo:     (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
    outExpo:    (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    inOutExpo:  (t) => (t === 0 ? 0 : (t === 1 ? 1 : (t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2))),
    inBack:     (t) => 2.70158 * t * t * t - 1.70158 * t * t,
    outBack:    (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
    inOutBack:  (t) => {
      const c2 = 1.70158 * 1.525;
      return t < 0.5
        ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
        : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
    },
    inElastic:  (t) => (t === 0 ? 0 : (t === 1 ? 1 : -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * (TAU / 3)))),
    outElastic: (t) => (t === 0 ? 0 : (t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1)),
    inBounce:   (t) => 1 - easeOutBounce(1 - t),
    outBounce:  easeOutBounce
  });

  function resolveEase(ease) {
    if (typeof ease === 'function') return ease;
    return EASING[String(ease || 'outCubic')] || EASING.outCubic;
  }

  function createTweenManager() {
    const active = [];

    function addTween(target, props, opts = {}) {
      const keys = props ? Object.keys(props) : [];
      const dur = Math.max(0, Number(opts.duration !== undefined ? opts.duration : 0.3));
      const tw = {
        target,
        keys,
        from: {},
        to: {},
        duration: dur,
        delay: Math.max(0, Number(opts.delay) || 0),
        elapsed: 0,
        started: false,
        done: false,
        cancelled: false,
        ease: resolveEase(opts.ease),
        repeat: opts.repeat === Infinity ? Infinity : Math.max(0, parseInt(opts.repeat, 10) || 0),
        repeatsDone: 0,
        yoyo: Boolean(opts.yoyo),
        reversed: false,
        onStart: typeof opts.onStart === 'function' ? opts.onStart : null,
        onUpdate: typeof opts.onUpdate === 'function' ? opts.onUpdate : null,
        onComplete: typeof opts.onComplete === 'function' ? opts.onComplete : null,
        next: null,
        then(nextProps, nextOpts = {}) {
          const chained = { target, props: nextProps, opts: nextOpts, child: null };
          let tail = tw;
          while (tail.next) tail = tail.next;
          tail.next = chained;
          return {
            then(p2, o2) { return tw.then(p2, o2); },
            cancel() { tw.cancelled = true; }
          };
        },
        cancel() {
          tw.cancelled = true;
        }
      };

      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        tw.to[k] = Number(props[k]);
      }

      active.push(tw);
      return tw;
    }

    function captureStart(tw) {
      if (!tw.target) return;
      for (let i = 0; i < tw.keys.length; i++) {
        const k = tw.keys[i];
        tw.from[k] = Number(tw.target[k]) || 0;
      }
    }

    function update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      for (let i = active.length - 1; i >= 0; i--) {
        const tw = active[i];
        if (tw.cancelled || tw.done) {
          active.splice(i, 1);
          continue;
        }

        if (tw.delay > 0) {
          tw.delay -= step;
          if (tw.delay > 0) continue;
        }

        if (!tw.started) {
          tw.started = true;
          captureStart(tw);
          if (tw.onStart) tw.onStart(tw.target);
        }

        tw.elapsed += step;
        const rawT = tw.duration <= EPSILON ? 1 : clamp(tw.elapsed / tw.duration, 0, 1);
        const dirT = tw.reversed ? (1 - rawT) : rawT;
        const eased = tw.ease(dirT);

        if (tw.target) {
          for (let k = 0; k < tw.keys.length; k++) {
            const prop = tw.keys[k];
            tw.target[prop] = lerp(tw.from[prop], tw.to[prop], eased);
          }
        }

        if (tw.onUpdate) tw.onUpdate(tw.target, eased, rawT);

        if (rawT >= 1) {
          if (tw.repeatsDone < tw.repeat) {
            tw.repeatsDone += 1;
            tw.elapsed = 0;
            if (tw.yoyo) tw.reversed = !tw.reversed;
          } else {
            tw.done = true;
            active.splice(i, 1);
            if (tw.onComplete) tw.onComplete(tw.target);
            if (tw.next && !tw.cancelled) {
              const spawned = addTween(tw.next.target, tw.next.props, tw.next.opts);
              spawned.next = tw.next.next || null;
            }
          }
        }
      }
    }

    return {
      to: addTween,
      delay(sec, fn) {
        return addTween(null, null, { duration: 0, delay: sec, onComplete: fn });
      },
      sequence(steps) {
        if (!Array.isArray(steps) || !steps.length) return null;
        const first = addTween(steps[0].target, steps[0].props, steps[0].opts || {});
        let cursor = first;
        for (let i = 1; i < steps.length; i++) {
          const node = {
            target: steps[i].target,
            props: steps[i].props,
            opts: steps[i].opts || {},
            next: null
          };
          cursor.next = node;
          cursor = node;
        }
        return first;
      },
      update,
      cancel(tw) { if (tw) tw.cancelled = true; },
      cancelTarget(target) {
        for (let i = 0; i < active.length; i++) {
          if (active[i].target === target) active[i].cancelled = true;
        }
      },
      clear() { active.length = 0; },
      count: () => active.length
    };
  }

  const Tween = Object.freeze({
    EASING,
    create: createTweenManager
  });

  // =========================================================================
  // 4. OBJECT POOLING — ZERO-GC RECYKLING OBIEKTÓW (GameEngine.Pool)
  // =========================================================================
  function createPool(factoryFn, opts = {}) {
    if (typeof factoryFn !== 'function') {
      throw new Error('GameEngine.Pool.create wymaga funkcji fabrykującej obiekt.');
    }
    const max = Math.max(1, parseInt(opts.max, 10) || 1024);
    const initial = Math.min(max, Math.max(0, parseInt(opts.initial, 10) || 0));
    const resetFn = typeof opts.reset === 'function' ? opts.reset : null;
    const onReleaseFn = typeof opts.onRelease === 'function' ? opts.onRelease : null;

    const free = [];
    const active = [];
    let created = 0;

    for (let i = 0; i < initial; i++) {
      free.push(factoryFn());
      created++;
    }

    function acquire() {
      let item = null;
      if (free.length > 0) {
        item = free.pop();
      } else if (created < max) {
        item = factoryFn();
        created++;
      } else {
        return null;
      }
      if (resetFn) resetFn.apply(null, [item].concat(Array.prototype.slice.call(arguments)));
      active.push(item);
      return item;
    }

    function releaseAt(index) {
      if (index < 0 || index >= active.length) return false;
      const item = active[index];
      const last = active.pop();
      if (index < active.length) active[index] = last;
      if (onReleaseFn) onReleaseFn(item);
      free.push(item);
      return true;
    }

    function release(item) {
      const idx = active.indexOf(item);
      if (idx < 0) return false;
      return releaseAt(idx);
    }

    function releaseAll() {
      while (active.length > 0) {
        const item = active.pop();
        if (onReleaseFn) onReleaseFn(item);
        free.push(item);
      }
    }

    function forEach(fn) {
      for (let i = active.length - 1; i >= 0; i--) {
        if (i >= active.length) i = active.length - 1;
        if (i < 0) break;
        const res = fn(active[i], i);
        if (res === false) releaseAt(i);
      }
    }

    return {
      acquire,
      release,
      releaseAt,
      releaseAll,
      forEach,
      getActive: () => active,
      activeCount: () => active.length,
      freeCount: () => free.length,
      stats: () => ({ active: active.length, free: free.length, created, max })
    };
  }

  const Pool = Object.freeze({ create: createPool });

  // =========================================================================
  // 5. LOKALNA SZYNA ZDARZEŃ (GameEngine.Events)
  // =========================================================================
  function createEventBus() {
    const map = new Map();

    function on(event, fn) {
      if (!event || typeof fn !== 'function') return () => {};
      let set = map.get(event);
      if (!set) {
        set = new Set();
        map.set(event, set);
      }
      set.add(fn);
      return () => off(event, fn);
    }

    function once(event, fn) {
      if (!event || typeof fn !== 'function') return () => {};
      const wrapper = (payload) => {
        off(event, wrapper);
        fn(payload);
      };
      return on(event, wrapper);
    }

    function off(event, fn) {
      const set = map.get(event);
      if (!set) return;
      set.delete(fn);
      if (set.size === 0) map.delete(event);
    }

    function emit(event, payload) {
      const set = map.get(event);
      if (!set || set.size === 0) return 0;
      const list = Array.from(set);
      for (let i = 0; i < list.length; i++) {
        list[i](payload);
      }
      return list.length;
    }

    function clear(event) {
      if (event) map.delete(event);
      else map.clear();
    }

    function listenerCount(event) {
      if (event) {
        const set = map.get(event);
        return set ? set.size : 0;
      }
      let total = 0;
      map.forEach((set) => { total += set.size; });
      return total;
    }

    return { on, once, off, emit, clear, listenerCount };
  }

  const Events = Object.freeze({ create: createEventBus });

  // =========================================================================
  // 6. MODUŁ KARCIANY (GameEngine.Cards — 100% zgodny z Pasjansem)
  // =========================================================================
  const SUITS = Object.freeze(['spades', 'hearts', 'diamonds', 'clubs']);
  const RANKS = Object.freeze(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
  const RANK_VALUES = Object.freeze({
    A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7,
    '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13
  });

  function isRed(card) {
    const s = typeof card === 'string' ? card : (card && card.suit);
    return s === 'hearts' || s === 'diamonds';
  }

  function isBlack(card) {
    const s = typeof card === 'string' ? card : (card && card.suit);
    return s === 'spades' || s === 'clubs';
  }

  function isOppositeColor(a, b) {
    if (!a || !b) return false;
    return isRed(a) !== isRed(b);
  }

  function isSameSuit(a, b) {
    if (!a || !b) return false;
    return a.suit === b.suit;
  }

  function rankValue(rankOrCard) {
    const r = typeof rankOrCard === 'string' ? rankOrCard : (rankOrCard && rankOrCard.rank);
    return RANK_VALUES[String(r || '').toUpperCase()] || 0;
  }

  function createDeck(opts = {}) {
    const decks = Math.max(1, Math.min(8, parseInt(opts.decks, 10) || 1));
    const faceUp = Boolean(opts.faceUp);
    const suits = Array.isArray(opts.suits) && opts.suits.length ? opts.suits : SUITS;
    const deck = [];

    for (let d = 0; d < decks; d++) {
      for (let s = 0; s < suits.length; s++) {
        const suit = suits[s];
        for (let r = 0; r < RANKS.length; r++) {
          const rank = RANKS[r];
          deck.push({
            uid: `${d}_${suit}_${rank}`,
            suit,
            rank,
            value: RANK_VALUES[rank],
            color: isRed(suit) ? 'red' : 'black',
            faceUp
          });
        }
      }
    }
    return deck;
  }

  function shuffle(list, rng = Math.random) {
    const copy = Array.isArray(list) ? list.slice() : [];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function canStackTableau(movingCard, targetCard, mode = 'alternate') {
    if (!movingCard) return false;
    if (!targetCard) {
      if (mode === 'klondike') return movingCard.value === 13;
      return true;
    }
    if (!targetCard.faceUp) return false;
    if (movingCard.value !== targetCard.value - 1) return false;
    if (mode === 'sameSuit') return movingCard.suit === targetCard.suit;
    if (mode === 'anySuit') return true;
    return isOppositeColor(movingCard, targetCard);
  }

  function canStackFoundation(card, topCard) {
    if (!card) return false;
    if (!topCard) return card.value === 1;
    return card.suit === topCard.suit && card.value === topCard.value + 1;
  }

  function createCardEl(card, opts = {}) {
    const el = document.createElement('div');
    const faceUp = opts.faceUp !== undefined ? Boolean(opts.faceUp) : Boolean(card && card.faceUp);
    el.className = 'mg-card';
    if (!faceUp) {
      el.classList.add('is-back');
    } else if (card && isRed(card)) {
      el.classList.add('is-red');
    }
    if (opts.selected) el.classList.add('is-selected');
    if (opts.extraClass) el.classList.add(opts.extraClass);

    if (card) {
      el.dataset.cardId = card.uid || `${card.suit}_${card.rank}`;
      el.dataset.suit = card.suit;
      el.dataset.rank = card.rank;
    }

    if (art() && typeof art().renderPlayingCard === 'function') {
      el.innerHTML = art().renderPlayingCard(card, { faceUp, minimal: Boolean(opts.minimal) });
    }
    return el;
  }

  const Cards = Object.freeze({
    SUITS,
    RANKS,
    RANK_VALUES,
    isRed,
    isBlack,
    isOppositeColor,
    isSameSuit,
    rankValue,
    createDeck,
    shuffle,
    canStackTableau,
    canStackFoundation,
    createCardEl
  });

  // =========================================================================
  // 7. MODUŁ PLANSZ I SIATEK 2D (GameEngine.Grid — rozszerzony)
  // =========================================================================
  function createGrid(rows, cols, fillFn = () => null) {
    const out = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push(typeof fillFn === 'function' ? fillFn(r, c) : fillFn);
      }
      out.push(row);
    }
    return out;
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.map((cell) => {
      if (cell && typeof cell === 'object') return Object.assign({}, cell);
      return cell;
    }));
  }

  function inBounds(grid, r, c) {
    return r >= 0 && r < grid.length && c >= 0 && c < (grid[0] ? grid[0].length : 0);
  }

  function forEachCell(grid, fn) {
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      for (let c = 0; c < row.length; c++) {
        fn(row[c], r, c);
      }
    }
  }

  function mapGrid(grid, fn) {
    return grid.map((row, r) => row.map((val, c) => fn(val, r, c)));
  }

  function findCell(grid, pred) {
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      for (let c = 0; c < row.length; c++) {
        if (pred(row[c], r, c)) return { r, c, value: row[c] };
      }
    }
    return null;
  }

  function countCells(grid, pred) {
    let n = 0;
    forEachCell(grid, (val, r, c) => { if (pred(val, r, c)) n++; });
    return n;
  }

  function rotateGridCW(grid) {
    const rows = grid.length;
    const cols = rows ? grid[0].length : 0;
    const out = createGrid(cols, rows, null);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out[c][rows - 1 - r] = grid[r][c];
      }
    }
    return out;
  }

  function rotateGridCCW(grid) {
    const rows = grid.length;
    const cols = rows ? grid[0].length : 0;
    const out = createGrid(cols, rows, null);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        out[cols - 1 - c][r] = grid[r][c];
      }
    }
    return out;
  }

  function getNeighbors(grid, r, c, includeDiag = false) {
    const dirs = includeDiag
      ? [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
      : [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const out = [];
    for (let i = 0; i < dirs.length; i++) {
      const nr = r + dirs[i][0];
      const nc = c + dirs[i][1];
      if (inBounds(grid, nr, nc)) {
        out.push({ r: nr, c: nc, value: grid[nr][nc] });
      }
    }
    return out;
  }

  function floodFill(grid, startR, startC, matchFn, includeDiag = false) {
    if (!inBounds(grid, startR, startC)) return [];
    const visited = new Set();
    const queue = [{ r: startR, c: startC }];
    const result = [];
    visited.add(`${startR},${startC}`);

    while (queue.length) {
      const cur = queue.shift();
      const val = grid[cur.r][cur.c];
      if (!matchFn(val, cur.r, cur.c)) continue;
      result.push(cur);

      const neigh = getNeighbors(grid, cur.r, cur.c, includeDiag);
      for (let i = 0; i < neigh.length; i++) {
        const key = `${neigh[i].r},${neigh[i].c}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ r: neigh[i].r, c: neigh[i].c });
        }
      }
    }
    return result;
  }

  function bindCellPointer(el, opts = {}) {
    if (!el) return () => {};
    const onPrimary = typeof opts.onPrimary === 'function' ? opts.onPrimary : null;
    const onSecondary = typeof opts.onSecondary === 'function' ? opts.onSecondary : null;
    const longPressMs = Math.max(220, Number(opts.longPressMs) || 400);

    let pressTimer = null;
    let longFired = false;
    let startX = 0;
    let startY = 0;

    const clearPress = () => {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    };

    const onContext = (e) => {
      e.preventDefault();
      if (onSecondary) onSecondary(e);
    };

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      longFired = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      clearPress();
      if (onSecondary) {
        pressTimer = setTimeout(() => {
          longFired = true;
          try { if (navigator.vibrate) navigator.vibrate(18); } catch (err) {}
          onSecondary(e);
        }, longPressMs);
      }
    };

    const onTouchMove = (e) => {
      if (!pressTimer || !e.touches || !e.touches.length) return;
      if (Math.hypot(e.touches[0].clientX - startX, e.touches[0].clientY - startY) > 12) {
        clearPress();
      }
    };

    const onTouchEnd = () => clearPress();

    const onClick = (e) => {
      if (longFired) {
        longFired = false;
        e.preventDefault();
        return;
      }
      if (onPrimary) onPrimary(e);
    };

    el.addEventListener('contextmenu', onContext);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('click', onClick);

    return () => {
      clearPress();
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('click', onClick);
    };
  }

  const Grid = Object.freeze({
    create: createGrid,
    clone: cloneGrid,
    inBounds,
    forEach: forEachCell,
    map: mapGrid,
    find: findCell,
    count: countCells,
    rotateCW: rotateGridCW,
    rotateCCW: rotateGridCCW,
    manhattan: (r1, c1, r2, c2) => Math.abs(r1 - r2) + Math.abs(c1 - c2),
    chebyshev: (r1, c1, r2, c2) => Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)),
    neighbors4: (g, r, c) => getNeighbors(g, r, c, false),
    neighbors8: (g, r, c) => getNeighbors(g, r, c, true),
    floodFill,
    bindCellPointer
  });

  // === KONIEC ETAPU 1/6 — WKLEJ ETAP 2/6 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 8. DETERMINISTYCZNY PRNG (Xoshiro128**), 7-BAG I LOOT TABLE (GameEngine.RNG)
  // =========================================================================
  function hashString(str) {
    const s = String(str == null ? '' : str);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function hash2D(x, y, seed = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0);
  }

  function normalizeSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) return (seed >>> 0) || 0x9E3779B9;
    if (typeof seed === 'string' && seed.length > 0) return hashString(seed) || 0x9E3779B9;
    return (((Date.now() ^ (Math.random() * 0xFFFFFFFF)) >>> 0) || 0x9E3779B9);
  }

  function dailySeed(salt = 'mecepy') {
    return hashString(`${localDateKey()}_${String(salt || '')}`);
  }

  function splitMix32(a) {
    let state = a >>> 0;
    return function nextWord() {
      state = (state + 0x9E3779B9) >>> 0;
      let t = Math.imul(state ^ (state >>> 16), 0x21F0AAAD);
      t = Math.imul(t ^ (t >>> 15), 0x735A2D97);
      return ((t ^ (t >>> 15)) >>> 0);
    };
  }

  function rotl32(x, k) {
    return ((x << k) | (x >>> (32 - k))) >>> 0;
  }

  function createRng(seed) {
    const numericSeed = normalizeSeed(seed);
    const sm = splitMix32(numericSeed);
    let s0 = sm();
    let s1 = sm();
    let s2 = sm();
    let s3 = sm();
    if ((s0 | s1 | s2 | s3) === 0) s0 = 0x9E3779B9;

    let hasSpareGauss = false;
    let spareGauss = 0;

    function nextUint32() {
      const result = Math.imul(rotl32(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
      const t = (s1 << 9) >>> 0;
      s2 = (s2 ^ s0) >>> 0;
      s3 = (s3 ^ s1) >>> 0;
      s1 = (s1 ^ s2) >>> 0;
      s0 = (s0 ^ s3) >>> 0;
      s2 = (s2 ^ t) >>> 0;
      s3 = rotl32(s3, 11);
      return result;
    }

    function next() {
      return nextUint32() / 4294967296;
    }

    function range(min, max) {
      return min + next() * (max - min);
    }

    function int(min, max) {
      const lo = Math.ceil(Math.min(min, max));
      const hi = Math.floor(Math.max(min, max));
      return lo + Math.floor(next() * (hi - lo + 1));
    }

    function chance(prob = 0.5) {
      return next() < prob;
    }

    function sign() {
      return next() < 0.5 ? -1 : 1;
    }

    function gaussian(mean = 0, stdDev = 1) {
      if (hasSpareGauss) {
        hasSpareGauss = false;
        return mean + spareGauss * stdDev;
      }
      let u = 0;
      let v = 0;
      let s = 0;
      do {
        u = next() * 2 - 1;
        v = next() * 2 - 1;
        s = u * u + v * v;
      } while (s >= 1 || s === 0);
      const mul = Math.sqrt((-2 * Math.log(s)) / s);
      spareGauss = v * mul;
      hasSpareGauss = true;
      return mean + u * mul * stdDev;
    }

    function pointOnCircle(radius = 1, out) {
      const a = next() * TAU;
      const r = out || { x: 0, y: 0 };
      r.x = Math.cos(a) * radius;
      r.y = Math.sin(a) * radius;
      return r;
    }

    function pointInCircle(radius = 1, out) {
      const a = next() * TAU;
      const dist = Math.sqrt(next()) * radius;
      const r = out || { x: 0, y: 0 };
      r.x = Math.cos(a) * dist;
      r.y = Math.sin(a) * dist;
      return r;
    }

    function pick(arr) {
      if (!Array.isArray(arr) || arr.length === 0) return undefined;
      return arr[Math.floor(next() * arr.length)];
    }

    function shuffleArr(arr, inPlace = false) {
      const target = inPlace ? arr : (Array.isArray(arr) ? arr.slice() : []);
      for (let i = target.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = target[i];
        target[i] = target[j];
        target[j] = tmp;
      }
      return target;
    }

    function pickMultiple(arr, count) {
      if (!Array.isArray(arr) || arr.length === 0 || count <= 0) return [];
      const copy = arr.slice();
      const n = Math.min(count, copy.length);
      for (let i = 0; i < n; i++) {
        const j = i + Math.floor(next() * (copy.length - i));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy.slice(0, n);
    }

    function weightedPick(items, weightFn) {
      if (!Array.isArray(items) || items.length === 0) return undefined;
      let total = 0;
      const weights = new Array(items.length);
      for (let i = 0; i < items.length; i++) {
        const w = typeof weightFn === 'function'
          ? Number(weightFn(items[i], i))
          : Number(items[i] && items[i].weight !== undefined ? items[i].weight : 1);
        const clean = w > 0 && Number.isFinite(w) ? w : 0;
        weights[i] = clean;
        total += clean;
      }
      if (total <= 0) return pick(items);
      let roll = next() * total;
      for (let i = 0; i < items.length; i++) {
        roll -= weights[i];
        if (roll <= 0) return items[i];
      }
      return items[items.length - 1];
    }

    function fork(salt = 'sub') {
      const derived = (hash2D(s0 ^ s2, s1 ^ s3, hashString(salt)) >>> 0) || 1;
      return createRng(derived);
    }

    function getState() {
      return { seed: numericSeed, s: [s0, s1, s2, s3], g: hasSpareGauss ? spareGauss : null };
    }

    function setState(st) {
      if (!st || !Array.isArray(st.s) || st.s.length !== 4) return false;
      s0 = st.s[0] >>> 0;
      s1 = st.s[1] >>> 0;
      s2 = st.s[2] >>> 0;
      s3 = st.s[3] >>> 0;
      if ((s0 | s1 | s2 | s3) === 0) s0 = 0x9E3779B9;
      if (typeof st.g === 'number' && Number.isFinite(st.g)) {
        hasSpareGauss = true;
        spareGauss = st.g;
      } else {
        hasSpareGauss = false;
        spareGauss = 0;
      }
      return true;
    }

    return {
      seed: numericSeed,
      nextUint32,
      next,
      float: next,
      range,
      int,
      chance,
      sign,
      gaussian,
      pointOnCircle,
      pointInCircle,
      pick,
      pickMultiple,
      shuffle: shuffleArr,
      weightedPick,
      fork,
      getState,
      setState
    };
  }

  function resolveRng(rngOrSeed) {
    if (rngOrSeed && typeof rngOrSeed.next === 'function') return rngOrSeed;
    return createRng(rngOrSeed);
  }

  // Shuffle Bag (np. 7-Bag do Tetrisa, bezpowtórzeniowa talia zdarzeń)
  function createBag(items, rngOrSeed) {
    const source = Array.isArray(items) ? items.slice() : [];
    const rng = resolveRng(rngOrSeed);
    let queue = [];

    function refill() {
      if (!source.length) return;
      const batch = rng.shuffle(source, false);
      for (let i = 0; i < batch.length; i++) queue.push(batch[i]);
    }

    function ensure(n) {
      if (!source.length) return;
      while (queue.length < n) refill();
    }

    function next() {
      if (!source.length) return undefined;
      ensure(1);
      return queue.shift();
    }

    function peek(count = 1) {
      if (!source.length) return [];
      const n = Math.max(1, parseInt(count, 10) || 1);
      ensure(n);
      return queue.slice(0, n);
    }

    return {
      next,
      peek,
      remaining: () => queue.length,
      reset() { queue = []; },
      getState: () => ({ queue: queue.slice(), rng: rng.getState() }),
      setState(st) {
        if (!st) return false;
        if (Array.isArray(st.queue)) queue = st.queue.slice();
        if (st.rng) rng.setState(st.rng);
        return true;
      }
    };
  }

  // Inteligentna tabela łupów z Pity Timerem, cooldownem i limitem serii
  function createLootTable(rawEntries, opts = {}) {
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);
    const entries = (Array.isArray(rawEntries) ? rawEntries : []).map((e, idx) => ({
      id: e.id !== undefined ? String(e.id) : `item_${idx}`,
      item: e.item !== undefined ? e.item : e,
      weight: Math.max(0, Number(e.weight !== undefined ? e.weight : 1) || 0),
      pityStep: Math.max(0, Number(e.pityStep) || 0),
      pityMax: Math.max(0, parseInt(e.pityMax, 10) || 0),
      cooldown: Math.max(0, parseInt(e.cooldown, 10) || 0),
      maxStreak: Math.max(0, parseInt(e.maxStreak, 10) || 0),
      misses: 0,
      cdLeft: 0
    }));

    let lastId = null;
    let streak = 0;
    let rolls = 0;

    function roll(customRng) {
      if (!entries.length) return null;
      const r = customRng && typeof customRng.next === 'function' ? customRng : rng;
      rolls += 1;

      // 1. Sprawdź twardy Pity Timer (pityMax) — gwarantowane trafienie
      let chosen = null;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e.pityMax > 0 && e.misses + 1 >= e.pityMax && e.cdLeft <= 0) {
          chosen = e;
          break;
        }
      }

      // 2. Standardowe losowanie ważone z uwzględnieniem pityStep, cooldown i maxStreak
      if (!chosen) {
        const eligible = [];
        let totalW = 0;
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (e.cdLeft > 0) continue;
          if (e.maxStreak > 0 && lastId === e.id && streak >= e.maxStreak) continue;
          const effW = e.weight + e.misses * e.pityStep;
          if (effW <= 0) continue;
          eligible.push({ e, w: effW });
          totalW += effW;
        }

        if (!eligible.length) {
          chosen = entries[Math.floor(r.next() * entries.length)];
        } else {
          let v = r.next() * totalW;
          chosen = eligible[eligible.length - 1].e;
          for (let i = 0; i < eligible.length; i++) {
            v -= eligible[i].w;
            if (v <= 0) {
              chosen = eligible[i].e;
              break;
            }
          }
        }
      }

      // 3. Aktualizacja liczników pecha, cooldownów i serii
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (e === chosen) {
          e.misses = 0;
          e.cdLeft = e.cooldown;
        } else {
          e.misses += 1;
          if (e.cdLeft > 0) e.cdLeft -= 1;
        }
      }

      if (lastId === chosen.id) streak += 1;
      else { lastId = chosen.id; streak = 1; }

      return chosen.item;
    }

    function reset() {
      lastId = null;
      streak = 0;
      rolls = 0;
      for (let i = 0; i < entries.length; i++) {
        entries[i].misses = 0;
        entries[i].cdLeft = 0;
      }
    }

    return {
      roll,
      reset,
      getRolls: () => rolls,
      getState: () => ({
        lastId,
        streak,
        rolls,
        rng: rng.getState(),
        entries: entries.map((e) => ({ id: e.id, misses: e.misses, cdLeft: e.cdLeft }))
      }),
      setState(st) {
        if (!st) return false;
        lastId = st.lastId || null;
        streak = Number(st.streak) || 0;
        rolls = Number(st.rolls) || 0;
        if (st.rng) rng.setState(st.rng);
        if (Array.isArray(st.entries)) {
          const map = new Map(st.entries.map((x) => [x.id, x]));
          for (let i = 0; i < entries.length; i++) {
            const saved = map.get(entries[i].id);
            if (saved) {
              entries[i].misses = Number(saved.misses) || 0;
              entries[i].cdLeft = Number(saved.cdLeft) || 0;
            }
          }
        }
        return true;
      }
    };
  }

  // =========================================================================
  // 9. SZUMY PROCEDURALNE 2D (Simplex, Value, FBM, Ridged, Warp, Worley)
  // =========================================================================
  const SIMPLEX_GRAD2 = Object.freeze([
    [1, 1], [-1, 1], [1, -1], [-1, -1],
    [1, 0], [-1, 0], [1, 0], [-1, 0],
    [0, 1], [0, -1], [0, 1], [0, -1]
  ]);
  const SIMPLEX_F2 = 0.5 * (Math.sqrt(3) - 1);
  const SIMPLEX_G2 = (3 - Math.sqrt(3)) / 6;

  function createNoise(seed) {
    const rng = createRng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }

    const perm = new Uint8Array(512);
    const permMod12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      perm[i] = p[i & 255];
      permMod12[i] = perm[i] % 12;
    }

    // 2D Simplex Noise -> [-1, 1]
    function simplex2D(xin, yin) {
      let n0 = 0;
      let n1 = 0;
      let n2 = 0;

      const s = (xin + yin) * SIMPLEX_F2;
      const i = Math.floor(xin + s);
      const j = Math.floor(yin + s);
      const t = (i + j) * SIMPLEX_G2;
      const X0 = i - t;
      const Y0 = j - t;
      const x0 = xin - X0;
      const y0 = yin - Y0;

      const i1 = x0 > y0 ? 1 : 0;
      const j1 = x0 > y0 ? 0 : 1;

      const x1 = x0 - i1 + SIMPLEX_G2;
      const y1 = y0 - j1 + SIMPLEX_G2;
      const x2 = x0 - 1 + 2 * SIMPLEX_G2;
      const y2 = y0 - 1 + 2 * SIMPLEX_G2;

      const ii = i & 255;
      const jj = j & 255;

      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 >= 0) {
        const gi0 = permMod12[ii + perm[jj]];
        t0 *= t0;
        n0 = t0 * t0 * (SIMPLEX_GRAD2[gi0][0] * x0 + SIMPLEX_GRAD2[gi0][1] * y0);
      }

      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 >= 0) {
        const gi1 = permMod12[ii + i1 + perm[jj + j1]];
        t1 *= t1;
        n1 = t1 * t1 * (SIMPLEX_GRAD2[gi1][0] * x1 + SIMPLEX_GRAD2[gi1][1] * y1);
      }

      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 >= 0) {
        const gi2 = permMod12[ii + 1 + perm[jj + 1]];
        t2 *= t2;
        n2 = t2 * t2 * (SIMPLEX_GRAD2[gi2][0] * x2 + SIMPLEX_GRAD2[gi2][1] * y2);
      }

      return clamp(70 * (n0 + n1 + n2), -1, 1);
    }

    // 2D Value Noise z interpolacją Quintic -> [0, 1]
    function value2D(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
      const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);

      const x0 = xi & 255;
      const y0 = yi & 255;
      const x1 = (xi + 1) & 255;
      const y1 = (yi + 1) & 255;

      const aa = perm[x0 + perm[y0]] / 255;
      const ba = perm[x1 + perm[y0]] / 255;
      const ab = perm[x0 + perm[y1]] / 255;
      const bb = perm[x1 + perm[y1]] / 255;

      return lerp(lerp(aa, ba, u), lerp(ab, bb, u), v);
    }

    // Fractal Brownian Motion -> [0, 1]
    function fbm(x, y, opts = {}) {
      const octaves = Math.max(1, Math.min(10, parseInt(opts.octaves, 10) || 4));
      const lacunarity = Number(opts.lacunarity) || 2.0;
      const gain = Number(opts.gain) || 0.5;
      const scale = Number(opts.scale) || 1.0;

      let freq = scale;
      let amp = 1.0;
      let sum = 0;
      let normSum = 0;

      for (let o = 0; o < octaves; o++) {
        sum += (simplex2D(x * freq, y * freq) * 0.5 + 0.5) * amp;
        normSum += amp;
        freq *= lacunarity;
        amp *= gain;
      }
      return normSum > 0 ? (sum / normSum) : 0.5;
    }

    // Ridged Multifractal (grzbiety, rzeki, błyskawice) -> [0, 1]
    function ridged(x, y, opts = {}) {
      const octaves = Math.max(1, Math.min(8, parseInt(opts.octaves, 10) || 4));
      const lacunarity = Number(opts.lacunarity) || 2.1;
      const gain = Number(opts.gain) || 0.5;
      const scale = Number(opts.scale) || 1.0;

      let freq = scale;
      let amp = 1.0;
      let sum = 0;
      let normSum = 0;

      for (let o = 0; o < octaves; o++) {
        let n = 1 - Math.abs(simplex2D(x * freq, y * freq));
        n = n * n;
        sum += n * amp;
        normSum += amp;
        freq *= lacunarity;
        amp *= gain;
      }
      return normSum > 0 ? clamp(sum / normSum, 0, 1) : 0;
    }

    // Domain Warping (organiczne zakrzywienie biomów i chmur) -> [0, 1]
    function domainWarp(x, y, opts = {}) {
      const strength = Number(opts.strength !== undefined ? opts.strength : 1.5);
      const scale = Number(opts.scale) || 1.0;
      const wx = simplex2D(x * scale + 5.2, y * scale + 1.3) * strength;
      const wy = simplex2D(x * scale + 9.7, y * scale + 2.8) * strength;
      return fbm(x + wx, y + wy, opts);
    }

    // Worley / Cellular (Voronoi) -> { f1, f2, edge, cellId }
    function worley(x, y, opts = {}) {
      const scale = Number(opts.scale) || 1.0;
      const jitter = clamp(Number(opts.jitter !== undefined ? opts.jitter : 0.9), 0, 1);
      const sx = x * scale;
      const sy = y * scale;
      const xi = Math.floor(sx);
      const yi = Math.floor(sy);

      let f1 = Infinity;
      let f2 = Infinity;
      let cellId = 0;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = xi + dx;
          const cy = yi + dy;
          const h1 = hash2D(cx, cy, rng.seed);
          const h2 = hash2D(cx, cy, rng.seed ^ 0x5BF03635);
          const px = cx + 0.5 + ((h1 / 4294967296) - 0.5) * jitter;
          const py = cy + 0.5 + ((h2 / 4294967296) - 0.5) * jitter;
          const d = Math.hypot(px - sx, py - sy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
            cellId = h1;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }
      return { f1, f2, edge: f2 - f1, cellId };
    }

    return {
      seed: rng.seed,
      simplex2D,
      value2D,
      fbm,
      ridged,
      domainWarp,
      worley
    };
  }

  // =========================================================================
  // 10. GENERATORY MAP, POZIOMÓW, WFC-LITE, POISSON I CHUNK STREAMER (ProcGen)
  // =========================================================================

  // Pomocnik BFS znajdujący najdalszy punkt od startu na siatce (isWalkable(val))
  function bfsFarthest(grid, startR, startC, isWalkable) {
    const rows = grid.length;
    const cols = rows ? grid[0].length : 0;
    const dist = createGrid(rows, cols, -1);
    const q = [{ r: startR, c: startC }];
    dist[startR][startC] = 0;
    let best = { r: startR, c: startC, dist: 0 };
    let head = 0;

    while (head < q.length) {
      const cur = q[head++];
      const d = dist[cur.r][cur.c];
      if (d > best.dist) best = { r: cur.r, c: cur.c, dist: d };

      const nb = getNeighbors(grid, cur.r, cur.c, false);
      for (let i = 0; i < nb.length; i++) {
        const nr = nb[i].r;
        const nc = nb[i].c;
        if (dist[nr][nc] === -1 && isWalkable(grid[nr][nc], nr, nc)) {
          dist[nr][nc] = d + 1;
          q.push({ r: nr, c: nc });
        }
      }
    }
    return best;
  }

  // 10.1 Generator Labiryntu (Recursive Backtracker + pętle `braid` + start/exit)
  // Kody w siatce: 0 = przejście (podłoga), 1 = ściana
  function generateMaze(rows = 21, cols = 21, opts = {}) {
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);
    let R = Math.max(5, parseInt(rows, 10) || 21);
    let C = Math.max(5, parseInt(cols, 10) || 21);
    if (R % 2 === 0) R += 1;
    if (C % 2 === 0) C += 1;

    const grid = createGrid(R, C, 1);
    const startR = 1;
    const startC = 1;
    grid[startR][startC] = 0;

    const stack = [{ r: startR, c: startC }];
    const dirs = [[-2, 0], [2, 0], [0, -2], [0, 2]];

    while (stack.length > 0) {
      const cur = stack[stack.length - 1];
      const cands = [];
      for (let i = 0; i < 4; i++) {
        const nr = cur.r + dirs[i][0];
        const nc = cur.c + dirs[i][1];
        if (nr > 0 && nr < R - 1 && nc > 0 && nc < C - 1 && grid[nr][nc] === 1) {
          cands.push({ r: nr, c: nc, mr: cur.r + (dirs[i][0] >> 1), mc: cur.c + (dirs[i][1] >> 1) });
        }
      }
      if (cands.length > 0) {
        const pick = cands[Math.floor(rng.next() * cands.length)];
        grid[pick.mr][pick.mc] = 0;
        grid[pick.r][pick.c] = 0;
        stack.push({ r: pick.r, c: pick.c });
      } else {
        stack.pop();
      }
    }

    // Wykrycie ślepych zaułków i opcjonalne przebijanie pętli (braid: 0..1)
    const braid = clamp(Number(opts.braid) || 0, 0, 1);
    const deadEnds = [];
    const step1 = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    for (let r = 1; r < R - 1; r += 2) {
      for (let c = 1; c < C - 1; c += 2) {
        if (grid[r][c] !== 0) continue;
        let openSides = 0;
        const closedWalls = [];
        for (let k = 0; k < 4; k++) {
          const wr = r + step1[k][0];
          const wc = c + step1[k][1];
          const tr = r + step1[k][0] * 2;
          const tc = c + step1[k][1] * 2;
          if (grid[wr][wc] === 0) openSides++;
          else if (tr > 0 && tr < R - 1 && tc > 0 && tc < C - 1) closedWalls.push({ r: wr, c: wc });
        }
        if (openSides === 1) {
          if (braid > 0 && closedWalls.length > 0 && rng.chance(braid)) {
            const w = rng.pick(closedWalls);
            grid[w.r][w.c] = 0;
          } else {
            deadEnds.push({ r, c });
          }
        }
      }
    }

    const exit = bfsFarthest(grid, startR, startC, (v) => v === 0);
    return {
      grid,
      rows: R,
      cols: C,
      start: { r: startR, c: startC },
      exit: { r: exit.r, c: exit.c, dist: exit.dist },
      deadEnds
    };
  }

  // 10.2 Generator Jaskiń i Wysp (Cellular Automata + gwarancja spójności)
  // Kody w siatce: 0 = wolna przestrzeń (podłoga), 1 = skała (ściana)
  function generateCave(rows = 32, cols = 44, opts = {}) {
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);
    const R = Math.max(10, parseInt(rows, 10) || 32);
    const C = Math.max(10, parseInt(cols, 10) || 44);
    const fillProb = clamp(Number(opts.fillProb !== undefined ? opts.fillProb : 0.46), 0.25, 0.72);
    const steps = Math.max(1, Math.min(10, parseInt(opts.steps, 10) || 5));
    const birthLimit = parseInt(opts.birthLimit, 10) || 5;
    const deathLimit = parseInt(opts.deathLimit, 10) || 3;
    const keepMainOnly = opts.keepMainOnly !== false;

    let grid = createGrid(R, C, (r, c) => {
      if (r === 0 || c === 0 || r === R - 1 || c === C - 1) return 1;
      return rng.chance(fillProb) ? 1 : 0;
    });

    for (let s = 0; s < steps; s++) {
      const next = createGrid(R, C, 1);
      for (let r = 1; r < R - 1; r++) {
        for (let c = 1; c < C - 1; c++) {
          let walls = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (dr === 0 && dc === 0) continue;
              walls += grid[r + dr][c + dc];
            }
          }
          if (grid[r][c] === 1) next[r][c] = walls >= deathLimit ? 1 : 0;
          else next[r][c] = walls >= birthLimit ? 1 : 0;
        }
      }
      grid = next;
    }

    // Wykrycie spójnych regionów podłogi
    const seen = createGrid(R, C, 0);
    const regions = [];
    for (let r = 1; r < R - 1; r++) {
      for (let c = 1; c < C - 1; c++) {
        if (grid[r][c] === 0 && !seen[r][c]) {
          const cells = floodFill(grid, r, c, (v) => v === 0, false);
          for (let i = 0; i < cells.length; i++) seen[cells[i].r][cells[i].c] = 1;
          regions.push(cells);
        }
      }
    }

    regions.sort((a, b) => b.length - a.length);

    if (regions.length === 0) {
      // Awaryjne wycięcie komory centralnej, gdyby próg zasypał mapę
      const mr = R >> 1;
      const mc = C >> 1;
      const fallback = [];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          if (inBounds(grid, mr + dr, mc + dc)) {
            grid[mr + dr][mc + dc] = 0;
            fallback.push({ r: mr + dr, c: mc + dc });
          }
        }
      }
      regions.push(fallback);
    } else if (keepMainOnly && regions.length > 1) {
      for (let i = 1; i < regions.length; i++) {
        const reg = regions[i];
        for (let k = 0; k < reg.length; k++) grid[reg[k].r][reg[k].c] = 1;
      }
    }

    const mainRegion = regions[0];
    const seedCell = mainRegion[Math.floor(rng.next() * mainRegion.length)];
    const endA = bfsFarthest(grid, seedCell.r, seedCell.c, (v) => v === 0);
    const endB = bfsFarthest(grid, endA.r, endA.c, (v) => v === 0);
    const floorCount = mainRegion.length;

    return {
      grid,
      rows: R,
      cols: C,
      floorCount,
      fillRatio: floorCount / (R * C),
      spawn: { r: endA.r, c: endA.c },
      exit: { r: endB.r, c: endB.c, dist: endB.dist },
      regionsCount: keepMainOnly ? 1 : regions.length
    };
  }

  // 10.3 Generator Lochów (Pokoje + Prim MST + pętle + drzwi + pokój bossa)
  // Kody: 0 = ściana/pustka, 1 = podłoga pokoju, 2 = korytarz, 3 = drzwi
  function generateDungeon(rows = 36, cols = 48, opts = {}) {
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);
    const R = Math.max(16, parseInt(rows, 10) || 36);
    const C = Math.max(16, parseInt(cols, 10) || 48);
    const maxRooms = Math.max(3, parseInt(opts.maxRooms, 10) || 12);
    const minSize = Math.max(3, parseInt(opts.minRoomSize, 10) || 4);
    const maxSize = Math.max(minSize, parseInt(opts.maxRoomSize, 10) || 9);
    const corridorWidth = parseInt(opts.corridorWidth, 10) === 2 ? 2 : 1;
    const extraLoopChance = clamp(Number(opts.extraLoopChance !== undefined ? opts.extraLoopChance : 0.22), 0, 1);

    const grid = createGrid(R, C, 0);
    const rooms = [];
    const attempts = maxRooms * 14;

    for (let a = 0; a < attempts && rooms.length < maxRooms; a++) {
      const h = rng.int(minSize, Math.min(maxSize, R - 4));
      const w = rng.int(minSize, Math.min(maxSize, C - 4));
      const r = rng.int(1, R - h - 2);
      const c = rng.int(1, C - w - 2);

      let overlaps = false;
      for (let i = 0; i < rooms.length; i++) {
        const o = rooms[i];
        if (r <= o.r + o.h + 1 && r + h + 1 >= o.r && c <= o.c + o.w + 1 && c + w + 1 >= o.c) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const room = {
        id: rooms.length,
        r, c, w, h,
        cx: Math.floor(c + w / 2),
        cy: Math.floor(r + h / 2),
        neighbors: []
      };
      rooms.push(room);

      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          grid[rr][cc] = 1;
        }
      }
    }

    if (rooms.length === 0) {
      const rr = 2; const cc = 2; const hh = Math.min(6, R - 4); const ww = Math.min(6, C - 4);
      rooms.push({ id: 0, r: rr, c: cc, w: ww, h: hh, cx: cc + (ww >> 1), cy: rr + (hh >> 1), neighbors: [] });
      for (let y = rr; y < rr + hh; y++) for (let x = cc; x < cc + ww; x++) grid[y][x] = 1;
    }

    // Łączenie wszystkich pokoi minimalnym drzewem rozpinającym (Prim MST)
    const connected = new Set([0]);
    const edges = [];
    const edgeSet = new Set();

    const addEdge = (a, b) => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const key = `${lo}_${hi}`;
      if (edgeSet.has(key) || lo === hi) return;
      edgeSet.add(key);
      edges.push([lo, hi]);
      rooms[lo].neighbors.push(hi);
      rooms[hi].neighbors.push(lo);
    };

    while (connected.size < rooms.length) {
      let bestA = -1;
      let bestB = -1;
      let bestDist = Infinity;
      connected.forEach((a) => {
        for (let b = 0; b < rooms.length; b++) {
          if (connected.has(b)) continue;
          const d = Math.hypot(rooms[a].cx - rooms[b].cx, rooms[a].cy - rooms[b].cy);
          if (d < bestDist) { bestDist = d; bestA = a; bestB = b; }
        }
      });
      if (bestB < 0) break;
      connected.add(bestB);
      addEdge(bestA, bestB);
    }

    // Dodatkowe pętle dla ciekawszej nawigacji
    for (let i = 0; i < rooms.length; i++) {
      if (!rng.chance(extraLoopChance)) continue;
      let nearest = -1;
      let bestD = Infinity;
      for (let j = 0; j < rooms.length; j++) {
        if (i === j || rooms[i].neighbors.includes(j)) continue;
        const d = Math.hypot(rooms[i].cx - rooms[j].cx, rooms[i].cy - rooms[j].cy);
        if (d < bestD) { bestD = d; nearest = j; }
      }
      if (nearest >= 0) addEdge(i, nearest);
    }

    const carvePoint = (r, c) => {
      for (let dr = 0; dr < corridorWidth; dr++) {
        for (let dc = 0; dc < corridorWidth; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr > 0 && nr < R - 1 && nc > 0 && nc < C - 1 && grid[nr][nc] === 0) {
            grid[nr][nc] = 2;
          }
        }
      }
    };

    const corridors = [];
    for (let i = 0; i < edges.length; i++) {
      const a = rooms[edges[i][0]];
      const b = rooms[edges[i][1]];
      const horizFirst = rng.chance(0.5);
      const pts = [];

      let x = a.cx;
      let y = a.cy;
      if (horizFirst) {
        while (x !== b.cx) { carvePoint(y, x); pts.push({ r: y, c: x }); x += x < b.cx ? 1 : -1; }
        while (y !== b.cy) { carvePoint(y, x); pts.push({ r: y, c: x }); y += y < b.cy ? 1 : -1; }
      } else {
        while (y !== b.cy) { carvePoint(y, x); pts.push({ r: y, c: x }); y += y < b.cy ? 1 : -1; }
        while (x !== b.cx) { carvePoint(y, x); pts.push({ r: y, c: x }); x += x < b.cx ? 1 : -1; }
      }
      carvePoint(b.cy, b.cx);
      corridors.push({ from: a.id, to: b.id, path: pts });
    }

    // Wykrycie drzwi (korytarz bezpośrednio stykający się z pokojem i obramowany ścianami)
    const doors = [];
    for (let r = 1; r < R - 1; r++) {
      for (let c = 1; c < C - 1; c++) {
        if (grid[r][c] !== 2) continue;
        const n = grid[r - 1][c];
        const s = grid[r + 1][c];
        const w = grid[r][c - 1];
        const e = grid[r][c + 1];
        const horizDoor = (w === 1 || e === 1) && n === 0 && s === 0;
        const vertDoor = (n === 1 || s === 1) && w === 0 && e === 0;
        if (horizDoor || vertDoor) {
          grid[r][c] = 3;
          doors.push({ r, c, orientation: horizDoor ? 'vertical' : 'horizontal' });
        }
      }
    }

    // Wyznaczenie pokoju startowego, pokoju bossa (najdalej w grafie) i pokoi skarbów
    const startRoom = rooms[0];
    const roomDist = new Array(rooms.length).fill(-1);
    const rq = [0];
    roomDist[0] = 0;
    let bossIdx = 0;
    while (rq.length > 0) {
      const u = rq.shift();
      if (roomDist[u] > roomDist[bossIdx]) bossIdx = u;
      for (let k = 0; k < rooms[u].neighbors.length; k++) {
        const v = rooms[u].neighbors[k];
        if (roomDist[v] === -1) {
          roomDist[v] = roomDist[u] + 1;
          rq.push(v);
        }
      }
    }

    const bossRoom = rooms[bossIdx];
    const treasureRooms = rooms.filter((rm) => rm.id !== startRoom.id && rm.id !== bossRoom.id && rm.neighbors.length === 1);

    return {
      grid,
      rows: R,
      cols: C,
      rooms,
      corridors,
      doors,
      startRoom,
      bossRoom,
      treasureRooms
    };
  }

  // 10.4 Constraint Solver / WFC-lite (Wave Function Collapse 2D)
  // tileset: [{ id, weight?, sockets?: { N, E, S, W }, allow?: { N, E, S, W }, allowAll?: [...] }]
  const WFC_DIRS = Object.freeze([
    { name: 'N', opp: 'S', dr: -1, dc: 0 },
    { name: 'E', opp: 'W', dr: 0,  dc: 1 },
    { name: 'S', opp: 'N', dr: 1,  dc: 0 },
    { name: 'W', opp: 'E', dr: 0,  dc: -1 }
  ]);

  function solveWFC(rows, cols, tileset, opts = {}) {
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);
    const R = Math.max(1, parseInt(rows, 10) || 8);
    const C = Math.max(1, parseInt(cols, 10) || 8);
    const maxRetries = Math.max(1, parseInt(opts.maxRetries, 10) || 24);
    const pinned = Array.isArray(opts.pinned) ? opts.pinned : [];

    if (!Array.isArray(tileset) || tileset.length === 0) {
      return { ok: false, grid: createGrid(R, C, null), attempts: 0 };
    }

    const N = tileset.length;
    const idToIdx = new Map();
    const weights = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      idToIdx.set(tileset[i].id, i);
      weights[i] = Math.max(0.0001, Number(tileset[i].weight !== undefined ? tileset[i].weight : 1));
    }

    // Zbuduj macierz dozwolonych przejść compat[tileIdx][dirIdx] -> Set(allowedNeighborIdx)
    const compat = Array.from({ length: N }, () => [new Set(), new Set(), new Set(), new Set()]);

    for (let i = 0; i < N; i++) {
      const a = tileset[i];
      for (let d = 0; d < 4; d++) {
        const dir = WFC_DIRS[d];
        for (let j = 0; j < N; j++) {
          const b = tileset[j];
          let ok = true;

          if (a.sockets && b.sockets) {
            ok = a.sockets[dir.name] === b.sockets[dir.opp];
          } else {
            if (a.allow && Array.isArray(a.allow[dir.name])) {
              ok = ok && a.allow[dir.name].includes(b.id);
            } else if (Array.isArray(a.allowAll)) {
              ok = ok && a.allowAll.includes(b.id);
            }
            if (b.allow && Array.isArray(b.allow[dir.opp])) {
              ok = ok && b.allow[dir.opp].includes(a.id);
            } else if (Array.isArray(b.allowAll)) {
              ok = ok && b.allowAll.includes(a.id);
            }
          }

          if (ok) compat[i][d].add(j);
        }
      }
    }

    function attemptSolve() {
      const total = R * C;
      const wave = Array.from({ length: total }, () => {
        const arr = [];
        for (let i = 0; i < N; i++) arr.push(i);
        return arr;
      });
      const propQueue = [];

      function propagate() {
        while (propQueue.length > 0) {
          const cur = propQueue.pop();
          const cr = Math.floor(cur / C);
          const cc = cur % C;
          const curOpts = wave[cur];

          for (let d = 0; d < 4; d++) {
            const nr = cr + WFC_DIRS[d].dr;
            const nc = cc + WFC_DIRS[d].dc;
            if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
            const nIdx = nr * C + nc;
            const nOpts = wave[nIdx];
            if (nOpts.length === 0) return false;

            const filtered = [];
            for (let k = 0; k < nOpts.length; k++) {
              const cand = nOpts[k];
              let supported = false;
              for (let m = 0; m < curOpts.length; m++) {
                if (compat[curOpts[m]][d].has(cand)) {
                  supported = true;
                  break;
                }
              }
              if (supported) filtered.push(cand);
            }

            if (filtered.length === 0) return false;
            if (filtered.length < nOpts.length) {
              wave[nIdx] = filtered;
              propQueue.push(nIdx);
            }
          }
        }
        return true;
      }

      // Zastosuj przypięte pola
      for (let i = 0; i < pinned.length; i++) {
        const pin = pinned[i];
        if (!pin || pin.r < 0 || pin.r >= R || pin.c < 0 || pin.c >= C) continue;
        const tIdx = idToIdx.get(pin.id);
        if (tIdx === undefined) continue;
        const cIdx = pin.r * C + pin.c;
        wave[cIdx] = [tIdx];
        propQueue.push(cIdx);
      }
      if (propQueue.length > 0 && !propagate()) return null;

      // Główna pętla kolapsu
      while (true) {
        let bestCell = -1;
        let bestEntropy = Infinity;

        for (let i = 0; i < total; i++) {
          const optsList = wave[i];
          const len = optsList.length;
          if (len === 0) return null;
          if (len === 1) continue;

          let sumW = 0;
          let sumWLogW = 0;
          for (let k = 0; k < len; k++) {
            const w = weights[optsList[k]];
            sumW += w;
            sumWLogW += w * Math.log(w);
          }
          const entropy = Math.log(sumW) - (sumWLogW / sumW) + rng.next() * 1e-4;
          if (entropy < bestEntropy) {
            bestEntropy = entropy;
            bestCell = i;
          }
        }

        if (bestCell < 0) break; // wszystkie pola rozwiązane!

        const optsList = wave[bestCell];
        let totalW = 0;
        for (let k = 0; k < optsList.length; k++) totalW += weights[optsList[k]];
        let pickVal = rng.next() * totalW;
        let chosen = optsList[optsList.length - 1];
        for (let k = 0; k < optsList.length; k++) {
          pickVal -= weights[optsList[k]];
          if (pickVal <= 0) {
            chosen = optsList[k];
            break;
          }
        }

        wave[bestCell] = [chosen];
        propQueue.push(bestCell);
        if (!propagate()) return null;
      }

      const grid = createGrid(R, C, (r, c) => {
        const chosenIdx = wave[r * C + c][0];
        return tileset[chosenIdx].id;
      });
      return grid;
    }

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const solved = attemptSolve();
      if (solved) return { ok: true, grid: solved, attempts: attempt };
    }
    return { ok: false, grid: createGrid(R, C, null), attempts: maxRetries };
  }

  // 10.5 Poisson Disc Sampling (Algorytm Bridsona — naturalny niebieski szum)
  function poissonDisc(width, height, minDist, opts = {}) {
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);
    const W = Math.max(1, Number(width) || 100);
    const H = Math.max(1, Number(height) || 100);
    const r = Math.max(1, Number(minDist) || 10);
    const k = Math.max(4, parseInt(opts.attempts, 10) || 24);
    const maxPoints = Math.max(1, parseInt(opts.maxPoints, 10) || 4000);

    const cellSize = r / Math.SQRT2;
    const cols = Math.ceil(W / cellSize);
    const rows = Math.ceil(H / cellSize);
    const bgGrid = new Int32Array(cols * rows).fill(-1);

    const points = [];
    const active = [];

    function addPoint(x, y) {
      const idx = points.length;
      points.push({ x, y });
      active.push(idx);
      const gx = Math.floor(x / cellSize);
      const gy = Math.floor(y / cellSize);
      if (gx >= 0 && gx < cols && gy >= 0 && gy < rows) {
        bgGrid[gy * cols + gx] = idx;
      }
    }

    function isValid(x, y) {
      if (x < 0 || x >= W || y < 0 || y >= H) return false;
      const gx = Math.floor(x / cellSize);
      const gy = Math.floor(y / cellSize);
      const x0 = Math.max(0, gx - 2);
      const x1 = Math.min(cols - 1, gx + 2);
      const y0 = Math.max(0, gy - 2);
      const y1 = Math.min(rows - 1, gy + 2);
      const rSq = r * r;

      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const pIdx = bgGrid[yy * cols + xx];
          if (pIdx >= 0) {
            const p = points[pIdx];
            const dx = p.x - x;
            const dy = p.y - y;
            if (dx * dx + dy * dy < rSq) return false;
          }
        }
      }
      return true;
    }

    addPoint(rng.range(0, W), rng.range(0, H));

    while (active.length > 0 && points.length < maxPoints) {
      const aPos = Math.floor(rng.next() * active.length);
      const base = points[active[aPos]];
      let found = false;

      for (let i = 0; i < k; i++) {
        const ang = rng.next() * TAU;
        const rad = rng.range(r, r * 2);
        const nx = base.x + Math.cos(ang) * rad;
        const ny = base.y + Math.sin(ang) * rad;
        if (isValid(nx, ny)) {
          addPoint(nx, ny);
          found = true;
          break;
        }
      }
      if (!found) {
        const last = active.pop();
        if (aPos < active.length) active[aPos] = last;
      }
    }

    return points;
  }

  // 10.6 Chunk Streamer (nieskończony świat generowany w czasie rzeczywistym z LRU cache)
  function createChunkStreamer(opts = {}) {
    const worldSeed = normalizeSeed(opts.seed);
    const chunkSize = Math.max(4, parseInt(opts.chunkSize, 10) || 16);
    const tileSize = Math.max(1, Number(opts.tileSize) || 1);
    const radius = Math.max(1, parseInt(opts.radius, 10) || 2);
    const maxCached = Math.max((radius * 2 + 1) * (radius * 2 + 1) * 2, parseInt(opts.maxCached, 10) || 64);
    const generator = typeof opts.generate === 'function' ? opts.generate : null;
    const onDispose = typeof opts.onDispose === 'function' ? opts.onDispose : null;

    if (!generator) {
      throw new Error('GameEngine.ProcGen.createChunkStreamer wymaga funkcji generate({ cx, cy, size, rng, noise, seed }).');
    }

    const noise = createNoise(worldSeed);
    const cache = new Map(); // "cx,cy" -> { key, cx, cy, seed, data, loaded }
    let activeKeys = new Set();

    function chunkKey(cx, cy) {
      return `${cx},${cy}`;
    }

    function evictIfNeeded() {
      while (cache.size > maxCached) {
        let evicted = false;
        for (const [key, entry] of cache.entries()) {
          if (!activeKeys.has(key)) {
            cache.delete(key);
            if (onDispose) onDispose(entry);
            evicted = true;
            break;
          }
        }
        if (!evicted) break;
      }
    }

    function getChunk(cx, cy) {
      const key = chunkKey(cx, cy);
      if (cache.has(key)) {
        const entry = cache.get(key);
        // Odświeżenie pozycji LRU
        cache.delete(key);
        cache.set(key, entry);
        return entry;
      }
      const cSeed = hash2D(cx, cy, worldSeed);
      const cRng = createRng(cSeed);
      const data = generator({ cx, cy, size: chunkSize, rng: cRng, noise, seed: cSeed });
      const entry = { key, cx, cy, seed: cSeed, data };
      cache.set(key, entry);
      evictIfNeeded();
      return entry;
    }

    function update(worldX, worldY) {
      const span = chunkSize * tileSize;
      const centerCx = Math.floor(worldX / span);
      const centerCy = Math.floor(worldY / span);
      const nextActive = new Set();
      const loaded = [];

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const cx = centerCx + dx;
          const cy = centerCy + dy;
          const key = chunkKey(cx, cy);
          nextActive.add(key);
          loaded.push(getChunk(cx, cy));
        }
      }

      activeKeys = nextActive;
      evictIfNeeded();
      return loaded;
    }

    function getTileAt(worldX, worldY) {
      const tx = Math.floor(worldX / tileSize);
      const ty = Math.floor(worldY / tileSize);
      const cx = Math.floor(tx / chunkSize);
      const cy = Math.floor(ty / chunkSize);
      const lx = ((tx % chunkSize) + chunkSize) % chunkSize;
      const ly = ((ty % chunkSize) + chunkSize) % chunkSize;
      const chunk = getChunk(cx, cy);
      if (Array.isArray(chunk.data) && Array.isArray(chunk.data[ly])) {
        return chunk.data[ly][lx];
      }
      return { chunk, lx, ly };
    }

    function forEachActive(fn) {
      activeKeys.forEach((key) => {
        const entry = cache.get(key);
        if (entry) fn(entry);
      });
    }

    function clear() {
      if (onDispose) cache.forEach((entry) => onDispose(entry));
      cache.clear();
      activeKeys.clear();
    }

    return {
      seed: worldSeed,
      chunkSize,
      tileSize,
      noise,
      update,
      getChunk,
      getTileAt,
      forEachActive,
      clear,
      stats: () => ({ active: activeKeys.size, cached: cache.size, maxCached })
    };
  }

  const RNG = Object.freeze({
    create: createRng,
    createBag,
    createLootTable,
    hashString,
    hash2D,
    normalizeSeed,
    dailySeed
  });

  const ProcGen = Object.freeze({
    createRng,
    createBag,
    createLootTable,
    createNoise,
    generateMaze,
    generateCave,
    generateDungeon,
    solveWFC,
    poissonDisc,
    createChunkStreamer,
    hashString,
    hash2D,
    dailySeed
  });

  // === KONIEC ETAPU 2/6 — WKLEJ ETAP 3/6 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 11. SILNIK FIZYKI 2D, SPATIAL HASH, CCD I RAYCASTING (GameEngine.Physics)
  // =========================================================================
  function createSpatialHash(cellSize = 96) {
    const size = Math.max(8, Number(cellSize) || 96);
    const invSize = 1 / size;
    const cells = new Map();
    const oversized = [];

    function cellKey(cx, cy) {
      return `${cx},${cy}`;
    }

    function clear() {
      cells.clear();
      oversized.length = 0;
    }

    function insert(item, minX, minY, maxX, maxY) {
      const x0 = Math.floor(minX * invSize);
      const y0 = Math.floor(minY * invSize);
      const x1 = Math.floor(maxX * invSize);
      const y1 = Math.floor(maxY * invSize);

      // Zabezpieczenie przed zalaniem mapy przez ogromne ściany / podłogi
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 48) {
        oversized.push(item);
        return;
      }

      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const key = cellKey(cx, cy);
          let bucket = cells.get(key);
          if (!bucket) {
            bucket = [];
            cells.set(key, bucket);
          }
          bucket.push(item);
        }
      }
    }

    function query(minX, minY, maxX, maxY, out = []) {
      out.length = 0;
      const seen = new Set();

      for (let i = 0; i < oversized.length; i++) {
        const it = oversized[i];
        if (!seen.has(it)) {
          seen.add(it);
          out.push(it);
        }
      }

      const x0 = Math.floor(minX * invSize);
      const y0 = Math.floor(minY * invSize);
      const x1 = Math.floor(maxX * invSize);
      const y1 = Math.floor(maxY * invSize);

      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const bucket = cells.get(cellKey(cx, cy));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const it = bucket[i];
            if (!seen.has(it)) {
              seen.add(it);
              out.push(it);
            }
          }
        }
      }
      return out;
    }

    function forEachCandidatePair(allItems, fn) {
      const pairSeen = new Set();
      const emitPair = (a, b) => {
        if (a === b) return;
        const lo = a.id < b.id ? a.id : b.id;
        const hi = a.id < b.id ? b.id : a.id;
        const pKey = lo * 1048576 + hi;
        if (pairSeen.has(pKey)) return;
        pairSeen.add(pKey);
        fn(a.id < b.id ? a : b, a.id < b.id ? b : a);
      };

      // Pary wewnątrz komórek
      cells.forEach((bucket) => {
        const len = bucket.length;
        for (let i = 0; i < len; i++) {
          for (let j = i + 1; j < len; j++) {
            emitPair(bucket[i], bucket[j]);
          }
        }
      });

      // Ciała wielkogabarytowe testowane z pozostałymi
      for (let i = 0; i < oversized.length; i++) {
        const big = oversized[i];
        for (let j = 0; j < allItems.length; j++) {
          emitPair(big, allItems[j]);
        }
      }
    }

    return { cellSize: size, clear, insert, query, forEachCandidatePair };
  }

  // Pomocniki geometrii i kolizji (normalna zawsze od A do B)
  function getBodyBounds(b, out) {
    const res = out || { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    if (b.shape === 'circle') {
      res.minX = b.x - b.r;
      res.minY = b.y - b.r;
      res.maxX = b.x + b.r;
      res.maxY = b.y + b.r;
    } else {
      res.minX = b.x - b.hx;
      res.minY = b.y - b.hy;
      res.maxX = b.x + b.hx;
      res.maxY = b.y + b.hy;
    }
    return res;
  }

  function collideAABBvsAABB(a, b) {
    const dx = b.x - a.x;
    const ox = (a.hx + b.hx) - Math.abs(dx);
    if (ox <= 0) return null;

    const dy = b.y - a.y;
    const oy = (a.hy + b.hy) - Math.abs(dy);
    if (oy <= 0) return null;

    let nx = 0;
    let ny = 0;
    let pen = 0;
    let px = 0;
    let py = 0;

    if (ox < oy) {
      nx = dx >= 0 ? 1 : -1;
      pen = ox;
      px = a.x + nx * a.hx;
      py = clamp(b.y, a.y - a.hy, a.y + a.hy);
    } else {
      ny = dy >= 0 ? 1 : -1;
      pen = oy;
      px = clamp(b.x, a.x - a.hx, a.x + a.hx);
      py = a.y + ny * a.hy;
    }

    return { a, b, nx, ny, penetration: pen, px, py };
  }

  function collideCirclevsCircle(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rSum = a.r + b.r;
    const dSq = dx * dx + dy * dy;
    if (dSq >= rSum * rSum) return null;

    if (dSq < EPSILON * EPSILON) {
      // Zabezpieczenie przed dzieleniem przez 0 przy identycznym środku
      return { a, b, nx: 1, ny: 0, penetration: rSum, px: a.x, py: a.y };
    }

    const d = Math.sqrt(dSq);
    const nx = dx / d;
    const ny = dy / d;
    return {
      a, b,
      nx, ny,
      penetration: rSum - d,
      px: a.x + nx * a.r,
      py: a.y + ny * a.r
    };
  }

  function collideCirclevsAABB(circle, box) {
    const minX = box.x - box.hx;
    const maxX = box.x + box.hx;
    const minY = box.y - box.hy;
    const maxY = box.y + box.hy;

    const cx = clamp(circle.x, minX, maxX);
    const cy = clamp(circle.y, minY, maxY);
    const vx = cx - circle.x;
    const vy = cy - circle.y;
    const dSq = vx * vx + vy * vy;

    // Przypadek 1: środek koła jest na zewnątrz prostokąta
    if (dSq > EPSILON * EPSILON) {
      if (dSq >= circle.r * circle.r) return null;
      const d = Math.sqrt(dSq);
      return {
        a: circle,
        b: box,
        nx: vx / d,
        ny: vy / d,
        penetration: circle.r - d,
        px: cx,
        py: cy
      };
    }

    // Przypadek 2: środek koła wpadł do wnętrza AABB — wypychamy przez najbliższą ściankę
    const dLeft = circle.x - minX;
    const dRight = maxX - circle.x;
    const dTop = circle.y - minY;
    const dBottom = maxY - circle.y;

    let minDist = dTop;
    let nx = 0;
    let ny = 1; // wypycha koło w górę (-ny)
    let px = circle.x;
    let py = minY;

    if (dBottom < minDist) { minDist = dBottom; nx = 0; ny = -1; px = circle.x; py = maxY; }
    if (dLeft < minDist)   { minDist = dLeft;   nx = 1; ny = 0;  px = minX;     py = circle.y; }
    if (dRight < minDist)  { minDist = dRight;  nx = -1; ny = 0; px = maxX;     py = circle.y; }

    return {
      a: circle,
      b: box,
      nx, ny,
      penetration: circle.r + minDist,
      px, py
    };
  }

  function detectNarrowphase(a, b) {
    if (a.shape === 'circle' && b.shape === 'circle') return collideCirclevsCircle(a, b);
    if (a.shape === 'aabb' && b.shape === 'aabb') return collideAABBvsAABB(a, b);
    if (a.shape === 'circle' && b.shape === 'aabb') return collideCirclevsAABB(a, b);
    const res = collideCirclevsAABB(b, a);
    if (!res) return null;
    // Odwracamy kierunek normalnej, aby zawsze wskazywała od A do B
    return {
      a, b,
      nx: -res.nx,
      ny: -res.ny,
      penetration: res.penetration,
      px: res.px,
      py: res.py
    };
  }

  // Testy Raycastingu 2D (odcinek origin + dir * t, t w [0, maxDist])
  function raycastAABB(ox, oy, dx, dy, maxDist, minX, minY, maxX, maxY, ignoreInside) {
    const invDx = Math.abs(dx) < EPSILON ? Infinity : 1 / dx;
    const invDy = Math.abs(dy) < EPSILON ? Infinity : 1 / dy;

    let tmin = -Infinity;
    let tmax = Infinity;
    let hitNx = 0;
    let hitNy = 0;

    if (invDx === Infinity) {
      if (ox < minX || ox > maxX) return null;
    } else {
      let tx1 = (minX - ox) * invDx;
      let tx2 = (maxX - ox) * invDx;
      let nx = -1;
      if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; nx = 1; }
      if (tx1 > tmin) { tmin = tx1; hitNx = nx; hitNy = 0; }
      if (tx2 < tmax) tmax = tx2;
      if (tmin > tmax) return null;
    }

    if (invDy === Infinity) {
      if (oy < minY || oy > maxY) return null;
    } else {
      let ty1 = (minY - oy) * invDy;
      let ty2 = (maxY - oy) * invDy;
      let ny = -1;
      if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; ny = 1; }
      if (ty1 > tmin) { tmin = ty1; hitNx = 0; hitNy = ny; }
      if (ty2 < tmax) tmax = ty2;
      if (tmin > tmax) return null;
    }

    if (tmax < 0 || tmin > maxDist) return null;

    if (tmin < 0) {
      if (ignoreInside) return null;
      return { t: 0, x: ox, y: oy, nx: -dx, ny: -dy, inside: true };
    }

    return {
      t: tmin,
      x: ox + dx * tmin,
      y: oy + dy * tmin,
      nx: hitNx,
      ny: hitNy,
      inside: false
    };
  }

  function raycastCircle(ox, oy, dx, dy, maxDist, cx, cy, r, ignoreInside) {
    const fx = ox - cx;
    const fy = oy - cy;
    const c = fx * fx + fy * fy - r * r;

    if (c <= 0) {
      if (ignoreInside) return null;
      const d = Math.hypot(fx, fy);
      return {
        t: 0,
        x: ox,
        y: oy,
        nx: d > EPSILON ? fx / d : -dx,
        ny: d > EPSILON ? fy / d : -dy,
        inside: true
      };
    }

    const b = 2 * (fx * dx + fy * dy);
    const disc = b * b - 4 * c; // dir jest znormalizowany (a = 1)
    if (disc < 0) return null;

    const t = (-b - Math.sqrt(disc)) * 0.5;
    if (t < 0 || t > maxDist) return null;

    const hx = ox + dx * t;
    const hy = oy + dy * t;
    const len = Math.max(EPSILON, Math.hypot(hx - cx, hy - cy));
    return {
      t,
      x: hx,
      y: hy,
      nx: (hx - cx) / len,
      ny: (hy - cy) / len,
      inside: false
    };
  }

  function createPhysicsWorld(opts = {}) {
    const fixedDt = clamp(Number(opts.fixedDt) || (1 / 60), 1 / 240, 1 / 20);
    const maxFrameDt = clamp(Number(opts.maxFrameDt) || 0.05, fixedDt, 0.25);
    const maxSubSteps = Math.max(1, Math.min(12, parseInt(opts.maxSubSteps, 10) || 5));
    const velocityIterations = Math.max(1, Math.min(20, parseInt(opts.velocityIterations, 10) || 8));
    const positionIterations = Math.max(1, Math.min(10, parseInt(opts.positionIterations, 10) || 3));
    const slop = Math.max(0.01, Number(opts.slop !== undefined ? opts.slop : 0.35));
    const baumgartePercent = clamp(Number(opts.baumgartePercent !== undefined ? opts.baumgartePercent : 0.45), 0.1, 0.9);
    const maxPosCorrection = Math.max(1, Number(opts.maxPosCorrection) || 18);
    const restitutionThreshold = Math.max(0, Number(opts.restitutionThreshold !== undefined ? opts.restitutionThreshold : 45));
    const allowSleep = opts.allowSleep !== false;
    const sleepVelSq = Math.pow(Math.max(0.5, Number(opts.sleepVelocity) || 6), 2);
    const sleepTime = Math.max(0.1, Number(opts.sleepTime) || 0.45);
    const autoCCD = opts.autoCCD !== false;
    const oneWaySlop = Math.max(1, Number(opts.oneWaySlop) || 6);

    let gx = Number(opts.gx !== undefined ? opts.gx : 0) || 0;
    let gy = Number(opts.gy !== undefined ? opts.gy : 980) || 0;
    let worldBounds = opts.bounds ? Object.assign({}, opts.bounds) : null; // { minX, minY, maxX, maxY, bounce }
    let accumulator = 0;
    let alpha = 0;
    let nextBodyId = 1;
    let stepping = false;

    const hash = createSpatialHash(opts.cellSize || 96);
    const bodies = [];
    const bodyMap = new Map();
    const pendingRemove = new Set();
    const events = createEventBus();

    // Mapy aktywnych par do stabilnych zdarzeń enter / stay / exit
    let prevSolids = new Map();
    let prevTriggers = new Map();

    function pairKey(a, b) {
      return a.id < b.id ? (a.id * 1048576 + b.id) : (b.id * 1048576 + a.id);
    }

    function canLayersCollide(a, b) {
      return ((a.layer & b.mask) !== 0) && ((b.layer & a.mask) !== 0);
    }

    function sanitizeBody(b) {
      if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) {
        b.x = Number.isFinite(b.prevX) ? b.prevX : 0;
        b.y = Number.isFinite(b.prevY) ? b.prevY : 0;
      }
      if (!Number.isFinite(b.vx) || !Number.isFinite(b.vy)) {
        b.vx = 0;
        b.vy = 0;
      }
      if (b.maxSpeed > 0) {
        const spSq = b.vx * b.vx + b.vy * b.vy;
        if (spSq > b.maxSpeed * b.maxSpeed) {
          const s = b.maxSpeed / Math.sqrt(spSq);
          b.vx *= s;
          b.vy *= s;
        }
      }
    }

    function wakeBody(b) {
      if (!b || b.type !== 'dynamic') return;
      b.sleeping = false;
      b.sleepTimer = 0;
    }

    function wakeRegion(minX, minY, maxX, maxY) {
      const pad = 4;
      const nearby = hash.query(minX - pad, minY - pad, maxX + pad, maxY + pad);
      for (let i = 0; i < nearby.length; i++) wakeBody(nearby[i]);
    }

    function addBody(cfg = {}) {
      const shape = cfg.shape === 'circle' ? 'circle' : 'aabb';
      const type = (cfg.type === 'static' || cfg.type === 'kinematic') ? cfg.type : 'dynamic';
      const w = Math.max(1, Number(cfg.w !== undefined ? cfg.w : (cfg.width !== undefined ? cfg.width : 32)));
      const h = Math.max(1, Number(cfg.h !== undefined ? cfg.h : (cfg.height !== undefined ? cfg.height : 32)));
      const r = Math.max(1, Number(cfg.r !== undefined ? cfg.r : (cfg.radius !== undefined ? cfg.radius : 16)));
      const mass = type === 'dynamic' ? Math.max(0.001, Number(cfg.mass !== undefined ? cfg.mass : 1)) : 0;

      const body = {
        id: nextBodyId++,
        tag: String(cfg.tag || ''),
        type,
        shape,
        x: Number(cfg.x) || 0,
        y: Number(cfg.y) || 0,
        prevX: Number(cfg.x) || 0,
        prevY: Number(cfg.y) || 0,
        vx: Number(cfg.vx) || 0,
        vy: Number(cfg.vy) || 0,
        fx: 0,
        fy: 0,
        w, h,
        hx: w * 0.5,
        hy: h * 0.5,
        r,
        mass,
        invMass: type === 'dynamic' ? (1 / mass) : 0,
        restitution: clamp(Number(cfg.restitution !== undefined ? cfg.restitution : 0.15), 0, 1),
        friction: clamp(Number(cfg.friction !== undefined ? cfg.friction : 0.35), 0, 2),
        drag: Math.max(0, Number(cfg.drag) || 0),
        gravityScale: cfg.gravityScale !== undefined ? Number(cfg.gravityScale) : 1,
        maxSpeed: Math.max(0, Number(cfg.maxSpeed) || 0),
        layer: cfg.layer !== undefined ? (cfg.layer >>> 0) : 1,
        mask: cfg.mask !== undefined ? (cfg.mask >>> 0) : 0xFFFFFFFF,
        isTrigger: Boolean(cfg.isTrigger),
        bullet: Boolean(cfg.bullet),
        oneWay: Boolean(cfg.oneWay),
        dropThrough: false,
        canSleep: cfg.canSleep !== false,
        sleeping: false,
        sleepTimer: 0,
        grounded: false,
        onCeiling: false,
        onWallLeft: false,
        onWallRight: false,
        removed: false,
        userData: cfg.userData !== undefined ? cfg.userData : null
      };

      bodies.push(body);
      bodyMap.set(body.id, body);
      return body;
    }

    function finalizeRemovals() {
      if (pendingRemove.size === 0) return;
      for (let i = bodies.length - 1; i >= 0; i--) {
        const b = bodies[i];
        if (!pendingRemove.has(b.id)) continue;
        const bnd = getBodyBounds(b);
        wakeRegion(bnd.minX, bnd.minY, bnd.maxX, bnd.maxY);

        // Emituj exit dla wszelkich aktywnych kontaktów usuwanego ciała
        prevSolids.forEach((rec, key) => {
          if (rec.a === b || rec.b === b) {
            events.emit('collisionExit', rec);
            prevSolids.delete(key);
          }
        });
        prevTriggers.forEach((rec, key) => {
          if (rec.a === b || rec.b === b) {
            events.emit('triggerExit', rec);
            prevTriggers.delete(key);
          }
        });

        bodyMap.delete(b.id);
        bodies.splice(i, 1);
      }
      pendingRemove.clear();
    }

    function removeBody(bodyOrId) {
      const id = typeof bodyOrId === 'object' && bodyOrId ? bodyOrId.id : bodyOrId;
      const b = bodyMap.get(id);
      if (!b || b.removed) return false;
      b.removed = true;
      pendingRemove.add(id);
      if (!stepping) finalizeRemovals();
      return true;
    }

    // Greedy Meshing 2D: łączy sąsiednie kafelki w maksymalne prostokąty (ZERO ghost collisions!)
    function addTilemapColliders(grid, isSolidFn, tileSize = 32, opts = {}) {
      if (!Array.isArray(grid) || !grid.length) return [];
      const rows = grid.length;
      const cols = grid[0].length;
      const solidCheck = typeof isSolidFn === 'function' ? isSolidFn : ((v) => Boolean(v));
      const ts = Math.max(1, Number(tileSize) || 32);
      const offX = Number(opts.offsetX) || 0;
      const offY = Number(opts.offsetY) || 0;
      const visited = createGrid(rows, cols, 0);
      const created = [];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (visited[r][c] || !solidCheck(grid[r][c], r, c)) continue;

          let w = 1;
          while (c + w < cols && !visited[r][c + w] && solidCheck(grid[r][c + w], r, c + w)) {
            w++;
          }

          let h = 1;
          outer: while (r + h < rows) {
            for (let x = c; x < c + w; x++) {
              if (visited[r + h][x] || !solidCheck(grid[r + h][x], r + h, x)) break outer;
            }
            h++;
          }

          for (let yy = r; yy < r + h; yy++) {
            for (let xx = c; xx < c + w; xx++) visited[yy][xx] = 1;
          }

          created.push(addBody(Object.assign({}, opts, {
            type: 'static',
            shape: 'aabb',
            x: offX + (c + w * 0.5) * ts,
            y: offY + (r + h * 0.5) * ts,
            w: w * ts,
            h: h * ts
          })));
        }
      }
      return created;
    }

    function applyForce(b, fx, fy) {
      if (!b || b.type !== 'dynamic') return;
      wakeBody(b);
      b.fx += Number(fx) || 0;
      b.fy += Number(fy) || 0;
    }

    function applyImpulse(b, ix, iy) {
      if (!b || b.type !== 'dynamic') return;
      wakeBody(b);
      b.vx += (Number(ix) || 0) * b.invMass;
      b.vy += (Number(iy) || 0) * b.invMass;
      sanitizeBody(b);
    }

    function setVelocity(b, vx, vy) {
      if (!b || b.type === 'static') return;
      wakeBody(b);
      b.vx = Number(vx) || 0;
      b.vy = Number(vy) || 0;
      sanitizeBody(b);
    }

    function setPosition(b, x, y, resetPrev = true) {
      if (!b) return;
      const oldBnd = getBodyBounds(b);
      wakeRegion(oldBnd.minX, oldBnd.minY, oldBnd.maxX, oldBnd.maxY);
      b.x = Number(x) || 0;
      b.y = Number(y) || 0;
      if (resetPrev) { b.prevX = b.x; b.prevY = b.y; }
      wakeBody(b);
    }

    function rebuildBroadphase() {
      hash.clear();
      const bnd = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.removed) continue;
        getBodyBounds(b, bnd);
        hash.insert(b, bnd.minX, bnd.minY, bnd.maxX, bnd.maxY);
      }
    }

    // Anty-tunelowanie CCD: rzut poszerzonego AABB (Minkowski sum) wzdłuż wektora ruchu
    function runBodyCCD(b) {
      const dx = b.x - b.prevX;
      const dy = b.y - b.prevY;
      const dist = Math.hypot(dx, dy);
      const minExtent = b.shape === 'circle' ? b.r : Math.min(b.hx, b.hy);
      if (dist <= minExtent * 0.55) return;

      const dirX = dx / dist;
      const dirY = dy / dist;
      const padX = b.shape === 'circle' ? b.r : b.hx;
      const padY = b.shape === 'circle' ? b.r : b.hy;

      const minX = Math.min(b.prevX, b.x) - padX - 2;
      const maxX = Math.max(b.prevX, b.x) + padX + 2;
      const minY = Math.min(b.prevY, b.y) - padY - 2;
      const maxY = Math.max(b.prevY, b.y) + padY + 2;

      const cands = hash.query(minX, minY, maxX, maxY);
      let earliestT = dist;
      let hitAny = false;

      for (let i = 0; i < cands.length; i++) {
        const o = cands[i];
        if (o === b || o.removed || o.isTrigger || o.type === 'dynamic') continue;
        if (!canLayersCollide(b, o)) continue;
        if (o.oneWay && (b.dropThrough || dy <= 0 || (b.prevY + padY) > (o.y - o.hy + oneWaySlop))) continue;

        let hit = null;
        if (o.shape === 'aabb') {
          hit = raycastAABB(
            b.prevX, b.prevY, dirX, dirY, earliestT,
            o.x - o.hx - padX, o.y - o.hy - padY,
            o.x + o.hx + padX, o.y + o.hy + padY,
            true
          );
        } else {
          hit = raycastCircle(
            b.prevX, b.prevY, dirX, dirY, earliestT,
            o.x, o.y, o.r + Math.max(padX, padY),
            true
          );
        }
        if (hit && hit.t < earliestT) {
          earliestT = hit.t;
          hitAny = true;
        }
      }

      if (hitAny) {
        // Zatrzymujemy z lekkim wejściem (0.5px), aby główny solver wykrył kontakt i policzył odbicie
        const clampedT = Math.min(dist, earliestT + 0.5);
        b.x = b.prevX + dirX * clampedT;
        b.y = b.prevY + dirY * clampedT;
      }
    }

    function checkOneWaySkip(a, b) {
      if (!a.oneWay && !b.oneWay) return false;
      if (b.oneWay && a.type === 'dynamic') {
        const aBottomPrev = a.prevY + (a.shape === 'circle' ? a.r : a.hy);
        const bTop = b.y - b.hy;
        if (a.dropThrough || a.vy < b.vy - 1 || aBottomPrev > bTop + oneWaySlop) return true;
      }
      if (a.oneWay && b.type === 'dynamic') {
        const bBottomPrev = b.prevY + (b.shape === 'circle' ? b.r : b.hy);
        const aTop = a.y - a.hy;
        if (b.dropThrough || b.vy < a.vy - 1 || bBottomPrev > aTop + oneWaySlop) return true;
      }
      return false;
    }

    function stepFixed(dt) {
      stepping = true;

      // 1. Zapis poprzednich pozycji, reset flag kontaktu, integracja sił i prędkości
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.removed) continue;
        b.prevX = b.x;
        b.prevY = b.y;
        b.grounded = false;
        b.onCeiling = false;
        b.onWallLeft = false;
        b.onWallRight = false;

        if (b.type === 'static') continue;

        if (b.type === 'kinematic') {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          sanitizeBody(b);
          continue;
        }

        if (b.sleeping) {
          b.fx = 0;
          b.fy = 0;
          continue;
        }

        const ax = gx * b.gravityScale + b.fx * b.invMass;
        const ay = gy * b.gravityScale + b.fy * b.invMass;
        b.vx += ax * dt;
        b.vy += ay * dt;
        b.fx = 0;
        b.fy = 0;

        if (b.drag > 0) {
          const dampMul = Math.exp(-b.drag * dt);
          b.vx *= dampMul;
          b.vy *= dampMul;
        }

        sanitizeBody(b);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }

      // 2. Broadphase + CCD dla szybkich obiektów
      rebuildBroadphase();
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.removed || b.type !== 'dynamic' || b.sleeping) continue;
        if (b.bullet || autoCCD) runBodyCCD(b);
      }
      rebuildBroadphase();

      // 3. Narrowphase i podział na kontakty stałe vs triggery
      const solidContacts = [];
      const currSolids = new Map();
      const currTriggers = new Map();

      hash.forEachCandidatePair(bodies, (a, b) => {
        if (a.removed || b.removed) return;
        if (a.type === 'static' && b.type === 'static') return;
        if (a.sleeping && b.sleeping) return;
        if ((a.sleeping && b.type === 'static') || (b.sleeping && a.type === 'static')) return;
        if (!canLayersCollide(a, b)) return;
        if (checkOneWaySkip(a, b)) return;

        const hit = detectNarrowphase(a, b);
        if (!hit) return;

        const key = pairKey(a, b);
        if (a.isTrigger || b.isTrigger) {
          currTriggers.set(key, hit);
          return;
        }

        // Wybudzanie śpiących ciał przy zderzeniu z ruchomym obiektem
        if (a.sleeping && !b.sleeping && b.type !== 'static') wakeBody(a);
        if (b.sleeping && !a.sleeping && a.type !== 'static') wakeBody(b);

        hit.invMassSum = a.invMass + b.invMass;
        hit.normalImpulse = 0;
        hit.tangentImpulse = 0;
        hit.mu = Math.sqrt(Math.max(0, a.friction) * Math.max(0, b.friction));

        const vn0 = (b.vx - a.vx) * hit.nx + (b.vy - a.vy) * hit.ny;
        const e = Math.max(a.restitution, b.restitution);
        hit.velocityBias = (-vn0 > restitutionThreshold) ? (-e * vn0) : 0;

        solidContacts.push(hit);
        currSolids.set(key, hit);
      });

      // 4. Iteracyjny Solver Prędkości (Sequential Impulse + tarcie Coulomba)
      for (let iter = 0; iter < velocityIterations; iter++) {
        for (let i = 0; i < solidContacts.length; i++) {
          const c = solidContacts[i];
          if (c.invMassSum <= EPSILON) continue;
          const a = c.a;
          const b = c.b;
          const nx = c.nx;
          const ny = c.ny;

          // Impuls normalny
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const vn = rvx * nx + rvy * ny;
          const jn = (-vn + c.velocityBias) / c.invMassSum;
          const oldJn = c.normalImpulse;
          c.normalImpulse = Math.max(0, oldJn + jn);
          const dJn = c.normalImpulse - oldJn;

          if (dJn !== 0) {
            a.vx -= dJn * a.invMass * nx;
            a.vy -= dJn * a.invMass * ny;
            b.vx += dJn * b.invMass * nx;
            b.vy += dJn * b.invMass * ny;
          }

          // Impuls styczny (tarcie Coulomba bez dzielenia przez zero i bez odwracania ruchu)
          if (c.mu > 0 && c.normalImpulse > 0) {
            const tx = -ny;
            const ty = nx;
            const vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
            const jt = -vt / c.invMassSum;
            const maxF = c.mu * c.normalImpulse;
            const oldJt = c.tangentImpulse;
            c.tangentImpulse = clamp(oldJt + jt, -maxF, maxF);
            const dJt = c.tangentImpulse - oldJt;

            if (dJt !== 0) {
              a.vx -= dJt * a.invMass * tx;
              a.vy -= dJt * a.invMass * ty;
              b.vx += dJt * b.invMass * tx;
              b.vy += dJt * b.invMass * ty;
            }
          }
        }
      }

      // 5. Iteracyjna Korekcja Pozycji (Baumgarte ze slopem — stabilne stosy, brak drgań)
      for (let pIter = 0; pIter < positionIterations; pIter++) {
        for (let i = 0; i < solidContacts.length; i++) {
          const c = solidContacts[i];
          if (c.invMassSum <= EPSILON) continue;
          const live = pIter === 0 ? c : detectNarrowphase(c.a, c.b);
          if (!live) continue;

          const pen = Math.max(0, live.penetration - slop);
          if (pen <= 0) continue;

          const corr = Math.min(maxPosCorrection, pen * baumgartePercent) / c.invMassSum;
          const cx = corr * live.nx;
          const cy = corr * live.ny;

          if (c.a.invMass > 0) { c.a.x -= cx * c.a.invMass; c.a.y -= cy * c.a.invMass; }
          if (c.b.invMass > 0) { c.b.x += cx * c.b.invMass; c.b.y += cy * c.b.invMass; }
        }
      }

      // 6. Flagi kontaktu (grounded / ściany / sufit)
      for (let i = 0; i < solidContacts.length; i++) {
        const c = solidContacts[i];
        const nx = c.nx;
        const ny = c.ny;
        // Dla A kierunek odpychania to (-nx, -ny)
        if (c.a.type === 'dynamic') {
          if (ny > 0.7) c.a.grounded = true;
          else if (ny < -0.7) c.a.onCeiling = true;
          if (nx < -0.7) c.a.onWallLeft = true;
          else if (nx > 0.7) c.a.onWallRight = true;
        }
        // Dla B kierunek odpychania to (+nx, +ny)
        if (c.b.type === 'dynamic') {
          if (ny < -0.7) c.b.grounded = true;
          else if (ny > 0.7) c.b.onCeiling = true;
          if (nx > 0.7) c.b.onWallLeft = true;
          else if (nx < -0.7) c.b.onWallRight = true;
        }
      }

      // 7. Granice świata (jeśli skonfigurowane) + usypianie ciał w spoczynku
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.removed || b.type !== 'dynamic') continue;

        if (worldBounds) {
          const padX = b.shape === 'circle' ? b.r : b.hx;
          const padY = b.shape === 'circle' ? b.r : b.hy;
          const bounce = worldBounds.bounce !== undefined ? Number(worldBounds.bounce) : b.restitution;

          if (b.x - padX < worldBounds.minX) {
            b.x = worldBounds.minX + padX;
            b.vx = Math.abs(b.vx) > restitutionThreshold ? Math.abs(b.vx) * bounce : 0;
            b.onWallLeft = true;
          } else if (b.x + padX > worldBounds.maxX) {
            b.x = worldBounds.maxX - padX;
            b.vx = Math.abs(b.vx) > restitutionThreshold ? -Math.abs(b.vx) * bounce : 0;
            b.onWallRight = true;
          }

          if (b.y - padY < worldBounds.minY) {
            b.y = worldBounds.minY + padY;
            b.vy = Math.abs(b.vy) > restitutionThreshold ? Math.abs(b.vy) * bounce : 0;
            b.onCeiling = true;
          } else if (b.y + padY > worldBounds.maxY) {
            b.y = worldBounds.maxY - padY;
            b.vy = Math.abs(b.vy) > restitutionThreshold ? -Math.abs(b.vy) * bounce : 0;
            b.grounded = true;
          }
        }

        sanitizeBody(b);

        if (allowSleep && b.canSleep && !b.sleeping) {
          const speedSq = b.vx * b.vx + b.vy * b.vy;
          if (speedSq < sleepVelSq) {
            b.sleepTimer += dt;
            if (b.sleepTimer >= sleepTime) {
              b.vx = 0;
              b.vy = 0;
              b.sleeping = true;
            }
          } else {
            b.sleepTimer = 0;
          }
        }
      }

      // 8. Zdarzenia cyklu życia kolizji i triggerów (enter / stay / exit)
      currSolids.forEach((hit, key) => {
        if (prevSolids.has(key)) events.emit('collisionStay', hit);
        else events.emit('collisionEnter', hit);
      });
      prevSolids.forEach((hit, key) => {
        if (!currSolids.has(key)) events.emit('collisionExit', hit);
      });

      currTriggers.forEach((hit, key) => {
        if (prevTriggers.has(key)) events.emit('triggerStay', hit);
        else events.emit('triggerEnter', hit);
      });
      prevTriggers.forEach((hit, key) => {
        if (!currTriggers.has(key)) events.emit('triggerExit', hit);
      });

      prevSolids = currSolids;
      prevTriggers = currTriggers;

      stepping = false;
      finalizeRemovals();
    }

    function step(rawDt) {
      const clampedDt = clamp(Number(rawDt) || 0, 0, maxFrameDt);
      accumulator += clampedDt;
      let steps = 0;
      while (accumulator >= fixedDt && steps < maxSubSteps) {
        stepFixed(fixedDt);
        accumulator -= fixedDt;
        steps++;
      }
      if (steps >= maxSubSteps) accumulator = 0; // ochrona przed spiralą śmierci
      alpha = clamp(accumulator / fixedDt, 0, 1);
      return steps;
    }

    function getInterpolatedPos(b, out) {
      const r = out || { x: 0, y: 0 };
      r.x = lerp(b.prevX, b.x, alpha);
      r.y = lerp(b.prevY, b.y, alpha);
      return r;
    }

    // Raycasting 2D (zwraca najbliższe trafienie lub wszystkie posortowane)
    function raycastAll(ox, oy, dx, dy, maxDist = 1000, opts = {}) {
      const len = Math.hypot(dx, dy);
      if (len < EPSILON) return [];
      const ndx = dx / len;
      const ndy = dy / len;
      const dist = Math.max(0, Number(maxDist) || 0);
      const mask = opts.mask !== undefined ? (opts.mask >>> 0) : 0xFFFFFFFF;
      const ignoreTriggers = opts.ignoreTriggers !== false;
      const ignoreInside = Boolean(opts.ignoreInside);
      const excludeBody = opts.exclude || null;

      const x2 = ox + ndx * dist;
      const y2 = oy + ndy * dist;
      const cands = hash.query(Math.min(ox, x2) - 2, Math.min(oy, y2) - 2, Math.max(ox, x2) + 2, Math.max(oy, y2) + 2);
      const hits = [];

      for (let i = 0; i < cands.length; i++) {
        const b = cands[i];
        if (b.removed || b === excludeBody) continue;
        if (ignoreTriggers && b.isTrigger) continue;
        if ((b.layer & mask) === 0) continue;

        let h = null;
        if (b.shape === 'circle') {
          h = raycastCircle(ox, oy, ndx, ndy, dist, b.x, b.y, b.r, ignoreInside);
        } else {
          h = raycastAABB(ox, oy, ndx, ndy, dist, b.x - b.hx, b.y - b.hy, b.x + b.hx, b.y + b.hy, ignoreInside);
        }
        if (h) {
          h.body = b;
          h.distance = h.t;
          hits.push(h);
        }
      }

      hits.sort((a, b) => a.distance - b.distance);
      return hits;
    }

    function raycast(ox, oy, dx, dy, maxDist = 1000, opts = {}) {
      const hits = raycastAll(ox, oy, dx, dy, maxDist, opts);
      return hits.length > 0 ? hits[0] : null;
    }

    function queryPoint(px, py, opts = {}) {
      const mask = opts.mask !== undefined ? (opts.mask >>> 0) : 0xFFFFFFFF;
      const includeTriggers = opts.includeTriggers !== false;
      const cands = hash.query(px - 1, py - 1, px + 1, py + 1);
      const out = [];
      for (let i = 0; i < cands.length; i++) {
        const b = cands[i];
        if (b.removed || (!includeTriggers && b.isTrigger) || (b.layer & mask) === 0) continue;
        if (b.shape === 'circle') {
          const dx = px - b.x; const dy = py - b.y;
          if (dx * dx + dy * dy <= b.r * b.r) out.push(b);
        } else if (px >= b.x - b.hx && px <= b.x + b.hx && py >= b.y - b.hy && py <= b.y + b.hy) {
          out.push(b);
        }
      }
      return out;
    }

    function queryAABB(minX, minY, maxX, maxY, opts = {}) {
      const mask = opts.mask !== undefined ? (opts.mask >>> 0) : 0xFFFFFFFF;
      const includeTriggers = opts.includeTriggers !== false;
      const cands = hash.query(minX, minY, maxX, maxY);
      const out = [];
      const bnd = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
      for (let i = 0; i < cands.length; i++) {
        const b = cands[i];
        if (b.removed || (!includeTriggers && b.isTrigger) || (b.layer & mask) === 0) continue;
        getBodyBounds(b, bnd);
        if (bnd.maxX >= minX && bnd.minX <= maxX && bnd.maxY >= minY && bnd.minY <= maxY) out.push(b);
      }
      return out;
    }

    function setGravity(newGx, newGy) {
      gx = Number(newGx) || 0;
      gy = Number(newGy) || 0;
      for (let i = 0; i < bodies.length; i++) wakeBody(bodies[i]);
    }

    function setBounds(boundsObj) {
      worldBounds = boundsObj ? Object.assign({}, boundsObj) : null;
    }

    function clear() {
      bodies.length = 0;
      bodyMap.clear();
      pendingRemove.clear();
      prevSolids.clear();
      prevTriggers.clear();
      hash.clear();
      accumulator = 0;
      alpha = 0;
    }

    return {
      addBody,
      removeBody,
      addTilemapColliders,
      getBody: (id) => bodyMap.get(id) || null,
      getBodies: () => bodies,
      applyForce,
      applyImpulse,
      setVelocity,
      setPosition,
      wakeBody,
      wakeRegion,
      setGravity,
      getGravity: () => ({ x: gx, y: gy }),
      setBounds,
      step,
      stepFixed,
      getAlpha: () => alpha,
      getInterpolatedPos,
      raycast,
      raycastAll,
      queryPoint,
      queryAABB,
      on: events.on,
      once: events.once,
      off: events.off,
      clear
    };
  }

  const Physics = Object.freeze({
    createWorld: createPhysicsWorld,
    createSpatialHash,
    getBodyBounds,
    detectNarrowphase,
    raycastAABB,
    raycastCircle
  });

  // === KONIEC ETAPU 3/6 — WKLEJ ETAP 4/6 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 12. CANVAS HiDPI, SPRITE CACHE I PRYMITYWY (GameEngine.Canvas)
  // =========================================================================
  function createCanvas(container, opts = {}) {
    const canvas = document.createElement('canvas');
    const pixelArt = Boolean(opts.pixelArt);
    canvas.style.display = 'block';
    canvas.style.maxWidth = '100%';
    canvas.style.borderRadius = opts.radius || '12px';
    if (pixelArt) canvas.classList.add('mg-pixel-canvas');
    if (container) container.appendChild(canvas);

    const ctx = canvas.getContext('2d', { alpha: opts.alpha !== false });
    const api = {
      canvas,
      ctx,
      width: Number(opts.width) || 480,
      height: Number(opts.height) || 480,
      dpr: 1,
      pixelArt,
      resize(w, h) {
        const dpr = pixelArt ? 1 : Math.min(window.devicePixelRatio || 1, Number(opts.maxDpr) || 2);
        api.width = Math.max(60, Math.round(w));
        api.height = Math.max(60, Math.round(h));
        api.dpr = dpr;
        canvas.width = Math.floor(api.width * dpr);
        canvas.height = Math.floor(api.height * dpr);
        canvas.style.width = `${opts.cssWidth || api.width}px`;
        canvas.style.height = `${opts.cssHeight || api.height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (pixelArt) ctx.imageSmoothingEnabled = false;
      },
      clear(fillColor = null) {
        ctx.save();
        ctx.setTransform(api.dpr, 0, 0, api.dpr, 0, 0);
        ctx.clearRect(0, 0, api.width, api.height);
        if (fillColor) {
          ctx.fillStyle = fillColor;
          ctx.fillRect(0, 0, api.width, api.height);
        }
        ctx.restore();
      },
      destroy() {
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      }
    };

    api.resize(api.width, api.height);
    return api;
  }

  // Bufor offscreen (cache złożonych kafelków, sprite'ów, tekstur proceduralnych)
  function createOffscreen(width, height, drawFn, opts = {}) {
    const w = Math.max(1, Math.round(Number(width) || 64));
    const h = Math.max(1, Math.round(Number(height) || 64));
    const dpr = opts.pixelArt ? 1 : Math.min(window.devicePixelRatio || 1, Number(opts.dpr) || 2);
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (opts.pixelArt) ctx.imageSmoothingEnabled = false;
    if (typeof drawFn === 'function') drawFn(ctx, w, h);
    return {
      canvas,
      ctx,
      width: w,
      height: h,
      dpr,
      draw(targetCtx, x, y, drawW = w, drawH = h) {
        targetCtx.drawImage(canvas, x, y, drawW, drawH);
      },
      redraw(fn) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (typeof fn === 'function') fn(ctx, w, h);
      }
    };
  }

  function drawRoundedRect(ctx, x, y, w, h, r = 6) {
    const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawPolygon(ctx, cx, cy, radius, sides = 6, rotRad = -Math.PI * 0.5) {
    const n = Math.max(3, parseInt(sides, 10) || 6);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rotRad + (i * TAU) / n;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawStar(ctx, cx, cy, rOuter, rInner, points = 5, rotRad = -Math.PI * 0.5) {
    const n = Math.max(3, parseInt(points, 10) || 5);
    const total = n * 2;
    ctx.beginPath();
    for (let i = 0; i < total; i++) {
      const a = rotRad + (i * Math.PI) / n;
      const r = (i % 2 === 0) ? rOuter : rInner;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawBar(ctx, x, y, w, h, ratio, opts = {}) {
    const pct = clamp(Number(ratio) || 0, 0, 1);
    const rad = opts.radius !== undefined ? opts.radius : Math.min(4, h * 0.5);
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, rad);
    ctx.fillStyle = opts.bg || 'rgba(7, 10, 17, 0.72)';
    ctx.fill();
    if (pct > 0) {
      drawRoundedRect(ctx, x, y, Math.max(rad * 2, w * pct), h, rad);
      ctx.fillStyle = opts.fill || '#34d399';
      ctx.fill();
    }
    if (opts.border) {
      drawRoundedRect(ctx, x, y, w, h, rad);
      ctx.strokeStyle = opts.border;
      ctx.lineWidth = Number(opts.borderWidth) || 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrid(ctx, x, y, w, h, step, color = 'rgba(255,255,255,0.06)', lineWidth = 1) {
    const s = Math.max(4, Number(step) || 32);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let gx = x; gx <= x + w + EPSILON; gx += s) {
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
    }
    for (let gy = y; gy <= y + h + EPSILON; gy += s) {
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
    }
    ctx.stroke();
    ctx.restore();
  }

  const Canvas = Object.freeze({
    create: createCanvas,
    createOffscreen,
    drawRoundedRect,
    drawPolygon,
    drawStar,
    drawBar,
    drawGrid
  });

  // =========================================================================
  // 13. KAMERA 2D: ŚLEDZENIE, ZOOM, GRANICE I WSTRZĄSY TRAUMY (GameEngine.Camera)
  // =========================================================================
  function createCamera(opts = {}) {
    let viewW = Math.max(1, Number(opts.width) || 480);
    let viewH = Math.max(1, Number(opts.height) || 480);
    let x = Number(opts.x) || 0;
    let y = Number(opts.y) || 0;
    let zoom = clamp(Number(opts.zoom) || 1, 0.1, 10);
    let targetZoom = zoom;
    let minZoom = Math.max(0.05, Number(opts.minZoom) || 0.25);
    let maxZoom = Math.max(minZoom, Number(opts.maxZoom) || 4);
    let rotation = Number(opts.rotation) || 0;
    let bounds = opts.bounds ? Object.assign({}, opts.bounds) : null; // { minX, minY, maxX, maxY }

    // System wstrząsów oparty na traumie (trauma^2 + szum Simplex 2D)
    const shakeNoise = createNoise(opts.seed || 7331);
    let trauma = 0;
    let traumaDecay = Math.max(0.2, Number(opts.traumaDecay) || 1.9);
    let maxShakePx = Math.max(0, Number(opts.maxShakePx) || 16);
    let maxShakeRot = Math.max(0, Number(opts.maxShakeRot) || 0.035);
    let shakeTime = 0;
    let shakeX = 0;
    let shakeY = 0;
    let shakeRot = 0;

    let followTarget = null;
    let followLambda = 8;
    let followOffsetX = 0;
    let followOffsetY = 0;

    function clampToBounds() {
      if (!bounds) return;
      const halfW = (viewW * 0.5) / zoom;
      const halfH = (viewH * 0.5) / zoom;
      const spanX = bounds.maxX - bounds.minX;
      const spanY = bounds.maxY - bounds.minY;

      if (spanX <= halfW * 2) x = (bounds.minX + bounds.maxX) * 0.5;
      else x = clamp(x, bounds.minX + halfW, bounds.maxX - halfW);

      if (spanY <= halfH * 2) y = (bounds.minY + bounds.maxY) * 0.5;
      else y = clamp(y, bounds.minY + halfH, bounds.maxY - halfH);
    }

    function setViewport(w, h) {
      viewW = Math.max(1, Number(w) || viewW);
      viewH = Math.max(1, Number(h) || viewH);
      clampToBounds();
    }

    function setBounds(b) {
      bounds = b ? Object.assign({}, b) : null;
      clampToBounds();
    }

    function setPosition(nx, ny) {
      x = Number(nx) || 0;
      y = Number(ny) || 0;
      clampToBounds();
    }

    function setZoom(z, immediate = false) {
      targetZoom = clamp(Number(z) || 1, minZoom, maxZoom);
      if (immediate) {
        zoom = targetZoom;
        clampToBounds();
      }
    }

    function follow(target, cfg = {}) {
      followTarget = target || null;
      followLambda = Math.max(0.5, Number(cfg.smooth !== undefined ? cfg.smooth : 8));
      followOffsetX = Number(cfg.offsetX) || 0;
      followOffsetY = Number(cfg.offsetY) || 0;
      if (cfg.snap && followTarget) {
        x = (Number(followTarget.x) || 0) + followOffsetX;
        y = (Number(followTarget.y) || 0) + followOffsetY;
        clampToBounds();
      }
    }

    function addTrauma(amount = 0.35) {
      if (isReducedMotion()) return;
      trauma = clamp(trauma + Math.max(0, Number(amount) || 0), 0, 1);
    }

    function update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      if (Math.abs(zoom - targetZoom) > 1e-4) {
        zoom = damp(zoom, targetZoom, 10, step);
      } else {
        zoom = targetZoom;
      }

      if (followTarget) {
        const tx = (Number(followTarget.x) || 0) + followOffsetX;
        const ty = (Number(followTarget.y) || 0) + followOffsetY;
        x = damp(x, tx, followLambda, step);
        y = damp(y, ty, followLambda, step);
      }

      clampToBounds();

      if (trauma > 0 && !isReducedMotion()) {
        shakeTime += step * 26;
        const mag = trauma * trauma;
        shakeX = shakeNoise.simplex2D(shakeTime, 1.7) * maxShakePx * mag;
        shakeY = shakeNoise.simplex2D(shakeTime, 8.3) * maxShakePx * mag;
        shakeRot = shakeNoise.simplex2D(shakeTime, 19.1) * maxShakeRot * mag;
        trauma = Math.max(0, trauma - traumaDecay * step);
      } else {
        trauma = 0;
        shakeX = 0;
        shakeY = 0;
        shakeRot = 0;
      }
    }

    function apply(ctx) {
      ctx.save();
      ctx.translate(viewW * 0.5 + shakeX, viewH * 0.5 + shakeY);
      const totalRot = rotation + shakeRot;
      if (totalRot !== 0) ctx.rotate(totalRot);
      if (zoom !== 1) ctx.scale(zoom, zoom);
      ctx.translate(-x, -y);
    }

    function reset(ctx) {
      ctx.restore();
    }

    function screenToWorld(sx, sy, out) {
      const res = out || { x: 0, y: 0 };
      let dx = (sx - viewW * 0.5 - shakeX) / zoom;
      let dy = (sy - viewH * 0.5 - shakeY) / zoom;
      const totalRot = rotation + shakeRot;
      if (totalRot !== 0) {
        const c = Math.cos(-totalRot);
        const s = Math.sin(-totalRot);
        const rx = dx * c - dy * s;
        const ry = dx * s + dy * c;
        dx = rx; dy = ry;
      }
      res.x = x + dx;
      res.y = y + dy;
      return res;
    }

    function worldToScreen(wx, wy, out) {
      const res = out || { x: 0, y: 0 };
      let dx = wx - x;
      let dy = wy - y;
      const totalRot = rotation + shakeRot;
      if (totalRot !== 0) {
        const c = Math.cos(totalRot);
        const s = Math.sin(totalRot);
        const rx = dx * c - dy * s;
        const ry = dx * s + dy * c;
        dx = rx; dy = ry;
      }
      res.x = dx * zoom + viewW * 0.5 + shakeX;
      res.y = dy * zoom + viewH * 0.5 + shakeY;
      return res;
    }

    function getViewBounds(pad = 0) {
      const halfW = (viewW * 0.5) / zoom + pad;
      const halfH = (viewH * 0.5) / zoom + pad;
      return {
        minX: x - halfW,
        minY: y - halfH,
        maxX: x + halfW,
        maxY: y + halfH
      };
    }

    function isVisible(bx, by, bw = 0, bh = 0, pad = 32) {
      const vb = getViewBounds(pad);
      return (bx + bw * 0.5) >= vb.minX && (bx - bw * 0.5) <= vb.maxX &&
             (by + bh * 0.5) >= vb.minY && (by - bh * 0.5) <= vb.maxY;
    }

    return {
      get x() { return x; },
      get y() { return y; },
      get zoom() { return zoom; },
      get rotation() { return rotation; },
      get width() { return viewW; },
      get height() { return viewH; },
      get shakeOffset() { return { x: shakeX, y: shakeY, rot: shakeRot }; },
      setViewport,
      setBounds,
      setPosition,
      setZoom,
      setRotation(rad) { rotation = Number(rad) || 0; },
      follow,
      addTrauma,
      update,
      apply,
      reset,
      screenToWorld,
      worldToScreen,
      getViewBounds,
      isVisible
    };
  }

  const Camera = Object.freeze({ create: createCamera });

  // =========================================================================
  // 14. SYSTEM CZĄSTECZEK ZERO-GC (GameEngine.Particles)
  // =========================================================================
  function createParticleSystem(opts = {}) {
    const maxParticles = Math.max(32, parseInt(opts.max, 10) || 600);
    const rng = resolveRng(opts.rng !== undefined ? opts.rng : opts.seed);

    const pool = createPool(() => ({
      x: 0, y: 0, prevX: 0, prevY: 0,
      vx: 0, vy: 0, ax: 0, ay: 0, drag: 0,
      life: 0, maxLife: 1,
      size: 4, endSize: 0,
      rot: 0, vrot: 0,
      alpha: 1, endAlpha: 0,
      color: '#f97316',
      shape: 'circle',
      blend: 'source-over',
      trail: false,
      text: ''
    }), { max: maxParticles, initial: Math.min(128, maxParticles) });

    function spawnOne(cfg = {}) {
      const p = pool.acquire();
      if (!p) return null;
      p.x = Number(cfg.x) || 0;
      p.y = Number(cfg.y) || 0;
      p.prevX = p.x;
      p.prevY = p.y;
      p.vx = Number(cfg.vx) || 0;
      p.vy = Number(cfg.vy) || 0;
      p.ax = Number(cfg.ax) || 0;
      p.ay = Number(cfg.ay !== undefined ? cfg.ay : 0);
      p.drag = Math.max(0, Number(cfg.drag) || 0);
      p.maxLife = Math.max(0.04, Number(cfg.life) || 0.6);
      p.life = p.maxLife;
      p.size = Math.max(0.5, Number(cfg.size) || 4);
      p.endSize = cfg.endSize !== undefined ? Math.max(0, Number(cfg.endSize)) : 0;
      p.rot = Number(cfg.rot) || 0;
      p.vrot = Number(cfg.vrot) || 0;
      p.alpha = clamp(Number(cfg.alpha !== undefined ? cfg.alpha : 1), 0, 1);
      p.endAlpha = clamp(Number(cfg.endAlpha !== undefined ? cfg.endAlpha : 0), 0, 1);
      p.color = String(cfg.color || '#f97316');
      p.shape = String(cfg.shape || 'circle');
      p.blend = cfg.additive ? 'lighter' : String(cfg.blend || 'source-over');
      p.trail = Boolean(cfg.trail);
      p.text = cfg.text ? String(cfg.text) : '';
      return p;
    }

    function burst(x, y, cfg = {}) {
      if (isReducedMotion() && !cfg.allowReduced) return 0;
      const count = Math.max(1, parseInt(cfg.count, 10) || 18);
      const speedMin = Number(cfg.speedMin !== undefined ? cfg.speedMin : 55);
      const speedMax = Number(cfg.speedMax !== undefined ? cfg.speedMax : 220);
      const angleMin = cfg.angleMin !== undefined ? Number(cfg.angleMin) : 0;
      const angleMax = cfg.angleMax !== undefined ? Number(cfg.angleMax) : TAU;
      const lifeMin = Number(cfg.lifeMin !== undefined ? cfg.lifeMin : 0.3);
      const lifeMax = Number(cfg.lifeMax !== undefined ? cfg.lifeMax : 0.8);
      const sizeMin = Number(cfg.sizeMin !== undefined ? cfg.sizeMin : 2.5);
      const sizeMax = Number(cfg.sizeMax !== undefined ? cfg.sizeMax : 6.5);
      const colors = Array.isArray(cfg.colors) && cfg.colors.length
        ? cfg.colors
        : [cfg.color || '#f97316'];

      let spawned = 0;
      for (let i = 0; i < count; i++) {
        const ang = rng.range(angleMin, angleMax);
        const spd = rng.range(speedMin, speedMax);
        const res = spawnOne({
          x: x + (cfg.spread ? rng.range(-cfg.spread, cfg.spread) : 0),
          y: y + (cfg.spread ? rng.range(-cfg.spread, cfg.spread) : 0),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          ax: cfg.ax || 0,
          ay: cfg.gravity !== undefined ? cfg.gravity : (cfg.ay || 0),
          drag: cfg.drag !== undefined ? cfg.drag : 1.5,
          life: rng.range(lifeMin, lifeMax),
          size: rng.range(sizeMin, sizeMax),
          endSize: cfg.endSize !== undefined ? cfg.endSize : 0,
          rot: rng.range(0, TAU),
          vrot: rng.range(-6, 6),
          alpha: cfg.alpha !== undefined ? cfg.alpha : 1,
          endAlpha: cfg.endAlpha !== undefined ? cfg.endAlpha : 0,
          color: colors[i % colors.length],
          shape: cfg.shape || 'circle',
          additive: cfg.additive !== false,
          trail: Boolean(cfg.trail)
        });
        if (res) spawned++;
      }
      return spawned;
    }

    function ring(x, y, cfg = {}) {
      if (isReducedMotion() && !cfg.allowReduced) return null;
      return spawnOne({
        x, y,
        vx: 0, vy: 0,
        life: cfg.life || 0.42,
        size: cfg.startRadius || 8,
        endSize: cfg.endRadius || 76,
        alpha: cfg.alpha !== undefined ? cfg.alpha : 0.9,
        endAlpha: 0,
        color: cfg.color || '#38bdf8',
        shape: 'ring',
        additive: cfg.additive !== false
      });
    }

    function floatingText(x, y, text, cfg = {}) {
      return spawnOne({
        x, y,
        vx: cfg.vx !== undefined ? cfg.vx : rng.range(-14, 14),
        vy: cfg.vy !== undefined ? cfg.vy : -56,
        ay: cfg.gravity !== undefined ? cfg.gravity : 24,
        drag: 1.2,
        life: cfg.life || 0.95,
        size: cfg.size || 15,
        endSize: cfg.size || 15,
        alpha: 1,
        endAlpha: 0,
        color: cfg.color || '#fde047',
        shape: 'text',
        additive: false,
        text
      });
    }

    function update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      pool.forEach((p) => {
        p.life -= step;
        if (p.life <= 0) return false;
        p.prevX = p.x;
        p.prevY = p.y;
        p.vx += p.ax * step;
        p.vy += p.ay * step;
        if (p.drag > 0) {
          const d = Math.exp(-p.drag * step);
          p.vx *= d;
          p.vy *= d;
        }
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.rot += p.vrot * step;
        return true;
      });
    }

    function render(ctx) {
      const active = pool.getActive();
      if (!active.length) return;
      ctx.save();
      let curBlend = 'source-over';
      ctx.globalCompositeOperation = curBlend;

      for (let i = 0; i < active.length; i++) {
        const p = active[i];
        const t = 1 - clamp(p.life / p.maxLife, 0, 1);
        const alpha = lerp(p.alpha, p.endAlpha, t);
        if (alpha <= 0.01) continue;
        const sz = Math.max(0.2, lerp(p.size, p.endSize, t));

        if (p.blend !== curBlend) {
          curBlend = p.blend;
          ctx.globalCompositeOperation = curBlend;
        }
        ctx.globalAlpha = alpha;

        if (p.trail && p.shape !== 'ring' && p.shape !== 'text') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1, sz * 0.75);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.prevX, p.prevY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }

        if (p.shape === 'circle') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, sz, 0, TAU);
          ctx.fill();
        } else if (p.shape === 'square') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
          ctx.restore();
        } else if (p.shape === 'spark') {
          const ang = Math.atan2(p.vy, p.vx);
          const tail = Math.max(sz * 2.2, Math.hypot(p.vx, p.vy) * 0.045);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.2, sz * 0.55);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(ang) * tail, p.y - Math.sin(ang) * tail);
          ctx.stroke();
        } else if (p.shape === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, 4 * (1 - t));
          ctx.beginPath();
          ctx.arc(p.x, p.y, sz, 0, TAU);
          ctx.stroke();
        } else if (p.shape === 'star') {
          ctx.fillStyle = p.color;
          drawStar(ctx, p.x, p.y, sz, sz * 0.45, 5, p.rot);
          ctx.fill();
        } else if (p.shape === 'text') {
          ctx.font = `800 ${Math.round(sz)}px 'Space Grotesk', Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(7, 10, 17, 0.85)';
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, p.x, p.y);
        }
      }

      ctx.restore();
    }

    return {
      spawn: spawnOne,
      burst,
      ring,
      floatingText,
      update,
      render,
      clear: pool.releaseAll,
      count: pool.activeCount,
      stats: pool.stats
    };
  }

  const Particles = Object.freeze({ create: createParticleSystem });

  // =========================================================================
  // 15. DYNAMICZNE OŚWIETLENIE 2D I CIENIE (GameEngine.Lighting2D)
  // =========================================================================
  function parseColorRgb(colorStr) {
    const s = String(colorStr || '#ffffff').trim();
    if (s[0] === '#') {
      const hex = s.length === 4
        ? `${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`
        : s.slice(1, 7);
      const n = parseInt(hex, 16);
      if (Number.isFinite(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    return [255, 255, 255];
  }

  function createLighting2D(opts = {}) {
    const scale = clamp(Number(opts.scale) || 0.5, 0.25, 1);
    let width = Math.max(32, Math.round(Number(opts.width) || 480));
    let height = Math.max(32, Math.round(Number(opts.height) || 480));
    let ambientColor = String(opts.ambientColor || '#0c1326');
    let ambientAlpha = clamp(Number(opts.ambientAlpha !== undefined ? opts.ambientAlpha : 0.82), 0, 1);

    const lmCanvas = document.createElement('canvas');
    const lmCtx = lmCanvas.getContext('2d');
    const shCanvas = document.createElement('canvas');
    const shCtx = shCanvas.getContext('2d');

    let nextLightId = 1;
    const lights = [];
    let timeAcc = 0;

    function resize(w, h) {
      width = Math.max(32, Math.round(Number(w) || width));
      height = Math.max(32, Math.round(Number(h) || height));
      lmCanvas.width = Math.max(16, Math.round(width * scale));
      lmCanvas.height = Math.max(16, Math.round(height * scale));
      shCanvas.width = lmCanvas.width;
      shCanvas.height = lmCanvas.height;
    }

    resize(width, height);

    function addLight(cfg = {}) {
      const rgb = parseColorRgb(cfg.color || '#fbbf24');
      const light = {
        id: nextLightId++,
        x: Number(cfg.x) || 0,
        y: Number(cfg.y) || 0,
        radius: Math.max(8, Number(cfg.radius) || 180),
        color: String(cfg.color || '#fbbf24'),
        rgb,
        intensity: clamp(Number(cfg.intensity !== undefined ? cfg.intensity : 1), 0, 2),
        type: cfg.type === 'cone' ? 'cone' : 'point',
        angle: Number(cfg.angle) || 0,
        spread: clamp(Number(cfg.spread !== undefined ? cfg.spread : 0.75), 0.1, TAU),
        flickerAmp: clamp(Number(cfg.flickerAmp) || 0, 0, 0.5),
        flickerSpeed: Number(cfg.flickerSpeed) || 9,
        castShadows: Boolean(cfg.castShadows),
        additive: clamp(Number(cfg.additive) || 0, 0, 1),
        enabled: cfg.enabled !== false,
        phase: Math.random() * TAU
      };
      lights.push(light);
      return light;
    }

    function removeLight(lightOrId) {
      const id = typeof lightOrId === 'object' && lightOrId ? lightOrId.id : lightOrId;
      const idx = lights.findIndex((l) => l.id === id);
      if (idx >= 0) { lights.splice(idx, 1); return true; }
      return false;
    }

    function drawSingleLightShape(ctx, lx, ly, radius, rgb, alpha, light) {
      ctx.save();
      if (light.type === 'cone') {
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.arc(lx, ly, radius, light.angle - light.spread * 0.5, light.angle + light.spread * 0.5);
        ctx.closePath();
        ctx.clip();
      }
      const grad = ctx.createRadialGradient(lx, ly, 0, lx, ly, radius);
      grad.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha, 0, 1)})`);
      grad.addColorStop(0.5, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(alpha * 0.42, 0, 1)})`);
      grad.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lx, ly, radius, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function projectShadowQuad(ctx, lx, ly, x1, y1, x2, y2, reach) {
      const d1 = Math.max(EPSILON, Math.hypot(x1 - lx, y1 - ly));
      const d2 = Math.max(EPSILON, Math.hypot(x2 - lx, y2 - ly));
      const ex1 = x1 + ((x1 - lx) / d1) * reach;
      const ey1 = y1 + ((y1 - ly) / d1) * reach;
      const ex2 = x2 + ((x2 - lx) / d2) * reach;
      const ey2 = y2 + ((y2 - ly) / d2) * reach;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(ex2, ey2);
      ctx.lineTo(ex1, ey1);
      ctx.closePath();
      ctx.fill();
    }

    function render(targetCtx, optsRender = {}) {
      const dt = Number(optsRender.dt) || 0.016;
      const camera = optsRender.camera || null;
      const occluders = Array.isArray(optsRender.occluders) ? optsRender.occluders : null;
      timeAcc += dt;

      const lw = lmCanvas.width;
      const lh = lmCanvas.height;
      const zoom = camera ? camera.zoom : 1;

      // 1. Wypełnienie mapy światła kolorem otoczenia (ciemność / zmrok)
      lmCtx.save();
      lmCtx.globalCompositeOperation = 'source-over';
      lmCtx.clearRect(0, 0, lw, lh);
      const ambRgb = parseColorRgb(ambientColor);
      // Mieszanie w kierunku bieli dla ambientAlpha < 1 (dla multiply: biały = brak przyciemnienia)
      const ar = Math.round(lerp(255, ambRgb[0], ambientAlpha));
      const ag = Math.round(lerp(255, ambRgb[1], ambientAlpha));
      const ab = Math.round(lerp(255, ambRgb[2], ambientAlpha));
      lmCtx.fillStyle = `rgb(${ar},${ag},${ab})`;
      lmCtx.fillRect(0, 0, lw, lh);

      // 2. Dodawanie świateł (kolorowe mieszanie addytywne na mapie światła)
      lmCtx.globalCompositeOperation = 'lighter';
      const tmpPt = { x: 0, y: 0 };

      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l.enabled) continue;

        let sx = l.x;
        let sy = l.y;
        if (camera) {
          camera.worldToScreen(l.x, l.y, tmpPt);
          sx = tmpPt.x;
          sy = tmpPt.y;
        }

        const flicker = (l.flickerAmp > 0 && !isReducedMotion())
          ? (1 + Math.sin(timeAcc * l.flickerSpeed + l.phase) * l.flickerAmp)
          : 1;
        const radScreen = l.radius * zoom * flicker;
        const lx = sx * scale;
        const ly = sy * scale;
        const lr = radScreen * scale;

        if (lx + lr < 0 || lx - lr > lw || ly + lr < 0 || ly - lr > lh) continue;

        if (l.castShadows && occluders && occluders.length > 0) {
          shCtx.save();
          shCtx.globalCompositeOperation = 'source-over';
          shCtx.clearRect(0, 0, lw, lh);
          drawSingleLightShape(shCtx, lx, ly, lr, l.rgb, l.intensity, l);

          shCtx.globalCompositeOperation = 'destination-out';
          shCtx.fillStyle = '#000000';
          const reach = lr * 2.2;

          for (let k = 0; k < occluders.length; k++) {
            const o = occluders[k];
            if (!o) continue;
            if (o.x1 !== undefined && o.y1 !== undefined) {
              const p1 = camera ? camera.worldToScreen(o.x1, o.y1) : { x: o.x1, y: o.y1 };
              const p2 = camera ? camera.worldToScreen(o.x2, o.y2) : { x: o.x2, y: o.y2 };
              projectShadowQuad(shCtx, lx, ly, p1.x * scale, p1.y * scale, p2.x * scale, p2.y * scale, reach);
            } else {
              const ow = o.w !== undefined ? o.w : (o.hx * 2);
              const oh = o.h !== undefined ? o.h : (o.hy * 2);
              const pMin = camera ? camera.worldToScreen(o.x - ow * 0.5, o.y - oh * 0.5) : { x: o.x - ow * 0.5, y: o.y - oh * 0.5 };
              const pMax = camera ? camera.worldToScreen(o.x + ow * 0.5, o.y + oh * 0.5) : { x: o.x + ow * 0.5, y: o.y + oh * 0.5 };
              const x0 = pMin.x * scale; const y0 = pMin.y * scale;
              const x1 = pMax.x * scale; const y1 = pMax.y * scale;
              if (x1 < lx - lr || x0 > lx + lr || y1 < ly - lr || y0 > ly + lr) continue;
              // Rzutowanie 4 krawędzi prostokąta
              projectShadowQuad(shCtx, lx, ly, x0, y0, x1, y0, reach);
              projectShadowQuad(shCtx, lx, ly, x1, y0, x1, y1, reach);
              projectShadowQuad(shCtx, lx, ly, x1, y1, x0, y1, reach);
              projectShadowQuad(shCtx, lx, ly, x0, y1, x0, y0, reach);
            }
          }
          shCtx.restore();
          lmCtx.drawImage(shCanvas, 0, 0);
        } else {
          drawSingleLightShape(lmCtx, lx, ly, lr, l.rgb, l.intensity, l);
        }
      }
      lmCtx.restore();

      // 3. Złożenie mapy światła na ekranie gry (tryb multiply)
      targetCtx.save();
      targetCtx.globalCompositeOperation = 'multiply';
      targetCtx.drawImage(lmCanvas, 0, 0, width, height);

      // 4. Opcjonalny addytywny błysk dla źródeł z `additive > 0`
      targetCtx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        if (!l.enabled || l.additive <= 0) continue;
        let sx = l.x;
        let sy = l.y;
        if (camera) {
          camera.worldToScreen(l.x, l.y, tmpPt);
          sx = tmpPt.x;
          sy = tmpPt.y;
        }
        drawSingleLightShape(targetCtx, sx, sy, l.radius * zoom * 0.65, l.rgb, l.additive * 0.45, l);
      }
      targetCtx.restore();
    }

    return {
      addLight,
      removeLight,
      getLights: () => lights,
      setAmbient(color, alpha) {
        if (color) ambientColor = String(color);
        if (alpha !== undefined) ambientAlpha = clamp(Number(alpha), 0, 1);
      },
      resize,
      render,
      clear() { lights.length = 0; }
    };
  }

  const Lighting2D = Object.freeze({ create: createLighting2D });

  // =========================================================================
  // 16. PIPELINE SHADERÓW WEBGL POST-PROCESSING + FALLBACK (GameEngine.Shader)
  // =========================================================================
  const WEBGL_DEFAULT_VERT = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const WEBGL_POST_FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif

    uniform sampler2D uTex;
    uniform vec2 uResolution;
    uniform float uTime;

    uniform float uBloom;
    uniform float uBloomThresh;
    uniform float uCrt;
    uniform float uCrtCurve;
    uniform float uVignette;
    uniform float uChromatic;
    uniform float uGlitch;
    uniform float uPixelate;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uBrightness;
    uniform vec3 uTint;

    uniform vec2 uShockPos;
    uniform float uShockRadius;
    uniform float uShockStrength;

    varying vec2 vUv;

    float rand1(float n) {
      return fract(sin(n) * 43758.5453123);
    }

    void main() {
      vec2 uv = vUv;
      float aspect = uResolution.x / max(1.0, uResolution.y);

      // 1. Zakrzywienie ekranu CRT (opcjonalne)
      if (uCrtCurve > 0.001) {
        vec2 c = uv * 2.0 - 1.0;
        vec2 off = c.yx * c.yx * uCrtCurve;
        c += c * off;
        uv = c * 0.5 + 0.5;
      }

      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.02, 0.03, 0.05, 1.0);
        return;
      }

      // 2. Fala uderzeniowa (Shockwave)
      if (uShockStrength > 0.001) {
        vec2 diff = uv - uShockPos;
        vec2 corrDiff = vec2(diff.x * aspect, diff.y);
        float d = length(corrDiff);
        if (d > 0.0005) {
          float ring = exp(-pow((d - uShockRadius) * 16.0, 2.0));
          uv += (diff / d) * ring * uShockStrength * 0.055;
        }
      }

      // 3. Poziomy Glitch
      if (uGlitch > 0.001) {
        float band = floor(uv.y * 28.0);
        float rnd = rand1(band + floor(uTime * 18.0) * 13.7);
        if (rnd > 0.78) {
          uv.x += (rand1(band * 3.1 + uTime) - 0.5) * 0.075 * uGlitch;
        }
      }

      // 4. Dynamiczna pikselizacja
      if (uPixelate > 1.0) {
        vec2 grid = max(vec2(1.0), uResolution / uPixelate);
        uv = (floor(uv * grid) + 0.5) / grid;
      }

      uv = clamp(uv, vec2(0.001), vec2(0.999));

      // 5. Próbkowanie bazowe + Aberracja chromatyczna
      vec4 baseSample = texture2D(uTex, uv);
      vec3 col = baseSample.rgb;
      float alpha = baseSample.a;

      if (uChromatic > 0.0005) {
        vec2 dir = (uv - 0.5) * uChromatic * 0.022;
        col.r = texture2D(uTex, clamp(uv + dir, 0.001, 0.999)).r;
        col.b = texture2D(uTex, clamp(uv - dir, 0.001, 0.999)).b;
      }

      // 6. Jednoprzebiegowy Bloom neonowy (8-punktowy)
      if (uBloom > 0.001) {
        vec2 texel = (1.8 / max(vec2(1.0), uResolution)) * (1.0 + uBloom * 0.9);
        vec3 glow = vec3(0.0);
        vec2 taps[8];
        taps[0] = vec2( 1.0,  0.0); taps[1] = vec2(-1.0,  0.0);
        taps[2] = vec2( 0.0,  1.0); taps[3] = vec2( 0.0, -1.0);
        taps[4] = vec2( 0.7,  0.7); taps[5] = vec2(-0.7,  0.7);
        taps[6] = vec2( 0.7, -0.7); taps[7] = vec2(-0.7, -0.7);

        for (int i = 0; i < 8; i++) {
          vec3 s1 = texture2D(uTex, clamp(uv + taps[i] * texel, 0.001, 0.999)).rgb;
          vec3 s2 = texture2D(uTex, clamp(uv + taps[i] * texel * 2.2, 0.001, 0.999)).rgb;
          float l1 = dot(s1, vec3(0.2126, 0.7152, 0.0722));
          float l2 = dot(s2, vec3(0.2126, 0.7152, 0.0722));
          glow += s1 * smoothstep(uBloomThresh, 1.0, l1) * 0.65;
          glow += s2 * smoothstep(uBloomThresh, 1.0, l2) * 0.35;
        }
        col += (glow / 8.0) * uBloom * 1.45;
      }

      // 7. Scanlines CRT
      if (uCrt > 0.001) {
        float scan = sin(uv.y * uResolution.y * 3.14159265) * 0.5 + 0.5;
        col *= mix(1.0, 0.78 + 0.22 * scan, uCrt);
      }

      // 8. Korekcja kolorów (jasność, kontrast, saturacja, tint)
      col = (col - 0.5) * uContrast + 0.5;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);
      col *= uBrightness * uTint;

      // 9. Winieta
      if (uVignette > 0.001) {
        float dist = length((vUv - 0.5) * vec2(aspect, 1.0));
        float vig = smoothstep(0.95, 0.28, dist);
        col *= mix(1.0, vig, uVignette);
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
    }
  `;

  let webglSupportCache = null;

  function isWebGLSupported() {
    if (webglSupportCache !== null) return webglSupportCache;
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      webglSupportCache = Boolean(gl);
    } catch (e) {
      webglSupportCache = false;
    }
    return webglSupportCache;
  }

  function compileGlShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh) || 'Błąd kompilacji shadera GLSL';
      gl.deleteShader(sh);
      throw new Error(log);
    }
    return sh;
  }

  function createGlProgram(gl, vertSrc, fragSrc) {
    const vs = compileGlShader(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = compileGlShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'Błąd linkowania programu WebGL';
      gl.deleteProgram(prog);
      throw new Error(log);
    }
    return prog;
  }

  function createShaderPipeline(sourceCanvas, opts = {}) {
    if (!sourceCanvas) {
      throw new Error('GameEngine.Shader.create wymaga docelowego elementu <canvas> (źródła obrazu).');
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.className = 'mg-shader-canvas';
    if (opts.pixelArt) outCanvas.classList.add('mg-pixel-canvas');
    outCanvas.style.borderRadius = sourceCanvas.style.borderRadius || opts.radius || '12px';

    const replaceView = opts.replaceView !== false;
    const prevDisplay = sourceCanvas.style.display;
    const mountParent = opts.container || sourceCanvas.parentNode;

    if (mountParent) {
      if (replaceView && sourceCanvas.parentNode === mountParent) {
        mountParent.insertBefore(outCanvas, sourceCanvas.nextSibling);
        sourceCanvas.style.display = 'none';
      } else {
        mountParent.appendChild(outCanvas);
      }
    }

    const params = {
      bloom: clamp(Number(opts.bloom) || 0, 0, 2.5),
      bloomThresh: clamp(Number(opts.bloomThresh !== undefined ? opts.bloomThresh : 0.45), 0, 0.99),
      crt: clamp(Number(opts.crt) || 0, 0, 1),
      crtCurve: clamp(Number(opts.crtCurve) || 0, 0, 0.28),
      vignette: clamp(Number(opts.vignette) || 0, 0, 1),
      chromatic: clamp(Number(opts.chromatic) || 0, 0, 3),
      glitch: clamp(Number(opts.glitch) || 0, 0, 2),
      pixelate: Math.max(1, Number(opts.pixelate) || 1),
      contrast: clamp(Number(opts.contrast !== undefined ? opts.contrast : 1), 0.2, 2.5),
      saturation: clamp(Number(opts.saturation !== undefined ? opts.saturation : 1), 0, 2.5),
      brightness: clamp(Number(opts.brightness !== undefined ? opts.brightness : 1), 0.1, 2.5),
      tint: Array.isArray(opts.tint) && opts.tint.length === 3 ? opts.tint.slice() : [1, 1, 1]
    };

    const customFragSrc = typeof opts.fragmentShader === 'string' ? opts.fragmentShader : null;
    const customUniforms = Object.assign({}, opts.uniforms || {});

    let shockActive = false;
    let shockX = 0.5;
    let shockY = 0.5;
    let shockRadius = 0;
    let shockSpeed = 1.4;
    let shockStrength = 0;
    let shockDecay = 1.8;

    let timeSec = 0;
    let gl = null;
    let program = null;
    let quadBuf = null;
    let tex = null;
    let locs = {};
    let fallbackCtx = null;
    let contextLost = false;
    let destroyed = false;

    function syncDimensions() {
      const w = Math.max(2, sourceCanvas.width || 480);
      const h = Math.max(2, sourceCanvas.height || 480);
      if (outCanvas.width !== w || outCanvas.height !== h) {
        outCanvas.width = w;
        outCanvas.height = h;
      }
      const cssW = sourceCanvas.style.width;
      const cssH = sourceCanvas.style.height;
      if (cssW && outCanvas.style.width !== cssW) outCanvas.style.width = cssW;
      if (cssH && outCanvas.style.height !== cssH) outCanvas.style.height = cssH;
      if (gl && !contextLost) gl.viewport(0, 0, outCanvas.width, outCanvas.height);
    }

    function initGL() {
      if (opts.forceFallback) return false;
      try {
        const ctxAttrs = {
          alpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          premultipliedAlpha: true,
          preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer)
        };
        gl = outCanvas.getContext('webgl', ctxAttrs) || outCanvas.getContext('experimental-webgl', ctxAttrs);
        if (!gl) return false;

        program = createGlProgram(gl, WEBGL_DEFAULT_VERT, customFragSrc || WEBGL_POST_FRAG);
        gl.useProgram(program);

        quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

        const aPos = gl.getAttribLocation(program, 'aPos');
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        const filter = opts.pixelArt ? gl.NEAREST : gl.LINEAR;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);

        locs = {
          uTex: gl.getUniformLocation(program, 'uTex'),
          uResolution: gl.getUniformLocation(program, 'uResolution'),
          uTime: gl.getUniformLocation(program, 'uTime'),
          uBloom: gl.getUniformLocation(program, 'uBloom'),
          uBloomThresh: gl.getUniformLocation(program, 'uBloomThresh'),
          uCrt: gl.getUniformLocation(program, 'uCrt'),
          uCrtCurve: gl.getUniformLocation(program, 'uCrtCurve'),
          uVignette: gl.getUniformLocation(program, 'uVignette'),
          uChromatic: gl.getUniformLocation(program, 'uChromatic'),
          uGlitch: gl.getUniformLocation(program, 'uGlitch'),
          uPixelate: gl.getUniformLocation(program, 'uPixelate'),
          uContrast: gl.getUniformLocation(program, 'uContrast'),
          uSaturation: gl.getUniformLocation(program, 'uSaturation'),
          uBrightness: gl.getUniformLocation(program, 'uBrightness'),
          uTint: gl.getUniformLocation(program, 'uTint'),
          uShockPos: gl.getUniformLocation(program, 'uShockPos'),
          uShockRadius: gl.getUniformLocation(program, 'uShockRadius'),
          uShockStrength: gl.getUniformLocation(program, 'uShockStrength')
        };

        if (locs.uTex) gl.uniform1i(locs.uTex, 0);
        return true;
      } catch (e) {
        gl = null;
        return false;
      }
    }

    const onContextLost = (e) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      if (destroyed) return;
      contextLost = false;
      initGL();
    };

    outCanvas.addEventListener('webglcontextlost', onContextLost);
    outCanvas.addEventListener('webglcontextrestored', onContextRestored);

    const webglReady = initGL();
    if (!webglReady) {
      fallbackCtx = outCanvas.getContext('2d');
    }
    syncDimensions();

    function applyCustomUniforms() {
      if (!gl || !program) return;
      const keys = Object.keys(customUniforms);
      for (let i = 0; i < keys.length; i++) {
        const name = keys[i];
        const val = customUniforms[name];
        const loc = gl.getUniformLocation(program, name);
        if (!loc) continue;
        if (typeof val === 'number') gl.uniform1f(loc, val);
        else if (Array.isArray(val)) {
          if (val.length === 2) gl.uniform2f(loc, val[0], val[1]);
          else if (val.length === 3) gl.uniform3f(loc, val[0], val[1], val[2]);
          else if (val.length === 4) gl.uniform4f(loc, val[0], val[1], val[2], val[3]);
        }
      }
    }

    function render(dt = 0.016) {
      if (destroyed) return;
      const step = Math.max(0, Number(dt) || 0);
      timeSec += step;
      syncDimensions();

      if (shockActive) {
        shockRadius += shockSpeed * step;
        shockStrength = Math.max(0, shockStrength - shockDecay * step);
        if (shockStrength <= 0.002 || shockRadius > 2.2) {
          shockActive = false;
          shockStrength = 0;
        }
      }

      const reduced = isReducedMotion();

      if (gl && !contextLost && program && tex) {
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

        if (locs.uResolution) gl.uniform2f(locs.uResolution, outCanvas.width, outCanvas.height);
        if (locs.uTime) gl.uniform1f(locs.uTime, timeSec);
        if (locs.uBloom) gl.uniform1f(locs.uBloom, params.bloom);
        if (locs.uBloomThresh) gl.uniform1f(locs.uBloomThresh, params.bloomThresh);
        if (locs.uCrt) gl.uniform1f(locs.uCrt, params.crt);
        if (locs.uCrtCurve) gl.uniform1f(locs.uCrtCurve, params.crtCurve);
        if (locs.uVignette) gl.uniform1f(locs.uVignette, params.vignette);
        if (locs.uChromatic) gl.uniform1f(locs.uChromatic, reduced ? 0 : params.chromatic);
        if (locs.uGlitch) gl.uniform1f(locs.uGlitch, reduced ? 0 : params.glitch);
        if (locs.uPixelate) gl.uniform1f(locs.uPixelate, params.pixelate);
        if (locs.uContrast) gl.uniform1f(locs.uContrast, params.contrast);
        if (locs.uSaturation) gl.uniform1f(locs.uSaturation, params.saturation);
        if (locs.uBrightness) gl.uniform1f(locs.uBrightness, params.brightness);
        if (locs.uTint) gl.uniform3f(locs.uTint, params.tint[0], params.tint[1], params.tint[2]);
        if (locs.uShockPos) gl.uniform2f(locs.uShockPos, shockX, shockY);
        if (locs.uShockRadius) gl.uniform1f(locs.uShockRadius, shockRadius);
        if (locs.uShockStrength) gl.uniform1f(locs.uShockStrength, reduced ? 0 : shockStrength);

        if (customFragSrc) applyCustomUniforms();

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (fallbackCtx) {
        // Bezpieczny fallback 2D (gdy urządzenie nie obsługuje WebGL)
        fallbackCtx.clearRect(0, 0, outCanvas.width, outCanvas.height);
        fallbackCtx.drawImage(sourceCanvas, 0, 0, outCanvas.width, outCanvas.height);
        if (params.vignette > 0.01) {
          const w = outCanvas.width;
          const h = outCanvas.height;
          const g = fallbackCtx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(1, `rgba(0,0,0,${clamp(params.vignette * 0.8, 0, 0.85)})`);
          fallbackCtx.fillStyle = g;
          fallbackCtx.fillRect(0, 0, w, h);
        }
      }
    }

    function setParams(patch) {
      if (!patch || typeof patch !== 'object') return;
      Object.assign(params, patch);
    }

    function setUniform(name, value) {
      customUniforms[name] = value;
    }

    function triggerShockwave(nx = 0.5, ny = 0.5, cfg = {}) {
      if (isReducedMotion()) return;
      shockActive = true;
      shockX = clamp(Number(nx) || 0.5, 0, 1);
      shockY = clamp(Number(ny) || 0.5, 0, 1);
      shockRadius = Number(cfg.startRadius) || 0.02;
      shockSpeed = Math.max(0.2, Number(cfg.speed) || 1.35);
      shockStrength = clamp(Number(cfg.strength !== undefined ? cfg.strength : 0.9), 0.05, 2);
      shockDecay = Math.max(0.2, Number(cfg.decay) || 1.7);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      outCanvas.removeEventListener('webglcontextlost', onContextLost);
      outCanvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (gl && !contextLost) {
        if (tex) gl.deleteTexture(tex);
        if (quadBuf) gl.deleteBuffer(quadBuf);
        if (program) gl.deleteProgram(program);
        const loseExt = gl.getExtension('WEBGL_lose_context');
        if (loseExt) loseExt.loseContext();
      }
      gl = null;
      program = null;
      tex = null;
      quadBuf = null;
      if (outCanvas.parentNode) outCanvas.parentNode.removeChild(outCanvas);
      if (replaceView) sourceCanvas.style.display = prevDisplay || 'block';
    }

    return {
      canvas: outCanvas,
      source: sourceCanvas,
      isWebGL: () => Boolean(gl && !contextLost),
      params,
      setParams,
      setUniform,
      triggerShockwave,
      resize: syncDimensions,
      render,
      destroy
    };
  }

  const Shader = Object.freeze({
    isSupported: isWebGLSupported,
    create: createShaderPipeline,
    DEFAULT_VERT: WEBGL_DEFAULT_VERT,
    POST_FRAG: WEBGL_POST_FRAG
  });

  // === KONIEC ETAPU 4/6 — WKLEJ ETAP 5/6 BEZPOŚREDNIO PONIŻEJ ===
   // =========================================================================
  // 17. SZTUCZNA INTELIGENCJA: A* (MinHeap), FLOW FIELD, LOS, STEERING (AI)
  // =========================================================================
  function createMinHeap(scoreFn) {
    const data = [];

    function push(item) {
      data.push(item);
      let i = data.length - 1;
      const score = scoreFn(item);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (score >= scoreFn(data[p])) break;
        data[i] = data[p];
        i = p;
      }
      data[i] = item;
    }

    function pop() {
      const len = data.length;
      if (len === 0) return undefined;
      const top = data[0];
      const last = data.pop();
      if (len > 1) {
        let i = 0;
        const half = (len - 1) >> 1;
        const score = scoreFn(last);
        while (i < half) {
          let l = (i << 1) + 1;
          const r = l + 1;
          if (r < data.length && scoreFn(data[r]) < scoreFn(data[l])) l = r;
          if (score <= scoreFn(data[l])) break;
          data[i] = data[l];
          i = l;
        }
        data[i] = last;
      }
      return top;
    }

    return { push, pop, size: () => data.length };
  }

  // Algorytm Bresenhama na siatce (zwraca wszystkie komórki na odcinku)
  function bresenhamLine(r0, c0, r1, c1) {
    const pts = [];
    let x0 = c0 | 0;
    let y0 = r0 | 0;
    const x1 = c1 | 0;
    const y1 = r1 | 0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      pts.push({ r: y0, c: x0 });
      if (x0 === x1 && y0 === y1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx)  { err += dx; y0 += sy; }
    }
    return pts;
  }

  function hasLineOfSight(grid, r0, c0, r1, c1, isBlockedFn) {
    if (!Array.isArray(grid) || !grid.length) return false;
    const blocked = typeof isBlockedFn === 'function' ? isBlockedFn : ((v) => Boolean(v));
    const line = bresenhamLine(r0, c0, r1, c1);
    for (let i = 0; i < line.length; i++) {
      const p = line[i];
      if (!inBounds(grid, p.r, p.c)) return false;
      if (i > 0 && i < line.length - 1 && blocked(grid[p.r][p.c], p.r, p.c)) {
        return false;
      }
    }
    return true;
  }

  // A* (A-Star) na siatce 2D z binarnym kopcem, wagami terenu i kontrolą narożników
  function findPath(grid, start, goal, opts = {}) {
    if (!Array.isArray(grid) || !grid.length || !start || !goal) return null;
    const rows = grid.length;
    const cols = grid[0].length;
    const sr = start.r | 0;
    const sc = start.c | 0;
    const gr = goal.r | 0;
    const gc = goal.c | 0;

    if (!inBounds(grid, sr, sc) || !inBounds(grid, gr, gc)) return null;
    if (sr === gr && sc === gc) return [{ r: sr, c: sc }];

    const diagonal = Boolean(opts.diagonal);
    const noCornerCutting = opts.noCornerCutting !== false;
    const allowPartial = Boolean(opts.allowPartial);
    const maxNodes = Math.max(64, parseInt(opts.maxNodes, 10) || (rows * cols * 4));
    const isWalkable = typeof opts.isWalkable === 'function'
      ? opts.isWalkable
      : ((v) => v === 0 || v === false || v === null);
    const costFn = typeof opts.costFn === 'function' ? opts.costFn : null;

    if (!allowPartial && !isWalkable(grid[gr][gc], gr, gc)) return null;

    const total = rows * cols;
    const gScore = new Float64Array(total);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const idx = (r, c) => r * cols + c;
    const heuristic = (r, c) => {
      const dr = Math.abs(r - gr);
      const dc = Math.abs(c - gc);
      if (diagonal) {
        // Odległość oktogonalna (dokładna dla ruchu 8-kierunkowego)
        const mn = dr < dc ? dr : dc;
        const mx = dr > dc ? dr : dc;
        return mx + (Math.SQRT2 - 1) * mn;
      }
      return dr + dc;
    };

    const dirs = diagonal
      ? [
          [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
          [-1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [1, 1, Math.SQRT2]
        ]
      : [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1]];

    const startIdx = idx(sr, sc);
    const goalIdx = idx(gr, gc);
    gScore[startIdx] = 0;

    const open = createMinHeap((n) => n.f);
    open.push({ id: startIdx, r: sr, c: sc, f: heuristic(sr, sc) });

    let bestPartialIdx = startIdx;
    let bestPartialH = heuristic(sr, sc);
    let expanded = 0;

    while (open.size() > 0 && expanded < maxNodes) {
      const cur = open.pop();
      if (closed[cur.id]) continue;
      closed[cur.id] = 1;
      expanded++;

      if (cur.id === goalIdx) {
        return reconstructPath(cameFrom, goalIdx, cols);
      }

      const hCur = heuristic(cur.r, cur.c);
      if (hCur < bestPartialH) {
        bestPartialH = hCur;
        bestPartialIdx = cur.id;
      }

      const curG = gScore[cur.id];

      for (let d = 0; d < dirs.length; d++) {
        const dr = dirs[d][0];
        const dc = dirs[d][1];
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;

        const nId = idx(nr, nc);
        if (closed[nId]) continue;

        const tileVal = grid[nr][nc];
        if (!isWalkable(tileVal, nr, nc)) continue;

        // Ochrona przed ścinaniem narożników przy ruchu po skosie
        if (diagonal && noCornerCutting && dr !== 0 && dc !== 0) {
          if (!isWalkable(grid[cur.r + dr][cur.c], cur.r + dr, cur.c) ||
              !isWalkable(grid[cur.r][cur.c + dc], cur.r, cur.c + dc)) {
            continue;
          }
        }

        const tileCost = costFn ? Math.max(0.1, Number(costFn(tileVal, nr, nc)) || 1) : 1;
        const tentativeG = curG + dirs[d][2] * tileCost;
        if (tentativeG < gScore[nId]) {
          gScore[nId] = tentativeG;
          cameFrom[nId] = cur.id;
          // Minimalny tie-breaker (1.0001) prostuje ścieżki i przyspiesza zbieżność
          open.push({ id: nId, r: nr, c: nc, f: tentativeG + heuristic(nr, nc) * 1.0001 });
        }
      }
    }

    if (allowPartial && bestPartialIdx !== startIdx) {
      return reconstructPath(cameFrom, bestPartialIdx, cols);
    }
    return null;
  }

  function reconstructPath(cameFrom, endIdx, cols) {
    const path = [];
    let cur = endIdx;
    while (cur !== -1) {
      path.push({ r: Math.floor(cur / cols), c: cur % cols });
      cur = cameFrom[cur];
    }
    path.reverse();
    return path;
  }

  // Wygładzanie ścieżki A* (usuwa zbędne punkty pośrednie, jeśli jest czysta linia wzroku)
  function smoothPath(grid, path, isBlockedFn) {
    if (!Array.isArray(path) || path.length <= 2) return path ? path.slice() : [];
    const out = [path[0]];
    let anchor = 0;

    while (anchor < path.length - 1) {
      let farthest = anchor + 1;
      for (let i = path.length - 1; i > anchor + 1; i--) {
        if (hasLineOfSight(grid, path[anchor].r, path[anchor].c, path[i].r, path[i].c, isBlockedFn)) {
          farthest = i;
          break;
        }
      }
      out.push(path[farthest]);
      anchor = farthest;
    }
    return out;
  }

  // Flow Field (Mapa Dijkstry + wektory przepływu dla hord / Tower Defense)
  function createFlowField(grid, goals, opts = {}) {
    if (!Array.isArray(grid) || !grid.length) return null;
    const rows = grid.length;
    const cols = grid[0].length;
    const total = rows * cols;
    const goalList = Array.isArray(goals) ? goals : (goals ? [goals] : []);
    const isWalkable = typeof opts.isWalkable === 'function'
      ? opts.isWalkable
      : ((v) => v === 0 || v === false || v === null);
    const costFn = typeof opts.costFn === 'function' ? opts.costFn : null;
    const diagonal = Boolean(opts.diagonal);

    const dist = new Float64Array(total);
    dist.fill(Infinity);
    const vx = new Float32Array(total);
    const vy = new Float32Array(total);

    const heap = createMinHeap((n) => n.d);
    const idx = (r, c) => r * cols + c;

    for (let i = 0; i < goalList.length; i++) {
      const g = goalList[i];
      if (!g || !inBounds(grid, g.r, g.c)) continue;
      const gid = idx(g.r | 0, g.c | 0);
      dist[gid] = 0;
      heap.push({ id: gid, r: g.r | 0, c: g.c | 0, d: 0 });
    }

    const dirs4 = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1]];
    const dirs8 = dirs4.concat([[-1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [1, 1, Math.SQRT2]]);
    const dirs = diagonal ? dirs8 : dirs4;

    while (heap.size() > 0) {
      const cur = heap.pop();
      if (cur.d > dist[cur.id]) continue;

      for (let k = 0; k < dirs.length; k++) {
        const nr = cur.r + dirs[k][0];
        const nc = cur.c + dirs[k][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const val = grid[nr][nc];
        if (!isWalkable(val, nr, nc)) continue;

        if (diagonal && dirs[k][0] !== 0 && dirs[k][1] !== 0) {
          if (!isWalkable(grid[cur.r + dirs[k][0]][cur.c], cur.r + dirs[k][0], cur.c) ||
              !isWalkable(grid[cur.r][cur.c + dirs[k][1]], cur.r, cur.c + dirs[k][1])) {
            continue;
          }
        }

        const cWeight = costFn ? Math.max(0.1, Number(costFn(val, nr, nc)) || 1) : 1;
        const nd = cur.d + dirs[k][2] * cWeight;
        const nid = idx(nr, nc);
        if (nd < dist[nid]) {
          dist[nid] = nd;
          heap.push({ id: nid, r: nr, c: nc, d: nd });
        }
      }
    }

    // Wyznaczenie wektorów przepływu wskazujących sąsiada o najmniejszym dystansie
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = idx(r, c);
        if (!Number.isFinite(dist[id]) || dist[id] === 0) continue;

        let bestD = dist[id];
        let bestDr = 0;
        let bestDc = 0;

        for (let k = 0; k < dirs8.length; k++) {
          const dr = dirs8[k][0];
          const dc = dirs8[k][1];
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
          if (dr !== 0 && dc !== 0) {
            if (!isWalkable(grid[r + dr][c], r + dr, c) || !isWalkable(grid[r][c + dc], r, c + dc)) continue;
          }
          const nd = dist[idx(nr, nc)];
          if (nd < bestD) {
            bestD = nd;
            bestDr = dr;
            bestDc = dc;
          }
        }

        const len = Math.hypot(bestDc, bestDr);
        if (len > EPSILON) {
          vx[id] = bestDc / len;
          vy[id] = bestDr / len;
        }
      }
    }

    function sample(r, c, out) {
      const res = out || { x: 0, y: 0 };
      const rr = clamp(r | 0, 0, rows - 1);
      const cc = clamp(c | 0, 0, cols - 1);
      const id = idx(rr, cc);
      res.x = vx[id];
      res.y = vy[id];
      return res;
    }

    function sampleWorld(worldX, worldY, tileSize = 32, out) {
      const ts = Math.max(1, Number(tileSize) || 32);
      const c = Math.floor(worldX / ts);
      const r = Math.floor(worldY / ts);
      return sample(r, c, out);
    }

    function getDistance(r, c) {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return Infinity;
      return dist[idx(r | 0, c | 0)];
    }

    return { rows, cols, dist, vx, vy, sample, sampleWorld, getDistance };
  }

  // Steering Behaviors (zachowania sterujące agentów 2D — zero-GC z opcjonalnym `out`)
  const Steering = Object.freeze({
    seek(agent, target, maxSpeed, out) {
      const r = out || { x: 0, y: 0 };
      const dx = target.x - agent.x;
      const dy = target.y - agent.y;
      const d = Math.hypot(dx, dy);
      if (d < EPSILON) { r.x = 0; r.y = 0; return r; }
      const spd = Number(maxSpeed || agent.maxSpeed || 180);
      r.x = (dx / d) * spd - (agent.vx || 0);
      r.y = (dy / d) * spd - (agent.vy || 0);
      return r;
    },

    flee(agent, threat, maxSpeed, panicRadius = Infinity, out) {
      const r = out || { x: 0, y: 0 };
      const dx = agent.x - threat.x;
      const dy = agent.y - threat.y;
      const d = Math.hypot(dx, dy);
      if (d > panicRadius) { r.x = 0; r.y = 0; return r; }
      const spd = Number(maxSpeed || agent.maxSpeed || 180);
      if (d < EPSILON) { r.x = spd; r.y = 0; return r; }
      r.x = (dx / d) * spd - (agent.vx || 0);
      r.y = (dy / d) * spd - (agent.vy || 0);
      return r;
    },

    arrive(agent, target, maxSpeed, slowRadius = 90, out) {
      const r = out || { x: 0, y: 0 };
      const dx = target.x - agent.x;
      const dy = target.y - agent.y;
      const d = Math.hypot(dx, dy);
      if (d < EPSILON) { r.x = -(agent.vx || 0); r.y = -(agent.vy || 0); return r; }
      const spd = Number(maxSpeed || agent.maxSpeed || 180);
      const desiredSpd = d < slowRadius ? spd * (d / Math.max(1, slowRadius)) : spd;
      r.x = (dx / d) * desiredSpd - (agent.vx || 0);
      r.y = (dy / d) * desiredSpd - (agent.vy || 0);
      return r;
    },

    pursue(agent, target, maxSpeed, maxPredict = 0.8, out) {
      const d = Math.hypot(target.x - agent.x, target.y - agent.y);
      const spd = Math.max(1, Number(maxSpeed || agent.maxSpeed || 180));
      const t = Math.min(maxPredict, d / spd);
      const future = {
        x: target.x + (target.vx || 0) * t,
        y: target.y + (target.vy || 0) * t
      };
      return Steering.seek(agent, future, spd, out);
    },

    evade(agent, threat, maxSpeed, maxPredict = 0.8, out) {
      const d = Math.hypot(threat.x - agent.x, threat.y - agent.y);
      const spd = Math.max(1, Number(maxSpeed || agent.maxSpeed || 180));
      const t = Math.min(maxPredict, d / spd);
      const future = {
        x: threat.x + (threat.vx || 0) * t,
        y: threat.y + (threat.vy || 0) * t
      };
      return Steering.flee(agent, future, spd, Infinity, out);
    },

    wander(agent, cfg = {}, out) {
      const r = out || { x: 0, y: 0 };
      const radius = Number(cfg.radius) || 28;
      const distance = Number(cfg.distance) || 56;
      const jitter = Number(cfg.jitter) || 0.45;
      const spd = Number(cfg.maxSpeed || agent.maxSpeed || 140);
      const rng = cfg.rng;
      const delta = ((rng ? rng.next() : Math.random()) * 2 - 1) * jitter;
      agent._wanderAngle = (agent._wanderAngle || 0) + delta;

      const heading = Math.hypot(agent.vx || 0, agent.vy || 0) > 1
        ? Math.atan2(agent.vy, agent.vx)
        : (agent.angle || 0);

      const cx = agent.x + Math.cos(heading) * distance;
      const cy = agent.y + Math.sin(heading) * distance;
      const tx = cx + Math.cos(agent._wanderAngle) * radius;
      const ty = cy + Math.sin(agent._wanderAngle) * radius;
      return Steering.seek(agent, { x: tx, y: ty }, spd, r);
    },

    separation(agent, neighbors, desiredDist = 40, maxSpeed, out) {
      const r = out || { x: 0, y: 0 };
      let sx = 0;
      let sy = 0;
      let count = 0;
      const dSqMax = desiredDist * desiredDist;

      for (let i = 0; i < neighbors.length; i++) {
        const o = neighbors[i];
        if (!o || o === agent) continue;
        const dx = agent.x - o.x;
        const dy = agent.y - o.y;
        const dSq = dx * dx + dy * dy;
        if (dSq > EPSILON && dSq < dSqMax) {
          const d = Math.sqrt(dSq);
          const weight = (desiredDist - d) / desiredDist;
          sx += (dx / d) * weight;
          sy += (dy / d) * weight;
          count++;
        }
      }
      if (count === 0) { r.x = 0; r.y = 0; return r; }
      const len = Math.hypot(sx, sy);
      if (len < EPSILON) { r.x = 0; r.y = 0; return r; }
      const spd = Number(maxSpeed || agent.maxSpeed || 180);
      r.x = (sx / len) * spd - (agent.vx || 0);
      r.y = (sy / len) * spd - (agent.vy || 0);
      return r;
    },

    alignment(agent, neighbors, radius = 90, maxSpeed, out) {
      const r = out || { x: 0, y: 0 };
      let avx = 0;
      let avy = 0;
      let count = 0;
      const rSq = radius * radius;
      for (let i = 0; i < neighbors.length; i++) {
        const o = neighbors[i];
        if (!o || o === agent) continue;
        const dx = o.x - agent.x;
        const dy = o.y - agent.y;
        if (dx * dx + dy * dy < rSq) {
          avx += o.vx || 0;
          avy += o.vy || 0;
          count++;
        }
      }
      if (count === 0) { r.x = 0; r.y = 0; return r; }
      avx /= count;
      avy /= count;
      const len = Math.hypot(avx, avy);
      if (len < EPSILON) { r.x = 0; r.y = 0; return r; }
      const spd = Number(maxSpeed || agent.maxSpeed || 180);
      r.x = (avx / len) * spd - (agent.vx || 0);
      r.y = (avy / len) * spd - (agent.vy || 0);
      return r;
    },

    cohesion(agent, neighbors, radius = 110, maxSpeed, out) {
      const r = out || { x: 0, y: 0 };
      let cx = 0;
      let cy = 0;
      let count = 0;
      const rSq = radius * radius;
      for (let i = 0; i < neighbors.length; i++) {
        const o = neighbors[i];
        if (!o || o === agent) continue;
        const dx = o.x - agent.x;
        const dy = o.y - agent.y;
        if (dx * dx + dy * dy < rSq) {
          cx += o.x;
          cy += o.y;
          count++;
        }
      }
      if (count === 0) { r.x = 0; r.y = 0; return r; }
      return Steering.seek(agent, { x: cx / count, y: cy / count }, maxSpeed, r);
    },

    followPath(agent, waypoints, opts = {}, out) {
      const r = out || { x: 0, y: 0 };
      if (!Array.isArray(waypoints) || !waypoints.length) { r.x = 0; r.y = 0; return r; }
      const reach = Math.max(4, Number(opts.reachRadius) || 18);
      const loop = Boolean(opts.loop);
      let idx = clamp(agent._pathIndex | 0, 0, waypoints.length - 1);

      const cur = waypoints[idx];
      if (Math.hypot(cur.x - agent.x, cur.y - agent.y) <= reach) {
        if (idx + 1 < waypoints.length) idx += 1;
        else if (loop) idx = 0;
        agent._pathIndex = idx;
      }

      const target = waypoints[idx];
      const isLast = !loop && idx === waypoints.length - 1;
      if (isLast) return Steering.arrive(agent, target, opts.maxSpeed, opts.slowRadius || 60, r);
      return Steering.seek(agent, target, opts.maxSpeed, r);
    },

    avoidBounds(agent, bounds, margin = 36, maxSpeed, out) {
      const r = out || { x: 0, y: 0 };
      const spd = Number(maxSpeed || agent.maxSpeed || 180);
      let dx = 0;
      let dy = 0;
      if (agent.x < bounds.minX + margin) dx = spd;
      else if (agent.x > bounds.maxX - margin) dx = -spd;
      if (agent.y < bounds.minY + margin) dy = spd;
      else if (agent.y > bounds.maxY - margin) dy = -spd;
      r.x = dx !== 0 ? dx - (agent.vx || 0) : 0;
      r.y = dy !== 0 ? dy - (agent.vy || 0) : 0;
      return r;
    },

    combine(weightedForces, maxForce = 420, out) {
      const r = out || { x: 0, y: 0 };
      let fx = 0;
      let fy = 0;
      for (let i = 0; i < weightedForces.length; i++) {
        const entry = weightedForces[i];
        if (!entry || !entry.force) continue;
        const w = entry.weight !== undefined ? Number(entry.weight) : 1;
        fx += entry.force.x * w;
        fy += entry.force.y * w;
      }
      r.x = fx;
      r.y = fy;
      if (maxForce > 0) Vec2.limit(r, maxForce, r);
      return r;
    }
  });

  const AI = Object.freeze({
    findPath,
    smoothPath,
    createFlowField,
    bresenhamLine,
    hasLineOfSight,
    Steering
  });

  // =========================================================================
  // 18. MASZYNA STANÓW SKOŃCZONYCH (GameEngine.FSM)
  // =========================================================================
  function createFSM(initialState, statesMap = {}, context = null) {
    const states = Object.assign({}, statesMap);
    let current = null;
    let prev = null;
    let timeInState = 0;
    let transitionDepth = 0;

    function transition(nextName, data) {
      if (!states[nextName]) return false;
      if (transitionDepth > 8) return false; // ochrona przed nieskończoną pętlą przejść
      if (current && states[current] && typeof states[current].canExit === 'function') {
        if (states[current].canExit(nextName, context, data) === false) return false;
      }

      transitionDepth++;
      const oldName = current;
      if (oldName && states[oldName] && typeof states[oldName].exit === 'function') {
        states[oldName].exit(nextName, context, data);
      }

      prev = oldName;
      current = nextName;
      timeInState = 0;

      if (states[current] && typeof states[current].enter === 'function') {
        states[current].enter(oldName, context, data);
      }
      transitionDepth--;
      return true;
    }

    function update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      timeInState += step;
      if (current && states[current] && typeof states[current].update === 'function') {
        states[current].update(step, context, timeInState);
      }
    }

    if (initialState && states[initialState]) {
      transition(initialState);
    }

    return {
      get state() { return current; },
      get prevState() { return prev; },
      get timeInState() { return timeInState; },
      is: (name) => current === name,
      transition,
      update,
      addState(name, def) { states[name] = def; }
    };
  }

  const FSM = Object.freeze({ create: createFSM });

  // =========================================================================
  // 19. STEROWANIE: KLAWIATURA, BUFFER, COYOTE, GAMEPAD I JOYSTICK (Input)
  // =========================================================================
  const KEY_TO_ACTION = Object.freeze({
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'action', Enter: 'action',
    KeyE: 'secondary', KeyQ: 'secondary', ShiftLeft: 'secondary', ShiftRight: 'secondary'
  });

  function showTouchPad(visible, opts = {}) {
    const pad = $('#stageTouchControls');
    if (!pad) return;
    pad.style.display = visible ? 'flex' : 'none';
    const dpadEl = pad.querySelector('.mg-dpad');
    const joyHost = $('#stageJoystickHost');
    const useJoystick = Boolean(opts.joystick);
    if (dpadEl) dpadEl.style.display = useJoystick ? 'none' : '';
    if (joyHost) joyHost.style.display = useJoystick ? 'flex' : 'none';

    const actBtn = pad.querySelector('.mg-touch-side [data-dpad="action"]');
    const secBtn = pad.querySelector('.mg-touch-side [data-dpad="secondary"]');
    if (actBtn && opts.actionLabel) actBtn.textContent = opts.actionLabel;
    if (secBtn && opts.secondaryLabel) secBtn.textContent = opts.secondaryLabel;
    if (secBtn && opts.hideSecondary !== undefined) secBtn.style.display = opts.hideSecondary ? 'none' : '';
  }

  // Klasyczny binder zdarzeń v1.x (100% wstecznej kompatybilności)
  function bindControls(targetEl, handlers = {}, opts = {}) {
    const emit = (dir, ev) => {
      if (Stage.isPaused() || Stage.isEnded()) return;
      if (typeof handlers[dir] === 'function') handlers[dir](ev);
      if (typeof handlers.any === 'function') handlers.any(dir, ev);
    };

    const onKeyDown = (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const action = KEY_TO_ACTION[e.code];
      if (!action) return;
      if (opts.preventScroll !== false) e.preventDefault();
      emit(action, e);
    };

    let sx = 0;
    let sy = 0;
    const swipeThreshold = Math.max(20, Number(opts.swipeThreshold) || 34);

    const onTouchStart = (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    };

    const onTouchEnd = (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < swipeThreshold) return;
      if (Math.abs(dx) > Math.abs(dy)) emit(dx > 0 ? 'right' : 'left', e);
      else emit(dy > 0 ? 'down' : 'up', e);
    };

    const pad = $('#stageTouchControls');
    const onPadClick = (e) => {
      const btn = e.target.closest('[data-dpad]');
      if (!btn) return;
      e.preventDefault();
      emit(btn.dataset.dpad, e);
    };

    document.addEventListener('keydown', onKeyDown);
    if (targetEl && opts.swipe !== false) {
      targetEl.addEventListener('touchstart', onTouchStart, { passive: true });
      targetEl.addEventListener('touchend', onTouchEnd, { passive: true });
    }
    if (pad) pad.addEventListener('click', onPadClick);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (targetEl && opts.swipe !== false) {
        targetEl.removeEventListener('touchstart', onTouchStart);
        targetEl.removeEventListener('touchend', onTouchEnd);
      }
      if (pad) pad.removeEventListener('click', onPadClick);
    };
  }

  // Zaawansowany kontroler czasu rzeczywistego (ciągły odczyt, Buffer, Coyote, Gamepad, Joystick)
  function createInputController(opts = {}) {
    const keyMap = Object.assign({}, KEY_TO_ACTION, opts.keyMap || {});
    const deadzone = clamp(Number(opts.deadzone !== undefined ? opts.deadzone : 0.18), 0.05, 0.5);
    const bufferDefaultSec = Math.max(0.05, Number(opts.bufferTime) || 0.14);

    const down = new Set();
    const pressed = new Set();
    const released = new Set();
    const buffers = new Map(); // action -> remainingSec
    const gpPrevButtons = new Map();

    let joyX = 0;
    let joyY = 0;
    let joyCleanup = null;
    let gpAxisX = 0;
    let gpAxisY = 0;
    let activeGamepadIndex = -1;

    function setActionDown(action) {
      if (!action) return;
      if (!down.has(action)) {
        down.add(action);
        pressed.add(action);
        buffers.set(action, bufferDefaultSec);
      }
    }

    function setActionUp(action) {
      if (!action) return;
      if (down.has(action)) {
        down.delete(action);
        released.add(action);
      }
    }

    const onKeyDown = (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const action = keyMap[e.code];
      if (!action) return;
      if (opts.preventScroll !== false) e.preventDefault();
      setActionDown(action);
    };

    const onKeyUp = (e) => {
      const action = keyMap[e.code];
      if (!action) return;
      setActionUp(action);
    };

    const onBlur = () => {
      down.clear();
      pressed.clear();
      released.clear();
      joyX = 0;
      joyY = 0;
    };

    const pad = $('#stageTouchControls');
    const onPadDown = (e) => {
      const btn = e.target.closest('[data-dpad]');
      if (!btn) return;
      setActionDown(btn.dataset.dpad);
    };
    const onPadUp = (e) => {
      const btn = e.target.closest('[data-dpad]');
      if (!btn) return;
      setActionUp(btn.dataset.dpad);
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    if (pad) {
      pad.addEventListener('pointerdown', onPadDown);
      pad.addEventListener('pointerup', onPadUp);
      pad.addEventListener('pointercancel', onPadUp);
      pad.addEventListener('pointerleave', onPadUp);
    }

    function pollGamepad() {
      if (!navigator || typeof navigator.getGamepads !== 'function') return;
      const pads = navigator.getGamepads();
      let gp = null;
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
      }
      if (!gp) {
        activeGamepadIndex = -1;
        gpAxisX = 0;
        gpAxisY = 0;
        return;
      }

      activeGamepadIndex = gp.index;
      const ax0 = gp.axes[0] || 0;
      const ax1 = gp.axes[1] || 0;
      gpAxisX = Math.abs(ax0) > deadzone ? clamp((ax0 - Math.sign(ax0) * deadzone) / (1 - deadzone), -1, 1) : 0;
      gpAxisY = Math.abs(ax1) > deadzone ? clamp((ax1 - Math.sign(ax1) * deadzone) / (1 - deadzone), -1, 1) : 0;

      // Standardowe mapowanie przycisków pada (A=0, B=1, X=2, Y=3, D-Pad=12..15)
      const btnMap = [
        [0, 'action'], [2, 'action'],
        [1, 'secondary'], [3, 'secondary'],
        [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']
      ];
      for (let i = 0; i < btnMap.length; i++) {
        const idx = btnMap[i][0];
        const act = btnMap[i][1];
        const isNow = Boolean(gp.buttons[idx] && gp.buttons[idx].pressed);
        const was = Boolean(gpPrevButtons.get(idx));
        if (isNow && !was) setActionDown(act);
        else if (!isNow && was) setActionUp(act);
        gpPrevButtons.set(idx, isNow);
      }
    }

    function rumble(durationMs = 120, weak = 0.35, strong = 0.65) {
      if (activeGamepadIndex < 0 || !navigator || typeof navigator.getGamepads !== 'function') return false;
      const gp = navigator.getGamepads()[activeGamepadIndex];
      const act = gp && (gp.vibrationActuator || (gp.hapticActuators && gp.hapticActuators[0]));
      if (!act || typeof act.playEffect !== 'function') return false;
      try {
        act.playEffect('dual-rumble', {
          duration: Math.max(20, Number(durationMs) || 120),
          weakMagnitude: clamp(Number(weak) || 0.35, 0, 1),
          strongMagnitude: clamp(Number(strong) || 0.65, 0, 1)
        });
        return true;
      } catch (e) {
        return false;
      }
    }

    function mountJoystick(containerEl, jOpts = {}) {
      unmountJoystick();
      const host = containerEl || $('#stageJoystickHost');
      if (!host) return () => {};
      const radius = Math.max(28, Number(jOpts.radius) || 46);

      host.innerHTML = `
        <div class="mg-joystick-base" aria-label="Wirtualny joystick">
          <div class="mg-joystick-knob"></div>
        </div>
      `;
      const base = host.querySelector('.mg-joystick-base');
      const knob = host.querySelector('.mg-joystick-knob');
      let activePointer = null;
      let cx = 0;
      let cy = 0;

      const updateKnob = (px, py) => {
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(radius, dist);
        const ang = Math.atan2(dy, dx);
        const kx = Math.cos(ang) * clamped;
        const ky = Math.sin(ang) * clamped;
        knob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;
        const normLen = clamped / radius;
        if (normLen > deadzone) {
          const adj = (normLen - deadzone) / (1 - deadzone);
          joyX = Math.cos(ang) * adj;
          joyY = Math.sin(ang) * adj;
        } else {
          joyX = 0;
          joyY = 0;
        }
      };

      const onDown = (e) => {
        if (activePointer !== null) return;
        activePointer = e.pointerId;
        const rc = base.getBoundingClientRect();
        cx = rc.left + rc.width * 0.5;
        cy = rc.top + rc.height * 0.5;
        base.setPointerCapture && base.setPointerCapture(e.pointerId);
        base.classList.add('is-active');
        updateKnob(e.clientX, e.clientY);
      };

      const onMove = (e) => {
        if (e.pointerId !== activePointer) return;
        updateKnob(e.clientX, e.clientY);
      };

      const onUp = (e) => {
        if (e.pointerId !== activePointer) return;
        activePointer = null;
        joyX = 0;
        joyY = 0;
        base.classList.remove('is-active');
        knob.style.transform = 'translate3d(0, 0, 0)';
      };

      base.addEventListener('pointerdown', onDown);
      base.addEventListener('pointermove', onMove);
      base.addEventListener('pointerup', onUp);
      base.addEventListener('pointercancel', onUp);

      joyCleanup = () => {
        base.removeEventListener('pointerdown', onDown);
        base.removeEventListener('pointermove', onMove);
        base.removeEventListener('pointerup', onUp);
        base.removeEventListener('pointercancel', onUp);
        joyX = 0;
        joyY = 0;
        host.innerHTML = '';
      };
      return joyCleanup;
    }

    function unmountJoystick() {
      if (joyCleanup) {
        try { joyCleanup(); } catch (e) {}
        joyCleanup = null;
      }
    }

    function update(dt) {
      const step = Math.max(0, Number(dt) || 0);
      pollGamepad();
      buffers.forEach((left, act) => {
        const next = left - step;
        if (next <= 0) buffers.delete(act);
        else buffers.set(act, next);
      });
    }

    function endFrame() {
      pressed.clear();
      released.clear();
    }

    function getMoveVector(out) {
      const r = out || { x: 0, y: 0 };
      let x = (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0);
      let y = (down.has('down') ? 1 : 0) - (down.has('up') ? 1 : 0);
      if (Math.abs(gpAxisX) > Math.abs(x)) x = gpAxisX;
      if (Math.abs(gpAxisY) > Math.abs(y)) y = gpAxisY;
      if (Math.abs(joyX) > Math.abs(x)) x = joyX;
      if (Math.abs(joyY) > Math.abs(y)) y = joyY;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      r.x = x;
      r.y = y;
      return r;
    }

    function consumeBuffered(action) {
      if (buffers.has(action) && buffers.get(action) > 0) {
        buffers.delete(action);
        return true;
      }
      return false;
    }

    function destroy() {
      unmountJoystick();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (pad) {
        pad.removeEventListener('pointerdown', onPadDown);
        pad.removeEventListener('pointerup', onPadUp);
        pad.removeEventListener('pointercancel', onPadUp);
        pad.removeEventListener('pointerleave', onPadUp);
      }
      down.clear();
      pressed.clear();
      released.clear();
      buffers.clear();
    }

    return {
      isDown: (a) => down.has(a),
      justPressed: (a) => pressed.has(a),
      justReleased: (a) => released.has(a),
      hasBuffered: (a) => buffers.has(a) && buffers.get(a) > 0,
      consumeBuffered,
      bufferAction(a, sec = bufferDefaultSec) { buffers.set(a, Math.max(0.01, Number(sec) || bufferDefaultSec)); },
      getAxis: (neg, pos) => (down.has(pos) ? 1 : 0) - (down.has(neg) ? 1 : 0),
      getMoveVector,
      hasGamepad: () => activeGamepadIndex >= 0,
      rumble,
      mountJoystick,
      unmountJoystick,
      update,
      endFrame,
      destroy
    };
  }

  function createCoyoteTimer(durationSec = 0.11) {
    const dur = Math.max(0.01, Number(durationSec) || 0.11);
    let left = 0;
    return {
      update(isGrounded, dt) {
        if (isGrounded) left = dur;
        else left = Math.max(0, left - Math.max(0, Number(dt) || 0));
        return left > 0;
      },
      canJump: () => left > 0,
      consume() {
        if (left > 0) { left = 0; return true; }
        return false;
      },
      reset() { left = 0; }
    };
  }

  const Input = Object.freeze({
    showTouchPad,
    bindControls,
    createController: createInputController,
    createCoyoteTimer,
    hasGamepadSupport: () => Boolean(navigator && typeof navigator.getGamepads === 'function')
  });

  // =========================================================================
  // 20. PĘTLA CZASU Z TIMESCALE I HITSTOPEM (Loop) + HISTORIA (History)
  // =========================================================================
  function createLoop(onTick, opts = {}) {
    let rafId = null;
    let running = false;
    let paused = false;
    let lastTs = 0;
    let accum = 0;
    let elapsed = 0;
    let timeScale = clamp(Number(opts.timeScale !== undefined ? opts.timeScale : 1), 0, 4);
    let hitstopLeft = 0;
    let fpsSmooth = 60;

    const maxDt = Number(opts.maxDt) || 0.05;
    const fixedStep = Number(opts.fixedStep) || 0;
    const onRender = typeof opts.onRender === 'function' ? opts.onRender : null;

    function frame(ts) {
      if (!running) return;
      if (!lastTs) lastTs = ts;
      const rawDt = Math.min(maxDt, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      if (rawDt > 0.0005) {
        fpsSmooth = lerp(fpsSmooth, 1 / rawDt, 0.1);
      }

      if (!paused) {
        if (hitstopLeft > 0) {
          hitstopLeft = Math.max(0, hitstopLeft - rawDt);
          if (onRender) onRender(0, ts);
        } else {
          const dt = rawDt * timeScale;
          elapsed += dt;
          if (fixedStep > 0) {
            accum += dt;
            let guard = 0;
            while (accum >= fixedStep && guard++ < 6) {
              onTick(fixedStep, ts);
              accum -= fixedStep;
            }
            if (guard >= 6) accum = 0;
          } else {
            onTick(dt, ts);
          }
          if (onRender) onRender(dt, ts);
        }
      }

      rafId = requestAnimationFrame(frame);
    }

    return {
      start() {
        if (running) return;
        running = true;
        paused = false;
        lastTs = 0;
        accum = 0;
        rafId = requestAnimationFrame(frame);
      },
      pause() { paused = true; },
      resume() { paused = false; lastTs = 0; },
      stop() {
        running = false;
        paused = false;
        if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      },
      setTimeScale(scale) { timeScale = clamp(Number(scale) || 0, 0, 4); },
      getTimeScale: () => timeScale,
      hitstop(sec = 0.06) {
        if (!isReducedMotion()) hitstopLeft = Math.max(hitstopLeft, Math.max(0, Number(sec) || 0));
      },
      getFps: () => Math.round(fpsSmooth),
      getElapsed: () => elapsed,
      isRunning: () => running,
      isPaused: () => paused
    };
  }

  const Loop = Object.freeze({ create: createLoop, formatTime, formatDurationShort });

  function createHistory(maxDepth = 50) {
    let past = [];
    let future = [];
    const limit = Math.max(5, parseInt(maxDepth, 10) || 50);

    function clone(val) {
      return JSON.parse(JSON.stringify(val));
    }

    return {
      push(snapshot) {
        past.push(clone(snapshot));
        if (past.length > limit) past.shift();
        future = [];
      },
      undo(currentSnapshot) {
        if (!past.length) return null;
        if (currentSnapshot !== undefined) future.push(clone(currentSnapshot));
        return past.pop();
      },
      redo(currentSnapshot) {
        if (!future.length) return null;
        if (currentSnapshot !== undefined) past.push(clone(currentSnapshot));
        return future.pop();
      },
      canUndo: () => past.length > 0,
      canRedo: () => future.length > 0,
      size: () => past.length,
      clear() { past = []; future = []; }
    };
  }

  const History = Object.freeze({ create: createHistory });

// === KONIEC ETAPU 5/6 — WKLEJ ETAP 6/6 BEZPOŚREDNIO PONIŻEJ ===
  // =========================================================================
  // 21. ZAPIS, REKORDY, SESJE, ODZNAKI I RANGI (28) (GameEngine.Storage)
  // =========================================================================
  const LEGACY_BADGES = Object.freeze([
    { id: 'first_play', name: 'Pierwszy Krok',          desc: 'Rozegraj swoją pierwszą partię w dowolnej grze.',   check: (s) => s.totalPlayed >= 1 },
    { id: 'first_win',  name: 'Pierwsze Zwycięstwo',    desc: 'Wygraj swoją pierwszą grę solo.',                   check: (s) => s.totalWon >= 1 },
    { id: 'wins_5',     name: 'Pięć Pucharów',          desc: 'Zdobądź łącznie 5 wygranych partii.',               check: (s) => s.totalWon >= 5 },
    { id: 'explorer',   name: 'Odkrywca Kartridży',     desc: 'Zagraj w co najmniej 3 różne gry z biblioteki.',    check: (s) => Object.keys(s.perGame).filter((k) => s.perGame[k].played > 0).length >= 3 },
    { id: 'time_30',    name: 'Pół Godziny przy Stole', desc: 'Spędź łącznie 30 minut w aktywnej rozgrywce.',      check: (s) => s.totalTimeSec >= 1800 },
    { id: 'master_25',  name: 'Mistrz Konsoli',         desc: 'Wygraj łącznie 25 partii w dowolnych grach.',       check: (s) => s.totalWon >= 25 }
  ]);

  function createSessionId(gameId) {
    return `${String(gameId || 'g').toLowerCase()}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function defaultStats() {
    return {
      totalPlayed: 0,
      totalWon: 0,
      totalTimeSec: 0,
      perGame: {},
      matchPR: 0,
      prMigrated: true,
      currentWinStreak: 0,
      bestWinStreak: 0,
      currentLossStreak: 0,
      comeback3Wins: 0,
      comeback5Wins: 0,
      winStreakGames: [],
      crossGameWinStreak: 0,
      recordsBroken: 0,
      cleanWins: 0,
      fastestWinSec: null,
      longestWinSec: 0,
      maxMovesWin: 0,
      nightGames: 0,
      morningGames: 0,
      weekendWins: 0,
      lastPlayDay: '',
      currentDayStreak: 0,
      bestDayStreak: 0,
      todayDay: '',
      todayGames: 0,
      todayWins: 0,
      maxGamesInDay: 0,
      maxWinsInDay: 0,
      rouletteWins: 0,
      jsonExports: 0
    };
  }

  function defaultData() {
    return {
      version: 2,
      stats: defaultStats(),
      sessions: {},
      favorites: [],
      prefs: { reduceMotion: false, density: 'standard' },
      progressMeta: {
        initialized: false,
        unlockedBadges: [],
        lastRankId: 'bronze_1'
      }
    };
  }

  let store = null;

  function hydrateStats(rawStats) {
    const base = defaultStats();
    if (!rawStats || typeof rawStats !== 'object') return base;

    base.totalPlayed = Number(rawStats.totalPlayed) || 0;
    base.totalWon = Number(rawStats.totalWon) || 0;
    base.totalTimeSec = Number(rawStats.totalTimeSec) || 0;
    base.perGame = (rawStats.perGame && typeof rawStats.perGame === 'object') ? rawStats.perGame : {};

    base.matchPR = Number(rawStats.matchPR) || 0;
    base.prMigrated = Boolean(rawStats.prMigrated);
    base.currentWinStreak = Number(rawStats.currentWinStreak) || 0;
    base.bestWinStreak = Number(rawStats.bestWinStreak) || 0;
    base.currentLossStreak = Number(rawStats.currentLossStreak) || 0;
    base.comeback3Wins = Number(rawStats.comeback3Wins) || 0;
    base.comeback5Wins = Number(rawStats.comeback5Wins) || 0;
    base.winStreakGames = Array.isArray(rawStats.winStreakGames) ? rawStats.winStreakGames.map(String) : [];
    base.crossGameWinStreak = Number(rawStats.crossGameWinStreak) || 0;
    base.recordsBroken = Number(rawStats.recordsBroken) || 0;
    base.cleanWins = Number(rawStats.cleanWins) || 0;
    base.fastestWinSec = (rawStats.fastestWinSec !== null && rawStats.fastestWinSec !== undefined && Number(rawStats.fastestWinSec) > 0)
      ? Number(rawStats.fastestWinSec)
      : null;
    base.longestWinSec = Number(rawStats.longestWinSec) || 0;
    base.maxMovesWin = Number(rawStats.maxMovesWin) || 0;
    base.nightGames = Number(rawStats.nightGames) || 0;
    base.morningGames = Number(rawStats.morningGames) || 0;
    base.weekendWins = Number(rawStats.weekendWins) || 0;
    base.lastPlayDay = String(rawStats.lastPlayDay || '');
    base.currentDayStreak = Number(rawStats.currentDayStreak) || 0;
    base.bestDayStreak = Number(rawStats.bestDayStreak) || 0;
    base.todayDay = String(rawStats.todayDay || '');
    base.todayGames = Number(rawStats.todayGames) || 0;
    base.todayWins = Number(rawStats.todayWins) || 0;
    base.maxGamesInDay = Number(rawStats.maxGamesInDay) || 0;
    base.maxWinsInDay = Number(rawStats.maxWinsInDay) || 0;
    base.rouletteWins = Number(rawStats.rouletteWins) || 0;
    base.jsonExports = Number(rawStats.jsonExports) || 0;

    return base;
  }

  function loadAll() {
    if (store) return store;
    const base = defaultData();
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (raw && typeof raw === 'object') {
        base.stats = hydrateStats(raw.stats);
        if (raw.sessions && typeof raw.sessions === 'object') base.sessions = raw.sessions;
        if (Array.isArray(raw.favorites)) base.favorites = raw.favorites.map(String);
        if (raw.prefs && typeof raw.prefs === 'object') {
          base.prefs = Object.assign(base.prefs, raw.prefs);
        }
        if (raw.progressMeta && typeof raw.progressMeta === 'object') {
          base.progressMeta.initialized = Boolean(raw.progressMeta.initialized);
          base.progressMeta.unlockedBadges = Array.isArray(raw.progressMeta.unlockedBadges)
            ? Array.from(new Set(raw.progressMeta.unlockedBadges.map(String)))
            : [];
          base.progressMeta.lastRankId = String(raw.progressMeta.lastRankId || 'bronze_1');
        }
      }
    } catch (e) {}
    store = base;
    return store;
  }

  function saveAll(silent = false) {
    if (!store) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (e) {}
    if (!silent) {
      window.dispatchEvent(new CustomEvent('mg:storage-changed'));
    }
  }

  // Migracja jednorazowa bez premiowania porażek/resetów
  function ensureBaselinePR(stats) {
    if (stats.prMigrated) return;
    if ((stats.totalWon || 0) > 0 && (stats.matchPR || 0) === 0) {
      const won = Number(stats.totalWon) || 0;
      const mins = Math.floor((Number(stats.totalTimeSec) || 0) / 60);
      const recBroken = Number(stats.recordsBroken) || 0;
      stats.matchPR = Math.max(0, won * 55 + Math.min(2400, mins * 4) + recBroken * 35);
    }
    stats.prMigrated = true;
  }

  function ensureGameEntry(gameId) {
    const db = loadAll();
    if (!db.stats.perGame[gameId]) {
      db.stats.perGame[gameId] = {
        played: 0,
        won: 0,
        bestScore: null,
        bestTime: null,
        totalTime: 0,
        lastPlayed: 0
      };
    }
    return db.stats.perGame[gameId];
  }

  function getBadgesState() {
    const db = loadAll();
    const bApi = badgesApi();
    if (bApi && typeof bApi.evaluateAll === 'function') {
      return bApi.evaluateAll(db.stats, new Set(db.favorites));
    }
    const all = LEGACY_BADGES.map((b) => ({
      id: b.id,
      name: b.name,
      desc: b.desc,
      tier: 'bronze',
      tierLabel: 'Brąz',
      tierColor: '#d98a4e',
      pr: 25,
      scope: 'universal',
      scopeLabel: 'Uniwersalne',
      icon: 'star',
      secret: false,
      unlocked: Boolean(b.check(db.stats)),
      progress: null
    }));
    const unlockedCount = all.filter((x) => x.unlocked).length;
    return {
      all,
      visible: all,
      totalCount: all.length,
      unlockedCount,
      publicTotal: all.length,
      publicUnlocked: unlockedCount,
      secretTotal: 0,
      secretUnlocked: 0,
      secretHiddenRemaining: 0,
      earnedPR: unlockedCount * 25,
      maxPR: all.length * 25,
      ctx: null
    };
  }

  function getRankInfo(precomputedBadges = null) {
    const db = loadAll();
    const badgeEval = precomputedBadges || getBadgesState();
    const rApi = ranksApi();
    if (rApi && typeof rApi.computeTotalPR === 'function' && typeof rApi.getRankForPR === 'function') {
      const totalPR = rApi.computeTotalPR(db.stats, badgeEval.earnedPR);
      return rApi.getRankForPR(totalPR);
    }
    return {
      pr: badgeEval.earnedPR,
      current: { index: 0, id: 'bronze_1', name: 'Brąz I', primary: '#d98a4e', minPR: 0 },
      next: null,
      progressPct: 100,
      neededPR: 0,
      isMax: true
    };
  }

  function syncProgress({ notify = true, gainedPR = 0 } = {}) {
    const db = loadAll();
    ensureBaselinePR(db.stats);
    const badgeEval = getBadgesState();
    const rankInfo = getRankInfo(badgeEval);
    const unlockedNow = badgeEval.all.filter((b) => b.unlocked);

    if (!db.progressMeta.initialized) {
      db.progressMeta.unlockedBadges = unlockedNow.map((b) => b.id);
      db.progressMeta.lastRankId = rankInfo.current.id;
      db.progressMeta.initialized = true;
      saveAll(true);
      return { newBadges: [], rankUp: null, badgeEval, rankInfo };
    }

    const prevSet = new Set(db.progressMeta.unlockedBadges);
    const newBadges = unlockedNow.filter((b) => !prevSet.has(b.id));

    const rApi = ranksApi();
    const prevRank = (rApi && rApi.RANK_MAP && rApi.RANK_MAP.get(db.progressMeta.lastRankId)) || null;
    const isRankUp = Boolean(prevRank && rankInfo.current.index > prevRank.index);

    let changed = false;
    if (newBadges.length > 0) {
      newBadges.forEach((b) => prevSet.add(b.id));
      db.progressMeta.unlockedBadges = Array.from(prevSet);
      changed = true;
    }
    if (db.progressMeta.lastRankId !== rankInfo.current.id) {
      db.progressMeta.lastRankId = rankInfo.current.id;
      changed = true;
    }

    if (changed) saveAll(true);

    const rankUpPayload = isRankUp
      ? { fromRank: prevRank, toRank: rankInfo.current, pr: rankInfo.pr, gainedPR }
      : null;

    if (notify) {
      if (newBadges.length > 0) {
        window.dispatchEvent(new CustomEvent('mg:badges-unlocked', { detail: { badges: newBadges } }));
      }
      if (rankUpPayload) {
        window.dispatchEvent(new CustomEvent('mg:rank-up', { detail: rankUpPayload }));
      }
    }

    return { newBadges, rankUp: rankUpPayload, badgeEval, rankInfo };
  }

  function recordStart(gameId) {
    const db = loadAll();
    ensureBaselinePR(db.stats);
    const g = ensureGameEntry(gameId);
    g.played += 1;
    g.lastPlayed = Date.now();
    db.stats.totalPlayed += 1;
    saveAll();
    return g;
  }

  function addMatchPR(gameId, prAmount, { timeSec = 0, score = 0, sessionId = null, notify = true } = {}) {
    const cleanPR = Math.max(0, Math.round(Number(prAmount) || 0));
    const rApi = ranksApi();

    if (sessionId && rApi && typeof rApi.isSessionSettled === 'function' && rApi.isSessionSettled(sessionId)) {
      return { addedPR: 0, duplicate: true, newBadges: [], rankUp: null, rankInfo: getRankInfo() };
    }

    if (cleanPR <= 0) {
      return { addedPR: 0, newBadges: [], rankUp: null, rankInfo: getRankInfo() };
    }

    const db = loadAll();
    const s = db.stats;
    ensureBaselinePR(s);
    s.matchPR = (s.matchPR || 0) + cleanPR;

    if (rApi && typeof rApi.recordPrPayout === 'function') {
      rApi.recordPrPayout(gameId, cleanPR, timeSec, score, sessionId);
    }

    saveAll(true);
    const progress = syncProgress({ notify, gainedPR: cleanPR });
    window.dispatchEvent(new CustomEvent('mg:storage-changed'));

    return {
      addedPR: cleanPR,
      newBadges: progress.newBadges,
      rankUp: progress.rankUp,
      rankInfo: progress.rankInfo
    };
  }

  function recordFinish(gameId, {
    sessionId = null,
    won = false,
    score = 0,
    timeSec = 0,
    moves = 0,
    scoreMode = 'high',
    difficulty = 2,
    cleanWin = false,
    fromRoulette = false,
    playedAlreadyCounted = true
  } = {}) {
    const db = loadAll();
    const s = db.stats;
    ensureBaselinePR(s);

    const rApi = ranksApi();
    if (sessionId && rApi && typeof rApi.isSessionSettled === 'function' && rApi.isSessionSettled(sessionId)) {
      delete db.sessions[gameId];
      saveAll(true);
      return {
        isNewRecord: false,
        matchPRGain: 0,
        prNote: 'Ta partia została już wcześniej rozliczona.',
        prCapped: true,
        duplicate: true,
        newBadges: [],
        rankUp: null,
        rankInfo: getRankInfo(),
        gameStats: ensureGameEntry(gameId),
        allStats: db.stats
      };
    }

    const g = ensureGameEntry(gameId);
    const cleanTime = Math.max(0, Math.round(Number(timeSec) || 0));
    const cleanMoves = Math.max(0, Math.round(Number(moves) || 0));
    const cleanScore = Number.isFinite(Number(score)) ? Number(score) : 0;
    const isGenuineMatch = won || cleanTime >= 15 || cleanMoves >= 3;

    if (!playedAlreadyCounted && isGenuineMatch) {
      g.played += 1;
      s.totalPlayed += 1;
    }

    g.totalTime += cleanTime;
    g.lastPlayed = Date.now();
    s.totalTimeSec += cleanTime;

    let isNewRecord = false;
    if (won) {
      g.won += 1;
      s.totalWon += 1;
      if (cleanTime > 0 && (g.bestTime === null || cleanTime < g.bestTime)) {
        g.bestTime = cleanTime;
        if (scoreMode === 'time') isNewRecord = true;
      }
    }

    if (scoreMode === 'low') {
      if (won && cleanScore > 0 && (g.bestScore === null || cleanScore < g.bestScore)) {
        g.bestScore = cleanScore;
        isNewRecord = true;
      }
    } else if (scoreMode !== 'time') {
      if (cleanScore > 0 && (g.bestScore === null || cleanScore > g.bestScore)) {
        g.bestScore = cleanScore;
        isNewRecord = true;
      }
    }

    if (isNewRecord) {
      s.recordsBroken += 1;
    }

    if (won) {
      if (s.currentLossStreak >= 5) s.comeback5Wins += 1;
      if (s.currentLossStreak >= 3) s.comeback3Wins += 1;
      s.currentLossStreak = 0;

      s.currentWinStreak += 1;
      if (s.currentWinStreak > s.bestWinStreak) s.bestWinStreak = s.currentWinStreak;

      if (!Array.isArray(s.winStreakGames)) s.winStreakGames = [];
      if (s.winStreakGames.indexOf(gameId) < 0) s.winStreakGames.push(gameId);
      if (s.winStreakGames.length > s.crossGameWinStreak) {
        s.crossGameWinStreak = s.winStreakGames.length;
      }

      if (cleanWin) s.cleanWins += 1;
      if (fromRoulette) s.rouletteWins += 1;

      if (cleanTime > 0 && (s.fastestWinSec === null || cleanTime < s.fastestWinSec)) {
        s.fastestWinSec = cleanTime;
      }
      if (cleanTime > s.longestWinSec) s.longestWinSec = cleanTime;
      if (cleanMoves > s.maxMovesWin) s.maxMovesWin = cleanMoves;
    } else if (isGenuineMatch) {
      s.currentWinStreak = 0;
      s.winStreakGames = [];
      s.currentLossStreak += 1;
    }

    if (isGenuineMatch) {
      const now = new Date();
      const today = localDateKey(now);
      const hour = now.getHours();
      const dow = now.getDay();

      if (hour >= 0 && hour < 5) s.nightGames += 1;
      else if (hour >= 5 && hour < 8) s.morningGames += 1;
      if (won && (dow === 0 || dow === 6)) s.weekendWins += 1;

      if (s.lastPlayDay !== today) {
        const gap = diffCalendarDays(s.lastPlayDay, today);
        if (gap === 1) s.currentDayStreak = (s.currentDayStreak || 0) + 1;
        else s.currentDayStreak = 1;
        s.lastPlayDay = today;
        if (s.currentDayStreak > s.bestDayStreak) s.bestDayStreak = s.currentDayStreak;
      }

      if (s.todayDay !== today) {
        s.todayDay = today;
        s.todayGames = 0;
        s.todayWins = 0;
      }
      s.todayGames += 1;
      if (won) s.todayWins += 1;
      if (s.todayGames > s.maxGamesInDay) s.maxGamesInDay = s.todayGames;
      if (s.todayWins > s.maxWinsInDay) s.maxWinsInDay = s.todayWins;
    }

    // Anty-exploitowe wyliczenie PR przez czas i zamknięcie sessionId
    const prEval = (rApi && typeof rApi.evaluateMatchPR === 'function')
      ? rApi.evaluateMatchPR({
          gameId,
          sessionId,
          won,
          score: cleanScore,
          timeSec: cleanTime,
          moves: cleanMoves,
          difficulty,
          cleanWin,
          winStreak: s.currentWinStreak,
          isNewRecord
        })
      : {
          pr: (rApi && typeof rApi.calcMatchPR === 'function')
            ? rApi.calcMatchPR({
                gameId,
                sessionId,
                won,
                score: cleanScore,
                timeSec: cleanTime,
                moves: cleanMoves,
                difficulty,
                cleanWin,
                winStreak: s.currentWinStreak,
                isNewRecord
              })
            : 0,
          note: '',
          capped: false
        };

    const matchPRGain = Math.max(0, Math.round(Number(prEval.pr) || 0));
    s.matchPR = (s.matchPR || 0) + matchPRGain;
    if (rApi && typeof rApi.recordPrPayout === 'function' && (matchPRGain > 0 || sessionId)) {
      rApi.recordPrPayout(gameId, matchPRGain, cleanTime, cleanScore, sessionId);
    }

    delete db.sessions[gameId];
    saveAll(true);

    const progress = syncProgress({ notify: true, gainedPR: matchPRGain });
    window.dispatchEvent(new CustomEvent('mg:storage-changed'));

    return {
      isNewRecord,
      matchPRGain,
      prNote: prEval.note || '',
      prCapped: Boolean(prEval.capped),
      newBadges: progress.newBadges,
      rankUp: progress.rankUp,
      rankInfo: progress.rankInfo,
      gameStats: g,
      allStats: db.stats
    };
  }

  function recordMetaEvent(eventName) {
    const db = loadAll();
    const s = db.stats;
    if (eventName === 'jsonExport') {
      s.jsonExports = (s.jsonExports || 0) + 1;
      saveAll(true);
      syncProgress({ notify: true });
      window.dispatchEvent(new CustomEvent('mg:storage-changed'));
    } else if (eventName === 'sync') {
      syncProgress({ notify: true });
    }
  }

  function saveSession(gameId, payload) {
    if (!gameId || !payload) return;
    const db = loadAll();
    db.sessions[gameId] = {
      gameId,
      sessionId: payload.sessionId || (stageState.meta && stageState.meta.id === gameId ? stageState.sessionId : createSessionId(gameId)),
      playedCounted: Boolean(payload.playedCounted !== undefined ? payload.playedCounted : (stageState.meta && stageState.meta.id === gameId && stageState.playedCounted)),
      savedAt: Date.now(),
      score: Number(payload.score) || 0,
      moves: Number(payload.moves) || 0,
      timeSec: Math.max(0, Math.round(Number(payload.timeSec) || 0)),
      usedUndo: Boolean(payload.usedUndo),
      usedHint: Boolean(payload.usedHint),
      fromRoulette: Boolean(payload.fromRoulette),
      summary: String(payload.summary || ''),
      data: payload.data
    };
    saveAll();
  }

  function loadSession(gameId) {
    const db = loadAll();
    return db.sessions[gameId] || null;
  }

  function clearSession(gameId) {
    const db = loadAll();
    if (db.sessions[gameId]) {
      delete db.sessions[gameId];
      saveAll();
    }
  }

  function listSessions() {
    const db = loadAll();
    return Object.values(db.sessions).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  }

  function toggleFavorite(gameId) {
    const db = loadAll();
    const idx = db.favorites.indexOf(gameId);
    const added = idx < 0;
    if (added) db.favorites.push(gameId);
    else db.favorites.splice(idx, 1);
    saveAll(true);
    syncProgress({ notify: true });
    window.dispatchEvent(new CustomEvent('mg:storage-changed'));
    return added;
  }

  function evaluateBadges() {
    return getBadgesState().all;
  }

  function exportData() {
    const db = loadAll();
    return {
      app: 'MECEPY_GRY',
      version: 2,
      exportedAt: new Date().toISOString(),
      stats: db.stats,
      sessions: db.sessions,
      favorites: db.favorites,
      prefs: db.prefs,
      progressMeta: db.progressMeta
    };
  }

  function importData(obj) {
    if (!obj || obj.app !== 'MECEPY_GRY') {
      throw new Error('Nieprawidłowy format pliku kopii zapasowej MECEPY GRY.');
    }
    const next = defaultData();
    if (obj.stats && typeof obj.stats === 'object') {
      next.stats = hydrateStats(obj.stats);
    }
    if (obj.sessions && typeof obj.sessions === 'object') next.sessions = obj.sessions;
    if (Array.isArray(obj.favorites)) next.favorites = obj.favorites.map(String);
    if (obj.prefs && typeof obj.prefs === 'object') next.prefs = Object.assign(next.prefs, obj.prefs);
    if (obj.progressMeta && typeof obj.progressMeta === 'object') {
      next.progressMeta.initialized = Boolean(obj.progressMeta.initialized);
      next.progressMeta.unlockedBadges = Array.isArray(obj.progressMeta.unlockedBadges)
        ? Array.from(new Set(obj.progressMeta.unlockedBadges.map(String)))
        : [];
      next.progressMeta.lastRankId = String(obj.progressMeta.lastRankId || 'bronze_1');
    }
    store = next;
    saveAll(true);
    syncProgress({ notify: false });
    window.dispatchEvent(new CustomEvent('mg:storage-changed'));
    return store;
  }

  function resetStatsAndSessions() {
    const db = loadAll();
    db.stats = defaultStats();
    db.stats.prMigrated = true;
    db.sessions = {};
    db.progressMeta = {
      initialized: true,
      unlockedBadges: [],
      lastRankId: 'bronze_1'
    };
    const rApi = ranksApi();
    if (rApi && typeof rApi.clearPrLedger === 'function') {
      rApi.clearPrLedger();
    }
    saveAll();
  }

  const Storage = Object.freeze({
    BADGES: LEGACY_BADGES,
    loadAll,
    saveAll,
    getGameStats: (id) => loadAll().stats.perGame[id] || { played: 0, won: 0, bestScore: null, bestTime: null, totalTime: 0, lastPlayed: 0 },
    getAllStats: () => loadAll().stats,
    getBadgesState,
    getRankInfo,
    syncProgress,
    recordStart,
    addMatchPR,
    recordFinish,
    recordMetaEvent,
    saveSession,
    loadSession,
    clearSession,
    listSessions,
    getFavorites: () => new Set(loadAll().favorites),
    toggleFavorite,
    getPrefs: () => loadAll().prefs,
    setPrefs(patch) { Object.assign(loadAll().prefs, patch || {}); saveAll(); },
    evaluateBadges,
    exportData,
    importData,
    resetStatsAndSessions
  });

  // =========================================================================
  // 22. PALETA AKTYWNEGO MOTYWU (Theme) I EFEKTY KONFETTI (FX)
  // =========================================================================
  function getThemePalette() {
    const cs = getComputedStyle(document.documentElement);
    const read = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
    return {
      accent:    read('--mg-accent', '#f97316'),
      accent2:   read('--mg-accent-2', '#38bdf8'),
      bg:        read('--mg-bg', '#080a10'),
      surface:   read('--mg-surface-solid', '#111726'),
      text:      read('--mg-text', '#f3f5f9'),
      muted:     read('--mg-text-muted', '#6c778e'),
      ok:        read('--mg-ok', '#34d399'),
      warn:      read('--mg-warn', '#fbbf24'),
      danger:    read('--mg-danger', '#f87171')
    };
  }

  const Theme = Object.freeze({ getPalette: getThemePalette });

  let confettiRaf = null;

  function stopConfetti() {
    if (confettiRaf !== null) { cancelAnimationFrame(confettiRaf); confettiRaf = null; }
    const canvas = $('#stageFxCanvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function launchConfetti(opts = {}) {
    stopConfetti();
    if (isReducedMotion()) return;
    const canvas = opts.canvas || $('#stageFxCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getThemePalette();
    const colors = [pal.accent, pal.accent2, pal.ok, pal.warn, '#fb7185', '#a78bfa', '#ffffff'];
    const count = Math.min(120, Number(opts.count) || 78);
    const particles = [];

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 0.18 : 0.82;
      const spread = (Math.random() - 0.5) * 9;
      particles.push({
        x: rect.width * side + (Math.random() - 0.5) * 40,
        y: rect.height * 0.25 + (Math.random() - 0.5) * 40,
        vx: (side < 0.5 ? 2.5 : -2.5) + spread,
        vy: -5.5 - Math.random() * 5.5,
        w: 5 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 0.24,
        color: colors[i % colors.length],
        life: 1
      });
    }

    function step() {
      ctx.clearRect(0, 0, rect.width, rect.height);
      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.18;
        p.vx *= 0.99;
        p.rot += p.vrot;
        p.life -= 0.0085;
        if (p.life <= 0 || p.y > rect.height + 30) continue;
        alive++;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive > 0) {
        confettiRaf = requestAnimationFrame(step);
      } else {
        stopConfetti();
      }
    }

    confettiRaf = requestAnimationFrame(step);
  }

  function shakeElement(el) {
    if (!el || isReducedMotion() || typeof el.animate !== 'function') return;
    try {
      el.animate(
        [
          { transform: 'translateX(0px)' },
          { transform: 'translateX(-6px)' },
          { transform: 'translateX(6px)' },
          { transform: 'translateX(-4px)' },
          { transform: 'translateX(4px)' },
          { transform: 'translateX(0px)' }
        ],
        { duration: 280, easing: 'ease-out' }
      );
    } catch (e) {}
  }

  const FX = Object.freeze({ confetti: launchConfetti, stopConfetti, shake: shakeElement });

  // =========================================================================
  // 23. KONTROLER SCENY GRY (GameEngine.Stage v2.0)
  // =========================================================================
  const stageState = {
    meta: null,
    module: null,
    ctx: null,
    sessionId: null,
    playedCounted: false,
    score: 0,
    moves: 0,
    timeSec: 0,
    usedUndo: false,
    usedHint: false,
    fromRoulette: false,
    paused: false,
    ended: false,
    timerId: null,
    cleanups: []
  };

  // Zalicza partię do licznika totalPlayed dopiero po realnej rozgrywce
  // (min. 3 ruchy lub min. 15s przy niezerowej aktywności) — koniec z farmieniem przez F5/Restart!
  function maybeCountGenuinePlay() {
    if (!stageState.meta || stageState.playedCounted || stageState.ended) return;
    const activePlay = stageState.moves >= 3 || (stageState.timeSec >= 15 && (stageState.moves >= 1 || stageState.score > 0));
    if (!activePlay) return;
    stageState.playedCounted = true;
    Storage.recordStart(stageState.meta.id);
  }

  function runCleanups() {
    for (let i = stageState.cleanups.length - 1; i >= 0; i--) {
      try { stageState.cleanups[i](); } catch (e) {}
    }
    stageState.cleanups = [];
    if (stageState.timerId) {
      clearInterval(stageState.timerId);
      stageState.timerId = null;
    }
    stopConfetti();
    Input.showTouchPad(false);
  }

  function updateStageHud() {
    if ($('#stageScoreVal')) $('#stageScoreVal').textContent = String(stageState.score);
    if ($('#stageMovesVal')) $('#stageMovesVal').textContent = String(stageState.moves);
    if ($('#stageTimeVal')) $('#stageTimeVal').textContent = formatTime(stageState.timeSec);

    if (stageState.meta && $('#stageBestVal')) {
      const gs = Storage.getGameStats(stageState.meta.id);
      const mode = stageState.meta.rekordTryb || 'high';
      if (mode === 'time') {
        $('#stageBestVal').textContent = gs.bestTime !== null ? formatTime(gs.bestTime) : '—';
      } else {
        $('#stageBestVal').textContent = gs.bestScore !== null ? String(gs.bestScore) : '—';
      }
    }
  }

  function startStopwatch() {
    if (stageState.timerId) clearInterval(stageState.timerId);
    stageState.timerId = setInterval(() => {
      if (!stageState.meta || stageState.paused || stageState.ended || document.hidden) return;
      stageState.timeSec += 1;
      if ($('#stageTimeVal')) $('#stageTimeVal').textContent = formatTime(stageState.timeSec);
      maybeCountGenuinePlay();
    }, 1000);
  }

  function setOverlay(id, open) {
    const el = $(id);
    if (el) el.classList.toggle('open', Boolean(open));
  }

  function showLoading(open, text = 'Ładowanie modułu gry...') {
    if ($('#stageLoadingText')) $('#stageLoadingText').textContent = text;
    setOverlay('#stageLoadingOverlay', open);
  }

  function buildGameContext(meta) {
    const boardEl = $('#stageBoard');
    const subbarEl = $('#stageSubbar');
    const undoBtn = $('#btnStageUndo');
    const hintBtn = $('#btnStageHint');
    const localBus = createEventBus();
    stageState.cleanups.push(() => localBus.clear());

    const ctx = {
      id: meta.id,
      meta,
      board: boardEl,
      viewport: $('#stageViewport'),
      sound: sfx(),
      art: art(),

      // Moduły SDK v1.x + v2.0
      math: Math2D,
      tween: Tween,
      pool: Pool,
      events: Events,
      bus: localBus,
      cards: Cards,
      grid: Grid,
      rng: RNG,
      procgen: ProcGen,
      physics: Physics,
      canvas: Canvas,
      camera: Camera,
      particles: Particles,
      lighting: Lighting2D,
      shader: Shader,
      ai: AI,
      fsm: FSM,
      input: Input,
      loop: Loop,
      history: History,
      fx: FX,
      theme: Theme,

      // Automatyczne sprzątanie zasobów (pętle, shadery, kontrolery, zdarzenia)
      addCleanup(fn) {
        if (typeof fn === 'function') stageState.cleanups.push(fn);
      },
      track(resource) {
        if (!resource) return resource;
        if (typeof resource.destroy === 'function') stageState.cleanups.push(() => resource.destroy());
        else if (typeof resource.stop === 'function') stageState.cleanups.push(() => resource.stop());
        else if (typeof resource.clear === 'function') stageState.cleanups.push(() => resource.clear());
        return resource;
      },
      setInterval(fn, ms) {
        const id = setInterval(() => {
          if (!stageState.paused && !stageState.ended) fn();
        }, ms);
        stageState.cleanups.push(() => clearInterval(id));
        return id;
      },
      setTimeout(fn, ms) {
        const id = setTimeout(fn, ms);
        stageState.cleanups.push(() => clearTimeout(id));
        return id;
      },
      on(target, ev, fn, opts) {
        if (!target) return;
        target.addEventListener(ev, fn, opts);
        stageState.cleanups.push(() => target.removeEventListener(ev, fn, opts));
      },

      // Metryki i pasek gry
      getScore: () => stageState.score,
      setScore(val) {
        stageState.score = Math.round(Number(val) || 0);
        maybeCountGenuinePlay();
        updateStageHud();
      },
      addScore(delta) {
        stageState.score = Math.round(stageState.score + (Number(delta) || 0));
        maybeCountGenuinePlay();
        updateStageHud();
      },
      getMoves: () => stageState.moves,
      setMoves(val) {
        stageState.moves = Math.max(0, Math.round(Number(val) || 0));
        maybeCountGenuinePlay();
        updateStageHud();
      },
      incMoves(delta = 1) {
        stageState.moves = Math.max(0, stageState.moves + (Number(delta) || 1));
        maybeCountGenuinePlay();
        updateStageHud();
      },
      getTime: () => stageState.timeSec,
      setTime(sec) {
        stageState.timeSec = Math.max(0, Math.round(Number(sec) || 0));
        updateStageHud();
      },
      getSessionId: () => stageState.sessionId,
      setHudConfig({ showScore = true, showTime = true, showMoves = true, showBest = true } = {}) {
        if ($('#stageMetricScoreWrap')) $('#stageMetricScoreWrap').style.display = showScore ? '' : 'none';
        if ($('#stageMetricTimeWrap')) $('#stageMetricTimeWrap').style.display = showTime ? '' : 'none';
        if ($('#stageMetricMovesWrap')) $('#stageMetricMovesWrap').style.display = showMoves ? '' : 'none';
        if ($('#stageMetricBestWrap')) $('#stageMetricBestWrap').style.display = showBest ? '' : 'none';
      },
      setSubbar(content) {
        if (!subbarEl) return;
        if (!content) {
          subbarEl.style.display = 'none';
          subbarEl.innerHTML = '';
          return;
        }
        subbarEl.style.display = 'flex';
        if (typeof content === 'string') subbarEl.innerHTML = content;
        else { subbarEl.innerHTML = ''; subbarEl.appendChild(content); }
      },
      setUndoAvailable(avail) {
        if (undoBtn) undoBtn.disabled = !avail;
      },
      setHintAvailable(avail) {
        if (hintBtn) hintBtn.disabled = !avail;
      },

      // Zapis i wznawianie sesji
      saveSession(data, summary = '') {
        if (stageState.ended) return;
        Storage.saveSession(meta.id, {
          sessionId: stageState.sessionId,
          playedCounted: stageState.playedCounted,
          score: stageState.score,
          moves: stageState.moves,
          timeSec: stageState.timeSec,
          usedUndo: stageState.usedUndo,
          usedHint: stageState.usedHint,
          fromRoulette: stageState.fromRoulette,
          summary,
          data
        });
      },
      loadSession() {
        return Storage.loadSession(meta.id);
      },
      clearSession() {
        Storage.clearSession(meta.id);
      },

      // Powiadomienia i zakończenia
      toast(msg, type = 'info') {
        window.dispatchEvent(new CustomEvent('mg:toast', { detail: { msg, type } }));
      },
      win(opts = {}) {
        finishGame(true, opts);
      },
      lose(opts = {}) {
        finishGame(false, opts);
      }
    };

    return ctx;
  }

  function finishGame(won, opts = {}) {
    if (!stageState.meta || stageState.ended) return;
    stageState.ended = true;
    stageState.paused = false;

    if (opts.score !== undefined) stageState.score = Math.round(Number(opts.score) || 0);
    updateStageHud();

    const mode = stageState.meta.rekordTryb || 'high';
    const cleanWin = Boolean(won && !stageState.usedUndo && !stageState.usedHint);
    const res = Storage.recordFinish(stageState.meta.id, {
      sessionId: stageState.sessionId,
      won,
      score: stageState.score,
      timeSec: stageState.timeSec,
      moves: stageState.moves,
      scoreMode: mode,
      difficulty: stageState.meta.trudnosc || 2,
      cleanWin,
      fromRoulette: stageState.fromRoulette,
      playedAlreadyCounted: stageState.playedCounted
    });

    if ($('#stageEndArt') && art()) {
      $('#stageEndArt').innerHTML = art().renderOverlayArt(won ? 'win' : 'lose');
    }
    if ($('#stageEndBadge')) {
      if (res.isNewRecord) {
        $('#stageEndBadge').textContent = res.matchPRGain > 0 ? `NOWY REKORD · +${res.matchPRGain} PR` : 'NOWY REKORD';
        $('#stageEndBadge').style.display = 'inline-flex';
      } else if (res.matchPRGain > 0) {
        $('#stageEndBadge').textContent = `+${res.matchPRGain} PR (${res.rankInfo.current.name})`;
        $('#stageEndBadge').style.display = 'inline-flex';
      } else {
        $('#stageEndBadge').style.display = 'none';
      }
    }
    if ($('#stageEndTitle')) {
      $('#stageEndTitle').textContent = opts.title || (won ? 'Wygrana!' : 'Koniec partii');
    }
    if ($('#stageEndSub')) {
      $('#stageEndSub').textContent = opts.subtitle || (won ? 'Świetna rozgrywka — wynik zapisany w statystykach.' : 'Spróbuj jeszcze raz i pobij swój rekord.');
    }

    if (res.prNote && res.prCapped) {
      window.dispatchEvent(new CustomEvent('mg:toast', { detail: { msg: res.prNote, type: 'info' } }));
    }

    const statsEl = $('#stageEndStats');
    if (statsEl) {
      const cells = opts.extraStats || [
        { label: 'Wynik', value: String(stageState.score) },
        { label: 'Czas',  value: formatTime(stageState.timeSec) },
        { label: 'Ruchy', value: String(stageState.moves) }
      ];
      statsEl.innerHTML = cells.map((c) => `
        <div class="mg-hud-stat">
          <span>${esc(c.label)}</span>
          <strong>${esc(c.value)}</strong>
        </div>
      `).join('');
    }

    setOverlay('#stagePauseOverlay', false);
    setOverlay('#stageEndOverlay', true);
    updateStageHud();

    if (won) {
      FX.confetti();
      if (sfx()) res.isNewRecord ? sfx().playNewRecord() : sfx().playWin();
    } else {
      if (sfx()) sfx().playLose();
    }
  }

  function mountGame(meta, mod, opts = {}) {
    unmountGame({ saveSession: true });

    stageState.meta = meta;
    stageState.module = mod;
    stageState.score = 0;
    stageState.moves = 0;
    stageState.timeSec = 0;
    stageState.usedUndo = false;
    stageState.usedHint = false;
    stageState.fromRoulette = Boolean(opts.fromRoulette);
    stageState.paused = false;
    stageState.ended = false;
    stageState.playedCounted = false;
    stageState.sessionId = createSessionId(meta.id);

    if ($('#stageGameTitle')) $('#stageGameTitle').textContent = meta.nazwa || meta.id;
    if ($('#stageGameBadge')) $('#stageGameBadge').textContent = meta.kategoriaLabel || meta.kategoria || 'Solo';
    if ($('#stagePauseArt') && art()) $('#stagePauseArt').innerHTML = art().renderOverlayArt('pause');
    if ($('#stageBoard')) $('#stageBoard').innerHTML = '';
    if ($('#stageSubbar')) { $('#stageSubbar').style.display = 'none'; $('#stageSubbar').innerHTML = ''; }
    if ($('#btnStageUndo')) $('#btnStageUndo').disabled = typeof mod.undo !== 'function';
    if ($('#btnStageHint')) $('#btnStageHint').disabled = typeof mod.hint !== 'function';

    setOverlay('#stagePauseOverlay', false);
    setOverlay('#stageEndOverlay', false);
    showLoading(false);

    const saved = opts.resume ? Storage.loadSession(meta.id) : null;
    if (saved) {
      stageState.sessionId = saved.sessionId || createSessionId(meta.id);
      stageState.playedCounted = Boolean(saved.playedCounted);
      stageState.score = Number(saved.score) || 0;
      stageState.moves = Number(saved.moves) || 0;
      stageState.timeSec = Number(saved.timeSec) || 0;
      stageState.usedUndo = Boolean(saved.usedUndo);
      stageState.usedHint = Boolean(saved.usedHint);
      stageState.fromRoulette = Boolean(saved.fromRoulette || opts.fromRoulette);
    }

    updateStageHud();
    startStopwatch();

    const ctx = buildGameContext(meta);
    stageState.ctx = ctx;

    try {
      mod.mount(ctx, saved ? saved.data : null);
      if (sfx() && !opts.silent) sfx().playStart();
    } catch (err) {
      const board = $('#stageBoard');
      if (board) {
        board.innerHTML = `<div class="mg-empty">Błąd uruchamiania modułu gry (${esc(meta.id)}): ${esc(err.message)}</div>`;
      }
    }
  }

  function unmountGame({ saveSession: shouldSave = true } = {}) {
    if (stageState.meta && stageState.module && shouldSave && !stageState.ended) {
      if (typeof stageState.module.getSaveData === 'function') {
        try {
          const pack = stageState.module.getSaveData();
          if (pack && pack.data !== undefined) {
            Storage.saveSession(stageState.meta.id, {
              sessionId: stageState.sessionId,
              playedCounted: stageState.playedCounted,
              score: stageState.score,
              moves: stageState.moves,
              timeSec: stageState.timeSec,
              usedUndo: stageState.usedUndo,
              usedHint: stageState.usedHint,
              fromRoulette: stageState.fromRoulette,
              summary: pack.summary || '',
              data: pack.data
            });
          }
        } catch (e) {}
      }
    }
    if (stageState.module && typeof stageState.module.unmount === 'function') {
      try { stageState.module.unmount(); } catch (e) {}
    }

    runCleanups();
    setOverlay('#stagePauseOverlay', false);
    setOverlay('#stageEndOverlay', false);
    showLoading(false);

    if ($('#stageBoard')) $('#stageBoard').innerHTML = '';
    if ($('#stageSubbar')) { $('#stageSubbar').style.display = 'none'; $('#stageSubbar').innerHTML = ''; }

    const hadGame = Boolean(stageState.meta);
    const wasPlayed = stageState.playedCounted;
    stageState.meta = null;
    stageState.module = null;
    stageState.ctx = null;
    stageState.sessionId = null;
    stageState.playedCounted = false;
    stageState.paused = false;
    stageState.ended = false;

    if (hadGame && wasPlayed) {
      Storage.syncProgress({ notify: true });
    }
  }

  function pauseGame() {
    if (!stageState.meta || stageState.ended || stageState.paused) return;
    stageState.paused = true;
    if (stageState.module && typeof stageState.module.pause === 'function') {
      try { stageState.module.pause(); } catch (e) {}
    }
    setOverlay('#stagePauseOverlay', true);
    if (sfx()) sfx().playPause(true);
  }

  function resumeGame() {
    if (!stageState.meta || stageState.ended || !stageState.paused) return;
    stageState.paused = false;
    setOverlay('#stagePauseOverlay', false);
    if (stageState.module && typeof stageState.module.resume === 'function') {
      try { stageState.module.resume(); } catch (e) {}
    }
    if (sfx()) sfx().playPause(false);
  }

  function restartGame() {
    if (!stageState.meta || !stageState.module) return;
    const meta = stageState.meta;
    const mod = stageState.module;
    Storage.clearSession(meta.id);
    mountGame(meta, mod, { resume: false });
  }

  function triggerUndo() {
    if (!stageState.module || stageState.paused || stageState.ended) return;
    if (typeof stageState.module.undo === 'function') {
      stageState.usedUndo = true;
      stageState.module.undo();
      if (sfx()) sfx().playUndo();
    }
  }

  function triggerHint() {
    if (!stageState.module || stageState.paused || stageState.ended) return;
    if (typeof stageState.module.hint === 'function') {
      stageState.usedHint = true;
      stageState.module.hint();
      if (sfx()) sfx().playHint();
    }
  }

  window.addEventListener('beforeunload', () => {
    if (stageState.meta && stageState.module && !stageState.ended && typeof stageState.module.getSaveData === 'function') {
      try {
        const pack = stageState.module.getSaveData();
        if (pack && pack.data !== undefined) {
          Storage.saveSession(stageState.meta.id, {
            sessionId: stageState.sessionId,
            playedCounted: stageState.playedCounted,
            score: stageState.score,
            moves: stageState.moves,
            timeSec: stageState.timeSec,
            usedUndo: stageState.usedUndo,
            usedHint: stageState.usedHint,
            fromRoulette: stageState.fromRoulette,
            summary: pack.summary || '',
            data: pack.data
          });
        }
      } catch (e) {}
    }
  });

  const Stage = Object.freeze({
    mountGame,
    unmountGame,
    pause: pauseGame,
    resume: resumeGame,
    restart: restartGame,
    undo: triggerUndo,
    hint: triggerHint,
    showLoading,
    getActiveMeta: () => stageState.meta,
    isActive: () => Boolean(stageState.meta),
    isPaused: () => stageState.paused,
    isEnded: () => stageState.ended
  });

  // =========================================================================
  // 24. EKSPORT GLOBALNY (window.GameEngine v2.0)
  // =========================================================================
  window.GameEngine = Object.freeze({
    VERSION: '2.0',
    register,
    getModule,
    hasModule,
    listRegistered,
    Math2D,
    Tween,
    Pool,
    Events,
    Cards,
    Grid,
    RNG,
    ProcGen,
    Physics,
    Canvas,
    Camera,
    Particles,
    Lighting2D,
    Shader,
    AI,
    FSM,
    Input,
    Loop,
    History,
    Storage,
    Theme,
    FX,
    Stage,
    formatTime,
    formatDurationShort
  });
})();
