import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { Footer } from "./components/Footer";
import { CookieBanner } from "./components/CookieBanner";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { ExperimentCard } from "./components/experiments/ExperimentCard";
import { ClusterDiagram } from "./components/experiments/ClusterDiagram";

export function ExperimentsPage() {
  return (
    <>
      {/* Minimal navbar — just logo + back link, no distracting menu */}
      <nav className="fixed top-0 inset-x-0 z-50 border-b border-white/5 bg-black/40 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2 group">
            <span className="relative inline-flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--color-accent)] opacity-75 pulse-ring" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-[var(--color-accent)]" />
            </span>
            <span className="font-mono text-sm tracking-tight text-white/90 group-hover:text-white">
              nuttapatk<span className="text-[var(--color-accent-2)]">.dev</span>
            </span>
          </a>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-white/60 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            Portfolio
          </a>
        </div>
      </nav>

      <main className="pt-28 pb-20">
        {/* Intro */}
        <div className="relative max-w-5xl mx-auto px-6">
          <div className="absolute inset-0 grid-bg pointer-events-none opacity-60" />
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="relative grid gap-5 mb-16 sm:mb-20"
          >
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--color-accent-2)]">
              Experiments
            </span>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.05] gradient-text max-w-3xl">
              Tech demos & visual explorations.
            </h1>
            <p className="text-white/70 max-w-2xl text-lg leading-relaxed">
              A playground for the ideas that don't fit on the main site — animated systems
              diagrams, experiments with emerging runtimes, and other side-quests.
              Each one is small, scoped, and reversible.
            </p>
          </motion.div>

          {/* Experiments list */}
          <div className="grid gap-20">
            <ExperimentCard
              tag="01 · Kubernetes · SVG + Framer Motion"
              title="Cluster architecture, animated"
              blurb="A live diagram of a 3-node Kubernetes cluster. On a loop: a request flows user → ingress → service → pod, the control plane schedules workload onto a node, and a pod crashes and gets rescheduled. Built with SVG + Framer Motion; pauses when offscreen."
              status="live"
            >
              <ClusterDiagram />
            </ExperimentCard>

            <ExperimentCard
              tag="02 · Blood lang · WebAssembly"
              title="Hello Vercel from pre-alpha Blood"
              blurb="Can you ship a page compiled from Blood lang (pre-alpha, WASM target) to a Vercel static deploy? Scoped tiny — one WASM module, one DOM mount point, nothing more. Writing up what works and what doesn't."
              status="planned"
            />

            <ExperimentCard
              tag="03 · observability · d3"
              title="SLO burn-rate dashboard"
              blurb="A compact SLO dashboard: error budget remaining, burn rate over 1h / 6h / 24h windows, and the alert that would fire. Based on the Google SRE Workbook's multi-window burn-rate approach."
              status="planned"
            />
          </div>

          {/* Footer note */}
          <motion.p
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="mt-24 text-sm text-white/40 font-mono max-w-2xl leading-relaxed"
          >
            Each experiment lives in its own component under{" "}
            <code className="text-white/60">src/components/experiments/</code>.
            Source is on{" "}
            <a
              href="https://github.com/hackinteach/nuttapatme"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--color-accent-2)] hover:underline"
            >
              GitHub
            </a>
            .
          </motion.p>
        </div>
      </main>
      <Footer />
      <CookieBanner />
      <SpeedInsights />
    </>
  );
}
