import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";

// Animated Kubernetes cluster architecture diagram.
// Composes an SVG scene: control plane at top, 3 worker nodes with pods,
// a service + ingress on the right, and a user sending requests. On a
// loop, the diagram walks through: request flow, pod scheduling, pod
// crash + reschedule. Pauses when offscreen so it doesn't eat CPU on a
// tab the visitor has scrolled past.

const V_WIDTH = 900;
const V_HEIGHT = 520;
const NODE_COUNT = 3;
const PODS_PER_NODE = 4;

type Pod = {
  id: string;
  nodeIdx: number;
  slot: number;
  state: "healthy" | "spawning" | "crashing";
};

// Deterministic initial pod layout — same 12 pods every mount.
function initialPods(): Pod[] {
  const out: Pod[] = [];
  for (let n = 0; n < NODE_COUNT; n++) {
    for (let s = 0; s < PODS_PER_NODE; s++) {
      out.push({ id: `p-${n}-${s}`, nodeIdx: n, slot: s, state: "healthy" });
    }
  }
  return out;
}

function nodeX(i: number) {
  // 3 nodes equally spaced across viewBox center column
  const nodeW = 220;
  const gap = 40;
  const totalW = NODE_COUNT * nodeW + (NODE_COUNT - 1) * gap;
  const startX = (V_WIDTH - totalW) / 2;
  return startX + i * (nodeW + gap);
}
const NODE_Y = 230;
const NODE_W = 220;
const NODE_H = 140;

function podXY(pod: Pod) {
  const x = nodeX(pod.nodeIdx) + 22 + (pod.slot % 2) * 92;
  const y = NODE_Y + 56 + Math.floor(pod.slot / 2) * 48;
  return { x, y };
}

const CP_X = V_WIDTH / 2 - 190;
const CP_Y = 40;
const CP_W = 380;
const CP_H = 110;

const INGRESS_X = V_WIDTH - 140;
const INGRESS_Y = NODE_Y + 180;
const SERVICE_X = V_WIDTH / 2 - 60;
const SERVICE_Y = NODE_Y + 180;
const USER_X = V_WIDTH - 50;
const USER_Y = NODE_Y + 230;

