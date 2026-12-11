import { HostScreen } from '@/components/host/HostScreen';

export default async function HostPage({ params }: PageProps<'/host/[code]'>) {
  const { code } = await params;
  return <HostScreen code={code.toUpperCase()} />;
}
