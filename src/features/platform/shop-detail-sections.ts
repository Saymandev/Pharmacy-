export type ShopDetailSection = 'overview' | 'subscription' | 'billing' | 'usage' | 'activity' | 'support';

type Section = {id:ShopDetailSection;label:string};

/** Navigation is a convenience only: each workspace/API still enforces its own capabilities. */
export function shopDetailSections(capabilities:readonly string[]):Section[]{
 const allowed=new Set(capabilities);
 const sections:Section[]=[{id:'overview',label:'Shop overview'}];
 if(allowed.has('platform:subscriptions:read'))sections.push({id:'subscription',label:'Shop subscription'});
 if(allowed.has('platform:billing:read'))sections.push({id:'billing',label:'Shop billing'});
 if(allowed.has('platform:entitlements:read'))sections.push({id:'usage',label:'Shop usage'});
 if(allowed.has('platform:audit:read'))sections.push({id:'activity',label:'Shop activity'});
 if(allowed.has('platform:support:read'))sections.push({id:'support',label:'Support access'});
 return sections;
}

/** Contact intake is deliberately more restricted than the general shop directory. */
export function canViewOnboardingContact(capabilities:readonly string[]):boolean{
 return capabilities.includes('platform:shops:read')&&capabilities.includes('platform:shops:create');
}

/** Invitation history is not included in the ordinary shop directory projection. */
export function canViewOwnerInvitationHistory(capabilities:readonly string[]):boolean{
 return capabilities.includes('platform:shops:read')&&capabilities.includes('platform:shops:invite');
}
