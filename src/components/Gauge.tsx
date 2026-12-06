type Props = {
  cents: number | null;
};

export function TunerGauge({ cents }: Props) {
  const clamped = cents == null ? 0 : Math.max(-50, Math.min(50, cents));
  const angle = (clamped / 50) * 90;
  return (
    <svg className="gauge" viewBox="0 0 240 148" aria-hidden="true">
      <path d={arc(120, 112, 78, 180, 0)} className="gauge-track" />
      <path d={arc(120, 112, 78, 180, 135)} className="gauge-flat" />
      <path d={arc(120, 112, 78, 135, 45)} className="gauge-center" />
      <path d={arc(120, 112, 78, 45, 0)} className="gauge-sharp" />
      <line
        x1="120"
        y1="112"
        x2="120"
        y2="40"
        className={cents == null ? "needle dim" : "needle"}
        transform={`rotate(${angle} 120 112)`}
      />
      <circle cx="120" cy="112" r="5" className="needle-hub" />
      <text x="28" y="132" className="gauge-label">
        Flat
      </text>
      <text x="120" y="28" textAnchor="middle" className="gauge-label">
        In tune
      </text>
      <text x="212" y="132" textAnchor="end" className="gauge-label">
        Sharp
      </text>
    </svg>
  );
}

function arc(cx: number, cy: number, radius: number, startDeg: number, endDeg: number): string {
  let path = "";
  const steps = 24;
  for (let step = 0; step <= steps; step += 1) {
    const deg = startDeg + ((endDeg - startDeg) * step) / steps;
    const rad = (deg * Math.PI) / 180;
    const x = cx + radius * Math.cos(rad);
    const y = cy - radius * Math.sin(rad);
    path += step === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return path;
}
