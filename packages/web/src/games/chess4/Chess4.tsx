import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Chess4({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="chess4" players={players} you={you} />;
}
