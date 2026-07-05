import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Drawasaurus({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="drawasaurus" players={players} you={you} />;
}
