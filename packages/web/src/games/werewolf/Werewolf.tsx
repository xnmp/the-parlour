import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function Werewolf({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="werewolf" players={players} you={you} />;
}
