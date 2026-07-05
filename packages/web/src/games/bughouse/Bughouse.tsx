import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Bughouse({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="bughouse" players={players} you={you} />;
}
