"use client";

import { geoDistance, geoGraticule10, geoNaturalEarth1, geoOrthographic, geoPath } from "d3-geo";
import type { GeoPermissibleObjects } from "d3-geo";
import { select } from "d3-selection";
import { useEffect } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { Feature, FeatureCollection } from "geojson";
import styles from "./landing.module.css";

/**
 * Behaviour of the Mboka site design's homepage (its landing.js), applied to
 * the server-rendered markup: hero scene rotation, the hero globe, the
 * coverage map, comparison tabs, scroll reveal and the sticky mobile CTA.
 * The rate calculator is its own component (RateCalculator).
 */

const WORLD_ATLAS_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json";
const FLAG = (iso: string) => `/design/assets/flags/w40/${iso}.webp`;
const SCENE_MS = 4500;

let atlas: Promise<Feature[]> | null = null;
function loadCountries(): Promise<Feature[]> {
  atlas ??= fetch(WORLD_ATLAS_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`world-atlas ${r.status}`);
      return r.json() as Promise<Topology<{ countries: GeometryCollection }>>;
    })
    .then((t) => (feature(t, t.objects.countries) as FeatureCollection).features)
    .catch((e) => {
      atlas = null;
      throw e;
    });
  return atlas;
}

// ---------------------------------------------------------------- hero globe
const GLOBE_HIGHLIGHT = new Set(["840", "484", "170", "076", "032", "826", "276", "250", "380", "724", "528", "056", "620", "040", "792", "818", "566", "404", "710", "784", "356", "156", "702", "392", "036"]);
const GLOBE_PINS: { iso: string; c: [number, number]; dx?: number }[] = [
  { iso: "us", c: [-74, 40.7] }, { iso: "mx", c: [-99.1, 19.4] }, { iso: "co", c: [-74, 4.7] }, { iso: "br", c: [-46.6, -23.5] }, { iso: "ar", c: [-58.4, -34.6] },
  { iso: "gb", c: [-0.1, 51.5], dx: -12 }, { iso: "eu", c: [12.5, 41.9] }, { iso: "tr", c: [29, 41] }, { iso: "eg", c: [31.2, 30] },
  { iso: "ng", c: [3.4, 6.5] }, { iso: "ke", c: [36.8, -1.3] }, { iso: "za", c: [28, -26.2] }, { iso: "ae", c: [55.3, 25.2] },
  { iso: "in", c: [72.9, 19.1] }, { iso: "cn", c: [114, 22.5] }, { iso: "sg", c: [103.8, 1.35] }, { iso: "jp", c: [139.7, 35.7] }, { iso: "au", c: [151.2, -33.9] },
];

