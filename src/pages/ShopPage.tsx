import { useEffect } from 'react';
import { ShoppingBag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ensureRewardCatalog } from '../lib/quest';
import { PendingRewards } from './chores/PendingRewards';
import { ShopTab } from './chores/ShopTab';
import { ScreenTimePanel } from './chores/ScreenTimePanel';

export function ShopPage() {
  const { data, update } = useApp();

  // Seed shop catalog into family data once if empty
  useEffect(() => {
    if (!data.rewardCatalog || data.rewardCatalog.length === 0) {
      update((d) => {
        if (d.rewardCatalog && d.rewardCatalog.length > 0) return d;
        return { ...d, rewardCatalog: ensureRewardCatalog(d.rewardCatalog) };
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="p-4 lg:p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-fg flex items-center gap-2">
        <ShoppingBag className="w-6 h-6 text-accent" />
        Shop
      </h1>
      <PendingRewards />
      <ScreenTimePanel />
      <ShopTab />
    </div>
  );
}
