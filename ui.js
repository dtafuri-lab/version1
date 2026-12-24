// Page interactions: footer panels, expanders, in-place detail rows, shop, forms.
(() => {
  const frame = document.getElementById("frame");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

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
    copy.querySelector(`.footer-nav [data-go="${page.dataset.page}"]`)?.setAttribute("aria-current", "page");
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
      desc: li.dataset.desc,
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
        const meta = li.querySelector(".cal-item__meta");
        // Upcoming rows already show the weekday on the left; only the next one gets a line
        if (!isUpcoming) meta.textContent = fmt(ev.date, { month: "short", year: "numeric" });
        else if (n === 0) meta.textContent = `Next · ${relative(ev.date)}`;
        else meta.remove();
        if (ev.desc) {
          const desc = Object.assign(document.createElement("p"), { className: "cal-item__desc", textContent: ev.desc });
          li.querySelector(".cal-item__title").after(desc);
        }
        const more = Object.assign(document.createElement("a"), {
          className: "cal-item__add",
          href: calendar.dataset.instagram,
          target: "_blank",
          rel: "noopener",
          textContent: "See more ↗",
        });
        more.setAttribute("aria-label", `See more about ${ev.title} on Instagram`);
        li.append(more);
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

  // --- Home: one photo at a time; on each new word it cuts to a photo from that word's
  // category while the chain lights up the word.

  // Photos come from Photography/<Category>, copied to images/sm/home/<category>-NN.jpg.
  // UMBRIA has none of its own, so it shows a mix of every category.
  const HOME_PHOTOS = { shop: 16, people: 35, events: 21, space: 22, exhibitions: 5 };
  const FLICKER = { umbria: [], arts: [] };
  for (const [name, n] of Object.entries(HOME_PHOTOS)) {
    FLICKER[name] = Array.from({ length: n }, (_, i) => `home/${name}-${String(i + 1).padStart(2, "0")}`);
  }
  const WORD_MS = reduceMotion.matches ? 6000 : 4200;

  const flicker = frame.querySelector(".flicker");
  if (flicker) {
    const order = WORDS.map(({ word }) => word.toLowerCase());
    const liveWords = WORDS.flatMap(({ soon }, k) => (soon ? [] : [k]));
    // The Shopify theme defines window.assetUrl to point at its CDN
    const src = (photo) => (window.assetUrl ?? ((p) => `images/${p}`))(`sm/${photo}.jpg`);
    // A single cell: one photo at a time, cycling through the categories with the chain
    const slots = Array.from({ length: 1 }, () => {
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
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let tick = 0;
    let swapId = 0;
    let running = false;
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
            const recent = now - (lastShown[photo] ?? -Infinity) < WORD_MS * 3 ? 0.5 : 0;
            const score = fit + recent + (name === order[k] ? 0 : 0.35) + Math.random() * 0.15;
            if (!best || score < best.score) best = { photo, name, score };
          }
        }
        return best;
      };
      return (strict && scan([order[k]])) || scan(order);
    }

    function step() {
      const k = liveWords[tick++ % liveWords.length];
      setFlash(k);
      const jobs = visibleSlots().flatMap((slot) => {
        const choice = pick(slot, k, true);
        if (!choice) return [];
        const { photo, name } = choice;
        slot.dataset.photo = photo;
        slot.dataset.word = name;
        lastShown[photo] = performance.now();
        const img = Object.assign(document.createElement("img"), { alt: "", src: src(photo) });
        return [{ slot, img, photo, decoded: img.decode().catch(() => {}) }];
      });
      // Wait for every new photo (briefly) so they all cut in on the same frame.
      const swap = ++swapId;
      Promise.race([Promise.all(jobs.map((j) => j.decoded)), wait(WORD_MS / 2)]).then(() => {
        if (swap !== swapId) return;
        for (const { slot, img, photo } of jobs) {
          if (slot.dataset.photo === photo) slot.replaceChildren(img);
        }
      });
    }

    function start() {
      if (running) return;
      running = true;
      ready.then(() => {
        if (!running || timer) return;
        step();
        timer = setInterval(step, WORD_MS);
      });
    }

    function stop() {
      running = false;
      clearInterval(timer);
      timer = 0;
      setFlash(null);
    }

    const onHome = () => frame.querySelector(".page.is-current")?.dataset.page === "umbria";
    frame.addEventListener("wordchange", () => (onHome() ? start() : stop()));
    document.addEventListener("visibilitychange", () => (document.hidden || !onHome() ? stop() : start()));
    if (onHome()) start();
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
    close.className = "detail__close text-button";
    close.textContent = "Close";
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

  // --- Shop: one category filter across the products, with a running count ---

  const shop = frame.querySelector('.page[data-page="shop"]');
  if (shop) {
    const grid = shop.querySelector(".products");
    let pieces = [...grid.querySelectorAll(":scope > .xgrid__item")];
    const count = shop.querySelector("[data-count]");

    shop.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-filter]");
      if (!btn) return;
      closeDetail();
      shop.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", b === btn));
      const filter = btn.dataset.filter;
      for (const piece of pieces) piece.hidden = !!filter && piece.dataset.category !== filter;
      count.textContent = pieces.filter((p) => !p.hidden).length;
    });

    // Live products from Shopify (Storefront API). The hand-written list above stays if this fails.
    const SHOPIFY = { domain: "ede509-d2.myshopify.com", token: "c3e61756357131cdf9bb486c3b5e34e2", version: "2025-01" };
    // Shopify collection handle -> site filter
    const CATEGORY = { body: "body", mind: "mind", space: "room" };
    const LABEL = { body: "Body", mind: "Mind", room: "Room" };

    const shopify = (query, variables) =>
      fetch(`https://${SHOPIFY.domain}/api/${SHOPIFY.version}/graphql.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Shopify-Storefront-Access-Token": SHOPIFY.token },
        body: JSON.stringify({ query, variables }),
      })
        .then((r) => r.json())
        .then((r) => {
          if (r.errors) throw new Error(r.errors[0].message);
          return r.data;
        });

    const money = ({ amount, currencyCode }) =>
      new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode }).format(amount);

    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    const emptyTile = (tag, cls = "") => {
      const tile = el(tag, `media media--empty ${cls}`.trim());
      tile.setAttribute("aria-hidden", "true");
      return tile;
    };

    const image = (src, alt) => Object.assign(document.createElement("img"), { src, alt, loading: "lazy" });

    // Shopify descriptions carry pasted-in styles and metadata: keep only plain text formatting.
    const KEEP = new Set(["P", "BR", "STRONG", "EM", "B", "I", "UL", "OL", "LI", "A"]);
    function cleanHtml(html) {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const root = doc.body;
      root.querySelectorAll("style, script, meta, link, iframe, object, embed, noscript, svg, img, video, audio, form").forEach((n) => n.remove());
      root.querySelectorAll("div, h1, h2, h3, h4, h5, h6, blockquote").forEach((n) => {
        if (n.querySelector("p, div, ul, ol, h1, h2, h3, h4, h5, h6, blockquote")) return n.replaceWith(...n.childNodes);
        const para = doc.createElement("p");
        para.append(...n.childNodes);
        n.replaceWith(para);
      });
      for (const n of [...root.querySelectorAll("*")]) {
        if (!KEEP.has(n.tagName)) {
          n.replaceWith(...n.childNodes);
          continue;
        }
        const href = n.getAttribute("href");
        for (const attr of [...n.attributes]) n.removeAttribute(attr.name);
        // Links keep only web and mail addresses
        if (n.tagName === "A" && /^(https?:|mailto:)/i.test(href ?? "")) {
          Object.assign(n, { href, target: "_blank", rel: "noopener" });
        } else if (n.tagName === "A") n.replaceWith(...n.childNodes);
      }
      root.querySelectorAll("p, li").forEach((n) => {
        while (n.lastChild?.nodeName === "BR") n.lastChild.remove();
        if (!n.textContent.trim()) n.remove();
      });
      [...root.childNodes].forEach((n) => {
        if (n.nodeName === "BR" || (n.nodeType === 3 && !n.textContent.trim())) n.remove();
      });
      const frag = document.createDocumentFragment();
      frag.append(...root.childNodes);
      return frag;
    }

    function productItem(p) {
      const category = p.collections.nodes.map((c) => CATEGORY[c.handle]).find(Boolean) ?? "";
      const sub = [LABEL[category], p.vendor !== "Umbria Arts" ? p.vendor : ""].filter(Boolean).join(" · ");
      const { minVariantPrice: min, maxVariantPrice: max } = p.priceRange;
      const price = (min.amount === max.amount ? "" : "From ") + money(min);
      const images = p.images.nodes;
      const variants = p.variants.nodes;
      const buyable = variants.filter((v) => v.availableForSale);

      const li = el("li", "xgrid__item");
      li.dataset.category = category;

      const card = el("button", "card");
      card.type = "button";
      card.setAttribute("aria-expanded", "false");
      let thumb;
      if (images[0]) {
        thumb = el("span", "media media--portrait");
        thumb.append(image(images[0].small, ""));
      } else thumb = emptyTile("span", "media--portrait");
      const meta = el("span", "card__meta");
      meta.append(el("span", "card__title", p.title), el("span", "card__aside", buyable.length ? price : "Sold out"));
      card.append(thumb, meta);
      if (sub) card.append(el("span", "card__sub", sub));

      // Detail row content lives in a <template>, the same as the hand-written products
      const tpl = document.createElement("template");
      const gallery = el("div", `detail__gallery${images.length > 1 ? "" : " detail__gallery--single"}`);
      if (images.length) {
        for (const img of images) {
          const fig = el("figure", "media");
          fig.append(image(img.large, img.altText || p.title));
          gallery.append(fig);
        }
      } else gallery.append(emptyTile("div"));

      const body = el("div", "detail__body");
      if (sub) body.append(el("p", "detail__sub", sub));
      body.append(el("h3", "detail__title", p.title), el("p", "detail__price", price));
      if (p.descriptionHtml) {
        const prose = el("div", "prose");
        prose.append(cleanHtml(p.descriptionHtml));
        if (prose.textContent.trim()) body.append(prose);
      }

      if (!buyable.length) body.append(el("p", "detail__price", "Sold out"));
      else {
        const form = el("form", "buy");
        if (variants.length > 1) {
          const options = el("fieldset", "buy__options");
          options.append(el("legend", null, p.options[0]?.name ?? "Option"));
          for (const v of variants) {
            const label = el("label", "buy__option");
            const input = document.createElement("input");
            input.type = "radio";
            input.name = "variant";
            input.value = v.id;
            input.dataset.price = money(v.price);
            input.disabled = !v.availableForSale;
            if (v === buyable[0]) input.setAttribute("checked", "");
            label.append(input, el("span", null, v.availableForSale ? v.title : `${v.title}, sold out`));
            options.append(label);
          }
          form.append(options);
        } else {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = "variant";
          input.value = buyable[0].id;
          form.append(input);
        }

        const qty = el("div", "qty");
        const id = `qty-${p.handle}`;
        const label = el("label", "qty__label", "Quantity");
        label.htmlFor = id;
        const less = el("button", "qty__step", "−");
        less.type = "button";
        less.dataset.step = "-1";
        less.setAttribute("aria-label", "One less");
        const input = el("input", "qty__input");
        Object.assign(input, { id, name: "quantity", type: "number", inputMode: "numeric" });
        input.setAttribute("min", "1");
        input.setAttribute("max", "99");
        input.setAttribute("value", "1");
        const more = el("button", "qty__step", "+");
        more.type = "button";
        more.dataset.step = "1";
        more.setAttribute("aria-label", "One more");
        qty.append(label, less, input, more);

        const add = el("button", "btn buy__add", "Add to cart");
        add.type = "submit";
        const status = el("p", "buy__status");
        status.setAttribute("role", "status");
        form.append(qty, add, status);
        body.append(form);
      }
      tpl.content.append(gallery, body);
      li.append(card, tpl);
      return li;
    }

    shopify(`{
      products(first: 100, sortKey: CREATED_AT, reverse: true) {
        nodes {
          handle title vendor descriptionHtml availableForSale
          priceRange { minVariantPrice { amount currencyCode } maxVariantPrice { amount currencyCode } }
          collections(first: 10) { nodes { handle } }
          images(first: 6) { nodes { altText small: url(transform: { maxWidth: 800 }) large: url(transform: { maxWidth: 1600 }) } }
          options(first: 1) { name }
          variants(first: 50) { nodes { id title availableForSale price { amount currencyCode } } }
        }
      }
    }`)
      .then(({ products }) => {
        if (!products.nodes.length) return;
        closeDetail();
        pieces = products.nodes.map(productItem);
        grid.replaceChildren(...pieces);
        shop.querySelector('[data-filter][aria-pressed="true"]')?.click();
        count.textContent = pieces.filter((p) => !p.hidden).length;
      })
      .catch((err) => console.warn("Shopify products could not be loaded:", err));

    // --- Cart: one Shopify cart kept across visits, checked out on Shopify ---

    const CART_KEY = "umbria-cart";
    const savedCart = {
      get: () => {
        try {
          return localStorage.getItem(CART_KEY);
        } catch {
          return null;
        }
      },
      set: (id) => {
        try {
          if (id) localStorage.setItem(CART_KEY, id);
          else localStorage.removeItem(CART_KEY);
        } catch {}
      },
    };
    const CART = `id checkoutUrl totalQuantity
      cost { subtotalAmount { amount currencyCode } }
      lines(first: 100) { nodes { id quantity
        cost { totalAmount { amount currencyCode } }
        merchandise { ... on ProductVariant { title product { title } image { altText url(transform: { maxWidth: 240 }) } } } } }`;
    const dialog = shop.querySelector(".cart");
    let cart = null;

    function lineItem(line) {
      const v = line.merchandise;
      const li = el("li", "cart__line");
      li.dataset.line = line.id;
      let thumb;
      if (v.image) {
        thumb = el("span", "media");
        thumb.append(image(v.image.url, ""));
      } else thumb = emptyTile("span");
      const info = el("div", "cart__info");
      info.append(el("p", null, v.product.title));
      if (v.title !== "Default Title") info.append(el("p", null, v.title));
      const qty = el("div", "qty");
      const less = el("button", "qty__step", "−");
      less.type = "button";
      less.dataset.lineStep = "-1";
      less.setAttribute("aria-label", `One less ${v.product.title}`);
      const more = el("button", "qty__step", "+");
      more.type = "button";
      more.dataset.lineStep = "1";
      more.setAttribute("aria-label", `One more ${v.product.title}`);
      const n = el("output", "qty__value", line.quantity);
      n.setAttribute("aria-label", "Quantity");
      const remove = el("button", "text-button", "Remove");
      remove.type = "button";
      remove.dataset.lineRemove = "";
      qty.append(less, n, more, remove);
      info.append(qty);
      li.append(thumb, info, el("p", "cart__price", money(line.cost.totalAmount)));
      return li;
    }

    function renderCart() {
      const lines = cart?.lines.nodes ?? [];
      shop.querySelectorAll("[data-cart-count]").forEach((n) => (n.textContent = cart?.totalQuantity ?? 0));
      dialog.querySelector(".cart__empty").hidden = lines.length > 0;
      dialog.querySelector(".cart__foot").hidden = !lines.length;
      dialog.querySelector(".cart__lines").replaceChildren(...lines.map(lineItem));
      if (!cart) return;
      dialog.querySelector("[data-cart-subtotal]").textContent = money(cart.cost.subtotalAmount);
      dialog.querySelector("[data-cart-checkout]").href = cart.checkoutUrl;
    }

    // Resolves to Shopify's warning (e.g. not enough stock), or "" when there is none
    async function cartMutation(query, variables) {
      const data = await shopify(`mutation ${query.replace("CART", `cart { ${CART} } userErrors { message } warnings { message }`)}`, variables);
      const result = Object.values(data)[0];
      if (result.userErrors?.length) throw new Error(result.userErrors[0].message);
      cart = result.cart;
      savedCart.set(cart?.id);
      renderCart();
      return result.warnings?.[0]?.message ?? "";
    }

    const createCart = (lines) =>
      cartMutation(`($lines: [CartLineInput!]!) { cartCreate(input: { lines: $lines }) { CART } }`, { lines });

    async function addToCart(merchandiseId, quantity) {
      const lines = [{ merchandiseId, quantity }];
      if (!cart) return createCart(lines);
      try {
        return await cartMutation(`($id: ID!, $lines: [CartLineInput!]!) { cartLinesAdd(cartId: $id, lines: $lines) { CART } }`, { id: cart.id, lines });
      } catch {
        // The saved cart may have been checked out or expired: start a new one
        cart = null;
        return createCart(lines);
      }
    }

    const setLine = (id, quantity) =>
      quantity > 0
        ? cartMutation(`($id: ID!, $lines: [CartLineUpdateInput!]!) { cartLinesUpdate(cartId: $id, lines: $lines) { CART } }`, { id: cart.id, lines: [{ id, quantity }] })
        : cartMutation(`($id: ID!, $ids: [ID!]!) { cartLinesRemove(cartId: $id, lineIds: $ids) { CART } }`, { id: cart.id, ids: [id] });

    const savedId = savedCart.get();
    if (savedId) {
      shopify(`query ($id: ID!) { cart(id: $id) { ${CART} } }`, { id: savedId })
        .then((data) => {
          cart = data.cart;
          if (!cart || !cart.totalQuantity) savedCart.set(cart?.id);
          renderCart();
        })
        .catch(() => renderCart());
    } else renderCart();

    const openCart = () => {
      if (!dialog.open) dialog.showModal();
    };

    shop.addEventListener("click", (e) => {
      if (e.target.closest("[data-cart-open]")) return openCart();
      if (e.target.closest("[data-cart-close]") || e.target === dialog) return dialog.close();

      // Quantity steppers in the product detail
      const step = e.target.closest("[data-step]");
      if (step) {
        const input = step.parentElement.querySelector("input");
        input.value = Math.min(99, Math.max(1, (parseInt(input.value, 10) || 1) + Number(step.dataset.step)));
        return;
      }

      // Quantity and remove inside the cart
      const lineBtn = e.target.closest("[data-line-step], [data-line-remove]");
      if (lineBtn && cart) {
        const li = lineBtn.closest("[data-line]");
        const line = cart.lines.nodes.find((l) => l.id === li.dataset.line);
        const quantity = lineBtn.matches("[data-line-remove]") ? 0 : line.quantity + Number(lineBtn.dataset.lineStep);
        const status = dialog.querySelector(".cart__status");
        li.querySelectorAll("button").forEach((b) => (b.disabled = true));
        setLine(line.id, quantity)
          .then((warning) => (status.textContent = warning))
          .catch(() => {
            status.textContent = "Something went wrong, try again.";
            renderCart();
          });
      }
    });

    // Choosing a variant shows its price
    shop.addEventListener("change", (e) => {
      const option = e.target.closest('.buy input[name="variant"]');
      if (option) option.closest(".detail__body").querySelector(".detail__price").textContent = option.dataset.price;
    });

    shop.addEventListener("submit", async (e) => {
      const form = e.target.closest("form.buy");
      if (!form) return;
      e.preventDefault();
      const add = form.querySelector(".buy__add");
      const status = form.querySelector(".buy__status");
      const variant = form.querySelector('[name="variant"]:checked, input[type="hidden"][name="variant"]').value;
      const quantity = Math.min(99, Math.max(1, parseInt(form.elements.quantity.value, 10) || 1));
      add.disabled = true;
      status.textContent = "";
      try {
        const warning = await addToCart(variant, quantity);
        form.elements.quantity.value = 1;
        status.textContent = warning || `Added ${quantity} to your cart.`;
        dialog.querySelector(".cart__status").textContent = warning;
        openCart();
      } catch {
        status.textContent = "Something went wrong, try again.";
      } finally {
        add.disabled = false;
      }
    });

    frame.addEventListener("wordchange", () => dialog.open && dialog.close());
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
})();
