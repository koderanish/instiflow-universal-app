import { useLocalSearchParams, useRouter, type Href } from 'expo-router';

import { ModuleScreen } from '@admin/components/module-screen';
import { canOpenModule, moduleByKey } from '@admin/modules';
import { useAuthStore } from '@shared/stores/auth-store';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { ADMIN_PATHS } from '@admin/navigation';

export default function AdminModuleRoute() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const module = moduleByKey(key);
  const back = () =>
    router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href);
  if (!module) {
    return (
      <Screen>
        <AppHeader title="Module" onBack={back} />
        <EmptyState title="Module not found" message="Go back and choose a module." />
      </Screen>
    );
  }
  if (!canOpenModule(user, key)) {
    return (
      <Screen>
        <AppHeader title={module.title} subtitle={module.subtitle} onBack={back} />
        <Card>
          <Text variant="label" numberOfLines={2}>
            No access to {module.title}
          </Text>
          <Text variant="caption" numberOfLines={4}>
            Your role does not include this module, or the school has not bought it. Ask the
            school admin to give access, then sign in again.
          </Text>
        </Card>
        <Button label="Back to modules" fullWidth onPress={back} />
      </Screen>
    );
  }
  return <ModuleScreen module={module} />;
}
