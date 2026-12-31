/**
 * The staff sign-in artwork: show stock laid out as product cards, with three being added to an order.
 * The open space in the middle is for the app name. Same grid as Contract Builder's sign-in screen.
 */
const ICONS = [
  // easel
  "M48 10v12M18 22h60v40H18zM34 62 24 88M62 62l10 26M48 62v18",
  // banner stand
  "M30 8h36v70H30zM18 84h60M48 78v6M40 26h16M40 38h16",
  // basket
  "M12 38h72l-8 44H20zM30 38l10-22M66 38 56 16M36 52v16M48 52v16M60 52v16",
  // screen on a stand
  "M10 16h76v48H10zM48 64v18M30 84h36",
  // giveaway box
  "M14 32h68v16H14zM20 48v36h56V48M48 32v52M48 32c-6-20-28-18-22-5 3 6 14 5 22 5s19 1 22-5c6-13-16-15-22 5",
  // table
  "M10 30h76v12H10zM16 42v42M80 42v42M16 62h64",
];

// Card position ("column,row") and when its tick starts, in seconds.
const ORDERED: Record<string, number> = { "0,1": 0, "3,2": -3, "1,3": -6 };

const CARDS = Array.from({ length: 8 }, (_, i) => i - 2).flatMap((col) =>
  Array.from({ length: 5 }, (_, row) => ({ col, row })).filter(
    ({ row }) => !(row === 2 && (col === 1 || col === 2)),
  ),
);

export function StockCards({ className }: { className?: string }) {
  return (
    <svg viewBox="0 40 960 1200" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      {CARDS.map(({ col, row }) => {
        const delay = ORDERED[`${col},${row}`];
        const on = delay !== undefined;
        const ink = on ? "#111110" : "#3d3d39";
        // A fixed mix, so the shelf looks the same every time.
        const icon = ICONS[(col + 2 + row * 4) % ICONS.length];
        const width = 64 + (((col + 2) * 7 + row * 5) % 4) * 10;
        return (
          <g key={`${col},${row}`} transform={`translate(${32 + col * 240} ${526 + (row - 2) * 296})`}>
            <rect width="176" height="228" rx="4" fill={on ? "#ffdf6c" : "#1f1f1c"} stroke={on ? "#ffdf6c" : "#3d3d39"} strokeWidth="1.5" />
            <path d={icon} transform="translate(40 30)" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="20" y="172" width={width} height="8" rx="4" fill={ink} />
            <rect x="20" y="192" width={width - 26} height="5" rx="2.5" fill={ink} />
            <circle cx="142" cy="186" r="16" fill={on ? "#111110" : "none"} stroke={ink} strokeWidth="2" />
            {on ? (
              <path className="stock-tick" style={{ animationDelay: `${delay}s` }} pathLength="100" d="M134 187l6 6 11-13" fill="none" stroke="#ffdf6c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <path d="M142 179v14M135 186h14" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
            )}
          </g>
        );
      })}
    </svg>
  );
}
