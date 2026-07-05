import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Chess({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="chess" players={players} you={you} />;
}
