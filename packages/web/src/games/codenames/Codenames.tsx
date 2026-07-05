import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Codenames({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="codenames" players={players} you={you} />;
}