export function ClusterDiagram() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [pods, setPods] = useState<Pod[]>(initialPods);
  const [requestKey, setRequestKey] = useState(0);
  const [requestTargetNode, setRequestTargetNode] = useState(0);
  const [scheduleKey, setScheduleKey] = useState(0);
  const [scheduleNode, setScheduleNode] = useState(0);

  // Cycle: request flow → schedule pulse → pod crash → respawn
  useEffect(() => {
    if (!inView) return;
    let cancelled = false;

    async function wait(ms: number) {
      await new Promise<void>((r) => {
        const id = setTimeout(r, ms);
        // Allow cancel to stop the chain
        if (cancelled) clearTimeout(id);
      });
    }

    async function loop() {
      while (!cancelled) {
        // 1. Request flow
        const target = Math.floor(Math.random() * NODE_COUNT);
        setRequestTargetNode(target);
        setRequestKey((k) => k + 1);
        await wait(2200);
        if (cancelled) return;

        // 2. Scheduling pulse
        const sched = Math.floor(Math.random() * NODE_COUNT);
        setScheduleNode(sched);
        setScheduleKey((k) => k + 1);
        await wait(1800);
        if (cancelled) return;

        // 3. Pod crash + respawn on another node
        setPods((prev) => {
          const alive = prev.filter((p) => p.state !== "crashing");
          if (alive.length === 0) return prev;
          const idx = Math.floor(Math.random() * alive.length);
          const victim = alive[idx];
          return prev.map((p) =>
            p.id === victim.id ? { ...p, state: "crashing" } : p,
          );
        });
        await wait(1600);
        if (cancelled) return;

        // Replace crashed pod with a new one on a (possibly different) node
        setPods((prev) => {
          const crashed = prev.find((p) => p.state === "crashing");
          if (!crashed) return prev;
          // Find an empty slot: try the same node first
          const occupiedSlots = new Set(
            prev.filter((p) => p.state !== "crashing" && p.nodeIdx === crashed.nodeIdx).map((p) => p.slot),
          );
          let freeSlot = -1;
          for (let s = 0; s < PODS_PER_NODE; s++) {
            if (!occupiedSlots.has(s)) { freeSlot = s; break; }
          }
          const newNode = freeSlot >= 0 ? crashed.nodeIdx : (crashed.nodeIdx + 1) % NODE_COUNT;
          const newSlot = freeSlot >= 0 ? freeSlot : crashed.slot;
          return prev
            .filter((p) => p.id !== crashed.id)
            .concat({
              id: `p-${newNode}-${newSlot}-${Date.now()}`,
              nodeIdx: newNode,
              slot: newSlot,
              state: "spawning",
            });
        });
        await wait(900);
        if (cancelled) return;

        // Settle spawning pods to healthy
        setPods((prev) =>
          prev.map((p) => (p.state === "spawning" ? { ...p, state: "healthy" } : p)),
        );
        await wait(600);
      }
    }

    loop();
    return () => {
      cancelled = true;
    };
  }, [inView]);

  return (
    <div ref={ref} className="w-full overflow-hidden rounded-2xl glass p-4 sm:p-6">
      <svg
        viewBox={`0 0 ${V_WIDTH} ${V_HEIGHT}`}
        className="w-full h-auto"
        role="img"
        aria-label="Animated Kubernetes cluster diagram showing control plane, worker nodes, pods, services, and request flow"
      >
        <defs>
          <linearGradient id="cpGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7c5cff" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.10" />
          </linearGradient>
          <linearGradient id="nodeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="requestGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
            <stop offset="50%" stopColor="#22d3ee" stopOpacity="1" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </linearGradient>
          <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Control plane */}
        <g>
          <rect x={CP_X} y={CP_Y} width={CP_W} height={CP_H} rx="12" fill="url(#cpGrad)" stroke="rgba(124,92,255,0.35)" strokeWidth="1" />
          <text x={CP_X + 16} y={CP_Y + 22} fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fill="#8a8aa3" letterSpacing="2">CONTROL PLANE</text>
          {/* Four internal components */}
          {["api-server", "etcd", "scheduler", "ctl-mgr"].map((label, i) => (
            <g key={label} transform={`translate(${CP_X + 24 + i * 85}, ${CP_Y + 42})`}>
              <rect width="76" height="52" rx="8" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <circle cx="38" cy="22" r="7" fill="rgba(124,92,255,0.4)">
                <animate attributeName="r" values="7;8.5;7" dur="2.5s" repeatCount="indefinite" begin={`${i * 0.4}s`} />
              </circle>
              <text x="38" y="44" fontSize="10" textAnchor="middle" fontFamily="JetBrains Mono Variable, monospace" fill="#c7c7d6">{label}</text>
            </g>
          ))}
        </g>

        {/* Connections from control plane to each node */}
        {Array.from({ length: NODE_COUNT }).map((_, i) => {
          const x1 = CP_X + CP_W / 2;
          const y1 = CP_Y + CP_H;
          const x2 = nodeX(i) + NODE_W / 2;
          const y2 = NODE_Y;
          return (
            <line
              key={`cp-line-${i}`}
              x1={x1} y1={y1} x2={x2} y2={y2}
              stroke="rgba(124,92,255,0.18)"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
          );
        })}

        {/* Scheduling pulse: travels from control plane to one node */}
        <AnimatePresence>
          <motion.circle
            key={`sched-${scheduleKey}`}
            r="4"
            fill="#7c5cff"
            filter="url(#glow)"
            initial={{ cx: CP_X + CP_W / 2, cy: CP_Y + CP_H, opacity: 0 }}
            animate={{
              cx: nodeX(scheduleNode) + NODE_W / 2,
              cy: NODE_Y + 20,
              opacity: [0, 1, 1, 0],
            }}
            transition={{ duration: 1.2, ease: "easeInOut", times: [0, 0.1, 0.9, 1] }}
          />
        </AnimatePresence>

        {/* Nodes */}
        {Array.from({ length: NODE_COUNT }).map((_, i) => (
          <g key={`node-${i}`}>
            <rect
              x={nodeX(i)}
              y={NODE_Y}
              width={NODE_W}
              height={NODE_H}
              rx="12"
              fill="url(#nodeGrad)"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
            <text x={nodeX(i) + 16} y={NODE_Y + 22} fontSize="11" fontFamily="JetBrains Mono Variable, monospace" fill="#8a8aa3" letterSpacing="1.5">
              NODE · worker-{i + 1}
            </text>
            <text x={nodeX(i) + NODE_W - 16} y={NODE_Y + 22} fontSize="10" textAnchor="end" fontFamily="JetBrains Mono Variable, monospace" fill="#22d3ee">
              Ready
            </text>
          </g>
        ))}

        {/* Pods */}
        <AnimatePresence>
          {pods.map((pod) => {
            const { x, y } = podXY(pod);
            const fill =
              pod.state === "crashing" ? "#ef4444" :
              pod.state === "spawning" ? "#22d3ee" :
              "rgba(124,92,255,0.65)";
            return (
              <motion.g
                key={pod.id}
                initial={pod.state === "spawning" ? { scale: 0, opacity: 0 } : { scale: 1, opacity: 1 }}
                animate={
                  pod.state === "crashing"
                    ? { scale: [1, 1.2, 0], opacity: [1, 1, 0] }
                    : { scale: 1, opacity: 1 }
                }
                exit={{ scale: 0, opacity: 0 }}
                transition={{ duration: pod.state === "crashing" ? 1.4 : 0.5, ease: "easeOut" }}
                style={{ transformOrigin: `${x + 36}px ${y + 16}px`, transformBox: "fill-box" }}
              >
                <rect x={x} y={y} width="72" height="32" rx="6" fill={fill} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                <text x={x + 36} y={y + 20} fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono Variable, monospace" fill="#0a0a0f">
                  pod
                </text>
                {pod.state === "healthy" && (
                  <circle cx={x + 64} cy={y + 8} r="3" fill="#22d3ee">
                    <animate attributeName="opacity" values="0.3;1;0.3" dur="2s" repeatCount="indefinite" />
                  </circle>
                )}
              </motion.g>
            );
          })}
        </AnimatePresence>

        {/* Ingress → Service → Node path */}
        <g>
          {/* User */}
          <circle cx={USER_X} cy={USER_Y} r="14" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
          <text x={USER_X} y={USER_Y + 4} fontSize="12" textAnchor="middle" fontFamily="JetBrains Mono Variable, monospace" fill="#c7c7d6">U</text>
          <text x={USER_X} y={USER_Y + 32} fontSize="9" textAnchor="middle" fontFamily="JetBrains Mono Variable, monospace" fill="#8a8aa3">user</text>

          {/* Ingress */}
          <rect x={INGRESS_X - 55} y={INGRESS_Y - 18} width="90" height="36" rx="8" fill="rgba(34,211,238,0.08)" stroke="rgba(34,211,238,0.35)" strokeWidth="1" />
          <text x={INGRESS_X - 10} y={INGRESS_Y + 4} fontSize="10" textAnchor="middle" fontFamily="JetBrains Mono Variable, monospace" fill="#22d3ee">INGRESS</text>

          {/* Service */}
          <rect x={SERVICE_X - 50} y={SERVICE_Y - 18} width="100" height="36" rx="8" fill="rgba(124,92,255,0.08)" stroke="rgba(124,92,255,0.35)" strokeWidth="1" />
          <text x={SERVICE_X} y={SERVICE_Y + 4} fontSize="10" textAnchor="middle" fontFamily="JetBrains Mono Variable, monospace" fill="#c7b8ff">SERVICE</text>

          {/* Static path lines */}
          <line x1={USER_X - 14} y1={USER_Y} x2={INGRESS_X + 35} y2={INGRESS_Y} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
          <line x1={INGRESS_X - 55} y1={INGRESS_Y} x2={SERVICE_X + 50} y2={SERVICE_Y} stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
          {Array.from({ length: NODE_COUNT }).map((_, i) => (
            <line
              key={`svc-node-${i}`}
              x1={SERVICE_X} y1={SERVICE_Y - 18}
              x2={nodeX(i) + NODE_W / 2} y2={NODE_Y + NODE_H}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          ))}
        </g>

        {/* Animated request pulse: User → Ingress → Service → Target node */}
        <AnimatePresence>
          <motion.circle
            key={`req-${requestKey}`}
            r="5"
            fill="#22d3ee"
            filter="url(#glow)"
            initial={{ cx: USER_X - 14, cy: USER_Y, opacity: 0 }}
            animate={{
              cx: [USER_X - 14, INGRESS_X - 10, SERVICE_X, nodeX(requestTargetNode) + NODE_W / 2],
              cy: [USER_Y, INGRESS_Y, SERVICE_Y, NODE_Y + NODE_H / 2],
              opacity: [0, 1, 1, 1, 0],
            }}
            transition={{ duration: 2, ease: "easeInOut", times: [0, 0.2, 0.55, 0.85, 1] }}
          />
        </AnimatePresence>

        {/* Labels */}
        <text x="24" y={V_HEIGHT - 20} fontSize="10" fontFamily="JetBrains Mono Variable, monospace" fill="#8a8aa3">
          loop · request → schedule → pod lifecycle
        </text>
        <text x={V_WIDTH - 24} y={V_HEIGHT - 20} fontSize="10" textAnchor="end" fontFamily="JetBrains Mono Variable, monospace" fill="#8a8aa3">
          live · pauses offscreen
        </text>
      </svg>
    </div>
  );
}
