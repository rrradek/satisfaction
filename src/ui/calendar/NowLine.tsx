interface NowLineProps {
  top: number;
}

/** Red line of the current time inside today's column (§15.2). */
export function NowLine({ top }: NowLineProps) {
  return <div className="cal-now-line" style={{ top }} aria-hidden="true" />;
}
