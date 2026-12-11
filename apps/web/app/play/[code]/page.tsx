import { WarmUp } from '@/components/WarmUp';
import { PlayerScreen } from '@/components/play/PlayerScreen';

export default async function PlayRoomPage({ params }: PageProps<'/play/[code]'>) {
  const { code } = await params;
  return (
    <WarmUp>
      <PlayerScreen code={code.toUpperCase()} />
    </WarmUp>
  );
}
