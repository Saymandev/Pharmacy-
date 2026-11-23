"use client";
import {Pill} from 'lucide-react';
import {DataSkeleton,SkeletonBar} from '@/components/ui/skeleton';
import {useLanguage} from '@/lib/i18n/language-provider';

/** Stable public shell geometry while identity/operator access is freshly verified. */
export function PlatformShellSkeleton(){
 const {t}=useLanguage();
 return <div className="platform-shell platform-shell-loading" aria-busy="true">
  <aside className="platform-sidebar" aria-hidden="true"><div className="platform-brand"><span><Pill size={23}/></span><div><strong>Pharmacy</strong><small>{t('Platform console')}</small></div></div><div className="platform-skeleton-nav">{Array.from({length:8},(_,index)=><div key={index}><SkeletonBar className="platform-skeleton-nav-icon"/><SkeletonBar/></div>)}</div></aside>
  <main className="platform-panel"><header className="platform-top" aria-hidden="true"><div className="platform-skeleton-leading"><SkeletonBar className="platform-skeleton-toggle"/><div><SkeletonBar/><SkeletonBar/></div></div><SkeletonBar className="platform-skeleton-account"/></header><DataSkeleton variant="cards" rows={4}>{t('Verifying platform access…')}</DataSkeleton><DataSkeleton rows={5}>{t('Loading platform workspace…')}</DataSkeleton></main>
 </div>;
}