function drawGlobe(node: HTMLElement, world: Feature[], reduced: boolean): () => void {
  node.innerHTML = "";
  const svg = select(node).append("svg").attr("viewBox", "0 0 400 400").attr("width", "100%").attr("height", "100%").style("overflow", "visible");
  const defs = svg.append("defs");
  const ocean = defs.append("radialGradient").attr("id", "mbk-ocean").attr("cx", "35%").attr("cy", "30%").attr("r", "75%");
  ocean.append("stop").attr("offset", "0%").style("stop-color", "var(--landing-art-globe-ocean-hi)");
  ocean.append("stop").attr("offset", "60%").style("stop-color", "var(--brand-indigo)");
  ocean.append("stop").attr("offset", "100%").style("stop-color", "var(--landing-art-globe-ocean-lo)");
  const shine = defs.append("radialGradient").attr("id", "mbk-shine").attr("cx", "32%").attr("cy", "26%").attr("r", "60%");
  shine.append("stop").attr("offset", "0%").style("stop-color", "var(--brand-white)").attr("stop-opacity", 0.28);
  shine.append("stop").attr("offset", "100%").style("stop-color", "var(--brand-white)").attr("stop-opacity", 0);

  const proj = geoOrthographic().scale(190).translate([200, 200]).clipAngle(90).precision(0.5);
  const path = geoPath(proj);
  const sphere = svg.append("path").datum({ type: "Sphere" } as GeoPermissibleObjects).attr("fill", "url(#mbk-ocean)");
  const grat = svg.append("path").datum(geoGraticule10()).attr("fill", "none").style("stroke", "var(--brand-white)").attr("stroke-opacity", 0.1).attr("stroke-width", 0.6);
  const land = svg
    .append("g")
    .selectAll("path")
    .data(world)
    .enter()
    .append("path")
    .style("fill", (d) => (GLOBE_HIGHLIGHT.has(String(d.id)) ? "var(--brand-marigold)" : "var(--landing-art-globe-land)"))
    .attr("fill-opacity", (d) => (GLOBE_HIGHLIGHT.has(String(d.id)) ? 1 : 0.9))
    .style("stroke", "var(--brand-indigo)")
    .attr("stroke-width", 0.4)
    .attr("stroke-opacity", 0.6);
  svg.append("circle").attr("cx", 200).attr("cy", 200).attr("r", 190).attr("fill", "url(#mbk-shine)").style("pointer-events", "none");

  const pg = svg.append("g");
  const pins = GLOBE_PINS.map((p) => {
    const el = pg.append("g").style("transition", "opacity .35s");
    const ring = el.append("circle").attr("r", 6).attr("fill", "none").style("stroke", "var(--brand-mint)").attr("stroke-width", 2);
    ring.append("animate").attr("attributeName", "r").attr("values", "5;20").attr("dur", "1.6s").attr("repeatCount", "indefinite");
    ring.append("animate").attr("attributeName", "stroke-opacity").attr("values", "0.9;0").attr("dur", "1.6s").attr("repeatCount", "indefinite");
    el.append("circle").attr("r", 4).style("fill", "var(--brand-mint)").style("stroke", "var(--brand-white)").attr("stroke-width", 1.5);
    const tag = el.append("g").attr("transform", `translate(${-14 + (p.dx ?? 0)},-32)`);
    tag.append("rect").attr("width", 28).attr("height", 20).attr("rx", 5).style("fill", "var(--brand-white)").attr("class", styles.globeTag);
    tag.append("image").attr("href", FLAG(p.iso)).attr("x", 3).attr("y", 3).attr("width", 22).attr("height", 14).attr("preserveAspectRatio", "xMidYMid slice");
    tag.append("path").attr("d", "M10 20 L14 24 L18 20 Z").style("fill", "var(--brand-white)");
    return { c: p.c, el };
  });

  let raf = 0;
  const t0 = performance.now();
  const frame = (now: number) => {
    const lam = 78 - ((now - t0) / 1000) * 30;
    const phi = -14;
    proj.rotate([lam, phi]);
    sphere.attr("d", path);
    grat.attr("d", path);
    land.attr("d", (d) => path(d) ?? "");
    const center: [number, number] = [-lam, -phi];
    for (const p of pins) {
      const xy = proj(p.c);
      if (!xy) continue;
      p.el.attr("transform", `translate(${xy[0]},${xy[1]})`).style("opacity", geoDistance(p.c, center) < 1.35 ? 1 : 0);
    }
    if (!reduced) raf = requestAnimationFrame(frame);
  };
  frame(t0);
  return () => cancelAnimationFrame(raf);
}

// ---------------------------------------------------------------- coverage map
const BOTH = ["404", "566", "710", "834", "800", "646", "894", "454", "072", "180", "204", "854", "384", "466", "686", "768", "120", "148", "178", "266"];
const ACCT_PAY = ["404", "566", "710", "834", "204", "854", "384", "466", "686", "768", "120", "148", "178", "266"];
const ACCT_ONLY = ["288", "840", "826", "124", "784", "036", "554", "392", "156", "344", "376", "484", "752", "756", "578", "208", "702", "410", "764", "348", "616", "642", "203", "040", "056", "196", "276", "233", "724", "246", "250", "300", "372", "380", "428", "440", "442", "470", "528", "620", "703", "705", "191"];

