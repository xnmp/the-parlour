import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function SevenWonders({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="seven-wonders" players={players} you={you} />;
}
