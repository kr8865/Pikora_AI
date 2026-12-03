// ScoreCard.jsx: the score ring, the ✓ / ✗ reasons ("Why this score?") and the points per check.
export default function ScoreCard({ result, title, heading = "Why this score?" }) {
  const { score, matched, drawbacks, breakdown } = result;
  const tone = score >= 75 ? "good" : score >= 50 ? "mid" : "low";
  const verdict = score >= 75 ? "Good match" : score >= 50 ? "Think it over" : "Probably not for you";

  return (
    <div className="card score-card">
      <div className={`ring ${tone}`} style={{ "--p": score }}>
        <strong>{score}</strong>
        <span>/ 100</span>
      </div>
      <h3>{verdict}</h3>
      {title && <p className="muted">{title}</p>}

      <h4>{heading}</h4>
      <ul className="reasons">
        {matched.map((m) => <li key={m} className="plus">✓ {m}</li>)}
        {drawbacks.map((d) => <li key={d} className="minus">✗ {d}</li>)}
      </ul>

      <details>
        <summary>Points per check</summary>
        <table>
          <tbody>
            {breakdown.map((b) => (
              <tr key={b.check}>
                <td>{b.check}</td>
                <td className="num">{b.points} / {b.max}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
