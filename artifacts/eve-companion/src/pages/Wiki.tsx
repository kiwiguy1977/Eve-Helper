import { useState } from "react";
import { ExternalLink, Globe, Factory, ChevronRight } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-widest text-primary border-b border-primary/30 pb-1">
        {title}
      </h3>
      {children}
    </div>
  );
}

function InfoCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border rounded-lg p-4 text-sm leading-relaxed text-muted-foreground">
      {children}
    </div>
  );
}

function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: (string | React.ReactNode)[][];
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-xs">
        <thead className="bg-secondary/50">
          <tr>
            {headers.map((h) => (
              <th
                key={h}
                className="text-left px-3 py-2 text-muted-foreground uppercase tracking-wide font-semibold border-b border-border"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-secondary/20 transition-colors">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 text-foreground/90 font-mono">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WikiLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-primary hover:text-primary/80 transition-colors text-xs font-mono"
    >
      {children}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${color}`}>
      {children}
    </span>
  );
}

// ─── PI WIKI ─────────────────────────────────────────────────────────────────

const PLANET_TYPES = [
  {
    type: "Temperate",
    color: "bg-emerald-900/40 text-emerald-300",
    resources: ["Proteins", "Biofuels", "Biomass", "Carbon Compounds", "Micro Organisms", "Complex Organisms"],
  },
  {
    type: "Barren",
    color: "bg-orange-900/40 text-orange-300",
    resources: ["Heavy Metals", "Carbon Compounds", "Micro Organisms", "Non-CS Crystals"],
  },
  {
    type: "Ice",
    color: "bg-blue-900/40 text-blue-300",
    resources: ["Aqueous Liquids", "Heavy Metals", "Micro Organisms", "Noble Gas"],
  },
  {
    type: "Gas",
    color: "bg-purple-900/40 text-purple-300",
    resources: ["Aqueous Liquids", "Base Metals", "Ionic Solutions", "Noble Gas", "Reactive Gas"],
  },
  {
    type: "Lava",
    color: "bg-red-900/40 text-red-300",
    resources: ["Base Metals", "Felsic Magma", "Heavy Metals", "Non-CS Crystals", "Suspended Plasma"],
  },
  {
    type: "Ocean",
    color: "bg-cyan-900/40 text-cyan-300",
    resources: ["Aqueous Liquids", "Biomass", "Complex Organisms", "Micro Organisms", "Planktic Colonies"],
  },
  {
    type: "Storm",
    color: "bg-yellow-900/40 text-yellow-300",
    resources: ["Aqueous Liquids", "Base Metals", "Ionic Solutions", "Noble Gas", "Suspended Plasma"],
  },
  {
    type: "Plasma",
    color: "bg-pink-900/40 text-pink-300",
    resources: ["Base Metals", "Felsic Magma", "Heavy Metals", "Non-CS Crystals", "Suspended Plasma"],
  },
];

const PI_TIERS = [
  {
    tier: "P0",
    label: "Raw Material",
    color: "bg-slate-700/50 text-slate-300",
    examples: "Aqueous Liquids, Heavy Metals, Reactive Gas, …",
    process: "Extracted from planet surface",
    qty: "—",
  },
  {
    tier: "P1",
    label: "Basic",
    color: "bg-blue-800/50 text-blue-300",
    examples: "Water, Precious Metals, Oxygen, …",
    process: "3000 × P0 → 20 × P1 (Basic Industry Facility)",
    qty: "3 000 → 20",
  },
  {
    tier: "P2",
    label: "Refined",
    color: "bg-emerald-800/50 text-emerald-300",
    examples: "Coolant, Mechanical Parts, Consumer Electronics, …",
    process: "40 × P1 + 40 × P1 → 5 × P2 (Advanced Industry Facility)",
    qty: "40 + 40 → 5",
  },
  {
    tier: "P3",
    label: "Specialized",
    color: "bg-amber-800/50 text-amber-300",
    examples: "Sterile Conduits, Guidance Systems, Wetware Mainframe, …",
    process: "10 × P2 + 10 × P2 + 10 × P2 → 3 × P3 (High Tech Prod. Plant)",
    qty: "10 × 3 → 3",
  },
  {
    tier: "P4",
    label: "Advanced",
    color: "bg-purple-800/50 text-purple-300",
    examples: "Broadcast Node, Integrity Response Drones, Recursive Computing Module, …",
    process: "6 × P3 + 40 × P1 → 1 × P4 (Skiff/High Tech)",
    qty: "6 + 40 → 1",
  },
];

const PI_FACILITIES = [
  ["Command Center", "Controls colony; upgrade 0–5 for CPU/PG budget"],
  ["Extractor Control Unit (ECU)", "Places extractor heads (max 10); 1 ECU per P0 resource type"],
  ["Basic Industry Facility", "Processes P0 → P1; 3000 P0 per cycle (~30 min)"],
  ["Advanced Industry Facility", "Processes P1+P1 → P2; 40+40 per cycle (~60 min)"],
  ["High-Tech Production Plant", "Processes P2×3 → P3 or P3+P1 → P4; (~60 min cycles)"],
  ["Storage Facility", "5 000 m³ buffer; recommended between all processing stages"],
  ["Launchpad", "10 000 m³; required for import/export to/from planet"],
  ["Customs Office (POCO)", "Orbital; tax is set per owner — check before hauling"],
];

// ─── INDUSTRY WIKI ────────────────────────────────────────────────────────────

const ACTIVITIES = [
  {
    id: 1,
    name: "Manufacturing",
    color: "bg-blue-900/40 text-blue-300",
    desc: "Produce T1 ships, modules, ammo, and components from blueprints.",
    key: "ME reduces material waste; TE reduces time.",
  },
  {
    id: 3,
    name: "TE Research",
    color: "bg-cyan-900/40 text-cyan-300",
    desc: "Reduce a blueprint's time efficiency (TE) — from 0% to max 20%.",
    key: "Each % TE roughly halves the marginal gain; 20% TE = 20% faster production.",
  },
  {
    id: 4,
    name: "ME Research",
    color: "bg-teal-900/40 text-teal-300",
    desc: "Reduce a blueprint's material requirements (ME) — from 0% to max 10%.",
    key: "ME 10 means 10% less materials used in manufacturing (huge for expensive BPs).",
  },
  {
    id: 5,
    name: "Copying",
    color: "bg-emerald-900/40 text-emerald-300",
    desc: "Create Blueprint Copies (BPCs) from a BPO, up to the max run limit.",
    key: "Required before Invention. Runs per copy × licensed runs = total manufactured.",
  },
  {
    id: 8,
    name: "Invention",
    color: "bg-amber-900/40 text-amber-300",
    desc: "Convert T1 BPC + datacores + optional decryptor → T2 BPC (probabilistic).",
    key: "Decryptors modify probability, ME, TE, runs. Encryption Management skills critical.",
  },
  {
    id: 9,
    name: "Reactions",
    color: "bg-red-900/40 text-red-300",
    desc: "Moon ore → processed moon materials → advanced moon materials; also fuel blocks.",
    key: "Requires Refinery structure in low/null/wormhole. Cannot be done in hi-sec.",
  },
  {
    id: 11,
    name: "Reverse Engineering",
    color: "bg-purple-900/40 text-purple-300",
    desc: "Sleeper/Talocan relics → T3 BPC. Wormhole content.",
    key: "Uses Ancient Relics (Encased / Intact / Malfunctioning) + structural components.",
  },
];

const DECRYPTORS = [
  ["Accelerant", "+1 run, +2 ME, +10 TE, ×1.8 probability"],
  ["Attainment", "+4 runs, +2 ME, +0 TE, ×1.5 probability"],
  ["Augmentation", "+9 runs, −1 ME, +2 TE, ×0.6 probability"],
  ["Optimized Augmentation", "+7 runs, +2 ME, −2 TE, ×0.9 probability"],
  ["Process Decryptor", "+0 runs, +1 ME, +3 TE, ×1.1 probability"],
  ["Parity Decryptor", "+3 runs, +1 ME, +5 TE, ×1.5 probability"],
  ["Symmetry Decryptor", "+1 run, +1 ME, +8 TE, ×1.1 probability"],
  ["None (no decryptor)", "+0 runs, +0 ME, +0 TE, ×1.0 probability"],
];

const SKILL_SLOTS: { skill: string; level: number; slots: number; category: string }[] = [
  { skill: "Industry", level: 1, slots: 1, category: "Manufacturing" },
  { skill: "Industry", level: 2, slots: 2, category: "Manufacturing" },
  { skill: "Industry", level: 3, slots: 3, category: "Manufacturing" },
  { skill: "Industry", level: 4, slots: 4, category: "Manufacturing" },
  { skill: "Industry", level: 5, slots: 5, category: "Manufacturing" },
  { skill: "Advanced Industry", level: 1, slots: 6, category: "Manufacturing" },
  { skill: "Advanced Industry", level: 2, slots: 7, category: "Manufacturing" },
  { skill: "Advanced Industry", level: 3, slots: 8, category: "Manufacturing" },
  { skill: "Advanced Industry", level: 4, slots: 9, category: "Manufacturing" },
  { skill: "Advanced Industry", level: 5, slots: 11, category: "Manufacturing" },
  { skill: "Laboratory Operation", level: 1, slots: 1, category: "Research" },
  { skill: "Laboratory Operation", level: 5, slots: 5, category: "Research" },
  { skill: "Advanced Laboratory Operation", level: 5, slots: 11, category: "Research" },
];

// ─── COMPONENT ───────────────────────────────────────────────────────────────

function PIWiki() {
  const [openPlanet, setOpenPlanet] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <Section title="Overview">
        <InfoCard>
          <p>
            Planetary Interaction (PI) lets you extract raw resources from planet surfaces and process them into
            commodities used in POS fuel, T2 components, and capitals. Higher-tier products command significantly
            higher margins but require more planets, logistics, and setup time.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <WikiLink href="https://wiki.eveuniversity.org/Planetary_Industry">
              EVE Uni: Planetary Industry
            </WikiLink>
            <WikiLink href="https://wiki.eveuniversity.org/PI_resources">
              PI Resources Reference
            </WikiLink>
            <WikiLink href="https://wiki.eveuniversity.org/Factory_planet">
              Factory Planet Setup
            </WikiLink>
          </div>
        </InfoCard>
      </Section>

      <Section title="Resource Tiers (P0 → P4)">
        <div className="space-y-2">
          {PI_TIERS.map((t) => (
            <div key={t.tier} className="flex items-start gap-3 p-3 bg-card border border-border rounded-lg">
              <Tag color={t.color}>{t.tier}</Tag>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{t.label}</span>
                  <span className="text-xs text-muted-foreground font-mono">{t.qty}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{t.process}</p>
                <p className="text-xs text-primary/70 mt-0.5 italic">{t.examples}</p>
              </div>
            </div>
          ))}
        </div>
        <InfoCard>
          <strong className="text-foreground">Key insight:</strong> P4 items (advanced commodities) are consumed
          by Upwell structure manufacturing and command very high prices. A single character running a full P4 factory
          chain typically needs ~5–6 planets: 3–4 extraction + 1–2 factory planets.
        </InfoCard>
      </Section>

      <Section title="Planet Types & Their P0 Resources">
        <div className="space-y-2">
          {PLANET_TYPES.map((p) => (
            <div key={p.type} className="border border-border rounded-lg overflow-hidden bg-card">
              <button
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-secondary/50 transition-colors text-left"
                onClick={() => setOpenPlanet(openPlanet === p.type ? null : p.type)}
              >
                <Tag color={p.color}>{p.type}</Tag>
                <span className="flex-1 text-xs text-muted-foreground">
                  {p.resources.slice(0, 3).join(", ")}{p.resources.length > 3 ? ` +${p.resources.length - 3} more` : ""}
                </span>
                <ChevronRight
                  className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${openPlanet === p.type ? "rotate-90" : ""}`}
                />
              </button>
              {openPlanet === p.type && (
                <div className="border-t border-border px-4 py-3 bg-secondary/10">
                  <div className="flex flex-wrap gap-1.5">
                    {p.resources.map((r) => (
                      <span key={r} className="text-xs px-2 py-0.5 rounded bg-background border border-border text-foreground/80 font-mono">
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <InfoCard>
          <strong className="text-foreground">Wormhole planets</strong> are identical in type to k-space variants but
          yield significantly higher quantities — typically 5–10× more than high-sec.{" "}
          <strong className="text-foreground">Low-sec</strong> and{" "}
          <strong className="text-foreground">null-sec</strong> planets also yield much more than high-sec.
        </InfoCard>
      </Section>

      <Section title="Facilities Reference">
        <Table
          headers={["Facility", "Function"]}
          rows={PI_FACILITIES}
        />
        <InfoCard>
          <strong className="text-foreground">CPU / Powergrid budget</strong> is the key constraint per colony.
          Upgrading your Command Center (Lvl 0–5) expands both. Extractor heads and High-Tech plants are the biggest
          consumers. Route throughput carefully — a Storage Facility between layers prevents backfill lockouts.
        </InfoCard>
      </Section>

      <Section title="Typical Planet Setups">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            {
              label: "Extraction Planet",
              color: "border-emerald-600/40",
              desc: "1 ECU → Basic Industry Facility × N → Launchpad. Extracts P0 and converts to P1 in-situ. Lower tax efficiency than raw export but saves hauling trips.",
            },
            {
              label: "Factory Planet",
              color: "border-amber-600/40",
              desc: "Launchpad (import P1) → Advanced Facility × N → High-Tech Plant × N → Launchpad (export P3/P4). No extractors. Dedicated to processing imported P1/P2.",
            },
            {
              label: "P1-only Extraction",
              color: "border-blue-600/40",
              desc: "Max ECU heads → Basic Facilities only. Ship all P1 off-world to a centralized factory planet. Maximizes raw throughput per planet.",
            },
            {
              label: "Self-contained P2",
              color: "border-purple-600/40",
              desc: "Two ECUs (two P0 types compatible for one P2 product) + Advanced Facility. Requires compatible P0 on one planet. Limited to P2 output.",
            },
          ].map((s) => (
            <div key={s.label} className={`p-4 bg-card border ${s.color} rounded-lg space-y-1`}>
              <p className="text-sm font-semibold text-foreground">{s.label}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function IndustryWiki() {
  return (
    <div className="space-y-8">
      <Section title="Overview">
        <InfoCard>
          <p>
            EVE Industry covers Manufacturing, Research, Invention, Reactions, and Reverse Engineering.
            All jobs run in structures (NPC stations or player-built Upwell structures). Structures in low/null
            provide up to 1% ME and 20% TE bonuses — far better than NPC stations.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <WikiLink href="https://wiki.eveuniversity.org/Manufacturing">EVE Uni: Manufacturing</WikiLink>
            <WikiLink href="https://wiki.eveuniversity.org/Invention">EVE Uni: Invention</WikiLink>
            <WikiLink href="https://wiki.eveuniversity.org/Research">EVE Uni: Research</WikiLink>
            <WikiLink href="https://wiki.eveuniversity.org/Reactions">EVE Uni: Reactions</WikiLink>
          </div>
        </InfoCard>
      </Section>

      <Section title="Activity Types">
        <div className="space-y-2">
          {ACTIVITIES.map((a) => (
            <div key={a.id} className="flex items-start gap-3 p-3 bg-card border border-border rounded-lg">
              <Tag color={a.color}>{a.name}</Tag>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">{a.desc}</p>
                <p className="text-xs text-primary/80 mt-1 italic">{a.key}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Blueprint Efficiency (ME & TE)">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 bg-card border border-border rounded-lg space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Material Efficiency (ME)</p>
            <p className="text-xs text-muted-foreground">
              ME ranges from 0–10 (max). Each level reduces material usage by 1% below the base quantity.
              ME 10 = always use 10% fewer materials.
            </p>
            <div className="text-xs font-mono bg-secondary/30 rounded px-3 py-2 border border-border">
              <p className="text-muted-foreground">Used qty = ceil(base × (1 − ME/100) × structure_bonus)</p>
            </div>
            <p className="text-xs text-muted-foreground">
              Research time roughly doubles per level: ME0→1 takes ~105 min, ME9→10 takes ~53,760 min (~37 days).
              Focus ME research on expensive, frequently manufactured BPs.
            </p>
          </div>
          <div className="p-4 bg-card border border-border rounded-lg space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Time Efficiency (TE)</p>
            <p className="text-xs text-muted-foreground">
              TE ranges from 0–20 (max). Each 2 levels reduces manufacturing time by 1% (TE is stored in 2% increments).
              TE 20 = 10% shorter job time.
            </p>
            <div className="text-xs font-mono bg-secondary/30 rounded px-3 py-2 border border-border">
              <p className="text-muted-foreground">Job time = base × (1 − TE/100) × skills × structure</p>
            </div>
            <p className="text-xs text-muted-foreground">
              The marginal gain diminishes rapidly. TE 20 is rarely worth researching unless you're mass-producing
              or the BP is already at ME 10 and idle.
            </p>
          </div>
        </div>
      </Section>

      <Section title="Job Cost Formula">
        <InfoCard>
          <p className="font-mono text-xs bg-secondary/30 rounded px-3 py-2 border border-border mb-3">
            Job Cost = Estimated Item Value (EIV) × System Cost Index × (1 − structure_discount) + facility_tax
          </p>
          <ul className="space-y-1 text-xs list-disc list-inside">
            <li><strong className="text-foreground">EIV</strong> — adjusted value of all input materials (CCP's internal estimate, not Jita price)</li>
            <li><strong className="text-foreground">System Cost Index (SCI)</strong> — increases with activity in that solar system; high-traffic systems cost more</li>
            <li><strong className="text-foreground">Structure discount</strong> — Raitaru/Azbel/Sotiyo apply 1% ME and up to 3% SCI reduction (rig-dependent)</li>
            <li><strong className="text-foreground">Facility tax</strong> — set by structure owner, typically 0–5%</li>
          </ul>
          <p className="mt-2 text-xs">
            <WikiLink href="https://wiki.eveuniversity.org/Manufacturing#Job_cost">Full cost formula on EVE Uni →</WikiLink>
          </p>
        </InfoCard>
      </Section>

      <Section title="T2 Production Path">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 flex-wrap">
          {[
            { label: "T1 BPO", sub: "ME/TE research" },
            { label: "Copy BPC", sub: "max runs" },
            { label: "Invention", sub: "+ Datacores + optional Decryptor" },
            { label: "T2 BPC", sub: "limited runs" },
            { label: "Manufacture", sub: "+ T2 components" },
            { label: "T2 Item", sub: "sell / use" },
          ].map((step, i, arr) => (
            <div key={step.label} className="flex items-center gap-2">
              <div className="text-center">
                <div className="bg-card border border-primary/30 rounded px-3 py-1.5 text-xs font-bold text-primary whitespace-nowrap">
                  {step.label}
                </div>
                <div className="text-[10px] text-muted-foreground mt-0.5">{step.sub}</div>
              </div>
              {i < arr.length - 1 && (
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0 mt-0" />
              )}
            </div>
          ))}
        </div>
        <InfoCard>
          <strong className="text-foreground">Key skills for T2:</strong>{" "}
          Science skills (e.g. Mechanical Engineering, Electronic Engineering) raise invention success probability by ~1% per level per relevant skill.
          Encryption Management skills (racial) add +1% base probability each.
          Target: 45–55% base probability before decryptors on most modules.
        </InfoCard>
      </Section>

      <Section title="Invention Decryptors">
        <Table
          headers={["Decryptor", "Effect (vs. no decryptor)"]}
          rows={DECRYPTORS}
        />
        <InfoCard>
          <strong className="text-foreground">Which decryptor to use?</strong> For most T2 <em>modules</em> and{" "}
          <em>ammo</em> — <strong className="text-foreground">Accelerant</strong> (+×1.8 probability, +2 ME) gives the
          best ISK/h when margin is thin and volume is high. For <em>ships</em> — often{" "}
          <strong className="text-foreground">Optimized Augmentation</strong> (max runs per BPC, +2 ME) since ships
          cost more to invent and you want fewer, more efficient runs.
        </InfoCard>
      </Section>

      <Section title="Industry Job Slots">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="bg-card border border-border rounded-lg p-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Manufacturing Slots</p>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>Industry 1–5 → 1–5 active jobs</p>
              <p>Advanced Industry 1–4 → +1 per level (6–9)</p>
              <p>Advanced Industry 5 → 11 slots total</p>
              <p className="text-primary/80 mt-2">Mass Production / Advanced Mass Production give the same bonuses when training a dedicated industrial alt.</p>
            </div>
          </div>
          <div className="bg-card border border-border rounded-lg p-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Research / Invention Slots</p>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>Laboratory Operation 1–5 → 1–5 research jobs</p>
              <p>Advanced Laboratory Operation 1–5 → up to 11 slots</p>
              <p className="text-primary/80 mt-2">ME research, TE research, copying, and invention all share the research slot pool. Plan accordingly.</p>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Structure Bonuses by Type">
        <Table
          headers={["Structure", "Class", "Bonuses"]}
          rows={[
            ["Raitaru", "Engineering Complex (M)", "1% ME, 3% SCI, 15% TE on manufacturing"],
            ["Azbel", "Engineering Complex (L)", "1% ME, 4% SCI, 20% TE on manufacturing"],
            ["Sotiyo", "Engineering Complex (XL)", "1% ME, 5% SCI, 25% TE + capital-only jobs"],
            ["Tatara", "Refinery (XL)", "Reactions + moon drilling; 1% ME, 25% TE on reactions"],
            ["Athanor", "Refinery (M)", "Reactions + moon drilling (limited); 1% ME, 15% TE on reactions"],
            ["NPC Station", "—", "No bonuses; SCI applies at base; +facility tax"],
          ]}
        />
        <p className="text-xs text-muted-foreground">
          Additional rig bonuses (Standup rigs) stack on top. Medium/Large rigs further reduce SCI and extend ME bonus.{" "}
          <WikiLink href="https://wiki.eveuniversity.org/Engineering_Complex">Full structure guide on EVE Uni →</WikiLink>
        </p>
      </Section>
    </div>
  );
}

// ─── PAGE ROOT ────────────────────────────────────────────────────────────────

export function Wiki() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary border-b border-border pb-2 inline-block">
          Reference
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          In-game mechanics quick reference for PI and Industry
        </p>
      </div>

      <Tabs defaultValue="pi" className="space-y-6">
        <TabsList className="bg-secondary/50 border border-border">
          <TabsTrigger value="pi" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
            <Globe className="h-4 w-4" />
            Planetary Industry
          </TabsTrigger>
          <TabsTrigger value="industry" className="gap-2 data-[state=active]:bg-primary/10 data-[state=active]:text-primary">
            <Factory className="h-4 w-4" />
            Manufacturing & Research
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pi" className="mt-0">
          <PIWiki />
        </TabsContent>
        <TabsContent value="industry" className="mt-0">
          <IndustryWiki />
        </TabsContent>
      </Tabs>
    </div>
  );
}
