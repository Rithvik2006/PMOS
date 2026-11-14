import type { MafiaRole } from "@/lib/games/mafia";

// A little person for each player, drawn from their id so the same player
// always looks the same: skin, hair and jumper vary; a known role adds its
// hat. Moods change the face (asleep at night, a ghost once out).

export type MafiaMood = "awake" | "happy" | "worried" | "asleep" | "ghost";

const SKIN = ["#F6D3B3", "#EDBE98", "#D9A074", "#B97A50", "#8D5A3B", "#6A4129"];
const HAIR = ["#2B2118", "#4A2F1D", "#7A4A2A", "#C58B45", "#1F2937", "#9A3324", "#6B7280"];
const TOPS = ["#E4572E", "#17BEBB", "#FFC914", "#76B041", "#7B5CD6", "#F26CA7", "#3A86FF", "#FF8C42"];
const HAIR_STYLES = 6;

export function mafiaSeedNumber(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

function Hair({ style, color }: { style: number; color: string }) {
  switch (style) {
    case 0:
      return <path d="M24 49 Q22 20 50 20 Q78 20 76 49 Q70 34 50 34 Q30 34 24 49 Z" fill={color} />;
    case 1:
      return (
        <path
          d="M22 52 Q18 18 50 18 Q82 18 78 52 L80 86 Q71 88 70 72 L70 46 Q60 34 50 34 Q40 34 30 46 L30 72 Q29 88 20 86 Z"
          fill={color}
        />
      );
    case 2:
      return (
        <g fill={color}>
          <circle cx="50" cy="15" r="9" />
          <path d="M24 49 Q22 21 50 21 Q78 21 76 49 Q70 35 50 35 Q30 35 24 49 Z" />
        </g>
      );
    case 3:
      return (
        <g fill={color}>
          <circle cx="30" cy="31" r="10" />
          <circle cx="42" cy="24" r="11" />
          <circle cx="58" cy="24" r="11" />
          <circle cx="70" cy="31" r="10" />
          <circle cx="24" cy="43" r="8" />
          <circle cx="76" cy="43" r="8" />
        </g>
      );
    case 4:
      return (
        <g fill={color}>
          <path d="M27 58 Q30 83 50 83 Q70 83 73 58 Q62 69 50 69 Q38 69 27 58 Z" />
          <path d="M24 46 Q24 36 30 31 L30 44 Z M76 46 Q76 36 70 31 L70 44 Z" />
        </g>
      );
    default:
      return <path d="M24 47 Q21 18 52 18 Q81 20 76 47 Q72 30 57 30 Q41 41 24 47 Z" fill={color} />;
  }
}

function Hat({ role }: { role: MafiaRole }) {
  if (role === "mafia")
    return (
      <g>
        <path d="M29 27 Q28 5 50 8 Q72 5 71 27 Z" fill="#1F2430" />
        <rect x="29" y="20" width="42" height="6" fill="#D93025" />
        <ellipse cx="50" cy="27" rx="37" ry="6.5" fill="#1F2430" />
      </g>
    );
  if (role === "detective")
    return (
      <g>
        <path d="M26 29 Q27 8 50 8 Q73 8 74 29 Z" fill="#B08968" />
        <path d="M26 20 Q50 12 74 20" stroke="#8A6A4B" strokeWidth="2" fill="none" />
        <path d="M18 29 Q50 20 82 29 L82 33 Q50 26 18 33 Z" fill="#8A6A4B" />
      </g>
    );
  if (role === "doctor")
    return (
      <g>
        <path d="M25 37 Q50 27 75 37" stroke="#E5E7EB" strokeWidth="5" fill="none" strokeLinecap="round" />
        <circle cx="50" cy="29" r="7" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="1.5" />
        <circle cx="48" cy="27" r="2" fill="#fff" />
      </g>
    );
  if (role === "jester")
    return (
      <g>
        <path d="M30 31 L6 10 L44 22 Z" fill="#D93025" />
        <path d="M70 31 L94 10 L56 22 Z" fill="#F4B400" />
        <path d="M36 28 L50 4 L64 28 Z" fill="#7B5CD6" />
        <circle cx="6" cy="10" r="4" fill="#FDE68A" />
        <circle cx="94" cy="10" r="4" fill="#FDE68A" />
        <circle cx="50" cy="4" r="4" fill="#FDE68A" />
        <path d="M24 33 Q50 22 76 33 L76 38 Q50 28 24 38 Z" fill="#4C3A99" />
      </g>
    );
  return null;
}

export function MafiaAvatar({
  seed,
  role = null,
  mood = "awake",
  className,
}: {
  seed: string;
  role?: MafiaRole | null;
  mood?: MafiaMood;
  className?: string;
}) {
  const n = mafiaSeedNumber(seed);
  const skin = SKIN[n % SKIN.length];
  const hair = HAIR[(n >>> 4) % HAIR.length];
  const style = (n >>> 8) % HAIR_STYLES;
  const top = role === "doctor" ? "#F8FAFC" : role === "mafia" ? "#2A2F3C" : TOPS[(n >>> 12) % TOPS.length];
  const ink = "#2B2118";

  if (mood === "ghost") {
    return (
      <svg viewBox="0 0 100 120" className={className} aria-hidden>
        <g className="mafia-float">
          <path
            d="M22 112 V52 Q22 20 50 20 Q78 20 78 52 V112 L68.5 101 L59 112 L50 101 L41 112 L31.5 101 Z"
            fill="#F8FAFC"
            opacity="0.88"
            stroke="#CBD5E1"
            strokeWidth="1.5"
          />
          {role && <Hat role={role} />}
          <ellipse cx="40" cy="52" rx="4" ry="6" fill={ink} />
          <ellipse cx="60" cy="52" rx="4" ry="6" fill={ink} />
          <ellipse cx="50" cy="68" rx="4" ry="5" fill={ink} opacity="0.75" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 100 120" className={className} aria-hidden>
      {/* Jumper and neck */}
      <path d="M8 120 Q8 84 50 84 Q92 84 92 120 Z" fill={top} />
      <path d="M40 84 Q50 96 60 84 Z" fill={skin} />
      {role === "doctor" && (
        <g fill="#D93025">
          <rect x="66" y="98" width="12" height="4" />
          <rect x="70" y="94" width="4" height="12" />
        </g>
      )}
      {role === "mafia" && <path d="M46 88 L50 104 L54 88 Z" fill="#D93025" />}
      {role === "detective" && (
        <g stroke="#3B2A1A" strokeWidth="3" fill="none">
          <circle cx="78" cy="98" r="8" fill="#BFE3F5" fillOpacity="0.7" />
          <path d="M84 104 L92 114" strokeLinecap="round" />
        </g>
      )}
      <rect x="43" y="70" width="14" height="16" rx="5" fill={skin} />
      {/* Head */}
      {style === 1 && <Hair style={1} color={hair} />}
      <circle cx="23" cy="52" r="5" fill={skin} />
      <circle cx="77" cy="52" r="5" fill={skin} />
      <circle cx="50" cy="50" r="27" fill={skin} />
      {style !== 1 && <Hair style={style} color={hair} />}
      {style === 1 && <path d="M24 47 Q30 30 50 30 Q70 30 76 47 Q66 37 50 37 Q34 37 24 47 Z" fill={hair} />}
      {role && <Hat role={role} />}
      {/* Face */}
      <circle cx="35" cy="60" r="5" fill="#FF7B7B" opacity="0.28" />
      <circle cx="65" cy="60" r="5" fill="#FF7B7B" opacity="0.28" />
      {mood === "asleep" ? (
        <g stroke={ink} strokeWidth="2.4" fill="none" strokeLinecap="round">
          <path d="M35 52 Q40 56 45 52" />
          <path d="M55 52 Q60 56 65 52" />
          <path d="M46 65 h8" />
        </g>
      ) : (
        <>
          <g className="mafia-blink" fill={ink}>
            <ellipse cx="40" cy="52" rx="3.2" ry="3.8" />
            <ellipse cx="60" cy="52" rx="3.2" ry="3.8" />
          </g>
          <circle cx="41.2" cy="50.6" r="1" fill="#fff" />
          <circle cx="61.2" cy="50.6" r="1" fill="#fff" />
          {role === "mafia" && (
            <g stroke={ink} strokeWidth="2.4" strokeLinecap="round">
              <path d="M34 44 L45 47" />
              <path d="M66 44 L55 47" />
            </g>
          )}
          {mood === "worried" && (
            <g stroke={ink} strokeWidth="2" strokeLinecap="round">
              <path d="M35 46 L44 43" />
              <path d="M65 46 L56 43" />
            </g>
          )}
          <path
            d={mood === "happy" ? "M40 61 Q50 72 60 61 Z" : mood === "worried" ? "M43 67 Q50 61 57 67" : "M42 62 Q50 68 58 62"}
            stroke={ink}
            strokeWidth="2.4"
            fill={mood === "happy" ? "#7A2E2E" : "none"}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
