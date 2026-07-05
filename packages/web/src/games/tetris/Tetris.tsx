import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Tetris({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="tetris" players={players} you={you} />;
}
