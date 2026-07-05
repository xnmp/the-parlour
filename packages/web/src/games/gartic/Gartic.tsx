import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Gartic({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="gartic" players={players} you={you} />;
}
