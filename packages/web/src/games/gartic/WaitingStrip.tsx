import { PlayerChip } from '../../components/PlayerChip';

interface WaitingStripProps {
  players: readonly { id: string; name: string; seat: number }[];
  submittedNames: readonly string[];
  you: string | null;
}

/** "Waiting on…" strip: everyone at the table, checked off as they submit. */
export function WaitingStrip({ players, submittedNames, you }: WaitingStripProps) {
  const seated = [...players].sort((a, b) => a.seat - b.seat);
  const doneCount = seated.filter((p) => submittedNames.includes(p.name)).length;

  return (
    <div className="gartic-waiting" data-testid="gartic-waiting">
      <div className="gartic-waiting__label">
        Waiting on the table — {doneCount} of {seated.length} in.
      </div>
      <div className="gartic-waiting__chips">
        {seated.map((p) => {
          const submitted = submittedNames.includes(p.name);
          return (
            <PlayerChip
              key={p.id}
              name={p.name}
              isYou={p.id === you}
              size={26}
              trailing={
                <span
                  className={`gartic-waiting__mark ${submitted ? 'is-done' : 'is-pending'}`}
                  aria-label={submitted ? 'submitted' : 'waiting'}
                >
                  {submitted ? '✓' : '…'}
                </span>
              }
            />
          );
        })}
      </div>
    </div>
  );
}
