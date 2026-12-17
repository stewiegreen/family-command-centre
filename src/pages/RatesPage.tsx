import { ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/Button';
import { getChoreQuestConfig } from '../lib/quest';
import { RatesTab } from './chores/RatesTab';

/** ChoreQuest rates and manual adjustments. Parents only; opened from Settings. */
export function RatesPage() {
  const { data, setView } = useApp();
  return (
    <div className="p-4 lg:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setView('settings')} aria-label="Back to Settings">
          <ArrowLeft className="w-4 h-4" /> Settings
        </Button>
        <h1 className="text-2xl font-bold text-fg">ChoreQuest rates</h1>
      </div>
      <RatesTab cq={getChoreQuestConfig(data)} />
    </div>
  );
}
