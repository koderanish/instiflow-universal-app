import { useLocalSearchParams } from 'expo-router';

import { ModuleScreen } from '@admin/components/module-screen';
import { moduleByKey } from '@admin/modules';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { Screen } from '@teacher/components/ui/screen';

export default function AdminModuleRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const module = moduleByKey(key);
  if (!module) {
    return (
      <Screen>
        <EmptyState title="Module not found" message="Go back and choose a module." />
      </Screen>
    );
  }
  return <ModuleScreen module={module} />;
}
