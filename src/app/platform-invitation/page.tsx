import {notFound} from 'next/navigation';
import {OperatorInvitationPage} from '@/features/platform/operator-invitation-page';

export default async function Page({searchParams}:{searchParams:Promise<{id?:string|string[]}>}){
 const {id}=await searchParams;
 if(process.env.PLATFORM_ADMIN_PREVIEW_ENABLED!=='true'||typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))notFound();
 return <OperatorInvitationPage id={id}/>;
}
