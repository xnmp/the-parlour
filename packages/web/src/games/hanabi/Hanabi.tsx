import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Hanabi({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="hanabi" players={players} you={you} />;
}
