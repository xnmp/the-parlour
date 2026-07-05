/** The election tracker: a brass marker that clunks forward one notch per
 * failed government, and threatens chaos (an auto-enacted policy) at 3. */
interface TrackerProps {
  value: number;
  testId: string;
}

export function Tracker({ value, testId }: TrackerProps) {
  const clamped = Math.max(0, Math.min(3, value));
  return (
    <div className="sh-tracker" data-testid={testId} data-value={clamped}>
      <h3 className="sh-tracker__title">Election Tracker</h3>
      <div className="sh-tracker__rail">
        <div className="sh-tracker__marker" style={{ transform: `translateX(${clamped * 100}%)` }} />
        {[0, 1, 2].map((i) => (
          <div key={i} className={`sh-tracker__notch ${i < clamped ? 'sh-tracker__notch--passed' : ''}`}>
            {i + 1}
          </div>
        ))}
      </div>
      <p className="sh-tracker__hint">
        {clamped >= 2
          ? 'One more failed vote and chaos enacts the top policy.'
          : `${clamped} failed election${clamped === 1 ? '' : 's'} in a row.`}
      </p>
    </div>
  );
}
