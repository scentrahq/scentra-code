// Pixel avatars drawn the same way the app's Crew view draws them
// (12×12 sprites on a 14-cell tile, 7×7 job badges, fixed retro palette).
(function () {
  "use strict";

  var SPRITES = {
    kingslime: [
      "..a..aa..a..",
      "..aaaaaaaa..",
      "..araaaara..",
      "...khhbbk...",
      "..khbbbbbk..",
      ".khbbbbbbbk.",
      "kbbwkbbwkbbk",
      "kbbkkbbkkbbk",
      "kbpbbbbbbpbk",
      "kbbbbbbbbbbk",
      ".kssssssssk.",
      "..kkkkkkkk..",
    ],
    ghost: [
      "....kkkk....",
      "..kkbbbbkk..",
      ".khhbbbbbbk.",
      ".khbbbbbbbk.",
      "kbbwwbbwwbbk",
      "kbbwkbbwkbbk",
      "kbbbbbbbbbbk",
      "kbpbbbbbbpbk",
      "kbbbbbbbbbbk",
      "kbbbbbbbbbbk",
      "kbbkbbkkbbbk",
      "kk.kkk..kkkk",
    ],
    chick: [
      "....kkkk....",
      "...khhbbk...",
      "..khbbbbbk..",
      "..kbbwkbbk..",
      "..kbbkkbbaa.",
      ".kbbbbbbbkaa",
      "kbbbbbbbbbk.",
      "kbsssbbbbbk.",
      "kbbsssbbbbk.",
      ".kbbbbbbbk..",
      "..kkkkkkk...",
      "...a...a....",
    ],
    mushroom: [
      "....kkkk....",
      "..kkbbbbkk..",
      ".kbwwbbbbbk.",
      "kbwwbbbwwbbk",
      "kbbbbbbwwbbk",
      "kbbwwbbbbbbk",
      ".kkkkkkkkkk.",
      "..kffffffk..",
      "..kfkffkfk..",
      "..kfpffpfk..",
      "..kffffffk..",
      "...kkkkkk...",
    ],
    frog: [
      ".kkk....kkk.",
      "kwwwk..kwwwk",
      "kwkwkkkkwkwk",
      "kbbbbbbbbbbk",
      "khbbbbbbbbbk",
      "kbpbbbbbbpbk",
      "kbkbbbbbbkbk",
      "kbbkkkkkkbbk",
      ".kbbbbbbbbk.",
      ".kbsbbbbsbk.",
      "kbbk....kbbk",
      "kkk......kkk",
    ],
    cat: [
      "............",
      ".k........k.",
      "kbk......kbk",
      "kbbk....kbbk",
      "kbbbkkkkbbbk",
      "khbbbbbbbbbk",
      "kbwkbbbbwkbk",
      "kbkkbbbbkkbk",
      "kbpbbkkbbpbk",
      "kbbbbbbbbbbk",
      ".kbbbbbbbbk.",
      "..kkkkkkkk..",
    ],
    robot: [
      ".....aa.....",
      ".....kk.....",
      ".kkkkkkkkkk.",
      ".khbbbbbbbk.",
      "kkbwwbbwwbkk",
      "kkbwkbbwkbkk",
      ".kbbbbbbbbk.",
      ".kbkakakkbk.",
      ".kbbbbbbbbk.",
      ".kkkkkkkkkk.",
      "..kssssssk..",
      "..kkkkkkkk..",
    ],
    invader: [
      "............",
      "............",
      "..b......b..",
      "...b....b...",
      "..bbbbbbbb..",
      ".bb.bbbb.bb.",
      "bbbbbbbbbbbb",
      "b.bbbbbbbb.b",
      "b.b......b.b",
      "...bb..bb...",
      "............",
      "............",
    ],
    squid: [
      "............",
      "............",
      ".....bb.....",
      "....bbbb....",
      "...bbbbbb...",
      "..bb.bb.bb..",
      "..bbbbbbbb..",
      "...b.bb.b...",
      "..b......b..",
      "...b....b...",
      "............",
      "............",
    ],
    dino: [
      "......kkkkk.",
      ".....khbbbbk",
      ".....kbwkbbk",
      ".....kbbbbbk",
      ".....kbbbkkk",
      "k...kbbbbk..",
      "kk.kbbbbbbk.",
      "kbkbbbbbbk..",
      ".kbbbbbbbk..",
      "..kbbbbbk...",
      "...kbk.kbk..",
      "...kk..kk...",
    ],
    slime: [
      "............",
      ".....kk.....",
      "....khbk....",
      "...khhbbk...",
      "..khbbbbbk..",
      ".khbbbbbbbk.",
      "kbbwkbbwkbbk",
      "kbbkkbbkkbbk",
      "kbpbbbbbbpbk",
      "kbbbbbbbbbbk",
      ".kssssssssk.",
      "..kkkkkkkk..",
    ],
  };

  var BADGES = {
    crown: [".......", "a..a..a", "aa.a.aa", "aaaaaaa", "araaara", "aaaaaaa", "......."],
    hammer: [".kkkkk.", ".kggggk", ".kkkkk.", "...nk..", "...nk..", "...nk..", "...nk.."],
    check: [".......", "......G", ".....GG", "G...GG.", "GG.GG..", ".GGG...", "..G...."],
    page: [".kkkk..", ".kwwkk.", ".kwwwk.", ".kgggk.", ".kwwwk.", ".kgggk.", ".kkkkk."],
    box: [".......", "kkkkkkk", "knnannk", "knnannk", "kkkkkkk", "knnnnnk", "kkkkkkk"],
    twinkle: ["...a...", "...a...", "..aaa..", "aaawaaa", "..aaa..", "...a...", "...a..."],
    lock: ["..kkk..", ".kg.gk.", ".kg.gk.", "kaaaaak", "kaakaak", "kaakaak", "kkkkkkk"],
    bubble: [".......", ".kkkkk.", "kwwwwwk", "kwkwkwk", "kwwwwwk", ".kkwkk.", "..kk..."],
    chart: [".....i.", "...a.i.", "...a.i.", ".r.a.i.", ".r.a.i.", ".r.a.i.", "kkkkkkk"],
    gem: [".......", ".iiiii.", "iwiiiii", "iiiiiii", ".iiiii.", "..iii..", "...i..."],
  };

  var PALETTES = {
    blue: ["#29adff", "#a8e1ff", "#1c6fb3", "#13233f"],
    white: ["#f4f1ff", "#ffffff", "#b9b3d1", "#1f1d33"],
    yellow: ["#ffe34d", "#fff5ad", "#c9a400", "#352d08"],
    red: ["#ff4f6d", "#ffa3b3", "#b8203f", "#3a0f18"],
    green: ["#3ee06b", "#a6f5b4", "#14904a", "#0f2a1b"],
    pink: ["#ff77a8", "#ffc6db", "#c2416f", "#3a1427"],
    steel: ["#9aa7c7", "#dbe2f3", "#5d6a8c", "#171b29"],
    teal: ["#2ee6c6", "#a3f7e9", "#139c86", "#0b2e29"],
    violet: ["#a78bfa", "#d8ccff", "#6a4fd1", "#211a3d"],
    lime: ["#b8f04a", "#e3fcae", "#6f9e12", "#1e2a08"],
    gold: ["#ffd23f", "#fff0b0", "#c08b00", "#33280a"],
  };

  var FIXED = {
    k: "#1a1c2c",
    w: "#ffffff",
    p: "#ff77a8",
    a: "#ffd23f",
    r: "#ff004d",
    g: "#c2c3c7",
    f: "#fff1e8",
    i: "#29adff",
    n: "#ab5236",
    G: "#00e436",
  };
  var NS = "http://www.w3.org/2000/svg";

  function draw(rows, palette, size) {
    var pal = PALETTES[palette];
    var own = { b: pal[0], h: pal[1], s: pal[2] };
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + size + " " + size);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("aria-hidden", "true");
    for (var y = 0; y < rows.length; y++) {
      for (var x = 0; x < rows[y].length; x++) {
        var code = rows[y][x];
        if (code === ".") continue;
        var fill = own[code] || FIXED[code];
        if (!fill) continue;
        var r = document.createElementNS(NS, "rect");
        r.setAttribute("x", x + 1);
        r.setAttribute("y", y + 1);
        r.setAttribute("width", 1);
        r.setAttribute("height", 1);
        r.setAttribute("fill", fill);
        svg.appendChild(r);
      }
    }
    return svg;
  }

  document.querySelectorAll("[data-ava]").forEach(function (el) {
    var parts = el.getAttribute("data-ava").split(" ");
    var sprite = parts[0],
      palette = parts[1],
      badge = parts[2];
    if (!SPRITES[sprite] || !PALETTES[palette]) return;
    el.classList.add("ava");
    el.style.backgroundColor = PALETTES[palette][3];
    el.appendChild(draw(SPRITES[sprite], palette, 14));
    if (badge && BADGES[badge] && !el.classList.contains("sm")) {
      var b = document.createElement("span");
      b.className = "ava-badge";
      b.appendChild(draw(BADGES[badge], palette, 9));
      el.appendChild(b);
    }
  });

  // Copy buttons
  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy");
      var label = btn.querySelector("span");
      function done() {
        btn.setAttribute("data-copied", "");
        if (label) label.textContent = "Copied";
        setTimeout(function () {
          btn.removeAttribute("data-copied");
          if (label) label.textContent = "Copy";
        }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {});
      } else {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          done();
        } catch (e) {
          /* ignore */
        }
        document.body.removeChild(ta);
      }
    });
  });

  // Header hairline once the page scrolls
  var head = document.querySelector(".site-head");
  if (head) {
    var onScroll = function () {
      if (window.scrollY > 8) head.setAttribute("data-scrolled", "");
      else head.removeAttribute("data-scrolled");
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
})();
