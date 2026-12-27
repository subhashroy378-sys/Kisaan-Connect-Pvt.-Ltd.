export function startMotion() {
  window.addEventListener("scroll", () => {
    const nav = document.getElementById("navbar");
    window.scrollY > 60
      ? nav.classList.add("scrolled")
      : nav.classList.remove("scrolled");
    const st = document.getElementById("scrollTop");
    window.scrollY > 400
      ? st.classList.add("show")
      : st.classList.remove("show");
  });

  const revealObs = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) e.target.classList.add("visible");
      }),
    { threshold: 0.1 },
  );
  document.querySelectorAll(".reveal").forEach((el) => revealObs.observe(el));

  const cntObs = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting || e.target.dataset.counted) return;
        e.target.dataset.counted = 1;
        const target = +e.target.dataset.target,
          dur = 1800,
          step = (target / dur) * 16;
        let cur = 0;
        const iv = setInterval(() => {
          cur = Math.min(cur + step, target);
          e.target.textContent = Math.floor(cur).toLocaleString() + "";
          if (cur >= target) clearInterval(iv);
        }, 16);
      }),
    { threshold: 0.5 },
  );
  document
    .querySelectorAll("[data-target]")
    .forEach((el) => cntObs.observe(el));
  (function () {
    const leaves = ["🌿", "🍃", "🌱", "🍂", "🌾", "🍀"];
    const wrap = document.getElementById("floatingLeaves");
    for (let i = 0; i < 18; i++) {
      const l = document.createElement("div");
      l.className = "leaf";
      l.textContent = leaves[Math.floor(Math.random() * leaves.length)];
      l.style.cssText = `left:${Math.random() * 100}%;animation-duration:${8 + Math.random() * 14}s;animation-delay:${Math.random() * 10}s;font-size:${1 + Math.random() * 1.5}rem;`;
      wrap.appendChild(l);
    }
  })();

  document.querySelectorAll(".nav-links a").forEach((a) =>
    a.addEventListener("click", function () {
      document
        .querySelectorAll(".nav-links a")
        .forEach((l) => l.classList.remove("active"));
      this.classList.add("active");
    }),
  );
  setTimeout(
    () => document.getElementById("loader").classList.add("hidden"),
    2200,
  );
}
