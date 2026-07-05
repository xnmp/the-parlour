import { GamePlaceholder } from '../../components/GamePlaceholder';
import type { GameUIProps } from '../registry';

export default function SecretHitler({ players, you }: GameUIProps) {
  return <GamePlaceholder gameId="secret-hitler" players={players} you={you} />;
}
