/** Grey rows in the shape of what is loading. Screen readers get a text from the page instead. */
export default function Skeleton({ rows, tall }: { rows: number; tall?: boolean }) {
  return <ul className="rows skeleton" aria-hidden>{Array.from({ length: rows }, (_, i) => <li key={i} className={tall ? "tall" : ""}>
    <span className="ux-skel" /><span className="ux-skel" /><span className="ux-skel" /></li>)}</ul>;
}
