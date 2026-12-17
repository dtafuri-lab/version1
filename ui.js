// Page interactions: footer panels, expanders, in-place detail rows, shop, forms, newsletter popup.
(() => {
  const frame = document.getElementById("frame");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
      } catch {}
    },
  };

  const reveal = (el, delay = 0) =>
    setTimeout(() => el.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "nearest" }), delay);

  // --- Footer: one copy per page (not on home), with unique ids for its panels ---

  const footer = document.getElementById("footer-template");
  frame.querySelectorAll(".page:not(.page--home)").forEach((page) => {
    const copy = footer.content.cloneNode(true);
    copy.querySelectorAll("[data-panel]").forEach((el) => {
      const id = `${page.dataset.page}-${el.dataset.panel}`;
      if (el.matches("[data-toggle]")) el.setAttribute("aria-controls", id);
      else el.id = id;
    });
    page.append(copy);
  });

  // --- Expanders: <button data-toggle aria-controls="id"> opens <div class="expander" id="id"> ---

  function setOpen(btn, open) {
    btn.setAttribute("aria-expanded", open);
    document.getElementById(btn.getAttribute("aria-controls"))?.classList.toggle("is-open", open);
  }

  frame.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-toggle]");
    if (!btn) return;
    const open = btn.getAttribute("aria-expanded") !== "true";
    const group = btn.closest("[data-accordion]");
    if (open && group) group.querySelectorAll('[data-toggle][aria-expanded="true"]').forEach((b) => setOpen(b, false));
    setOpen(btn, open);
    if (open) reveal(document.getElementById(btn.getAttribute("aria-controls")), 300);
  });

  // Leaving a page closes its footer panels, so each page's Customer care starts fresh.
  frame.addEventListener("wordchange", () => {
    frame.querySelectorAll('.site-footer [data-toggle][aria-expanded="true"]').forEach((b) => setOpen(b, false));
  });

  // <button data-open="id"> opens that expander (and scrolls to it) from elsewhere on the page.
  frame.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-open]");
    if (!trigger) return;
    const btn = frame.querySelector(`[data-toggle][aria-controls="${trigger.dataset.open}"]`);
    if (!btn) return;
    setOpen(btn, true);
    reveal(btn.closest("section") ?? btn, 50);
  });

  // --- Events calendar: dated items are split into Upcoming / Past by today's date and grouped by month ---

  const calendar = frame.querySelector("[data-calendar]");
  if (calendar) {
    const DAY = 864e5;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const parse = (iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      return new Date(y, m - 1, d);
    };
    const fmt = (date, opts) => date.toLocaleDateString("en-US", opts);
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const ymd = (d) => iso(d).replaceAll("-", "");
    const esc = (s) => s.replace(/[\\;,]/g, (c) => `\\${c}`);

    // All-day .ics file so the event can be added to any calendar app.
    function ics(title, date) {
      const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
      const body = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Umbria Arts//Events//EN", "BEGIN:VEVENT",
        `UID:${ymd(date)}-${title.replace(/\W+/g, "")}@umbriaarts`, `DTSTAMP:${ymd(today)}T000000Z`,
        `DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${ymd(end)}`,
        `SUMMARY:${esc(title)}`, "LOCATION:Umbria Arts\\, 5100 Umbria Street\\, Philadelphia PA 19128",
        "END:VEVENT", "END:VCALENDAR",
      ].join("\r\n");
      return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
    }

    function relative(date) {
      const days = Math.round((date - today) / DAY);
      if (days === 0) return "Today";
      if (days === 1) return "Tomorrow";
      if (days < 14) return `In ${days} days`;
      return fmt(date, { weekday: "long" });
    }

    const events = [...calendar.querySelectorAll(".calendar__source li")].map((li) => ({
      title: li.textContent.trim(),
      date: parse(li.dataset.date),
    }));
    const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date - b.date);
    const past = events.filter((e) => e.date < today).sort((a, b) => b.date - a.date);

    function render(panel, list, isUpcoming) {
      panel.classList.toggle("calendar__panel--past", !isUpcoming);
      let month = null;
      let ol = null;
      list.forEach((ev, n) => {
        const key = fmt(ev.date, { month: "long", year: "numeric" });
        if (key !== month) {
          month = key;
          const group = document.createElement("section");
          group.className = "cal-month";
          group.innerHTML = `<h4 class="cal-month__name"></h4><ol class="cal-list"></ol>`;
          group.firstChild.textContent = key;
          ol = group.lastChild;
          panel.append(group);
        }
        const li = document.createElement("li");
        li.className = `cal-item${isUpcoming && n === 0 ? " is-next" : ""}`;
        li.innerHTML = `<time class="cal-item__date"><span class="cal-item__day"></span><span class="cal-item__dow"></span></time><div><h5 class="cal-item__title"></h5><p class="cal-item__meta"></p></div>`;
        li.querySelector("time").dateTime = iso(ev.date);
        li.querySelector(".cal-item__day").textContent = ev.date.getDate();
        li.querySelector(".cal-item__dow").textContent = fmt(ev.date, { weekday: "short" });
        li.querySelector(".cal-item__title").textContent = ev.title;
        li.querySelector(".cal-item__meta").textContent = isUpcoming ? (n === 0 ? `Next · ${relative(ev.date)}` : relative(ev.date)) : fmt(ev.date, { month: "short", year: "numeric" });
        if (isUpcoming) {
          const add = Object.assign(document.createElement("a"), { className: "cal-item__add", href: ics(ev.title, ev.date), textContent: "+ Calendar" });
          add.download = `${ev.title.replace(/[^\w]+/g, "-").toLowerCase()}.ics`;
          add.setAttribute("aria-label", `Add ${ev.title} to your calendar`);
          li.append(add);
        }
        ol.append(li);
      });
      if (!list.length) panel.innerHTML = `<p class="cal-empty prose">${isUpcoming ? "New dates are on the way. Check back soon or sign up below." : "Nothing here yet."}</p>`;
    }

    const tabs = [...calendar.querySelectorAll('[role="tab"]')];
    const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
    render(panels[0], upcoming, true);
    render(panels[1], past, false);
    tabs[0].querySelector(".calendar__count").textContent = upcoming.length;
    tabs[1].querySelector(".calendar__count").textContent = past.length;
    calendar.querySelector(".calendar__today").textContent = `Today · ${fmt(today, { weekday: "short", month: "short", day: "numeric" })}`;

    function select(i, focus) {
      tabs.forEach((t, j) => {
        t.setAttribute("aria-selected", i === j);
        t.tabIndex = i === j ? 0 : -1;
        panels[j].hidden = i !== j;
      });
      if (focus) tabs[i].focus();
    }
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(i, false));
      t.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        e.stopPropagation();
        select((i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length, true);
      });
    });
  }

  // --- Black-and-white palette: the dot in every footer toggles it; remembered between visits ---

  const BW_KEY = "umbria-bw";
  const syncBw = () => {
    const on = document.documentElement.classList.contains("is-bw");
    frame.querySelectorAll("[data-bw]").forEach((dot) => dot.setAttribute("aria-pressed", on));
  };
  syncBw();
  frame.addEventListener("click", (e) => {
    if (!e.target.closest("[data-bw]")) return;
    const on = document.documentElement.classList.toggle("is-bw");
    store.set(BW_KEY, on ? "on" : "off");
    syncBw();
  });

  // --- Range sliders: show the live value in the label's <output> ---

  const syncRange = (input) => {
    const out = input.closest(".field")?.querySelector("output");
    if (out) out.value = input.value;
    const pct = ((input.value - input.min) / (input.max - input.min)) * 100;
    input.style.setProperty("--fill", `${pct}%`);
  };
  frame.querySelectorAll('input[type="range"]').forEach(syncRange);
  frame.addEventListener("input", (e) => {
    if (e.target.matches('input[type="range"]')) syncRange(e.target);
  });
  frame.addEventListener("reset", (e) => {
    setTimeout(() => e.target.querySelectorAll('input[type="range"]').forEach(syncRange));
  });

  // --- Home: every cell always holds a photo; one at a time slides/fades to a new one ---
  // while the chain lights up the word it belongs to.

  // Photos come from Photography/<Category>, copied to images/sm/home/<category>-NN.jpg.
  // UMBRIA has none of its own, so it shows a mix of every category.
  const HOME_PHOTOS = { shop: 13, people: 36, events: 23, space: 19, exhibitions: 5 };
  const FLICKER = { umbria: [], arts: [] };
  for (const [name, n] of Object.entries(HOME_PHOTOS)) {
    FLICKER[name] = Array.from({ length: n }, (_, i) => `home/${name}-${String(i + 1).padStart(2, "0")}`);
  }
  const TICK_MS = reduceMotion.matches ? 2600 : 1700;
  const TICKS_PER_WORD = 3;
  const FADE_MS = 1400;
  const WAVE_MS = reduceMotion.matches ? 0 : 110;

  const flicker = frame.querySelector(".flicker");
  if (flicker) {
    const order = WORDS.map(({ word }) => word.toLowerCase());
    const liveWords = WORDS.flatMap(({ soon }, k) => (soon ? [] : [k]));
    const src = (photo) => `images/sm/${photo}.jpg`;
    // Grid cells are placed in styles.css (.flicker__slot:nth-child)
    const slots = Array.from({ length: 7 }, () => {
      const slot = document.createElement("div");
      slot.className = "media flicker__slot";
      flicker.append(slot);
      return slot;
    });

    // Measure every photo once so each one can go to a cell of a similar shape (less cropping).
    const ratio = {};
    const broken = new Set();
    const measured = Object.values(FLICKER)
      .flat()
      .map(
        (photo) =>
          new Promise((done) => {
            const probe = new Image();
            probe.onload = () => done((ratio[photo] = probe.naturalWidth / probe.naturalHeight));
            probe.onerror = () => done(broken.add(photo));
            probe.src = src(photo);
          })
      );
    const ready = Promise.race([Promise.all(measured), new Promise((r) => setTimeout(r, 1500))]);

    const lastShown = {};
    const visibleSlots = () => slots.filter((s) => s.offsetParent !== null);
    const random = (list) => list[Math.floor(Math.random() * list.length)];
    let wordIndex = 0;
    let tick = 0;
    let lastSlot = null;
    let timer = 0;

    // Best photo for this cell: not already on screen, close in shape, not shown recently.
    // Strict: stay inside the current word's photos while it has any left.
    function pick(slot, k, strict) {
      const taken = new Set(slots.filter((s) => s !== slot).map((s) => s.dataset.photo));
      const cell = slot.clientWidth / Math.max(1, slot.clientHeight);
      const now = performance.now();
      const scan = (names) => {
        let best = null;
        for (const name of names) {
          for (const photo of FLICKER[name]) {
            if (taken.has(photo) || broken.has(photo) || photo === slot.dataset.photo) continue;
            const fit = ratio[photo] ? Math.abs(Math.log(ratio[photo] / cell)) : 0.6;
            const recent = now - (lastShown[photo] ?? -Infinity) < TICK_MS * 8 ? 0.5 : 0;
            const score = fit + recent + (name === order[k] ? 0 : 0.35) + Math.random() * 0.15;
            if (!best || score < best.score) best = { photo, name, score };
          }
        }
        return best;
      };
      return (strict && scan([order[k]])) || scan(order);
    }

    function show(slot, k) {
      const choice = pick(slot, k, true);
      if (!choice) return;
      const { photo, name } = choice;
      slot.dataset.photo = photo;
      slot.dataset.word = name;
      lastShown[photo] = performance.now();
      const img = Object.assign(document.createElement("img"), { alt: "", src: src(photo) });
      img
        .decode()
        .catch(() => {})
        .then(() => {
          if (slot.dataset.photo !== photo) return;
          slot.append(img);
          img.getBoundingClientRect();
          img.classList.add("is-in");
          // Drop the photo underneath once the new one has covered it.
          setTimeout(() => {
            [...slot.querySelectorAll("img")].filter((el) => el !== img).forEach((el) => el.remove());
          }, FADE_MS);
        });
    }

    let wave = [];

    function step() {
      const cells = visibleSlots();
      if (tick % TICKS_PER_WORD === 0) {
        wordIndex = liveWords[(tick / TICKS_PER_WORD) % liveWords.length];
        setFlash(wordIndex);
        // New category: sweep a new photo into every cell so the change reads at a glance.
        const k = wordIndex;
        wave = cells.map((s, n) => setTimeout(() => show(s, k), n * WAVE_MS));
        lastSlot = null;
      } else {
        const others = cells.filter((s) => s !== lastSlot);
        const stale = others.filter((s) => s.dataset.word !== order[wordIndex]);
        lastSlot = random(stale.length ? stale : others);
        show(lastSlot, wordIndex);
      }
      tick++;
    }

    function start() {
      if (timer) return;
      timer = setInterval(step, TICK_MS);
      // First visit: fill every cell at once so there is never an empty space.
      ready.then(() => slots.filter((s) => !s.dataset.photo).forEach((s) => show(s, 0)));
    }

    function stop() {
      clearInterval(timer);
      wave.forEach(clearTimeout);
      timer = 0;
      setFlash(null);
    }

    const onHome = () => frame.querySelector(".page.is-current")?.dataset.page === "umbria";
    frame.addEventListener("wordchange", () => (onHome() ? start() : stop()));
    document.addEventListener("visibilitychange", () => (document.hidden || !onHome() ? stop() : start()));
    if (onHome()) start();

    flicker.addEventListener("click", (e) => {
      const slot = e.target.closest(".flicker__slot");
      if (slot?.dataset.word) go(order.indexOf(slot.dataset.word), 1, true);
    });
  }

  // --- Detail rows: clicking a card opens its <template> as a full-width row under it ---

  let detail = null;
  let uid = 0;

  function closeDetail() {
    if (!detail) return;
    detail.row.remove();
    detail.card.setAttribute("aria-expanded", "false");
    detail = null;
  }

  function openDetail(item) {
    const same = detail?.item === item;
    closeDetail();
    if (same) return;

    // Insert after the last card on the clicked card's row.
    const items = [...item.parentElement.children].filter((el) => !el.hidden);
    let last = item;
    for (const el of items.slice(items.indexOf(item) + 1)) {
      if (el.offsetTop !== item.offsetTop) break;
      last = el;
    }

    const row = document.createElement("li");
    row.className = "xgrid__detail";
    row.id = `detail-${++uid}`;
    row.tabIndex = -1;
    const panel = document.createElement("div");
    panel.className = "detail";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "detail__close";
    close.setAttribute("aria-label", "Close details");
    close.addEventListener("click", () => {
      const card = detail.card;
      closeDetail();
      card.focus();
    });
    panel.append(close, item.querySelector("template").content.cloneNode(true));
    row.append(panel);
    last.after(row);

    const card = item.querySelector(".card");
    card.setAttribute("aria-expanded", "true");
    card.setAttribute("aria-controls", row.id);
    detail = { item, row, card };
    row.focus({ preventScroll: true });
    reveal(row);
  }

  frame.addEventListener("click", (e) => {
    const card = e.target.closest(".xgrid .card");
    if (card) openDetail(card.closest(".xgrid__item"));
  });

  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !detail || e.target.closest?.("dialog")) return;
    const card = detail.card;
    closeDetail();
    card.focus();
  });

  let lastWidth = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    closeDetail();
  });
  frame.addEventListener("wordchange", closeDetail);

  // --- Shop: filters, sorting and a small cart ---

  const shop = frame.querySelector('.page[data-page="shop"]');
  if (shop) {
    const list = shop.querySelector(".products");
    const items = [...list.querySelectorAll(".xgrid__item")];

    shop.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter], [data-sort]");
      if (!btn) return;
      closeDetail();
      const group = "filter" in btn.dataset ? "[data-filter]" : "[data-sort]";
      const on = btn.getAttribute("aria-pressed") !== "true";
      shop.querySelectorAll(group).forEach((b) => b.setAttribute("aria-pressed", b === btn && on));

      const filter = shop.querySelector('[data-filter][aria-pressed="true"]')?.dataset.filter;
      const sort = shop.querySelector('[data-sort][aria-pressed="true"]')?.dataset.sort;
      const sign = sort === "asc" ? 1 : -1;
      const ordered = sort ? [...items].sort((a, b) => sign * (a.dataset.price - b.dataset.price)) : items;
      for (const item of ordered) {
        item.hidden = !!filter && item.dataset.category !== filter;
        list.append(item);
      }
    });

    const cart = new Map();
    const count = shop.querySelector(".cart__count");
    const cartList = shop.querySelector(".cart-panel__list");
    const cartTotal = shop.querySelector(".cart-panel__total");
    const cartEmpty = shop.querySelector(".cart-panel__empty");
    const cartFull = shop.querySelector(".cart-panel__full");

    function renderCart() {
      let n = 0;
      let total = 0;
      cartList.replaceChildren(
        ...[...cart].map(([name, { price, qty }]) => {
          n += qty;
          total += price * qty;
          const li = document.createElement("li");
          const label = document.createElement("span");
          label.textContent = `${qty} \u00d7 ${name}`;
          const amount = document.createElement("span");
          amount.textContent = `$${price * qty}`;
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "link-button";
          remove.dataset.remove = name;
          remove.textContent = "Remove";
          li.append(label, amount, remove);
          return li;
        })
      );
      count.textContent = n;
      cartTotal.textContent = `$${total}`;
      cartEmpty.hidden = n > 0;
      cartFull.hidden = n === 0;
    }

    shop.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add) {
        const entry = cart.get(add.dataset.add) ?? { price: Number(add.dataset.price), qty: 0 };
        entry.qty++;
        cart.set(add.dataset.add, entry);
        renderCart();
        add.textContent = "Added to cart";
        add.classList.add("is-done");
        count.animate?.([{ transform: "scale(1.35)" }, { transform: "none" }], { duration: 350, easing: "ease-out" });
        setTimeout(() => {
          add.textContent = "Add to cart";
          add.classList.remove("is-done");
        }, 1600);
      }
      const remove = e.target.closest("[data-remove]");
      if (remove) {
        cart.delete(remove.dataset.remove);
        renderCart();
      }
      if (e.target.closest("[data-checkout]")) shop.querySelector(".cart-panel__note").hidden = false;
    });
  }

  // --- Forms: inline validation, then POST to the form's action if one is set ---

  function validate(form) {
    let first = null;
    for (const field of form.elements) {
      if (!field.willValidate) continue;
      const ok = field.checkValidity();
      if (ok) field.removeAttribute("aria-invalid");
      else field.setAttribute("aria-invalid", "true");
      const error = field.closest(".field")?.querySelector(".field__error");
      if (error) error.textContent = ok ? "" : field.validationMessage;
      if (!ok && !first) first = field;
    }
    first?.focus();
    return !first;
  }

  document.addEventListener("input", (e) => {
    const field = e.target.closest("form[data-form] [aria-invalid]");
    if (!field || !field.checkValidity()) return;
    field.removeAttribute("aria-invalid");
    const error = field.closest(".field")?.querySelector(".field__error");
    if (error) error.textContent = "";
  });

  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("form[data-form]");
    if (!form) return;
    e.preventDefault();
    const status = form.querySelector(".form__status");
    status.textContent = "";
    if (!validate(form)) return;

    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    status.textContent = "Sending\u2026";
    try {
      // Set the form's action to a form service (e.g. Formspree) to receive submissions.
      const endpoint = form.getAttribute("action");
      if (endpoint) {
        const res = await fetch(endpoint, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error(res.statusText);
      }
      form.reset();
      status.textContent = form.dataset.success;
      form.dispatchEvent(new CustomEvent("sent", { bubbles: true }));
    } catch {
      status.textContent = "Something went wrong. Please try again.";
    } finally {
      submit.disabled = false;
    }
  });

  // --- Newsletter card: opens on the homepage once per visit (until subscribed); reopened from the footer ---

  const popup = document.getElementById("newsletter");
  const KEY = "umbria-newsletter";
  let dismissed = false;
  let homeTimer = 0;

  function openPopup(force) {
    if (!popup || popup.open) return;
    if (!force && (dismissed || store.get(KEY) === "subscribed")) return;
    if (!force && document.activeElement?.matches("input, textarea, select")) {
      setTimeout(() => openPopup(false), 10000);
      return;
    }
    popup.querySelector(".form__status").textContent = "";
    const prev = document.activeElement;
    popup.show();
    if (force) popup.querySelector("input").focus({ preventScroll: true });
    // Auto-opened: don't take focus away from the page.
    else if (prev && prev !== document.body) prev.focus({ preventScroll: true });
    else document.activeElement?.blur();
  }

  if (popup) {
    const onHome = () => frame.querySelector(".page.is-current")?.dataset.page === "umbria";
    const scheduleHome = () => {
      clearTimeout(homeTimer);
      if (onHome()) homeTimer = setTimeout(() => onHome() && openPopup(false), 2500);
    };
    scheduleHome();
    frame.addEventListener("wordchange", scheduleHome);
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-newsletter]")) openPopup(true);
    });
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && popup.open) popup.close();
    });
    popup.addEventListener("close", () => {
      dismissed = true;
    });
    popup.addEventListener("sent", () => {
      store.set(KEY, "subscribed");
      setTimeout(() => popup.close(), 2200);
    });
  }
})();
