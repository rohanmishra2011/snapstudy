// SnapStudy scroll scene: "How a page becomes a pack".
// Built on the shared stage (js/vendor/stage.js, GSAP + ScrollTrigger). The four colour fields stay
// side by side on navy while the page holds still; scrolling fills each column from the bottom in turn, and
// each field's card performs its step: the photo straightens, the lines are read, the flashcard turns
// over, the checks tick and the wrong fact is struck out.
// Phones, reduced motion and a failed CDN all get the finished composition (the four fields stacked).

window.Scenes = window.Scenes || {};
// The four fields need the full desktop width to sit side by side; narrower screens get the
// finished composition, revealed by js/motion.js.
Scenes.how = (root, opts = {}) => matchMedia('(max-width: 1100px)').matches ? null : Stage.scene(root, {
  hold: opts.hold ?? 2.4,
  scrub: 0.6,
  phone: 'rest',
  beats: 4,
  build(tl, { q }) {
    const fills = q('.how-fill');
    const cards = q('.how-card');
    const clauses = q('.how-clause');
    const photo = root.querySelector('.hw-photo img');
    const lines = q('.f-yellow .how-card p');
    const flash = root.querySelector('.f-teal .how-card');
    const answer = root.querySelector('.f-teal .hw-line');
    const checks = q('.hw-check');
    const strike = root.querySelector('.hw-check.no');
    const INK = '#13203f', PALE = '#c9d1e3';

    // starting state, applied at once (gsap.set inside the scene is undone if the scene is torn down):
    // only the first field is filled; the others wait as navy columns showing what comes next
    gsap.set(fills.slice(1), { scaleY: 0, transformOrigin: '50% 100%' });
    gsap.set(clauses.slice(1), { color: PALE });
    gsap.set(cards.slice(1), { y: 80, autoAlpha: 0 });
    gsap.set(photo, { rotate: -14, scale: 1.45 });
    gsap.set(lines, { autoAlpha: 0, x: -14 });
    gsap.set(answer, { autoAlpha: 0, y: 8 });
    gsap.set(checks, { autoAlpha: 0, x: -12 });
    gsap.set(strike, { '--strike': 0 });

    const fill = (i, at) => tl
      .to(fills[i], { scaleY: 1, duration: 0.16, ease: 'power2.inOut' }, at)
      .to(clauses[i], { color: INK, duration: 0.08 }, at + 0.06)
      .to(cards[i], { y: 0, autoAlpha: 1, duration: 0.12, ease: 'power3.out' }, at + 0.08);

    // snap: the tilted photo straightens and settles
    tl.to(photo, { rotate: 0, scale: 1.05, duration: 0.2, ease: 'power2.out' }, 0.02);

    // read: the yellow column fills, the card rises, its lines come in one by one
    fill(1, 0.18);
    tl.to(lines, { autoAlpha: 1, x: 0, duration: 0.06, stagger: 0.035, ease: 'power2.out' }, 0.3);

    // write: the teal column fills, the flashcard arrives question-up and turns over to its answer
    fill(2, 0.44);
    tl.to(flash, { rotateY: 90, duration: 0.06, ease: 'power1.in' }, 0.6)
      .set(answer, { autoAlpha: 1, y: 0 }, 0.66)
      .to(flash, { rotateY: 0, duration: 0.06, ease: 'power1.out' }, 0.66);

    // check: the last column fills, the verdicts tick in, the invented fact is struck out
    fill(3, 0.72);
    tl.to(checks, { autoAlpha: 1, x: 0, duration: 0.05, stagger: 0.04, ease: 'power2.out' }, 0.84)
      .to(strike, { '--strike': 1, duration: 0.06, ease: 'power2.inOut' }, 0.95);
  },
});

// start the page's scenes (weighted wheel scrolling first, so the scene scrubs with it)
if (window.Stage) { Stage.smooth(); Stage.init(); }
