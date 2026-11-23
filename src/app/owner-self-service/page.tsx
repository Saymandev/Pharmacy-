import {notFound} from 'next/navigation';
import {OwnerSelfService} from '@/features/shops/owner-self-service';

type Search = Promise<{shop?: string | string[]; request?: string | string[]}>;
export default async function Page({searchParams}: {searchParams: Search}) {
  const {shop, request} = await searchParams;
  if (process.env.OWNER_PASSWORD_TRANSFER_ENABLED !== 'true' ||
      typeof shop !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(shop) ||
      request !== undefined && (typeof request !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(request))) {
    notFound();
  }
  return <OwnerSelfService key={shop + ':' + (request ?? '')} tenantId={shop} initialRequest={request ?? null}/>;
}
