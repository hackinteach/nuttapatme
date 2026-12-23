import { motion } from "framer-motion";
import type { ReactNode } from "react";

type Props = {
  tag: string;
  title: string;
  blurb: string;
  status: "live" | "planned" | "paused";
  children?: ReactNode;
};

const statusStyles: Record<Props["status"], string> = {
  live: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30",
  planned: "bg-amber-400/15 text-amber-300 border-amber-400/30",
  paused: "bg-white/5 text-white/50 border-white/10",
};

export function ExperimentCard({ tag, title, blurb, status, children }: Props) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6 }}
      className="grid gap-5"
    >
      <header className="grid gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
            {tag}
          </span>
          <span
            className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${statusStyles[status]}`}
          >
            {status}
          </span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight gradient-text">
          {title}
        </h2>
        <p className="text-white/65 max-w-2xl leading-relaxed">{blurb}</p>
      </header>
      {children && <div className="mt-2">{children}</div>}
    </motion.section>
  );
}