function drawCoverage(node: HTMLElement, countries: Feature[]) {
  node.innerHTML = "";
  const all = countries.filter((f) => String(f.id) !== "010");
  const W = 960;
  const H = 470;
  const proj = geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: "FeatureCollection", features: all });
  const path = geoPath(proj);
  const svg = select(node).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%").attr("height", "100%").attr("aria-hidden", "true");
  svg
    .append("g")
    .selectAll("path")
    .data(all)
    .enter()
    .append("path")
    .attr("d", (d) => path(d) ?? "")
    .style("fill", (f) => {
      const id = String(f.id);
      if (ACCT_ONLY.includes(id)) return "var(--brand-marigold)";
      if (ACCT_PAY.includes(id)) return "var(--brand-mint)";
      if (BOTH.includes(id)) return "var(--indigo)";
      return "var(--border)";
    })
    .style("stroke", "var(--bg)")
    .style("stroke-width", 0.5);
}

// ---------------------------------------------------------------- component
export function LandingBehaviour() {
  useEffect(() => {
    const cleanups: (() => void)[] = [];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Hero: 4 scenes, 4.5s each, loop. The globe mounts when its scene shows.
    let stopGlobe: (() => void) | null = null;
    const mountGlobe = () => {
      const node = document.getElementById("hero-globe");
      if (!node || stopGlobe) return;
      stopGlobe = () => {};
      loadCountries()
        .then((world) => {
          stopGlobe = drawGlobe(node, world, reduced);
        })
        .catch(() => {
          stopGlobe = null;
        });
    };
    if (!reduced) {
      const scenes = document.querySelectorAll<HTMLElement>("[data-hero-scene]");
      let cur = 0;
      const id = window.setInterval(() => {
        cur = (cur + 1) % 4;
        scenes.forEach((el) => {
          el.hidden = Number(el.dataset.heroScene) !== cur;
        });
        if (cur === 1) mountGlobe();
      }, SCENE_MS);
      cleanups.push(() => window.clearInterval(id));
    }
    cleanups.push(() => stopGlobe?.());

    // Coverage map (Natural Earth 110m). Stays empty if the atlas can't load.
    const map = document.getElementById("coverage-map");
    if (map) loadCountries().then((c) => drawCoverage(map, c)).catch(() => {});

    // Scroll reveal: [data-reveal] fades up 36px over .8s.
    if ("IntersectionObserver" in window && !reduced) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            const el = e.target as HTMLElement;
            el.style.opacity = "1";
            el.style.transform = "none";
            io.unobserve(el);
          }
        },
        { threshold: 0.12 },
      );
      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        if (el.getBoundingClientRect().top < window.innerHeight) return;
        el.style.opacity = "0";
        el.style.transform = "translateY(36px)";
        el.style.transition = "opacity .8s cubic-bezier(.2,.8,.2,1), transform .8s cubic-bezier(.2,.8,.2,1)";
        io.observe(el);
      });
      cleanups.push(() => io.disconnect());
    }

    // Comparison tabs.
    const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>("#compare [role=tab]"));
    const onTab = (t: HTMLButtonElement) => () => {
      for (const x of tabs) {
        const on = x === t;
        x.setAttribute("aria-selected", String(on));
        const panel = document.getElementById(x.getAttribute("aria-controls") ?? "");
        if (panel) panel.hidden = !on;
      }
    };
    for (const t of tabs) {
      const h = onTab(t);
      t.addEventListener("click", h);
      cleanups.push(() => t.removeEventListener("click", h));
    }

    // Sticky mobile CTA once the hero scrolls away.
    const bar = document.getElementById("mobile-cta");
    const hero = document.getElementById("hero");
    if (bar && hero && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => {
        const show = !es[0].isIntersecting;
        bar.setAttribute("data-show", show ? "1" : "0");
        bar.setAttribute("aria-hidden", String(!show));
      });
      io.observe(hero);
      cleanups.push(() => io.disconnect());
    }

    return () => cleanups.forEach((c) => c());
  }, []);

  return null;
}
